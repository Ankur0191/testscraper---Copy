-- =============================================================================
-- RivalMap RAG storage profile: remove hosted HNSW index for the initial pilot.
--
-- The exact vector search in public.rag_hybrid_search remains available without
-- this index. All 1536-dimensional embeddings and all source/citation tables
-- remain untouched. Re-add an ANN index only after storage headroom and query
-- latency are measured on the hosted corpus.
-- =============================================================================

BEGIN;

DROP INDEX IF EXISTS ai.rag_chunks_embedding_hnsw_idx;

COMMENT ON TABLE ai.rag_chunks IS
  'Text chunks and full-precision text-embedding-3-small vectors (1536 dimensions). Initial hosted pilot uses exact vector scans to conserve storage; all stored embeddings are retained.';

COMMIT;
