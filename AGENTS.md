# Engineering guidelines

For the portfolio release, follow ADR 0011, the release operations guide and the PR checks. Work only on the release branch. Use disposable CI projects for migrations, restart, restore and browser verification. Keep the manual acceptance stack and all other projects isolated. Keep the search model and ranking frozen.

For experiment/forum-beta, use ADRs 0006–0009, the beta runbook and the beta review. Verify all four CI jobs before handoff. Use the beta Compose projects and add a regression for any new access boundary.

For experiment/forum-mvp, the owner authorized provisional policy decisions and full vertical implementation. ADR 0006 governs this branch; record policy changes there and run the functional regressions in docs/mvp-development.md. Foundation-only scope below describes the original milestone.

Work from the requested base in a topic branch. Inspect the worktree first and preserve existing edits. Keep each independently verifiable change in a focused commit. Use the Maven Wrapper and the frontend package scripts. Keep documentation and code comments in English, and use Chinese for the phase report.

## Implementation

Use Java 25 and the existing Spring Boot parent. Keep a single deployable backend and organize future business code by module. Expose small application interfaces at module boundaries. Keep HTTP types and persistence entities private to their owning adapters. Prefer explicit constructor dependencies, input validation at the boundary, database constraints for persisted invariants and transactions around a complete state change.

Core identity, tenant storage and permission semantics require an accepted ADR before implementation. Record the options, tradeoffs and owner decision. Limit this foundation to infrastructure. Use only project-specific Compose resources. Keep credentials out of version control, logs and errors.

## Verification

Use deterministic JUnit tests for boundary contracts, disposable PostgreSQL for migration checks and frontend tests for transport and display states. Exercise success and failure. Run backend verify, frontend typecheck, tests and build before handoff. Record commands, versions, failures and environmental blockers. Keep required CI tests enabled when local prerequisites are missing. Never point tests at a developer database.

Review staged files for secrets, generated artifacts, public interfaces and unintended access. Update the runbook when a default port, profile, command or environment variable changes. Open a draft PR for review and leave merging to the owner.

## Semantic search branch

Use the isolated search Compose projects and the pinned offline encoder described in docs/search-runbook.md. Keep all candidates behind the current board_access relation before ranking or aggregation. Preserve frozen query splits and unsuccessful cases. Run both simulated-model tests and the separate real CPU experiment.
