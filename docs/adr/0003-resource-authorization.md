# 0003 — Resource authorization

Status: proposed alternatives; owner decision required.

Global roles alone cannot describe a user who administers one community and reads another. Consider local RBAC with board overrides, or attribute-based rules over verified subject and resource facts. RBAC is easier to explain to owners; precedence and role combinations need a published matrix. Attribute-based evaluation can express richer conditions but makes list filtering and explanations harder. Per-resource ACLs offer finer control at the cost of more rows and invalidation work.

Decide default permissions, allow/deny precedence, owner exceptions, guest rights and direct-link behavior. Compare decisions for guest, member, moderator, administrator and owner across two communities and a restricted board. Enforce identical visibility for list, detail and future search. No business authorization code is included in the foundation.
