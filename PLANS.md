# Foundation milestones

The baseline is main at e940e2f. Delivery branch: chore/project-foundation. Check the phase report for observed results.

| Task | Acceptance criterion |
| --- | --- |
| 001 Documentation | A contributor can locate scope, constraints, tests and milestones from the root. |
| 002 Requirements | Product requirements separate confirmed behavior, proposals and owner questions; MVP and later work have boundaries. |
| 003 Architecture | Module ownership, call direction, domain invariants and decision alternatives are reviewable without implementing policy. |
| 004 Backend | Wrapper supports Windows and Linux; validation, error contract, health and logging have verifiable behavior on Java 25. |
| 005 Database | Project-only PostgreSQL starts with an explicit password; Flyway applies a repeatable setup without forum tables. |
| 006 Frontend | A routed shell renders using React, TypeScript, Vite and Ant Design; build and type checks are available. |
| 007 Connectivity | The health page reports a live API result through a same-origin development proxy and handles outages. |
| 008 Tests | Boundary, client and real PostgreSQL checks are executable; report distinguishes execution from blockers. |
| 009 CI | Linux verifies Maven, migrations, frontend installation, types, tests, production build and HTTP wiring. |
| 010 Review | Review findings are resolved or recorded with reproduction steps and verification evidence. |

## After the foundation

Obtain owner decisions on community visibility, authentication, tenant isolation and permission precedence. Then design the first vertical slice (create a community and establish its first owner) with concurrent writes, rollback and cross-community denial tests. Moderate content and add search only after membership and access boundaries are exercised.
