# ADR 0012 · Controlled public forum

Status: proposed for operator review. Scope: a single private API process behind the existing TLS edge, PostgreSQL 16, and optional controlled Flyway migration V15.

## Storage and tenancy

The existing JDBC services own community transactions, membership, board access, moderation and search visibility. Anonymous reads use their existing permission predicates. Core business rows have no expiry. V15 locks each table during migration, counts existing rows and fails atomically if any limit is already exceeded. Resolve data conflicts with the owner before rerunning. No automated deletion or truncation is permitted.

Statement-level transition tables reserve global, tenant and owner slots using atomic updates to keyed rows. Failed constraints, rejected transfers and aborted transactions roll back every reservation. Soft deletion and hiding retain the occupied slot. Owner transfer locks the two owner keys in sorted order. Conflicting writes to a global resource serialize on one counter row; the mixed-workload measurements are important for this design. The controlled profile prevents moving boards, roles and posts between tenants.

| Resource | Database ceiling |
| --- | ---: |
| Accounts / communities / boards / posts / replies | 10,000 / 100 / 1,000 / 10,000 / 50,000 |
| Communities per owner / boards per community / posts per community | 2 / 10 / 1,000 |
| Post and reply body | 2,000 Unicode code points |
| Custom roles per community | 32 |
| Memberships / role assignments / bookmarks | 100,000 each |
| Membership intents / moderation cases | 50,000 each |
| Notifications / community audit events | 200,000 each |

Auxiliary ceilings also count closed cases, expired invitations and read notices. A transaction that would exceed a ceiling fails in full. Operators should intervene before the audit or notice budget blocks a management transaction. Global suspension uses a separate host-only command. Search indexing is disabled; V15 disables enrolled models without dropping historical index data. Uploaded files have no storage endpoint.

## Write admission

The controlled profile uses separate registration and mutation switches. The existing read-only switch takes priority. Existing sessions can still log out with CSRF. Read-only searches keep their existing authorization. Business writes require a valid session and consume the authenticated handle's budget. The proxy explicitly replaces the source address header. Trust it only on the private Docker network with no published API port.

All limits are sliding windows. Registration is limited to three attempts per source in ten minutes and 100/hour overall. A fresh, single-use session ticket, minimum two-second dwell, ten-minute expiry and an empty honeypot add friction to automated submission. A program can imitate an interactive client. Shared-NAT registration attempts consume the same source budget.

| Action | Per handle | Whole site |
| --- | --- | --- |
| Create community | 2/hour | 5/minute |
| Create board | 3/5 minutes | 10/minute |
| Publish post | 3/5 minutes | 30/5 minutes |
| Reply | 5/minute | 30/minute |
| All business mutations, including failed requests, edits and deletes | 180/hour | 1,200/hour |

Login reserves capacity before password hashing. Five failed attempts against a handle trigger a five-minute cooldown; a successful attempt releases its own handle reservation. Login additionally permits 60 attempts per source and 120 overall per five minutes. Application and edge throttles return 429 and Retry-After. The process keeps at most 8,192 short-lived keys and fails closed at saturation. Restart clears rate history; database quotas survive. Horizontal scaling requires shared admission control first.

## Accounts and operator authority

Collect handles and password hashes. The existing PBKDF2 encoder, CSRF, Secure/HttpOnly session cookie, credential generation, Markdown renderer and tenant-qualified SQL remain in use. The forum has no public platform-operator role or bootstrap password. Community roles cannot invoke host-side operator commands. The three seeded communities require two or more operator-verified stewards. Their ownership may subsequently move only to an offline-approved steward. The operator should review administrators and custom grants before enabling writes.

A signed-in user can change a password by proving possession of the old one. There is no email recovery or self-service account erasure. Requests for loss of access or removal require manual operator review and independent proof of ownership. Without proof, do not reset credentials or transfer ownership. Suspend a verified account on request and invalidate its sessions; plan any erasure against membership, authorship, ownership, audit and backup requirements. Suspension does not erase data. Accounts, content and evidence persist across restarts. There is no automatic expiry of user data.

## Release gate

The old read-only vulnerability decision does not authorize writes. Require the exact candidate's scans, migration and rollback rehearsal, both no-swap VM budgets, bounded mixed writes, operator-controlled stewardship, recoverable off-host backup and separate host acceptance. Public writes remain closed pending an explicit decision.
