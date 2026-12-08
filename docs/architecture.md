# Architecture

The design below records the foundation proposal. The [implemented MVP architecture](mvp-design.md) describes the running modules, relational model and verification boundaries.

One Spring Boot process and one independently built browser client. The HTTP adapter maps requests to application commands and safe response types. Each use case owns its transaction. Future persistence adapters and tables belong to the module that owns the invariant. The current executable surface is operational health and a foundation status contract.

## Proposed module contracts

| Owner | Owns | Interface offered | Dependencies in a use case |
| --- | --- | --- | --- |
| Identity | Platform account and authenticated subject | Resolve principal to stable user ID | Authentication adapter, selected later |
| Community | Community identity, visibility and lifecycle | Load community facts; create community | Creation orchestrator coordinates initial membership |
| Membership | Local membership, status and assignments | Membership facts by community and user; change assignments | Community and Identity identifiers; role references scoped by community |
| Authorization | Role definitions, board rules and policy evaluation | Evaluate(subject, community, action, resource facts) | Read membership and community facts; resource owner supplies verified parentage |
| Forum | Boards, posts, comments and discussion lifecycle | Look up scoped target facts; execute permitted content command | Authorization for reads and writes; scoped persistence |
| Moderation | Reports, review decisions and appeals | Submit report, resolve case, review appeal | Forum target contract and Authorization; never directly update Forum tables |
| Audit | Attributable governance records | Append event in the use-case transaction | Stable IDs and event metadata; no downstream callbacks |

A community-creation application service coordinates Community and Membership in one transaction. Policy evaluation consumes facts through read-only contracts. Forum supplies the real board/community relationship and does not ask Authorization to look up a Forum object through a callback. Moderation requests any content visibility change through a Forum command, recording the decision and audit event atomically. Module references describe intended calls; no speculative Java interfaces or entity skeletons are required yet.

## Conceptual model

A User has zero or more Memberships. Each Membership links one User to one Community. Assignments link a Membership to roles defined within that Community. A Community contains Boards, a Board contains Posts and a Post contains Comments. Community and board policies describe actions over these resources. A Report names a scoped content target; a Decision references a report; an Appeal references a decision. Audit entries link actor, action, scope, target and outcome. Cardinality of owners, comment nesting and role precedence await approval.

## Transaction and access examples

* On a post detail request, derive board and community from a scoped resource lookup. Evaluate read access before returning its title, count or body. Apply the same visibility predicate before pagination for list endpoints.
* On an assignment, establish authority and verify the member and role belong to the same community. Enforce integrity in PostgreSQL as well as at the command boundary. Serialize conflicting governance writes when an invariant depends on multiple rows.
* On a review reversal, update the moderation state, apply the Forum transition and append an audit entry within one transaction. A rollback must undo all three effects. Define retry and duplicate-submission semantics before shipping the command.

See the ADRs for alternatives and pending decisions. First integration tests for product slices should use two communities, one user with different roles, a direct object lookup, a list query and a concurrent governance update.
