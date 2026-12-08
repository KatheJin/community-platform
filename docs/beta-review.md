# Product beta engineering review

The review followed each request from browser entry through Spring filters and service authorization to the committed PostgreSQL mutation. The integration tests use isolated accounts on one or more communities; browser page visibility is never an authorization credential.

| Boundary | Reviewed behavior and evidence |
| --- | --- |
| Authentication | PBKDF2, session rotation at login, cookie-only IDs, CSRF on mutations, logout invalidation. authorization.spec verifies rejected credentials, missing tokens, old session and HttpOnly/SameSite. HTTPS acceptance checks Secure. AuthThrottleTests checks bounded per-peer budgets. |
| Resource access | Membership role comes from the target tenant; board_access is shared by direct reads, search and case queues. Private-board and authorization tests cover immediate revocation and other-tenant resource IDs. |
| Input and rendering | SQL parameters carry user values. Sort direction is selected between two server constants. JSX text nodes escape user content; no HTML editor, external avatar URLs or raw HTML rendering. The production proxy limits body size and sets a CSP. |
| Concurrency | Commands lock the community before reading membership. Optimistic post versions and deferred owner membership prevent stale changes and orphan owners. Testcontainers checks abort after ownership change and competing transfers. |
| Governance | Reporter/author cannot adjudicate, appeal reviewer must differ, and case, visibility and audit commit together. Review found that an open report could hide a later edited post. V10 binds new evidence to a full-content SHA-256 digest; a stale hide returns 409. Older open reports without a digest can be dismissed and resubmitted. Database checks enforce decision, appeal and review field completeness. |
| Private notifications | Tenant, project, case and board membership are checked at read time; notification mark-read applies the same scope. Rejections carry no title, name or link. Private bios require opt-in. Membership, notification and profile UI use real API data. |
| Operational exposure | TLS proxy publishes one loopback port. DB and API remain internal. The normal proxy access log omits query strings, credentials and payloads. Only aggregate health probes are public, even when another Actuator endpoint is enabled. Backups contain private data; restore is restricted to a new database. |
| Performance | Discussion lists use joins rather than one query per post. Case, board and inbox authorization may still incur per-row work inside PostgreSQL. The benchmark measures a representative search projection, synthetic corpus and four-client tenant contention; it does not cover HTTP latency, abuse at scale, cold storage or multi-instance deployment. |

Outstanding human decisions include moderation evidence retention, private invitation disclosure, membership and notification retention after rejoining, account recovery, limits behind shared proxies and who may access public bios. Only reviewed states are available; no transfer recovery bypass is included.
