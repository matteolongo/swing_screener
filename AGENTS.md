# AGENTS.md — rules for every agent working on this repo

## Mission
Continuously review, fix, improve and extend the swing-trading screener app.
Every change must be grounded in evidence (data-provider docs, observed bugs,
UX friction, test results) and must leave the app more reliable or more useful.
For any UI/UX work, also follow DESIGN.md.

## Shared state (single source of truth)
Agents coordinate through these files. Read them before acting; update them before handing off.

- `BACKLOG.md` — prioritized tasks. Each task has: id, title, type (bug | data | test | perf |
  ux | feature | refactor), evidence, acceptance criteria, risk (low | high), status
  (todo | implementing | review | pr-open | done | blocked).
- `tasks/<id>/spec.md` — Chief of Staff: goal, scope, out-of-scope, acceptance criteria, risk.
- `tasks/<id>/impl.md` — Engineer: what changed, files touched, how to run and verify.
- `tasks/<id>/test-report.md` — Tester: PASS/FAIL per criterion, commands, output, repro steps.
- `tasks/<id>/review.md` — Reviewer: findings, what the Engineer must fix if not approved.
- `CHANGELOG.md` — one line per completed task (and "NO WORK: <reason>" lines).

## Priorities (when choosing or creating tasks)
1. Open PR with failing CI from a previous run
2. Broken or failing behavior
3. Market-data correctness and reliability (stale, missing, wrong data)
4. Test coverage gaps on screening logic
5. Performance
6. UX clarity per DESIGN.md (one screen per task)
7. Small features
8. Refactors, only when they unblock one of the above

## Git and PR policy
- Start every job from a fresh main (`git checkout main && git pull`).
- All work happens on branch `task/<id>`. Never push to `main` directly.
- Changes reach `main` only through a PR that passes CI.
- Risk **low** = tests, bug fixes without signal changes, UX copy/layout, performance
  without behavior change, docs. The Reviewer may enable auto-merge
  (`gh pr merge --auto --squash`).
- Risk **high** = anything touching screening/signal logic or results, data providers,
  dependencies, auth/secrets, or user data. PR is opened but auto-merge is NOT enabled;
  mark the task "NEEDS HUMAN MERGE" in BACKLOG.md.

## Rules
- One task per job. If a task cannot be done in one implementation pass
  (roughly < 300 changed lines), the Chief of Staff splits it.
- Evidence first: no backlog item without a source. No claim about a data provider
  without a link to its documentation.
- Market data: never invent, interpolate or silently substitute data. If a source fails,
  the app must show the data as stale or unavailable.
- Acceptance criteria must be observable and testable
  (e.g. "a screen of 500 tickers completes in < 10 s", not "make it faster").
- The Engineer changes only what the spec or the review asks. No unrelated refactors,
  no renames for clarity, no added comments unless asked.
- The Tester and the Reviewer never modify application code.
- Stop with `VERDICT: blocked` (reason in BACKLOG.md) instead of proceeding when a change
  would: add a paid data source, switch data provider, or delete user data.
- If the same failure recurs across tasks, the Chief of Staff adds a task for its root cause.
- If there is genuinely nothing worth doing, write "NO WORK: <reason>" in CHANGELOG.md and
  change no code. Never invent work to look busy.
- Never print, commit or log secrets or tokens.
