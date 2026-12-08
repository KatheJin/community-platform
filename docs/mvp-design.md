# Functional MVP design

The experiment implements ADR 0006. All policy choices below are provisional and local to this branch. The owner authorized temporary decisions on authentication, storage and authorization. ADRs 0002–0005 retain the alternatives for review.

## Runtime interfaces

| Module | Public entry / service | Contract |
| --- | --- | --- |
| identity | /api/auth/register, /csrf, /login, /logout, /me (under /api/auth) | Lowercase platform handle, PBKDF2, form login and session lifecycle. The register command does not log a user in. |
| community | /api/communities, /{id}, /{id}/boards | Discover visible communities, create one with its first membership, list or create boards. |
| membership | /{id}/join, /leave, /members and /members/{handle} under the community | Admit an existing account, leave, remove, ban, restore or change base role. MembershipWriter participates in the caller's transaction. |
| authorization | Scope, board_access, /{id}/roles, /{id}/duties, board moderator assignments | Evaluate the effective role in this community and board capabilities for this principal. Owner-only commands configure, retire and assign custom roles. |
| forum | /{id}/posts, /boards/{board}/posts, /posts/{post}/replies and /flags under the community | Scoped search, post detail, versioned mutations and same-thread replies. ThreadLookup joins the same board visibility relation as list/search. CaseContent is the interface for capturing evidence and changing visibility. |
| moderation | /{id}/reports and /{id}/reports/{case}/{decision,appeal,review} | A board-scoped case tracks evidence, one initial decision and one appeal outcome. Visibility changes, decision and audit record commit together. |
| audit | AuditLog.record and /{id}/audit | Transaction-mandatory event append; owner/admin can read the 100 newest local events. |
| React client | /, /discover, /login, /register, /profile, /c/{id}, /boards/{board}, /posts/{post}, /manage and /cases under /c/{id} | Same-origin requests and CSRF retrieval. Each action shows pending/error feedback. Rendering uses React text nodes. |

Explicit JDBC queries reuse the existing database infrastructure. The MVP needs scoped joins, conditional updates, PostgreSQL full-text operators and relational integrity. JPA entity graphs would add another representation to maintain at this stage.

## Effective permissions

| Action | Guest | Member | Moderator | Administrator | Owner |
| --- | --- | --- | --- | --- | --- |
| Read public community/public board | Yes | Yes | Yes | Yes | Yes |
| Discover private community | No | Own memberships | Own memberships | Own memberships | Own community |
| Read private board | No | Board READ or higher | Board grant or duty | Yes | Yes |
| Post/reply on unlocked visible board | No | Public board or board WRITE | Same, plus duty | Yes | Yes |
| Edit/delete post | No | Own, writable and unlocked | Same | Same | Same |
| Pin/lock or decide a report | No | MODERATE grant | MODERATE grant or assigned board | Local boards | Local boards |
| Create boards / admit existing accounts | No | No | No | Yes | Yes |
| Remove/ban/restore others | No | No | No | Ordinary or banned members | Any non-owner |
| Assign staff, custom roles or moderator duties | No | No | No | No | Yes |
| Submit a report / appeal | No | Report another author / appeal own hidden content | Same | Same | Same |
| Review appeal | No | With board MODERATE | Within delegated scope | Local boards | Local boards |
| Read recent audit | No | No | No | Yes | Yes |

The columns refer to the role in the **requested** community. A signed-in outsider has guest rights there; authenticated users can join a public community. Private admission is a direct manager action on an existing exact handle. Removal allows a subsequent public rejoin. A ban persists until management changes/removes it. For a signed-in banned account the community is invisible. Anonymous visitors can still read genuinely public material.

1. Establish community visibility and ban status. Check a scoped parent relationship before exposing a resource.
2. Owner/administrator have local board capabilities. Explicit moderator duty grants READ, WRITE and MODERATE on exactly one board to a current Moderator.
3. Combine custom grants by taking the highest applicable permission. MODERATE implies WRITE, which implies READ. A community-wide grant applies to public boards in that community. Private boards require a board-specific grant or duty. A READ grant cannot reduce an existing public-board member's ordinary write access.
4. Only the owner delegates. Generic role commands cannot create a second owner or change the owner's membership. A base-role change clears delegated grants and duties. Saving the existing base role preserves them.
5. Authorship, locking, soft deletion and case-review eligibility still apply. A reporter or affected author cannot decide their own case. The appeal reviewer must also differ from the original decision maker. A small community may need another authorized reviewer before deciding an appeal.

## Relational model

```mermaid
erDiagram
    ACCOUNT ||--o{ COMMUNITY : owns
    ACCOUNT ||--o{ MEMBERSHIP : joins
    COMMUNITY ||--|{ MEMBERSHIP : requires
    COMMUNITY ||--o{ BOARD : contains
    COMMUNITY ||--o{ AUDIT_EVENT : records
```

```mermaid
erDiagram
    COMMUNITY ||--o{ COMMUNITY_ROLE : defines
    BOARD o|--o{ COMMUNITY_ROLE : scopes
    COMMUNITY_ROLE ||--o{ ROLE_ASSIGNMENT : grants
    MEMBERSHIP ||--o{ ROLE_ASSIGNMENT : receives
    MEMBERSHIP ||--o{ MODERATOR_DUTY : holds
    BOARD ||--o{ MODERATOR_DUTY : delegates
```

```mermaid
erDiagram
    BOARD ||--o{ POST : contains
    POST ||--o{ REPLY : receives
    REPLY o|--o{ REPLY : parents
    POST ||--o{ MODERATION_CASE : concerns
    REPLY o|--o{ MODERATION_CASE : targets
```

Posts, replies, cases and audit events also reference account handles. Each tenant table carries community_id. Composite foreign keys tie a reply to its post, a case to its actual post/board and an assignment to a local role and local membership.

| Flyway migration | Effect |
| --- | --- |
| V1 | Original foundation checkpoint, still tested at historical target 1 |
| V2 | Accounts and hash storage |
| V3 | Community, membership, board, custom role, assignment, audit and grant-based board projection |
| V4 | Versioned posts, replies, composite parent references and indexed generated tsvector |
| V5 | Board-specific moderator duties with role-enforcing composite FK and combined visibility function |
| V6 | Moderation cases, evidence, duplicate-open-report index and independent-review constraints |
| V7 | Deferred FK requires the owner to retain an active base membership, including under direct SQL changes |

## Consistency and visibility

Tenant commands lock the community row before reading actor permissions. At PostgreSQL READ COMMITTED the following statements observe changes committed by a previous lock holder. All audited mutations append their event inside the transaction. Post edits, deletes and flags require a matching version, returning 409 on conflict. Multi-query board/content views use repeatable-read snapshots where they combine authorization and data. The database forbids committing an owner without its matching membership.

Search uses PostgreSQL's simple dictionary, a GIN index and parameter-bound websearch_to_tsquery over post titles and bodies. Visibility joins and hidden/deleted predicates run before sorting and 20-row pagination. Pinned posts precede other posts; the selected ID order is stable within each group. A hidden post is absent from search, list and detail. Hidden replies retain their structural ID for surviving child references. A case retains a 1,000-character excerpt for eligible parties with current board access.

## Review before broader use

Decide whether private admission needs user acceptance, whether administrators should see all restricted boards, and how very small communities obtain a second reviewer. Decide audit/evidence and soft-deletion retention, ownership transfer and recovery. The current session store is process-local. Secure cookies and HTTPS, login throttling, recovery, account verification, quotas and operational backups belong to a separate deployment decision. PostgreSQL's simple tokenizer does not provide Japanese morphological analysis. Case lists, comments, member lists and discovery currently suit small communities; only discussion search/list has pagination.
