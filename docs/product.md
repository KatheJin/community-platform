# Product requirements

The experiment implements these journeys using the [provisional product decisions](adr/0006-functional-mvp.md) and [effective permissions](mvp-design.md). The open questions below remain product-owner review items.

## Confirmed scope

A platform user has one identity across communities. Community membership is a relationship with exactly one community. Alice can own a camera club while participating as a regular member in a travel club. Her camera-club responsibilities grant no rights over travel-club members, boards, content or reports.

Users can create multiple communities. Communities support public and private visibility. A community owner governs the community and delegates day-to-day work to administrators. Custom roles express local responsibilities. Board-level permissions determine who can see a board and perform actions there. Posts belong to boards; comments belong to posts. A moderator can review reported content, record an outcome and respond to an appeal. Significant governance actions need an attributable history.

## Proposed MVP for owner review

| User journey | Proposed behavior and acceptance example |
| --- | --- |
| Discover and join | A visitor can find a public community. Joining a private community requires an approved membership or invitation. Private boards and counts must have visibility checks wherever presented. |
| Create and govern | Creating a community establishes the initial owner atomically. A failed attempt leaves no ownerless community. An administrator can perform delegated membership management within that community. |
| Delegate | An owner defines a community-scoped role and assigns it to a member. Changing a board permission affects that board. The same assignment cannot reference another community's role. |
| Discuss | A permitted member creates a post and comments. Reading a comment checks the containing board even when using a direct link. Recheck write access after membership changes. |
| Report and review | A member reports a post or comment. Reviewers see the target and reason in a scoped queue, record the decision, and can hide content. Repeated submission must have defined behavior. |
| Appeal | The affected author submits an appeal against a specific decision. The outcome links to the original decision so reversals remain explainable. |

The first delivery is the foundation plus a health page. Proposed product MVP slices are identity and membership, boards and scoped roles, discussion, then a minimal report/decision/appeal loop. Search, attachments, rich notifications, reputation, federation, advanced analytics, automated moderation and public integrations are outside these slices.

## Decisions required before business implementation

| Area | Owner question | Consequence |
| --- | --- | --- |
| Identity | Local credentials or external identity provider? Browser-only sessions or additional clients? | Credential storage, recovery, revocation and CSRF requirements. |
| Visibility | Can guests read public content? Can outsiders discover private communities, titles or member counts? | Rules for lists, search, direct links and missing-resource responses. |
| Membership and ownership | Invite or request flows? One owner or multiple? Which actions are owner-only? How is the last owner protected? | Lifecycle states, cardinalities and transactional transfer rules. |
| Permissions | Which actions are assignable? Can roles combine? Do explicit denials, board restrictions or owner privileges take precedence? | Authoritative permission matrix and denial tests. |
| Content lifecycle | Who may edit, delete, restore or lock a discussion? Are comments nested? | Visibility, history, retention and schema choices. |
| Governance | Who may report or appeal? Can the original reviewer decide an appeal? How long are evidence and records kept? | Separation of duties, privacy and review transitions. |

Acceptance of a proposed journey does not implicitly settle the questions above. Record the owner's answer and affected acceptance examples in the relevant ADR.
