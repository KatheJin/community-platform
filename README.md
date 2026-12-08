## Multilingual hybrid search

Use [the search runbook](docs/search-runbook.md) for this branch. It has dedicated database and HTTPS Compose projects. [Retrieval protocol and synthetic labels](evaluation/README.md) · [Architecture and security trade-offs](docs/adr/0010-semantic-search.md).

# CommunityPlatform

A multi-tenant forum built with Java 25, Spring Boot 4.2.0, PostgreSQL, React, TypeScript and Ant Design. Each community owns its membership, board permissions and moderation process. This branch contains the product beta based on Functional MVP commit `0e741fe`.

## Try the beta

Start the isolated PostgreSQL development service, the postgres-profile API and Vite. The [local runbook](docs/beta-runbook.md) includes Windows commands, random demo accounts, a complete loopback HTTPS stack and a backup/restore rehearsal. Switch between English, 简体中文 and 日本語 in the header. Use two browser profiles to try joining a private community, posting a reply, opening a notification and reviewing a report.

[中文开发报告及浏览器截图](docs/forum-beta-report.zh-CN.md) · [Security review](docs/beta-review.md) · [Engineering checkpoints](PLANS.md)

## Project map

| Path | Responsibility |
| --- | --- |
| backend/src/main/java/io/github/kathejin/community/ | Identity, community, membership, authorization, discussions, moderation, notifications and audit |
| backend/src/main/resources/db/migration/ | Append-only PostgreSQL migrations and visibility constraints |
| frontend/src/ | Localized forum, role and membership management, profiles and inbox |
| frontend/e2e/ | Browser workflows against the real API and database |
| compose.yaml / compose.beta.yaml | Independent development database and full HTTPS container stack |
| ops/ | Database bootstrap, binary backup, isolated restore and PostgreSQL measurements |
| .github/workflows/ci.yml | Java and database tests, web checks, browser acceptance and container verification |

The [MVP design](docs/mvp-design.md) includes the permission matrix and relational model. Beta decisions cover [localization and session boundaries](docs/adr/0007-beta-localization-and-security.md), [membership and privacy](docs/adr/0008-membership-and-privacy.md) and [query and deployment trade-offs](docs/adr/0009-query-and-runtime-boundaries.md). Historical reports document the [functional MVP](docs/forum-mvp-report.zh-CN.md) and [foundation](docs/phase-0-1-report.zh-CN.md).
