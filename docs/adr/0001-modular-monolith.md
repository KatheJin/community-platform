# 0001 — Modular monolith

Status: accepted for the foundation.

Keep one backend deployable with feature-oriented ownership and one React client in the same repository. Local transactions simplify community creation and moderation consistency. Separate services would require network contracts and distributed failure handling before there is a scaling or ownership need. A single set of technical layers would make cross-feature table access difficult to review.

Keep module-specific repositories private and use small application contracts. Review direction of dependencies as modules arrive. Revisit extraction only when measured operational or team constraints justify it.
