# ADR 0010 · Local multilingual retrieval

The forum remains the authority for identity, writes and access. Search owns scoring, the durable job table and vectors. One small CPU component accepts only fixed loopback requests for vector arithmetic. ONNX Runtime plus the serialized Hugging Face tokenizer avoids JVM native tokenizer packaging and DJL engine selection. A Java ONNX session would avoid IPC but still requires compatible native tokenizer binaries. A dedicated vector database adds a second permission and recovery boundary.

The pinned MIT-licensed multilingual E5 small model uses query/passage prefixes, masked mean pooling and L2 normalization. We use 192 tokens per passage window with 32-token overlap, aggregate chunks by maximum cosine per post, and truncate long queries. Provisioning downloads static artifacts before serving. No user text leaves the host. The forum can start without the encoder. See embedding/model.lock.json and [the upstream model card](https://huggingface.co/intfloat/multilingual-e5-small).

Baseline FTS ranks simple-dictionary terms. Enhanced keyword scoring adds case-folded literal substring and title boosts. Semantic scoring compares fresh, authorized chunks. Hybrid uses reciprocal rank fusion across lexical and semantic ranks with k=60, retaining precise technical matches. Empty queries produce no recommendations. A one-code-point query uses literal search. Cosine is a ranking signal; the provisional minimum and the duplicate threshold require evaluation.

Each tenant search selects board_access and eligible posts before ranking. Exact cosine avoids global ANN candidate competition, where a hidden vector could displace a visible match. Final ranking is issued against a fresh database snapshot after inference, using current resource state. No query/result caches. The service uses parameter binding and response summaries contain plain source text. The offline benchmark alone may build HNSW on synthetic data.

Post transactions enqueue work. A worker claims one leased job, releases SQL locks, runs inference, then conditionally publishes the whole chunk set in a new transaction. Edits, visibility and model revisions invalidate old work. Beta and other projects retain their separate volumes.

## Interfaces and ownership

| Boundary | Inputs | Output / contract |
| --- | --- | --- |
| Forum → indexed state | An inserted or changed scoped post in the forum transaction | Flyway V11 enqueues or invalidates the matching model/version. Hide and delete cascade to chunks. |
| Scheduler → encoder | Claimed passage text after releasing the database row lock | Ordered normalized 384-dimensional chunks. A lease and content version fence final publication. |
| Search API → Authorization | Community, optional board, session principal, operation | Scope precheck, then board_access and source checks again in the final database statement. |
| Search → PostgreSQL | Typed mode, query, optional vector, revision, visibility filter, order and page | V12 returns authorized hits and a one-row lookahead. No global total is computed. |
| Web → Search API | Same-origin CSRF-protected POST for search, related source or draft | Effective mode, status, items and hasMore. Title and excerpts are rendered as source-language text. |

`POST /api/communities/{id}/search` accepts query, mode, optional board, page, sort and filter. Page defaults to zero, the page size is 20. Sort values are relevance, newest and oldest; filters are all, pinned and locked. The related and duplicates endpoints return at most five results. Duplicates use the destination board's current write permission. Related posts may span currently visible boards of the same community. Moderators see searchable published material under the normal reader policy.

Private candidate competition is an observable channel even when the candidate text is removed at the end. Materialized authorized posts feed both rank lists. Both lists use stable post-ID tie breaks. The only global structure in serving is a B-tree for due jobs; exact retrieval never uses other tenants' nearest neighbours. Worker scheduling can share host capacity across tenants; it does not provide per-tenant timing isolation. A local administrator with OS or database access remains trusted. External use would require separate evaluation of rate limits and worker isolation.
