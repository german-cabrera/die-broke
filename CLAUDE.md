# CLAUDE.md

Die Broke is a personal money + experience planner based on _Die With Zero_. The plan, stack, architecture rules and roadmap are in the README, imported here:

@README.md

## Working rules

- Ask before adding or replacing a dependency. Every library needs a reason the owner can explain.
- Never weaken a check to make it pass: no `any`, `@ts-ignore`, `oxlint-disable`, skipped or deleted tests, or `--no-verify` to skip the git hooks. If a check looks wrong, stop and ask.
- Ask before changing an architecture rule or the data model in the README.

## Git conventions

### Commits

- Conventional Commits: `type(scope): summary`, using the standard types (`feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`).
- Scopes are optional: `engine`, `data`, `ui`, `timeline`, `ci`, `deps`.
- Summary: imperative ("add", not "added"), lowercase, no trailing period, 50 characters or fewer (72 at most).
- Body, if any: what changed and why, wrapped at 72 characters.
- One logical change per commit. Don't mix a refactor with a feature, or formatting with logic.
- Examples: `feat(engine): add yearly net worth projection`, `fix(data): keep experience order after json import`.

### Branches

- `main` always passes the pipeline. Never commit to it directly once the remote exists, and never force-push it.
- Branch names: `type/short-kebab-description`, for example `feat/projection-engine`.
- Start a new branch from the latest remote `main` (`git fetch origin && git switch -c <branch> origin/main`). Never switch to a stale local `main` first: briefly checking out old files can break a running dev server.
- If a dev server is running when you change branches, restart it and check that it still serves the app.

### Pull requests

- The title uses the commit format, because it becomes the squash commit on `main`.
- The description covers what changed, why, and how it was tested.
- Squash-merge, then delete the branch.

### Never commit

- Secrets (`.env*`), `node_modules/`, build output (`dist/`) or coverage reports.
