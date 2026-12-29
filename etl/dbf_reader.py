"""Fast streaming binary dBASE III (.dbf) reader emitting PyArrow tables/Parquet."""

from __future__ import annotations

import struct
from dataclasses import dataclass
from pathlib import Path
from typing import Iterator

import numpy as np
import pyarrow as pa
import pyarrow.parquet as pq


@dataclass(frozen=True)
class DBFField:
    name: str
    ftype: str
    offset: int
    length: int
    decimals: int


@dataclass(frozen=True)
class DBFHeader:
    version: int
    num_records: int
    header_length: int
    record_length: int
    fields: tuple[DBFField, ...]


def read_dbf_header(path: Path) -> DBFHeader:
    """Parse dBASE header and field descriptors."""
    with path.open("rb") as f:
        hdr = f.read(32)
        if len(hdr) < 32:
            raise ValueError(f"Header DBF tidak valid pada {path}")
        ver = hdr[0]
        num_records, header_length, record_length = struct.unpack("<IHH", hdr[4:12])

        fields: list[DBFField] = []
        offset = 1  # byte 0 is deletion flag (' ' active, '*' deleted)
        while True:
            fd = f.read(32)
            if not fd or fd[0] == 0x0D:
                break
            raw_name = fd[:11].split(b"\x00", 1)[0]
            name = raw_name.decode("ascii", errors="ignore").strip().upper()
            ftype = chr(fd[11])
            length = fd[16]
            decimals = fd[17]
            fields.append(DBFField(name=name, ftype=ftype, offset=offset, length=length, decimals=decimals))
            offset += length

        if offset > record_length:
            raise ValueError(
                f"Panjang record DBF tidak konsisten pada {path}: fields={offset} > record_length={record_length}"
            )

    return DBFHeader(
        version=ver,
        num_records=num_records,
        header_length=header_length,
        record_length=record_length,
        fields=tuple(fields),
    )


def _arrow_type_for_field(field: DBFField) -> pa.DataType:
    if field.ftype in ("N", "F"):
        if field.decimals > 0:
            return pa.float64()
        # Use int64 for all integer numeric columns to avoid overflow on large Rupiah/IDs
        return pa.int64()
    if field.ftype == "L":
        return pa.bool_()
    return pa.string()


def _parse_chunk_to_table(raw: bytes, header: DBFHeader, encoding: str = "latin1") -> pa.Table:
    """Vectorized slice of a contiguous byte buffer of DBF records into PyArrow."""
    rlen = header.record_length
    n = len(raw) // rlen
    if n == 0:
        schema = pa.schema([(fld.name, _arrow_type_for_field(fld)) for fld in header.fields])
        return pa.Table.from_pydict({fld.name: [] for fld in header.fields}, schema=schema)

    buf = np.frombuffer(raw[: n * rlen], dtype=np.uint8).reshape(n, rlen)
    # Exclude deleted records marked with '*' (ASCII 42)
    active_mask = buf[:, 0] != ord("*")
    if not active_mask.all():
        buf = buf[active_mask]
    m = buf.shape[0]

    columns: list[pa.Array] = []
    names: list[str] = []

    for fld in header.fields:
        names.append(fld.name)
        slice_bytes = buf[:, fld.offset : fld.offset + fld.length]
        # Convert fixed-width byte rows to Python bytes strings quickly via numpy view
        as_fixed = np.ascontiguousarray(slice_bytes).view(f"S{fld.length}").ravel()

        if fld.ftype == "C":
            vals = [b.decode(encoding, errors="replace").strip() or None for b in as_fixed.tolist()]
            columns.append(pa.array(vals, type=pa.string()))
        elif fld.ftype in ("N", "F"):
            if fld.decimals > 0:
                vals_f = []
                for b in as_fixed.tolist():
                    s = b.strip()
                    if not s or s in (b".", b"-", b"*"):
                        vals_f.append(None)
                    else:
                        try:
                            vals_f.append(float(s))
                        except ValueError:
                            vals_f.append(None)
                columns.append(pa.array(vals_f, type=pa.float64()))
            else:
                vals_i = []
                for b in as_fixed.tolist():
                    s = b.strip()
                    if not s or s in (b".", b"-", b"*"):
                        vals_i.append(None)
                    else:
                        try:
                            vals_i.append(int(s))
                        except ValueError:
                            # Handle unexpected float representation in decimal=0 DBF columns
                            try:
                                fval = float(s)
                                vals_i.append(int(fval) if fval.is_integer() else None)
                            except ValueError:
                                vals_i.append(None)
                columns.append(pa.array(vals_i, type=pa.int64()))
        elif fld.ftype == "L":
            vals_b = []
            for b in as_fixed.tolist():
                c = b.strip().upper()
                if c in (b"T", b"Y"):
                    vals_b.append(True)
                elif c in (b"F", b"N"):
                    vals_b.append(False)
                else:
                    vals_b.append(None)
            columns.append(pa.array(vals_b, type=pa.bool_()))
        else:
            vals = [b.decode(encoding, errors="replace").strip() or None for b in as_fixed.tolist()]
            columns.append(pa.array(vals, type=pa.string()))

    return pa.table(columns, names=names)


def iter_dbf_tables(
    path: Path,
    chunk_size: int = 50_000,
    encoding: str = "latin1",
) -> Iterator[pa.Table]:
    """Yield PyArrow tables in chunks from a DBF file."""
    header = read_dbf_header(path)
    if header.num_records == 0:
        yield _parse_chunk_to_table(b"", header, encoding=encoding)
        return

    with path.open("rb") as f:
        f.seek(header.header_length)
        remaining = header.num_records
        while remaining > 0:
            to_read = min(chunk_size, remaining)
            raw = f.read(to_read * header.record_length)
            if not raw:
                break
            yield _parse_chunk_to_table(raw, header, encoding=encoding)
            remaining -= len(raw) // header.record_length


def dbf_to_parquet(
    dbf_path: Path,
    parquet_path: Path,
    chunk_size: int = 50_000,
    compression: str = "zstd",
) -> tuple[int, int]:
    """Convert a DBF file to Parquet (ZSTD compressed). Returns (rows_written, num_columns)."""
    parquet_path.parent.mkdir(parents=True, exist_ok=True)
    header = read_dbf_header(dbf_path)
    writer: pq.ParquetWriter | None = None
    total_rows = 0

    try:
        for table in iter_dbf_tables(dbf_path, chunk_size=chunk_size):
            if writer is None:
                writer = pq.ParquetWriter(
                    str(parquet_path),
                    table.schema,
                    compression=compression,
                )
            writer.write_table(table)
            total_rows += table.num_rows
    finally:
        if writer is not None:
            writer.close()

    return total_rows, len(header.fields)
