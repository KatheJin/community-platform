# CommunityPlatform

[![Portfolio RC CI](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain) · [Repository](https://github.com/KatheJin/community-platform) · [MIT license](LICENSE)

A multilingual discussion forum for independent communities. One account can moderate a board in one community and read another as a guest. Community membership, board permissions and content visibility are checked by the server on every resource read, including feeds, search and saved posts.

[日本語](README.ja.md) · [Launch the demo](#quick-start) · [API reference](docs/api/README.md) · [Architecture and interview guide](docs/portfolio/interview.md) · [Verification record](docs/portfolio/verification.md#original-ci)

![English discussion feed showing real seeded discussions, reply counts, tags and community navigation](docs/evidence/rc-desktop.jpg)

## Quick start

From this checkout, with Python 3.10+, Docker Engine with Compose v2 (Docker Desktop on Windows) and network access for the first image build, run:

```sh
python ops/portfolio/release.py start
```

Open **https://localhost:18541**. The launcher creates a dedicated PostgreSQL volume and a local self-signed TLS certificate. Inspect the certificate before accepting the browser warning on localhost. The default demo is read-only and includes three sample communities, eight discussions and eight replies. Open a thread, follow its board, filter by tag and switch between English, Japanese and Simplified Chinese. The encoder and monitoring stack are optional.

For registration, posting and management, start an **empty writable installation** with `python ops/portfolio/release.py start --live --port 18542` and register at https://localhost:18542. Each mode has separate configuration, database credentials and data. [Windows, Linux, backup and rollback instructions](docs/portfolio/operations.md)

## What to explore

| User journey | Engineering detail |
| --- | --- |
| Discover, discuss and save | Scoped activity feeds, tags, personal bookmarks, Markdown preview, tab-local drafts, reply threads and moderation flags |
| Manage a community | Invitations, join requests, custom roles, board-level grants, atomic ownership transfer and an overview computed from visible content |
| Resolve a report | Versioned content, moderation decisions, appeal review by a different reviewer and an audit trail |
| Follow updates | An unread count and a notification list recheck resource visibility after membership or permission changes |
| Find a discussion | PostgreSQL full-text and literal substring search; optional experimental multilingual embeddings, hybrid ranking and duplicate suggestions |

## Inside the application

```mermaid
flowchart TD
  A["Browser · React / TypeScript / Ant Design"] --> B["NGINX · HTTPS"]
  B --> C["Spring Boot · session and CSRF"]
  C --> D["Forum, membership, moderation and search modules"]
  D --> E["PostgreSQL 16 · Flyway · pgvector"]
  E --> F["Leased indexing worker"]
  F --> G["Optional local CPU encoder"]
  F --> E
```

The Java 25 modular monolith uses JDBC and composite foreign keys. Scoped queries determine eligible boards before aggregating activity or ranking results. The indexing worker releases database locks before inference and checks the content version again before publishing vectors. A credential generation stored with the account lets a password change invalidate other browser sessions on their next authenticated request.

```mermaid
erDiagram
  ACCOUNT ||--o{ MEMBERSHIP : joins
  COMMUNITY ||--o{ MEMBERSHIP : contains
  COMMUNITY ||--o{ BOARD : contains
  BOARD ||--o{ POST : contains
  POST ||--o{ REPLY : receives
  ACCOUNT ||--o{ BOOKMARK : saves
  POST ||--o{ BOOKMARK : references
```

This diagram shows the reader journey. [Authorization model and tradeoffs](docs/mvp-design.md) · [Schema migrations](backend/src/main/resources/db/migration) · [Release decisions](docs/adr/0011-portfolio-release.md)

## Evidence and limits

The CI workflow runs Java and PostgreSQL/Testcontainers tests, TypeScript, frontend tests and production build, real-browser flows, Docker/TLS startup, backup/restore and optional real ONNX inference. The release rehearsal also exercises a model-disabled demo, private metric scraping and scoped features. [Workflow](.github/workflows/ci.yml) · [Security and release evidence](docs/portfolio/release.zh-CN.md) · [Browser screenshots](docs/portfolio/visual-review.md)

Cross-language retrieval and related discussions are experimental. Long Chinese keyword queries can miss relevant posts; unrelated recommendations were observed. The historical synthetic relevance study reports results by language direction. This release keeps the model and ranking unchanged. [Measured results and failure cases](docs/semantic-search-report.zh-CN.md)

## Repository guide and roadmap

| Path | Responsibility |
| --- | --- |
| `backend/` | Spring Security sessions, JDBC application modules, migrations and integration tests |
| `frontend/` | Trilingual interface, unit tests and Playwright journeys |
| `embedding/` and `evaluation/` | Pinned local ONNX contract, retrieval corpus and reproducible experiments |
| `ops/portfolio/` | Isolated launcher, demo fixtures, dashboard, API and rehearsal checks |
| `docs/` | Product requirements, architecture decisions, historic results and operational handbooks |

Next review gates are the repository owner's publication decision, a human walkthrough of the redesigned pages beyond the accepted homepage and a deployment-specific review of dependencies, backups and traffic limits. Search relevance needs independent human judgments. There is no public deployment claim. Implementation was AI-assisted. Human acceptance reported by the owner and automated evidence are recorded separately in the release report.
