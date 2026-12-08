# 0005 — Database integrity

Status: accepted for infrastructure; business constraints proposed pending the domain decisions.

Use versioned Flyway SQL and disposable PostgreSQL migration tests. Keep applied versions immutable. The foundation migration records a checkpoint without creating business tables. Hibernate schema generation would obscure production changes. Hand-applied migrations would leave divergent environments.

For shared tables consider composite foreign keys for scoped parent-child references and unique (community, user) membership. A global surrogate ID alone simplifies joins but cannot enforce matching community keys across a relationship. Compare UUID and generated numeric identifiers after visibility and data volume requirements are known.

Unique constraints handle racing duplicate memberships. An at-least-one-owner rule may require locking the community row in a transfer transaction; a simple CHECK constraint cannot count other memberships. Decide delete/retain semantics for moderation history before choosing cascades. Validate alternatives with real PostgreSQL concurrency and migration tests before adding business DDL.
