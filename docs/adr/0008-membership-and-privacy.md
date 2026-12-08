# ADR 0008 · Membership consent and private activity

Beta adds seven-day recipient-bound invitations and private membership requests. Exact-handle admission remains available to staff for MVP compatibility. The invitation inbox discloses the community name only to its intended recipient while pending. A private community can share its numeric ID out of band. Submitting that ID always produces the same response for an absent community, an existing member and a pending request. Approval grants ordinary membership. Membership changes invalidate outstanding offers to or from that user. No transferable bearer tokens are issued.

Only the current owner may transfer to an active member. Both parties end with an ordinary base membership, delegated grants are cleared, and the new owner derives authority from the community row. The previous owner can then leave. A tenant lock, deferred owner FK and transactional audit keep this atomic.

Notifications carry structured event identifiers. Delivery and reading must respect current membership, board access and content visibility. An unsuccessful applicant may receive a generic personal outcome without a private name or link. Profile memberships and activity are private to the account. Public bio requires explicit opt-in; avatars are generated locally from the handle. Likes, follows and public activity histories are deferred.

The V10 review amendment binds new reports to a hash of the full reported text. A changed post must be reported again before it may be hidden on that evidence. A V6-era report with no verifiable hash remains dismissible. Owner transfer and base-role, custom-role assignment and moderator-duty changes generate generic private notifications; these reveal no board name.
