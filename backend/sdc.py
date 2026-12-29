"""Statistical Disclosure Control (SDC) & sample reliability guardrail."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class SDCResult:
    rows: list[dict[str, Any]]
    total_sample_n: int
    suppressed_rows: int
    low_sample_rows: int
    notes: list[str]
    status: str  # "verified" | "partial_suppressed"


def apply_sdc(
    raw_rows: list[dict[str, Any]],
    metric_keys: list[str],
    indicator_sample_keys: dict[str, str],
    min_sample_threshold: int,
    low_sample_warning_threshold: int,
    is_cross_survey: bool = False,
) -> SDCResult:
    """Suppress cells with unweighted n < threshold and tag reliability flags."""
    safe_rows: list[dict[str, Any]] = []
    suppressed_rows = 0
    low_sample_rows = 0
    total_sample_n = 0
    warn_cutoff = max(low_sample_warning_threshold, min_sample_threshold + 20)

    for row in raw_rows:
        out = dict(row)
        n_overall = int(out.get("sample_count") or 0)
        total_sample_n += n_overall
        row_suppressed = False
        row_low = False

        if is_cross_survey:
            suppressed_count_here = 0
            for mkey in metric_keys:
                skey = indicator_sample_keys[mkey]
                ind_n = int(out.get(skey) or 0)
                if ind_n < min_sample_threshold:
                    out[mkey] = None
                    suppressed_count_here += 1
                    row_suppressed = True
                elif ind_n < warn_cutoff:
                    row_low = True
            # Mark row suppressed=True if at least one indicator was suppressed
            if row_suppressed:
                out["reliability_flag"] = "suppressed_sdc"
                out["suppressed"] = True
                suppressed_rows += 1
            elif row_low:
                out["reliability_flag"] = "low_sample_warning"
                out["suppressed"] = False
                low_sample_rows += 1
            else:
                out["reliability_flag"] = "reliable"
                out["suppressed"] = False
        else:
            if n_overall < min_sample_threshold:
                for mkey in metric_keys:
                    out[mkey] = None
                out["reliability_flag"] = "suppressed_sdc"
                out["suppressed"] = True
                suppressed_rows += 1
            elif n_overall < warn_cutoff:
                out["reliability_flag"] = "low_sample_warning"
                out["suppressed"] = False
                low_sample_rows += 1
            else:
                out["reliability_flag"] = "reliable"
                out["suppressed"] = False

        out["sample_count"] = n_overall
        safe_rows.append(out)

    notes: list[str] = []
    if suppressed_rows > 0:
        notes.append(
            f"{suppressed_rows} baris disupresi oleh SDC guardrail karena jumlah observasi mentah "
            f"n < {min_sample_threshold}."
        )
        if len(safe_rows) > 1 and suppressed_rows == 1:
            notes.append(
                "Peringatan supresi sekunder: hanya 1 sel disupresi pada tabel berkelompok; "
                "hindari menampilkan total agregat tanpa supresi komplementer untuk mencegah differencing."
            )
    if low_sample_rows > 0:
        notes.append(
            f"{low_sample_rows} baris diberi penanda 'low_sample_warning' "
            f"({min_sample_threshold} <= n < {warn_cutoff})."
        )

    status = "partial_suppressed" if suppressed_rows > 0 else "verified"
    return SDCResult(
        rows=safe_rows,
        total_sample_n=total_sample_n,
        suppressed_rows=suppressed_rows,
        low_sample_rows=low_sample_rows,
        notes=notes,
        status=status,
    )
