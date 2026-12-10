# Small-host deployment experiment

The branch experiment/low-cost-demo packages the published v0.1.0 application for a read-only demo. See the [deployment guide](docs/low-cost-demo.md) and [budget verification record](docs/low-cost-results.zh-CN.md) for the verified 1 GiB and 2 GiB results. [Ubuntu operations](docs/ubuntu-demo.md) and [security review](docs/low-cost-review.md) track the remaining public-launch checks.

# Distribution note

The numbered PRs and run IDs below belong to the private development archive. The commit IDs in the current edition refer to the equivalent publication history. See the [verification record](docs/portfolio/verification.md).

# Portfolio release candidate

Base 9622aed. Acceptance covers the real feed, composer, scoped endpoints, isolated demo, deployment rehearsal and hiring materials. The frozen retrieval experiment remains available on workflow dispatch. Draft PR 5 carries the isolated release. Real TLS startup, duplicate seeding, all-table restore, model-off operation, the internal Prometheus scrape and the Grafana dashboard passed on run 48265143320. The browser regression exposed a tag validator and a test client parsing an empty response; both changes are tracked in the release history. Run 48266112760 passed 29 Java tests, 19 frontend tests, 10 model-off browser scenarios and the operations rehearsals. The final release workflow also exercises the real-model browser smoke separately from the frozen benchmarks. See the [RC evidence and remaining gates](docs/portfolio/release.zh-CN.md).

# Multilingual search experiment

Base `57edc02`, branch `experiment/semantic-search`, draft PR 4 targeting `experiment/forum-beta`. The pinned CPU contract, scoped exact ranking, leased worker, trilingual discovery UI, synthetic relevance evaluation and storage benchmarks are implemented. Run [48118066803](docs/portfolio/verification.md#original-ci) passed all five jobs with the 1,000-post real inference workload, three synthetic DB scales, migration/restore checks and both browser configurations. The final PR checks also exercise the fully containerized TLS encoder, startup artifact verification and signed-in foreign-community denial.

See the [Chinese report](docs/semantic-search-report.zh-CN.md), raw rankings and [runbook](docs/search-runbook.md). Future review priorities are independent human relevance judgements, abstention on unrelated topics and representative long-text/concurrent workloads.

# Product beta checkpoint

Base `ca0631a`, branch `experiment/forum-beta`, draft PR 3. Run 48108237175 passed all four jobs and all 47 tests. It produced 11 real screenshots, a verified HTTPS backup/restore and PostgreSQL plans. The visual review removed the empty pagination bar. See the [beta report](docs/forum-beta-report.zh-CN.md) for results and follow-ups. Run the same CI workflow for subsequent changes.

# Foundation milestones

The baseline is main at 184af92. Delivery branch: chore/project-foundation. Check the phase report for observed results.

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

## Functional MVP experiment

Base cab7559. Delivery branch experiment/forum-mvp targets chore/project-foundation. ADR 0006 records the reversible decisions authorized for this experiment.

| Checkpoint | Acceptance |
| --- | --- |
| Identity | Real registration, duplicate rejection, login, session invalidation and CSRF |
| Communities | Atomic owner creation, private admission, tenant-bound membership and delegation |
| Forum | Visible boards, threads, replies, filters and moderation tested via browser |
| Governance | Scoped full-text search, reports, decisions, bans, audit and independent appeals |
| Review | PostgreSQL integrity, concurrency, denial, browser tests, final CI and Chinese handoff |

Recovery: inspect the branch commits, PR checks and the latest progress entry before continuing.

Identity, community ownership, scoped board grants and discussions are implemented. CI detected a postgres-profile bean name collision; the regression uses distinct bean names. The migration suite separately verifies the historical V1 checkpoint and the complete functional schema. Next checkpoint: actual browser flows and direct API denials.

The two-user browser path and scoped API denials passed in CI run 48089394823. Governance now records target snapshots, immutable initial decisions, linked appeal reasons and independent second review. Recheck all transitions on the final branch.

Review: the database now protects an active owner membership, no-op role updates preserve grants, password hashes are versioned and the anonymous HTTP allowlist covers only public resource reads. Audit writes require an active transaction. Verify role-management screens, private case filtering and the demo generator in final CI.

## Functional acceptance

All seven functional stages verified on 57afe4d in Actions run 48094353535. The backend completed 11 Surefire and 6 PostgreSQL integration tests, the frontend completed 15 client tests and a production build, and the real-stack job completed demo generation and 6 Playwright cases. The latest Chinese report is docs/forum-mvp-report.zh-CN.md. Human review items include private admission, administrator visibility, small-community appeals and production hardening. No additional implementation stage is open in this experiment.

## Public read-only deployment

The operator recorded the 2026-12-10 Lightsail acceptance in [the deployment record](docs/lightsail-acceptance.zh-CN.md). Off-host backups and ongoing monitoring remain open. Recheck the exact candidate artifact and config digests before any separate server update. [Import, web-only rollout and rollback](docs/ubuntu-demo.md)

## Controlled public forum

Base 63b52b3. Work only on feature/controlled-public-forum. Reuse the existing session, tenant ACL, moderation, membership and discussion endpoints.

1. Add a separately selected controlled deployment profile, transactional hard quotas, migration preflight and independent registration/write switches.
2. Bound authentication and mutation attempts, operator access and secondary records. Surface stable errors and operating mode in all three languages.
3. Exercise boundary populations, concurrent commits, TLS, browsers, backup/restore and both no-swap budgets against the exact scanned image set. Compare evidence to the restricted write policy before any operator decision.
4. Record isolated evidence and residual risks. Leave production and main unchanged.

The continuation preserves the seven original feature commits and the six recovered evidence files in 1b917ea. Candidate a40c556 adds registration retry, consistent admission keys, browser enrollment, member publication in all three seeded communities and hot certificate rotation during rollback rehearsal. The [Chinese acceptance report](docs/controlled-report.zh-CN.md) identifies the exact binaries, CI runs, resource measurements and outstanding operator decisions.

The release-hardening continuation separates schema migration from the running web identity, rebuilds gosu and exercises steward login, encrypted recovery and persistent emergency closure. The [release decision](docs/controlled-hardening.zh-CN.md) and [operator procedure](docs/controlled-operations.md) govern the next acceptance window.
