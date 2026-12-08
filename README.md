# CommunityPlatform

A multi-tenant forum built with Java 25, Spring Boot 4.2.0, PostgreSQL, React, TypeScript and Ant Design. Each community owns its membership, board permissions and moderation process.

## Multilingual hybrid search

This experimental branch extends Product Beta commit c216f9e. Select a community and optional board on the Search page to compare full-text, keyword, semantic and hybrid results in English, 简体中文 or 日本語. The optional CPU encoder also powers related posts and the similar-post check in the composer. Without the encoder the forum serves keyword matches.

Start the dedicated database, API, local model and frontend using [the search runbook](docs/search-runbook.md). For measurements and known limitations, see the [Chinese experiment report](docs/semantic-search-report.zh-CN.md), [retrieval protocol](evaluation/README.md) and [search ADR](docs/adr/0010-semantic-search.md).

## Project map

| Path | Responsibility |
| --- | --- |
| backend/src/main/java/io/github/kathejin/community/ | Identity, community, membership, authorization, discussions, moderation, notifications, audit and scoped search |
| backend/src/main/resources/db/migration/ | Append-only PostgreSQL migrations and visibility constraints |
| frontend/src/ | Localized forum, role and membership management, profiles and inbox |
| embedding/ | Pinned CPU inference runtime and model contract |
| evaluation/ | Multilingual collection, rankings, quality and scaling protocols |
| frontend/e2e/ | Browser workflows against the real API and database |
| compose.yaml / compose.beta.yaml | Independent development database and full HTTPS container stack |
| ops/ | Database bootstrap, binary backup, isolated restore and PostgreSQL measurements |
| .github/workflows/ci.yml | Java and database tests, web checks, browser acceptance and container verification |

The [MVP design](docs/mvp-design.md) includes the permission matrix and relational model. Beta decisions cover [localization and session boundaries](docs/adr/0007-beta-localization-and-security.md), [membership and privacy](docs/adr/0008-membership-and-privacy.md) and [query and deployment trade-offs](docs/adr/0009-query-and-runtime-boundaries.md). Historical reports document the [functional MVP](docs/forum-mvp-report.zh-CN.md) and [foundation](docs/phase-0-1-report.zh-CN.md).
