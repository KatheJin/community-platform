# Verification record

## Development history

This distribution retains the original development sequence. Each historical commit has the same file tree, message, parent order, author and committer display names and dates as its private counterpart. The commit email uses the owner's GitHub no-reply address. A separate documentation commit prepares the current edition for publication. The PR numbers and CI runs refer to the private development archive.

| Stage | Commit in this history | Private archive PR number |
| --- | --- | --- |
| Foundation | `cab7559a9ba7` | 1 |
| Functional MVP | `ca0631a40faf` | 2 |
| Product Beta | `57edc023ca00` | 3 |
| Semantic Search | `9622aed4a457` | 4 |
| Portfolio RC | `eaa4aa198b6c` | 5 |

Use `git show --stat <commit>` or `git log --reverse --oneline` to inspect these stages. Original historical snapshots retain their contemporary documents.

## Original CI

Private RC run 48267331893 passed all six jobs on the source tree of the RC stage above. It covered 29 Java tests, 19 frontend tests, ten model-off and two model-on browser scenarios, and restoration of 18 tables. The owner subsequently completed manual acceptance of the RC homepage. The distribution repository reports its own runs on the [main workflow](https://github.com/KatheJin/community-platform/actions/workflows/ci.yml?query=branch%3Amain).

- [Release report](release.zh-CN.md) and [browser evidence](visual-review.md)
- [Retrieval study](../semantic-search-report.zh-CN.md) and [raw results](../evidence/search-experiment.json.gz)
- [CI workflow](../../.github/workflows/ci.yml) and [local acceptance commands](operations.md)
