# Benchmark Performa & Validasi Statistik — PolicyCopilot Riau

> Dihasilkan secara otomatis oleh `python -m scripts.benchmark_and_validate` pada **2026-12-30 01:08 UTC**.
> Seluruh angka di bawah merupakan **metrik performa dan agregat tingkat provinsi/kabupaten** — **0 baris mikrodata individu**.

---

## 1. Perbandingan Ukuran Penyimpanan (`.dbf` Mentah vs Apache Parquet ZSTD)

| Tabel | DBF Mentah (MB) | Parquet ZSTD (MB) | Penghematan |
| :--- | ---: | ---: | ---: |
| `sakernas_part1` | 8.00 | 0.90 | 88.7% |
| `sakernas_part2` | 1.52 | 0.16 | 89.3% |
| `susenas_kor_rt` | 5.98 | 0.32 | 94.6% |
| `susenas_kor_ind1` | 11.67 | 0.88 | 92.5% |
| `susenas_kor_ind2` | 10.82 | 0.50 | 95.4% |
| `susenas_kor_mig` | 1.45 | 0.16 | 88.9% |
| `susenas_blok41` | 125.29 | 5.62 | 95.5% |
| `susenas_blok42` | 70.10 | 2.16 | 96.9% |
| `susenas_blok43` | 1.80 | 0.71 | 60.4% |
| **TOTAL (9 tabel)** | **236.63** | **11.42** | **95.2%** |

---

## 2. Benchmark Latensi Pemindaian & Agregasi (`.dbf` vs DuckDB/Parquet)

Median waktu dari 3 eksekusi pemindaian DBF streaming dibandingkan 5 eksekusi kueri agregasi DuckDB *(setelah warm-up)*:

| Dataset | Jumlah Baris | Scan DBF (ms) | DuckDB + Parquet (ms) | Speedup |
| :--- | ---: | ---: | ---: | ---: |
| Sakernas Agt 2024 (part1, 18.752 baris) | 18,752 | 1,884.51 | 46.19 | **40.8x** |
| Susenas KOR IND1 (30.655 baris) | 30,655 | 1,940.39 | 12.37 | **156.9x** |
| Susenas BLOK42 (341.860 baris) | 341,860 | 3,743.92 | 74.32 | **50.4x** |
| Susenas BLOK41 (430.751 baris) | 430,751 | 5,321.72 | 89.91 | **59.2x** |

---

## 3. Latensi End-to-End *Verified Query Engine* (Validasi → SQL → DuckDB → SDC → JSON Schema → Audit)

| Skenario Kueri | Median Latensi (ms) | Status | Total Sampel (`n`) |
| :--- | ---: | :---: | ---: |
| Sakernas — % Pekerja Digital Tanpa Jaminan Kesehatan (12 Kab/Kota) | 125.12 | `verified` | 10,744 |
| Susenas BLOK43 — Rata-rata Pengeluaran per Kapita (12 Kab/Kota) | 96.16 | `verified` | 8,334 |
| Susenas BLOK43 — Median Kalori per Kapita (Provinsi Riau) | 94.95 | `verified` | 8,334 |
| Cross-Survey — Sakernas (Internet Kerja) x Susenas (KAPITA) | 123.65 | `partial_suppressed` | 0 |

---

## 4. Validasi Kewajaran Statistik & Dampak Pembobotan (Provinsi Riau 2024)

Bagian ini digunakan untuk **verifikasi silang** terhadap publikasi resmi **BPS Provinsi Riau 2024** (*Provinsi Riau Dalam Angka / Susenas & Sakernas 2024*).

### A. Susenas Maret 2024 (`susenas_blok43_202403`)
| Indikator | Nilai | Catatan Metodologis |
| :--- | ---: | :--- |
| Jumlah sampel rumah tangga (`n`) | 8,334 | Observasi mentah |
| Estimasi rumah tangga Riau (`SUM(WERT)`) | 1,790,826 | Menggunakan penimbang rumah tangga `WERT` |
| Estimasi penduduk Riau (`SUM(WEIND)`) | 7,381,474 | Menggunakan penimbang individu `WEIND` |
| Rata-rata `KAPITA` **tanpa penimbang** | Rp 1,807,694.84 | Pembanding bias non-tertimbang |
| Rata-rata `KAPITA` **tertimbang `WERT`** | Rp 1,694,433.10 | Level rumah tangga |
| Rata-rata `KAPITA` **tertimbang `WEIND`** | Rp 1,563,165.48 | Level penduduk *(acuan umum BPS per kapita)* |
| Rata-rata konsumsi kalori (`WEIND`) | 2,017.10 kkal/hari | Bandingkan terhadap standar kecukupan energi 2.100 kkal |
| Rata-rata konsumsi protein (`WEIND`) | 59.16 gram/hari | Bandingkan terhadap standar kecukupan protein 57 gram |

### B. Sakernas Agustus 2024 (`sakernas_202408`)
| Indikator | Nilai | Catatan |
| :--- | ---: | :--- |
| Jumlah sampel individu (`n`) | 18,752 | Observasi mentah |
| Estimasi populasi tertimbang (`SUM(WEIGHT)`) | 4,946,203 | Penimbang resmi `WEIGHT` |
| Proporsi bekerja (`R10A = 1`, tertimbang) | 57.79% | Dari seluruh individu dalam sampel tertimbang |
| Pekerja pengguna internet di pekerjaan utama (`R20A4 = 3`, kode Ya Sakernas) | 64.82% | Bersyarat `R10A = 1` *(catatan: BPS memakai kode selang-seling `3=Ya, 4=Tidak` pada `R20A2`/`R20A4`)* |

### C. Peringkat Pengeluaran per Kapita (Tertimbang `WEIND`) — 12 Kab/Kota Riau
| Peringkat | Kode Wilayah | Kabupaten/Kota | Sampel RT (`n`) | Pengeluaran per Kapita (Rp/bln) |
| :---: | :---: | :--- | ---: | ---: |
| 1 | `1471` | PEKANBARU | 810 | Rp 2,131,025.31 |
| 2 | `1473` | D U M A I | 615 | Rp 1,721,798.48 |
| 3 | `1407` | ROKAN HULU | 738 | Rp 1,579,865.26 |
| 4 | `1408` | BENGKALIS | 719 | Rp 1,566,665.28 |
| 5 | `1405` | S I A K | 656 | Rp 1,560,376.60 |
| 6 | `1404` | PELALAWAN | 658 | Rp 1,554,874.62 |
| 7 | `1402` | INDRAGIRI HULU | 657 | Rp 1,477,642.74 |
| 8 | `1401` | KUANTAN SINGINGI | 619 | Rp 1,454,520.33 |
| 9 | `1406` | KAMPAR | 785 | Rp 1,407,682.73 |
| 10 | `1409` | ROKAN HILIR | 733 | Rp 1,270,993.58 |
| 11 | `1410` | KEPULAUAN MERANTI | 569 | Rp 1,230,088.15 |
| 12 | `1403` | INDRAGIRI HILIR | 775 | Rp 1,227,054.60 |

> **Catatan Audit Metodologi untuk Laporan KP:** Perbedaan antara nilai `KAPITA` tanpa penimbang vs tertimbang `WERT`/`WEIND` membuktikan mengapa *Survey-Weight-Aware Query Compiler* pada PolicyCopilot Riau krusial untuk mencegah bias estimasi statistik. Cocokkan kolom **Bandingkan** di atas dengan rilis Berita Resmi Statistik (BRS) BPS Provinsi Riau 2024 saat penulisan Bab Pengujian.
