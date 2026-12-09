# Technical interview guide

| Interview question | Implementation to open | What to explain |
| --- | --- | --- |
| How can a moderator be powerful in one community and a guest elsewhere? | `authorization/Scope.java`, SQL `board_access`, ADRs 0003 and 0006 | Authenticate once, then resolve the membership, capability and board in the resource's own tenant. A custom capability and its scope are separate from a user's platform identity. |
| Why use composite keys when IDs are already unique? | Flyway migrations, including V13 bookmark foreign key | An application can accidentally send a valid ID with the wrong community or board. A database constraint enforces the association across writers. |
| How do you keep the last owner and protect concurrent changes? | `membership/Lifecycle.java`, `membership/MembershipWriter.java`, ADR 0008 | Serialize the ownership transition under the existing community write lock and commit related changes together. The coarse lock buys simple invariants at the cost of concurrent writes to a busy tenant. |
| What happens to a bookmark after board access is revoked? | `forum/Discovery.java`, V13, `frontend/e2e/portfolio.spec.ts` | The stored bookmark belongs to its reader. The read query joins the current visible feed. Neither content nor counts can be recovered from a stale bookmark. |
| How does password change reach another browser? | `identity/SessionPolicy.java`, `identity/WebSecurity.java`, V14 | Compare the current encoded secret before updating, advance the database generation and reject old principals on subsequent requests. Discuss in-flight requests and the per-request database read. |
| Why exact vector ranking in PostgreSQL? | `search/SearchApi.java`, V12, ADR 0010 | A global approximate candidate pool can let inaccessible documents displace visible matches. Exact scoring over visible, fresh chunks simplifies isolation and reproducibility. Cost grows with the authorized candidate set. |
| What happens if the encoder crashes after an edit? | `search/IndexWorker.java`, V11, contract tests | A database lease makes unfinished work reclaimable. The publication check compares revision, lease and content version. Old vectors cannot count as fresh. Keyword fallback keeps the forum usable. |
| How would you measure relevance differently next time? | `evaluation/`, frozen raw rankings, semantic-search report | Explain held-out topics, MRR and recall by direction. A synthetic relevance label and a passing model contract do not demonstrate human satisfaction. Inspect failures and gather independent multilingual judgments. |
| Which parts were tested in a production-like environment? | Portfolio CI job and `ops/portfolio/verify.py` | Real browser, HTTPS, PG16 data, isolation, restore and restart. Identify single-host limits and the difference between this rehearsal and operating a public service. |

Paths with Java package names are relative to [the backend package](../../backend/src/main/java/io/github/kathejin/community). [Architectural history](../architecture.md) · [Release security review](release.zh-CN.md)

## Résumé text

**English** — CommunityPlatform, an AI-assisted multi-tenant forum portfolio project. Implemented a Java/Spring Boot and PostgreSQL backend with tenant-scoped authorization, transactional membership changes and moderation workflows. Added a trilingual React interface and tested browser journeys, access revocation and isolated database restoration in GitHub Actions.

**日本語** — 個人制作の多言語掲示板「CommunityPlatform」を AI 支援で開発。Spring Boot と PostgreSQL でコミュニティ・掲示板単位の認可、所有権移譲、通報・異議申し立てを実装。React で日・英・中の操作画面を構築し、権限取り消し、ブラウザー操作、バックアップからの復元を CI で検証。

## LinkedIn Featured

**CommunityPlatform | Multi-tenant forum in Java, PostgreSQL and React**

Explore how one user's permissions change across communities, how a private board disappears from feeds after access is revoked, and how a forum keeps working when its optional local encoder is offline. The repository includes a one-command read-only demo, architecture decisions, annotated search failures and CI evidence. AI-assisted personal engineering project; the screenshots use synthetic content. Use the repository link after its owner makes it available to the intended audience.
