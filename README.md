# CommunityPlatform product beta

This branch is the stacked beta based on Functional MVP commit `0e741fe`. See [the beta runbook](docs/beta-runbook.md) for the isolated development and HTTPS stacks, and [the beta review](docs/beta-review.md) for authorization and verification boundaries. Historical milestone instructions follow below.

# CommunityPlatform

A working multi-community forum built as a Java 25 / Spring Boot 4.2.0 modular monolith with a React, TypeScript and Ant Design client. Accounts can participate in multiple communities with different roles. PostgreSQL enforces scoped relationships; the API checks the current community and board permissions on each operation.

## Try the forum

Start the experiment-specific PostgreSQL database, the backend with the postgres profile, and the frontend with Vite. Open the workspace at http://127.0.0.1:15173. Use two browser profiles to try posting as a member and moderating as an administrator. A separate demo generator creates real accounts and a discussion with a reply.

[Windows and POSIX startup, demo data and test commands](docs/mvp-development.md)

[Chinese MVP engineering report](docs/forum-mvp-report.zh-CN.md)

## Project map

| Path | Purpose |
| --- | --- |
| backend/ | Identity, community, membership, authorization, discussions, moderation and audit |
| frontend/ | Account and community pages, discussion composer, role management, case review and browser tests |
| compose.yaml | Loopback PostgreSQL development service with a project-specific volume |
| .github/workflows/ci.yml | Java/PostgreSQL verification, frontend checks and live browser tests |
| [Product requirements](docs/product.md) | User journeys, original MVP scope and product questions |
| [MVP design](docs/mvp-design.md) | Implemented module interfaces, permission matrix, ER diagrams and migrations |
| [MVP decision record](docs/adr/0006-functional-mvp.md) | Provisional product and security decisions |
| [Engineering milestones](PLANS.md) | Acceptance criteria and progress |
| [Foundation design](docs/architecture.md) | Original module design and rationale |

The functional experiment branches from aa60834. The [foundation report](docs/phase-0-1-report.zh-CN.md) records the preceding phase.
