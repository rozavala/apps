# Project skills and their ledger

This folder holds the project's Claude Code skills. Run them as slash commands in a session:

| Skill | When | What it does |
|---|---|---|
| `/triage` | daily, first | Read-only audit: recently closed issues still fixed, Pages and Deploy VPS runs, the live site serving current `main`, sync-server health (systemd, journal, `/api/ping`, `/api/diag/health`), and the scrubbed error digests on the `diag` branch. Files issues only after the parent approves. |
| `/ship` | after `/triage` | Validates open issues, fixes them in scratchpad clones (never in `/opt/zavala-sync`), runs this repo's chores (cache-busting, the new-app checklist, the restricted-word grep, content and privacy rules), gets a fresh-context review of every diff, runs one batch Playwright suite, and merges only after the parent approves the merge plan. |
| `/handoff` | end of a session | Saves durable learnings to memory (`~/.claude/projects/-opt-zavala-sync/memory/`) and writes a copy-paste prompt for a fresh session to `~/.cache/zavala-apps/last-handoff.md`. |

`/ship` and `/handoff` run only when typed (`disable-model-invocation: true`); `/triage` is read-only, so Claude may also start it when asked to check what is broken.

They were adapted on 2026-12-01 from the same three skills in the parent's other repos on this machine. Sessions here usually start in `/opt/zavala-sync`, the sparse production checkout, so the skills load there only once `.claude/` is part of its sparse checkout (`git -C /opt/zavala-sync sparse-checkout add .claude`, run by the parent if they want the skills there; it puts `.claude/` into the production checkout, and every deploy's `git reset --hard` re-applies it, so the parent should confirm the sparse mode first). GitHub Pages does not publish this folder (Jekyll skips dot-folders), and nothing in it is secret.

## Ledger

Audit trail for every rule in `.claude/skills/{triage,ship,handoff}/SKILL.md` that was added because of something that went wrong here. `/ship` (Step 8) and `/handoff` (Phase 1 compile-pass) add a row, in a PR, whenever a skill rule changes. `/triage` (Step 0) reads it back: once a row's check is due, it checks whether the failure came back and proposes the outcome, which is recorded through a PR. A rule whose failure recurred twice is a candidate for rewriting or deleting, not another patch.

| Date | Skill / step | Rule (short) | Motivating failure | Commit | Recurrence check due | Outcome |
|---|---|---|---|---|---|---|
| 2026-12-01 | ship Operating Constraints; triage Operating Constraints | Headless browsers never reach `*.tail57521e.ts.net`: rely on the suite's host-resolver block, route-abort the host in ad-hoc scripts, block service workers | 2026-10-14: unblocked Playwright runs on the DEV box created fake profiles and overwrote real routines on the live server, with no backup (PR #526 added the `navigator.webdriver` backstop) | (this PR) | 2026-12-15 | pending |
| 2026-12-01 | ship Step 7 (stacks) | Retarget each stacked PR to `main` before merging its base; rebuild squash-merged dependents with `cherry-pick <A-head>..<B-head>` in a replacement PR | Nov 2026 seven-PR batch: deleting a base branch closed its dependent, and squash-merging the base made the rest conflict | (this PR) | 2026-12-15 | pending |
| 2026-12-01 | ship Step 4 (commit mechanics) | Grep for conflict markers before committing anything that followed a merge or cherry-pick | Nov 2026: a crashed conflict resolver left `<<<<<<<` lines in `index.html` inside a merge commit (caught before push; `tests/unit/no-conflict-markers.spec.js` added) | (this PR) | 2026-12-15 | pending |
| 2026-12-01 | ship Step 4 (chore 4) + Step 6 | `content-guidelines.md` stays unchanged in every PR; an exception a feature adds is taken out and raised with the parent | PR #637 added a carve-out to the guidelines for sibling challenges; the parent did not want it | (this PR) | 2026-12-15 | pending |
| 2026-12-01 | ship Step 4 (chore 5) + Step 6 | Kid-facing text uses fixed, generic wording; model commentary never reaches a kid view | Book & Movie Check showed a kid the evaluator's reasoning word for word; the earlier filter (#308) covered one field only (fixed in #548) | (this PR) | 2026-12-15 | pending |
| 2026-12-01 | ship Step 5 (batch suite) | Rerun failing e2e specs alone before bisecting (parallel suites time out at 30 s), and compare against `origin/main` before calling a visual-regression failure a branch regression | /ship adoption run 2026-12-01: two e2e timeouts under load 17 on 16 cores passed alone; the three visual snapshots were red on unmodified `origin/main` | (this PR) | 2026-12-15 | pending |

**Untraced rows: 0.**
