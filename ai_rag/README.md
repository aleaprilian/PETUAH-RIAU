# AI & Hybrid RAG (`ai_rag/`) — Jalur KCV

Area pengembangan:
- Semantic chunking & indexing PDF kuesioner/konsep definisi BPS
- Hybrid retrieval (BM25 + Dense Vector)
- LLM Planner (menghasilkan JSON sesuai `contracts/query_dsl.schema.json`)
- Narrative synthesizer (hanya menerima agregat aman sesuai `contracts/insight_response.schema.json`)
- Evaluasi Golden Test Set (`Recall@K`, `MRR`, *DSL Validity*, *Faithfulness*)
