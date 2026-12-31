"""Deterministic Executive Brief exporter (Markdown & print-ready safe HTML).

Converts a schema-validated `InsightResponse` (aggregates only, zero raw rows) into
a formal Diskominfotik briefing document without calling any LLM.
"""

from __future__ import annotations

import html
from typing import Any, Literal

BriefFormat = Literal["markdown", "html"]


def _fmt_cell(value: Any, suppressed: bool = False) -> str:
    if value is None:
        return "Disupresi SDC" if suppressed else "-"
    if isinstance(value, float):
        return f"{value:,.2f}"
    if isinstance(value, int) and not isinstance(value, bool):
        return f"{value:,}"
    return str(value)


def render_executive_brief_markdown(insight: dict[str, Any]) -> str:
    summary = insight["data_summary"]
    vis = insight["visual_recommendation"]
    audit = insight["audit_trail"]
    columns = insight.get("columns") or []
    rows = insight.get("rows") or []
    citations = insight.get("citations") or []
    notes = insight.get("guardrail_notes") or []

    lines = [
        f"# Executive Brief — {vis['title']}",
        "",
        "**Instansi:** Diskominfotik Provinsi Riau · **Platform:** PolicyCopilot Riau",
        f"**ID Audit:** `{insight['response_id']}` · **Status:** `{insight['status']}` · **Waktu (UTC):** `{audit['timestamp_utc']}`",
        "",
        "---",
        "",
        "## 1. Pertanyaan Kebijakan",
        f"> {insight['question']}",
        "",
        "## 2. Ringkasan Temuan Terverifikasi",
        insight["narrative"],
        "",
        "## 3. Metadata Metodologis & Keamanan Data",
        f"- **Dataset:** {', '.join(f'`{d}`' for d in summary['datasets_used'])}",
        f"- **Penimbang Survei:** {', '.join(f'`{w}`' for w in (summary.get('weight_columns') or []))}",
        f"- **Satuan:** {summary['unit']}",
        f"- **Total Sampel Mentah (`n`):** {summary['total_sample_n']:,} observasi",
        f"- **Ambang Batas SDC:** `n >= {summary['min_sample_threshold']}` ({summary['suppressed_rows']} baris disupresi)",
        "- **Zero Raw Data Exposed:** Ya (agregat terproteksi SDC)",
    ]

    if summary.get("cross_survey_note"):
        lines.append(f"- **Catatan Lintas Survei:** {summary['cross_survey_note']}")
    if notes:
        lines.extend(["", "### Catatan Guardrail"])
        for n in notes:
            lines.append(f"- {n}")

    lines.extend(["", "## 4. Tabel Hasil Agregat Aman", ""])
    if rows and columns:
        headers = [c["label"] for c in columns]
        keys = [c["key"] for c in columns]
        lines.append("| " + " | ".join(headers) + " |")
        lines.append("| " + " | ".join("---" for _ in headers) + " |")
        for r in rows:
            is_sup = bool(r.get("suppressed"))
            lines.append("| " + " | ".join(_fmt_cell(r.get(k), suppressed=is_sup) for k in keys) + " |")
    else:
        lines.append("_Tidak ada baris data untuk ditampilkan._")

    lines.extend(["", "## 5. Sitasi Variabel & Sumber Resmi BPS", ""])
    for c in citations:
        lines.append(f"- **`{c['variable']}`** (`{c['dataset']}`) — {c['label']} _(Sumber: {c['source_document']})_")

    lines.extend(
        [
            "",
            "## 6. Lampiran Audit Teknis (SQL DuckDB Berparameter)",
            "",
            "```sql",
            audit["compiled_sql"],
            "```",
            "",
            "---",
            "_Dokumen ini dihasilkan secara deterministik oleh PolicyCopilot Riau dari hasil agregat terverifikasi DuckDB._",
            "",
        ]
    )
    return "\n".join(lines)


def render_executive_brief_html(insight: dict[str, Any]) -> str:
    """Render XSS-safe, print-ready HTML Executive Brief (can be printed to PDF)."""
    e = html.escape
    summary = insight["data_summary"]
    vis = insight["visual_recommendation"]
    audit = insight["audit_trail"]
    columns = insight.get("columns") or []
    rows = insight.get("rows") or []
    citations = insight.get("citations") or []
    notes = insight.get("guardrail_notes") or []

    note_items = "".join(f"<li>{e(str(n))}</li>" for n in notes)
    notes_html = (
        f'<div class="notes"><strong>Catatan Guardrail:</strong><ul>{note_items}</ul></div>'
        if notes
        else ""
    )

    thead = "".join(f"<th>{e(str(c['label']))}</th>" for c in columns)
    tbody_parts: list[str] = []
    for r in rows:
        is_sup = bool(r.get("suppressed"))
        cls = ' class="suppressed"' if is_sup else ""
        cells = "".join(f"<td>{e(_fmt_cell(r.get(c['key']), suppressed=is_sup))}</td>" for c in columns)
        tbody_parts.append(f"<tr{cls}>{cells}</tr>")
    tbody = "".join(tbody_parts)

    cit_html = "".join(
        f"<li><code>{e(c['variable'])}</code> (<code>{e(c['dataset'])}</code>) &mdash; "
        f"{e(c['label'])} <span class=\"muted\">(Sumber: {e(c['source_document'])})</span></li>"
        for c in citations
    )

    weights = ", ".join(summary.get("weight_columns") or [])
    return f"""<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Executive Brief — {e(vis['title'])}</title>
  <style>
    body {{ font-family: "Segoe UI", system-ui, sans-serif; color: #0f172a; max-width: 900px; margin: 32px auto; padding: 0 24px; line-height: 1.5; }}
    .header {{ border-bottom: 3px solid #0f766e; padding-bottom: 12px; margin-bottom: 20px; }}
    .kicker {{ font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: #0f766e; font-weight: 700; }}
    h1 {{ font-size: 22px; margin: 6px 0 4px; }}
    h2 {{ font-size: 15px; color: #0f766e; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-top: 24px; }}
    .meta {{ font-size: 12px; color: #475569; }}
    .box {{ background: #f8fafc; border: 1px solid #e2e8f0; border-left: 4px solid #0f766e; padding: 12px 16px; border-radius: 6px; }}
    .notes {{ background: #fffbeb; border: 1px solid #fde68a; padding: 10px 14px; border-radius: 6px; font-size: 12px; margin-top: 12px; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 12px; margin-top: 10px; }}
    th, td {{ border: 1px solid #cbd5e1; padding: 7px 9px; text-align: left; }}
    th {{ background: #f1f5f9; font-weight: 600; }}
    tr.suppressed td {{ background: #fef2f2; color: #64748b; font-style: italic; }}
    pre {{ background: #0f172a; color: #ccfbf1; padding: 12px; border-radius: 6px; font-size: 11px; overflow-x: auto; white-space: pre-wrap; }}
    code {{ font-family: Consolas, monospace; font-size: 11.5px; background: #f1f5f9; padding: 1px 4px; border-radius: 3px; }}
    .muted {{ color: #64748b; }}
    @media print {{ body {{ margin: 0; max-width: none; }} .no-print {{ display: none; }} }}
  </style>
</head>
<body>
  <div class="header">
    <div class="kicker">Diskominfotik Provinsi Riau &middot; PolicyCopilot Riau</div>
    <h1>{e(vis['title'])}</h1>
    <div class="meta">ID Audit: <code>{e(insight['response_id'])}</code> &middot; Status: <strong>{e(insight['status'])}</strong> &middot; Waktu (UTC): <code>{e(audit['timestamp_utc'])}</code></div>
  </div>
  <h2>1. Pertanyaan Kebijakan</h2>
  <p class="box">{e(insight['question'])}</p>
  <h2>2. Ringkasan Temuan Terverifikasi</h2>
  <p>{e(insight['narrative'])}</p>
  <h2>3. Metadata Metodologis &amp; Keamanan</h2>
  <ul>
    <li><strong>Dataset:</strong> {e(', '.join(summary['datasets_used']))}</li>
    <li><strong>Penimbang Survei:</strong> <code>{e(weights)}</code></li>
    <li><strong>Total Sampel Mentah (n):</strong> {summary['total_sample_n']:,} observasi</li>
    <li><strong>Ambang SDC:</strong> n &ge; {summary['min_sample_threshold']} ({summary['suppressed_rows']} baris disupresi)</li>
    <li><strong>Zero Raw Data Exposed:</strong> Ya (hanya agregat terverifikasi)</li>
  </ul>
  {notes_html}
  <h2>4. Tabel Hasil Agregat Aman</h2>
  <table><thead><tr>{thead}</tr></thead><tbody>{tbody}</tbody></table>
  <h2>5. Sitasi Variabel &amp; Sumber Resmi BPS</h2>
  <ul>{cit_html}</ul>
  <h2>6. Lampiran Audit Teknis (SQL DuckDB)</h2>
  <pre>{e(audit['compiled_sql'])}</pre>
  <p class="meta">Dihasilkan secara deterministik oleh PolicyCopilot Riau tanpa generasi angka oleh LLM.</p>
</body>
</html>"""
