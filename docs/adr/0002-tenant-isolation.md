# 0002 — Tenant data boundary

Status: proposed alternatives; owner decision required before tenant migrations.

| Option | Benefit | Cost or failure mode |
| --- | --- | --- |
| Shared tables with community keys | Simple migrations, pooling and cross-community membership views | A missing query predicate can disclose another community's rows; scoped keys and negative tests are essential. |
| Shared tables with PostgreSQL row-level security | Database-level filtering adds a second enforcement point | Pooled connections require transaction-local context; table ownership, bypass roles and background jobs need explicit tests. |
| Schema per community | Namespace separation | Migrations fan out and search paths must be managed; shared identity and analytics become more complex. |
| Database per community | Stronger operational separation and independent restore | Provisioning, connection pools, cross-community identity and upgrades cost more. |

Decide expected community count, restore granularity, operator access and acceptable developer complexity. Test concurrent requests to two communities reusing pooled connections before accepting a design. The development Compose database is an environment boundary only.
