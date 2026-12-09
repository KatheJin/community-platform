# Publication and dependency review

## Owner checklist

- Review the proposed public tree, screenshots, CI logs, fixtures and commit metadata. `python ops/portfolio/history_check.py` walks reachable objects on locally available refs. It checks common key and token signatures, selected sensitive file types, large blobs and user-specific Windows paths. Its counts exclude unreachable objects, GitHub settings, release attachments, comments and expired artifacts. Inspect these separately before changing repository visibility.
- Review historic commit author/committer names and email addresses. At least one address in the local history uses an address other than GitHub's no-reply addresses. The scan reports only a count. Decide whether that address may be public. No history rewrite was performed.
- Verify no real accounts, private posts, model weights, data dumps, CI secrets, TLS keys or workstation paths appear in the planned presentation. Read-only sample author handles are synthetic. Known snapshot dates and locale differences come from the CI fixtures.
- Check required status checks, protect the default branch and confirm the public README points to a revision accessible to the target reader. Use the actual screenshots until a public demo exists. Confirm an owner-controlled contact/abuse process before allowing real registrations.
- Choose a project license only after deciding which permissions to grant. If a permissive license is desired, compare MIT and Apache-2.0, and review third-party notice requirements before distributing a binary or container. No project license or new legal grant was selected in this release. [Choose a License](https://choosealicense.com/)
- Re-run dependency and container image reviews against the exact release digests immediately before deployment. The advisory snapshot can change. Record the operating system packages and license notices for any images actually redistributed.

## Third-party components

| Scope | Evidence / action |
| --- | --- |
| Java, JDBC, Spring, Flyway and Micrometer | CI resolves Maven runtime coordinates and checks the public OSV database. The backend job exports `dependency-license-declarations` from package POMs including parent licenses. Review the declarations in the exact build. |
| React, Ant Design, TypeScript and Vite | The npm lockfile records package versions and declared licenses. CI runs npm's advisory check on the full install including development dependencies. The license artifact includes entries from the lockfile. |
| Optional multilingual E5 model | MIT is recorded in both the pinned upstream card and the local lock. The exact revision and artifact hashes are verified before serving. No weights are stored in Git. [Pinned upstream](https://huggingface.co/intfloat/multilingual-e5-small/tree/fd1525a9fd15316a2d503bf26ab031a61d056e98) |
| Optional Python runtime | Requirements and transitive version constraints are committed. OSV queries include the pinned packages. Inspect wheel notices, particularly for native and bundled libraries, before redistributing the encoder image. |
| PostgreSQL and pgvector | Inspect the PostgreSQL and extension notices alongside the exact image OS package inventory. [PostgreSQL](https://www.postgresql.org/about/licence/) · [pgvector](https://github.com/pgvector/pgvector/blob/master/LICENSE) |
| Optional metrics services | Prometheus and Grafana are separate optional containers. Review Grafana's AGPL licensing when distributing or changing it; installing this project does not choose an umbrella license for these components. [Grafana](https://grafana.com/licensing/) · [Prometheus](https://github.com/prometheus/prometheus/blob/main/LICENSE) |

License metadata is an inventory aid. A package declaration alone does not document every bundled component or satisfy distribution obligations.

## Stacked PRs

Review the cumulative design starting with #1 Foundation, then #2 Functional MVP, #3 Product Beta, #4 Semantic Search and #5 Portfolio RC. Each currently targets its predecessor. Before each merge, explicitly retarget the next PR to the accepted base and verify its merge base and diff. Prefer retaining ancestry if repository policy allows it. If a squash or rebase breaks ancestry, create a separate review branch and replay only that layer's commits; compare the resulting tree against the intended stack, resolve migrations in order, and rerun all checks. Never renumber an already applied migration. Treat a public release, visibility change and deployment as separate owner decisions.
