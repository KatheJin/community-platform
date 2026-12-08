# 0004 — Authentication and browser credentials

Status: pending owner decision.

Choose identity source independently of browser credential transport. Local accounts require password hashing, recovery, abuse controls and verified ownership. OIDC reduces local credential handling but introduces provider availability and account linking. A server-side session makes browser revocation straightforward and requires CSRF protection and secure cookie settings. Bearer tokens suit additional clients but require token lifecycle, audience checks and a storage decision.

Decide supported clients, external-provider availability, logout/revocation behavior and recovery requirements. Review with the first identity user journey. Foundation endpoints contain no account data and create no credentials.
