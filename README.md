# CommunityPlatform

A modular monolith for independently governed communities. One platform account can join several communities and hold different responsibilities in each. This long-term engineering project focuses on access boundaries, data integrity and maintainable delivery.

## Functional forum experiment

[Local startup and demo accounts](docs/mvp-development.md) | [Access rules and schema](docs/mvp-design.md)

The experiment adds same-origin session authentication, community-scoped membership, delegated board permissions, threaded discussions and moderation with appeals. Run the postgres profile for the functional app.

## Project map

| Path | Purpose |
| --- | --- |
| backend/ | Java 25, Spring Boot 4.2.0, Maven Wrapper |
| frontend/ | React, TypeScript, Vite and Ant Design |
| [docs/product.md](docs/product.md) | Requirements, MVP and open product questions |
| [docs/architecture.md](docs/architecture.md) and docs/adr/ | Module contracts and decision records |
| [docs/development.md](docs/development.md) | Local startup, shutdown and verification |
| [PLANS.md](PLANS.md) | Milestones, acceptance criteria and next steps |

The historical Phase 0/1 baseline establishes a development environment and a health dashboard. Product workflows depend on the decisions listed in the product requirements. See the [Chinese engineering report](docs/phase-0-1-report.zh-CN.md) for verification status.
