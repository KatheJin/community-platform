# HTTP API

[OpenAPI 3.0 document](openapi.json). The portfolio exposes a static contract. To exercise a write, fetch /api/auth/csrf, retain its session cookie, and send its token using the returned header name. Login takes form-encoded username and password. Controlled registration also requires an open gate, a same-session ticket aged 2 seconds to 10 minutes, and an empty website field. A resource quota returns 409; rate budgets return 429 and Retry-After. Refresh the token after login. A successful password change signs out prior sessions. A shareable request link can submit a pending request; an invitation is tied to an authenticated recipient.

| Group | Endpoint | Request → response | Authorization |
|---|---|---|---|
| System | `GET /api/health` | - → Health | Public. Resource reads apply current community and board visibility. |
| System | `GET /api/site` | - → Site | Public. Resource reads apply current community and board visibility. |
| Authentication | `GET /api/auth/csrf` | - → Token | Public. Resource reads apply current community and board visibility. |
| Authentication | `GET /api/auth/registration-ticket` | - → Ticket | Public. Resource reads apply current community and board visibility. |
| Authentication | `POST /api/auth/login` | Login → - | Public. Resource reads apply current community and board visibility. |
| Authentication | `POST /api/auth/logout` | - → - | Signed-in account; operations concern the current account. |
| Authentication | `POST /api/auth/register` | Registration → - | Public. Resource reads apply current community and board visibility. |
| Authentication | `GET /api/auth/me` | - → Handle | Signed-in account; operations concern the current account. |
| Authentication | `POST /api/auth/password` | PasswordChange → - | Signed-in account; operations concern the current account. |
| Communities | `GET /api/communities` | - → *Community | Public. Resource reads apply current community and board visibility. |
| Communities | `POST /api/communities` | Named → Id | Signed-in account; operations concern the current account. |
| Communities | `GET /api/communities/{id}` | - → Community | Public. Resource reads apply current community and board visibility. |
| Communities | `GET /api/communities/{id}/overview` | - → Overview | Owner or administrator within the community. |
| Boards | `GET /api/communities/{id}/boards` | - → *Board | Public. Resource reads apply current community and board visibility. |
| Boards | `POST /api/communities/{id}/boards` | Named → Id | Owner or administrator within the community. |
| Membership | `POST /api/communities/{id}/join` | - → - | Signed-in account; operations concern the current account. |
| Membership | `POST /api/communities/{id}/leave` | - → - | Current community member. Hidden resources remain unavailable. |
| Membership | `GET /api/communities/{id}/members` | - → *Member | Owner or administrator within the community. |
| Membership | `POST /api/communities/{id}/members` | Handle → - | Owner or administrator within the community. |
| Membership | `PUT /api/communities/{id}/members/{target}` | ChangeRole → - | Tenant manager. Administrators have restricted target roles and cannot delegate administrator status. |
| Membership | `DELETE /api/communities/{id}/members/{target}` | - → - | Tenant manager. Administrators have restricted target roles and cannot delegate administrator status. |
| Membership | `POST /api/communities/{id}/invitations` | Handle → - | Owner or administrator within the community. |
| Membership | `POST /api/membership/requests` | Destination → - | Signed-in account; operations concern the current account. |
| Membership | `GET /api/communities/{id}/intents` | - → *Intent | Owner or administrator within the community. |
| Membership | `GET /api/membership/invitations` | - → *Invitation | Signed-in account; operations concern the current account. |
| Membership | `POST /api/communities/{id}/intents/{intent}/{operation}` | - → - | Pending, unexpired intent. Only its recipient can accept an invite; a tenant manager approves/rejects requests or revokes invitations. |
| Membership | `POST /api/communities/{id}/owner` | Handle → - | Current community owner only. |
| Roles | `GET /api/communities/{id}/roles` | - → *Role | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `GET /api/communities/{id}/duties` | - → *Duty | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `POST /api/communities/{id}/roles` | Grant → - | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `PUT /api/communities/{id}/roles/{role}` | Grant → - | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `DELETE /api/communities/{id}/roles/{role}` | - → - | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `PUT /api/communities/{id}/roles/{role}/members/{target}` | - → - | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `DELETE /api/communities/{id}/roles/{role}/members/{target}` | - → - | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `PUT /api/communities/{id}/boards/{board}/moderators/{target}` | - → - | Owner only. Assignments and board scopes must belong to the same community. |
| Roles | `DELETE /api/communities/{id}/boards/{board}/moderators/{target}` | - → - | Owner only. Assignments and board scopes must belong to the same community. |
| Discussions | `GET /api/discussions` | - → *Entry | Public. Resource reads apply current community and board visibility. |
| Discussions | `GET /api/communities/{id}/posts` | - → *Post | Public. Resource reads apply current community and board visibility. |
| Discussions | `POST /api/communities/{id}/boards/{board}/posts` | Draft → Id | Current board write permission; locked discussions reject ordinary writes. |
| Discussions | `GET /api/communities/{id}/posts/{post}` | - → Detail | Public. Resource reads apply current community and board visibility. |
| Discussions | `PUT /api/communities/{id}/posts/{post}` | Edit → - | Author with current board write permission and matching content version. |
| Discussions | `DELETE /api/communities/{id}/posts/{post}` | - → - | Author with current board write permission and matching content version. |
| Discussions | `PUT /api/communities/{id}/posts/{post}/flags` | Flags → - | Current board moderation permission and matching version. |
| Discussions | `POST /api/communities/{id}/posts/{post}/replies` | ReplyDraft → Id | Current board write permission; locked discussions reject ordinary writes. |
| Discussions | `GET /api/bookmarks` | - → *Entry | Signed-in account; operations concern the current account. |
| Discussions | `PUT /api/communities/{id}/posts/{post}/bookmark` | - → - | Signed-in account; operations concern the current account. |
| Discussions | `DELETE /api/communities/{id}/posts/{post}/bookmark` | - → - | Signed-in account; operations concern the current account. |
| Moderation | `GET /api/communities/{id}/reports` | - → *Case | Visible case participant or assigned moderator. Decisions require a board moderator independent of author and reporter; appeal requires the affected author; review requires a different moderator. |
| Moderation | `POST /api/communities/{id}/reports` | Report → Id | Current community member. Hidden resources remain unavailable. |
| Moderation | `POST /api/communities/{id}/reports/{ticket}/decision` | Decision → - | Visible case participant or assigned moderator. Decisions require a board moderator independent of author and reporter; appeal requires the affected author; review requires a different moderator. |
| Moderation | `POST /api/communities/{id}/reports/{ticket}/appeal` | Reason → - | Visible case participant or assigned moderator. Decisions require a board moderator independent of author and reporter; appeal requires the affected author; review requires a different moderator. |
| Moderation | `POST /api/communities/{id}/reports/{ticket}/review` | Review → - | Visible case participant or assigned moderator. Decisions require a board moderator independent of author and reporter; appeal requires the affected author; review requires a different moderator. |
| Moderation | `GET /api/communities/{id}/audit` | - → *Audit | Owner or administrator within the community. |
| Notifications | `GET /api/notifications` | - → *Notice | Signed-in account; operations concern the current account. |
| Notifications | `GET /api/notifications/unread-count` | - → Count | Signed-in account; operations concern the current account. |
| Notifications | `POST /api/notifications/{id}/read` | - → - | Signed-in account; operations concern the current account. |
| Profiles | `PUT /api/profiles/me` | BioEdit → - | Signed-in account; operations concern the current account. |
| Profiles | `GET /api/profiles/{handle}` | - → Profile | Signed-in account; operations concern the current account. |
| Profiles | `GET /api/profiles/me/posts` | - → *ProfilePost | Signed-in account; operations concern the current account. |
| Search | `POST /api/communities/{id}/search` | Search → Results | Public. Resource reads apply current community and board visibility. |
| Search | `POST /api/communities/{id}/search/related/{post}` | - → Results | Public. Resource reads apply current community and board visibility. |
| Search | `POST /api/communities/{id}/search/duplicates` | Similar → Results | Current board write permission; locked discussions reject ordinary writes. |
