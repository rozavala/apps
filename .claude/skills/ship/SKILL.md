---
name: ship
description: End-to-end issue resolution AND PR review for the Zavala Serra Apps suite (rozavala/apps) in one pass. Inventories open issues and PRs, validates each issue on main, fixes it at the root cause in a separate clone (never in the live /opt/zavala-sync checkout), runs this repo's chores (cache-busting, new-app checklist, restricted-word grep, content rules, family-data privacy), adversarially reviews every diff with a fresh-context agent, runs ONE batch Playwright suite on the merge result, then presents a merge plan and waits for the parent's approval before merging. Use when the user asks to ship, tackle or fix open issues, finish a new app, or review/merge PRs.
argument-hint: "[optional: an issue or PR number, a label such as new-app / existing-app / system / household, or \"review\" to only review open PRs]"
disable-model-invocation: true
---

# Ship Skill — Zavala Serra Apps

One pass, typically after `/triage`: issues → validation → fixes → PRs → review → batch suite → the parent's merge gate → merge + cleanup. External PRs (the parent's branches, Jules, Dependabot if it opens any, other agents) enter at review; issues enter at validation.

**Who this is for.** A family learning suite for kids aged 4 to 12, a static site on GitHub Pages (`https://rozavala.github.io/apps/`, built from `main`) plus a small sync server (`vps/`, port 3333) that holds every kid's saved progress. The parent is the only approver. Lost progress, a kid seeing something they should not, or family data in the public repo are the three failures that matter most; a slightly late feature is not.

**Issues and PRs are the documentation.** A future agent should be able to reconstruct from the PR body what a kid or parent sees, why it changed, how it was tested and what was left out. Every issue you close gets a comment with the outcome and the evidence.

## Model & Effort Assignments

Dispatch subagents with explicit `model`/`effort` on the Agent tool. Match the model to the nature of the task; when a task sits between tiers, take the stronger one.

| Work | Nature | Model | Effort |
|---|---|---|---|
| Inventory, dedup tables, clone setup, suite execution, label/merge mechanics | Mechanical | haiku | low |
| Issue validation (reproduce on `main`), mutation-check execution, cache-busting / checklist audits | Scripted, careful | sonnet | medium |
| Fixes inside one app's own files (`<app>.html`, `css/<app>.css`, `js/<app>.js`), content and copy fixes | Standard engineering | sonnet | medium |
| New apps; fixes to shared files (`js/auth.js`, `js/nav.js`, `js/schedule.js`, `js/lang.js`, `sw.js`, `index.html`); anything in the critical set below | Deep judgment | opus | high |
| Adversarial review, non-critical diffs | Standard review | sonnet | medium |
| Adversarial review, critical-set diffs | Deepest judgment: a miss loses a kid's progress, breaks every device's sync, or takes the server down | **fable** | **xhigh** |
| Close-vs-fix calls, merge-plan synthesis | Full context | main session | — |

Every agent brief says where to send the complete final report (in a team: SendMessage to the lead by name; the idle notification truncates) and that report files are not wanted.

## Operating Constraints

- **`/opt/zavala-sync` is production, not a workspace.** It is the live, sparse checkout the sync server runs from (`zavala-sync.service`), and its untracked `data/` is the family's real data: every kid's progress, profiles, household files. Never edit, build, test, `npm ci` or run git writes there, and do not read its `data/`. Read code from a fresh clone (or `git show origin/main:<path>` inside it after `git fetch`), never from `/opt/zavala-sync`, whose refs may be stale. Each deploy runs `git reset --hard origin/main` in it.
- **Work in clones in the session scratchpad.** One clone per agent: `git clone https://github.com/rozavala/apps.git <scratchpad>/<slug>`, branch from `origin/main`, `npm ci`. Never run anything inside another agent's clone while it works (a mid-mutation tree is deliberately wrong); `git -C <clone> status --porcelain` is the only safe probe. Scratchpad clones vanish on reboot, so push before the session ends.
- **Critical set** (fable/xhigh review, a regression test that fails on `main`, and the batch suite always): `js/sync.js`, `vps/**`, `js/auth.js` (profiles, stars), `sw.js`, and any change to how saved progress is read, written, keyed or migrated (`localStorage` keys, `KEY_MAP`, a `_v`/schema field, a load-time migration).
- **`vps/**` merged to `main` deploys itself.** `.github/workflows/deploy-vps.yml` runs on every push to `main` that touches `vps/**`: it resets `/opt/zavala-sync` to `origin/main`, runs `npm ci --omit=dev` and restarts `zavala-sync.service`. A broken `vps/` merge takes every device's sync down until the next merge. Every other merge only republishes Pages (`pages-build-deployment`, a minute or two).
- **No GitHub CI runs tests.** The only workflows are Pages and Deploy VPS. The local batch suite (Step 5) is the only test gate; never present a PR as tested without it.
- **Never lose saved progress.** Only add fields; migrate on load; never rename or drop a stored key without a migration that reads the old one. Data from older app versions must still load.
- **Family data never goes in the repo.** Names, the family tree, addresses, phone numbers, photos, balances, real profile names: not in code, fixtures, tests, screenshots, PR bodies or issue text. Use invented families and data (see `tests/fixtures/familia-ejemplo*.ged`). Anything personal is entered by the parent in the app and lives in synced data.
- **Content rules are the parent's.** Read `content-guidelines.md` and `CONTRIBUTING.md` before any content work. Never strip or loosen `content-guidelines.md` and never add an exception to it; a feature that needs one is a question for the parent, not an edit.
- **Kid-facing text never names objectionable content.** A kid's view uses fixed, generic wording ("Ask Mom or Dad about this one before you start"); details sit behind the parent PIN. Never show model-written commentary to kids, and when you add a field to a kid view, check it cannot carry such text.
- **Servers bind `127.0.0.1`.** The DEV box pages the operator for any wildcard bind. Preview with `tools/preview.sh` (127.0.0.1:8091; `--tailnet` for a phone or iPad, which removes its mapping on exit). Raw `http-server` gets `-a 127.0.0.1`; never serve the repo root. Stop every server you start. Don't add ports to the exposure monitor's allowlist.
- **Headless browsers never reach the live sync server** (`*.tail57521e.ts.net`). The suite's `--host-resolver-rules` blocks it and `js/sync.js` refuses it when `navigator.webdriver` is set; ad-hoc scripts still `page.route(/tail57521e\.ts\.net/, r => r.abort())` and block service workers. On 2026-10-14 an unblocked run created fake profiles and overwrote real routines on the live server, with no backup to restore from.
- **Skip** issues linked to an open PR (`#N` in a PR body or branch name), and anything a sibling clone or agent is holding.

## Step 1: Inventory (haiku)

```bash
gh issue list -R rozavala/apps --state open --limit 100 --json number,title,labels,updatedAt,body
gh pr list   -R rozavala/apps --state open --limit 60  --json number,title,headRefName,baseRefName,author,labels,body
gh pr list   -R rozavala/apps --state merged --limit 20 --json number,title,mergedAt,files
```

`$ARGUMENTS`: a number scopes to that issue/PR; a label filters issues; `review` skips straight to Step 6 for open PRs.

Partition into **issues to work** (open, unclaimed, not in flight) and **external PRs to review** (go to Step 6). Note stacked PRs (`baseRefName` not `main`) now; Step 7 needs them. Roadmap issues such as #601 are trackers: work their sub-items, never close the tracker as fixed.

## Step 2: Validate Each Issue (sonnet, parallel)

Re-read the body and comments, then reproduce on `main` in a clone: a failing Playwright test, a `node -e` on the engine module, the diag digest (`git show origin/diag:diag/window.json`), or a read of the code at `origin/main`. Re-run any "Verify it's still live" command the issue carries.

- **Reproduce at the layer the app uses.** A kid-visible bug is checked in the page with an invented profile in `localStorage` (`zs_profiles`, `zs_active_user`), at 390px and at iPad size, not only by reading the JS.
- **Re-derive the scope.** If the issue names one app, grep for the same pattern in the others (shared helpers in `js/` usually have several callers).
- **History check.** `gh issue list --state all --search "<app or component>"`, `gh pr list --state all --search ...`, and memory: what was tried, rejected, or reverted before.

| Outcome | Action |
|---|---|
| Reproduces, cause provable | → Step 3 |
| Gone (a recent PR fixed it) | Close with evidence + PR link |
| Never matched the claim | Close with what you found |
| Duplicate | Close the newer one, comment a pointer |
| Real, but every fix costs more than the bug | Propose closing as won't-fix with the reason; close only once the parent agrees |
| Needs a content or policy decision (what kids see, what the guidelines allow) | Comment the question, ask the parent, move on |
| Ambiguous | Comment the findings, move on; never guess |

## Step 3: Plan the Work (main session)

- **One issue → one branch → one PR**, named `fix/<issue#>-<slug>` or `app/<slug>`. Batch small fixes only by topic (all fixes to one app together), never as an unrelated grab-bag.
- **Claim before the first edit**: comment on the issue ("taking this — branch `fix/<n>-<slug>`") so parallel agents don't race.
- **Fixes that touch the same shared file** (`index.html`, `css/index.css`, `js/schedule.js`, `js/auth.js`, `js/sync.js` `KEY_MAP`, Trophy Room, the progress catalog, README, `sw.js`) conflict when several PRs land together. Keep each edit small and self-contained (append entries, don't reformat), and plan the merge order now.
- **Stacked work** (PR B needs PR A): stack it only when B truly cannot be written against `main`. Step 7 lands stacks bottom-up.

## Step 4: Fix at the Root Cause

Proximate symptom → upstream cause → fix at the cause. Refuse a try/catch that hides the error, a timeout bump around a race, or a hardcoded value around config. **Sibling audit**: if the fix mirrors other apps or both the English and Spanish strings, grep the whole tree; the same cause reachable today goes in the same PR.

**This repo's chores, every PR:**

1. **Cache-busting.** The service worker serves CSS/JS stale-while-revalidate, so an iPad keeps the old file until its URL changes. For every changed file under `js/` or `css/`, bump its `?v=` on **every** page that loads it, all to the same new value; when several shared files change (or `sw.js` logic changes), bump `CACHE_VERSION` in `sw.js`. Check:
   ```bash
   for f in $(git diff --name-only origin/main...HEAD -- js css | grep -E '\.(js|css)$'); do
     old=$(git grep -h -o "$f?v=[0-9A-Za-z.]*" origin/main -- '*.html' | sort -u | tr '\n' ' ')
     new=$(grep -h -o "$f?v=[0-9A-Za-z.]*" *.html | sort -u | tr '\n' ' ')
     bare=$(grep -l "$f\"" *.html | tr '\n' ' ')
     echo "$f | main: $old| branch: $new| loaded without ?v=: $bare"
   done
   git diff origin/main...HEAD -- sw.js | grep CACHE_VERSION
   ```
   A file whose branch versions equal main's, or that shows two different versions, is not done. The loop only sees root `*.html` pages: also check files loaded from JS (`grep -rn "<file>" js/`) and `CORE_ASSETS` in `sw.js`, which are cached without `?v=` and refresh only through `CACHE_VERSION`.
2. **New app checklist** (issue #601): `<app>.html`, `css/<app>.css`, `js/<app>.js`; hub card in `index.html` and its colour in `css/index.css`; `js/schedule.js` `ALL_APPS` plus at least one day; `APP_STAR_CONFIGS` in `js/auth.js`, tested in `tests/unit/app-stars.spec.js`; `KEY_MAP` in `js/sync.js`; Trophy Room badges; the progress catalog (update the extractor in `tools/build-progress-catalog.js`, run `npm run build:catalog`, then `npm run check:catalog`); README "Novedades / What's New". Shared-script order per CONTRIBUTING (`auth.js`, `sync.js`, `nav.js`, `sounds.js`, `timer.js`, `activity-log.js`, `learning-checks.js`, then the app). Age-adaptive via `getAgeTier()`, mobile first (390px) plus iPad and desktop, light theme (`css/zs-theme.css`), hand-built SVG/canvas art (not emoji as the main art), offline-first (no CDNs, no runtime external fetches), canvases through `js/zs-canvas.js`. Copy the structure and quality bar of a recent app (`logica.html`, `huerto.html`, `taller-maquinas.html` and their js/css/tests).
3. **Restricted-word grep** on the lines this PR adds, with the pattern read from CONTRIBUTING so it never drifts (main already has old hits; judge only what you add, and read each hit in context):
   ```bash
   pat=$(grep -o 'grep -r -i -E "[^"]*"' CONTRIBUTING.md | head -1 | sed 's/^grep -r -i -E "//; s/"$//')
   git diff origin/main...HEAD -U0 -- '*.html' '*.js' '*.md' ':!content-guidelines.md' ':!CONTRIBUTING.md' \
     | grep '^+' | grep -v '^+++' | grep -n -i -E "$pat"
   ```
   Then run CONTRIBUTING's 5-question checklist on any new content. Catholic content stays factual and warm.
4. **`content-guidelines.md` unchanged**: `git diff --stat origin/main...HEAD -- content-guidelines.md` must be empty. If an agent's diff touches it, take the change out and tell the parent.
5. **Kid-facing text**: every new string a kid can see is fixed, generic and free of content specifics; model or server text reaches kids only through a fixed mapping.
6. **Privacy sweep**: no real names, addresses, phone numbers, photos or family-tree data in the diff, fixtures, test names or screenshots. Screenshots come from invented profiles only.
7. **Saved progress**: any change to a stored shape adds fields and migrates on load; add a test that loads an old-shape record and checks nothing is lost.
8. **XSS**: profile data and synced text go through `escHtml()` (or `textContent`) before `innerHTML`/`style`.
9. **Syntax**: `node --check` on every changed `.js` (not `.html`).

**Test-quality rules:** the regression test FAILS on `main` and encodes the mechanism, not just the symptom. Never stub the unit under test. Use `page.clock` for dates and never `waitForTimeout` for the network or "today" (the suite pins `America/Los_Angeles`; the family is on Pacific time). Serve any external data from a local fixture with `page.route`. Delete test artifacts before committing.

**Commit mechanics:** `git add <specific files>`, never `-A`. Message: `<App or area>: <what changed> (#<issue>)` + a short paragraph of *why* + `Closes #<issue>` (or `Refs #<issue>` for a partial or roadmap item) + the Co-Authored-By and Claude-Session trailer lines from this session's attribution reminder. Check for conflict markers before every commit that followed a merge or cherry-pick: `git grep -n -E '^(<{7}|>{7})( |$)'` must be empty (`tests/unit/no-conflict-markers.spec.js` also guards this).

**PR title** like recent merges: "Huerto: a real garden and a plant science journal (#622)", what a kid or parent gets, then the issue number.

**PR body contract:** what a kid or parent sees, and why · root cause (bugs) · what changed (by file or area) · prior art (related issues/PRs, or "none found") · what was consciously left out · the verification stamp (Step 5) · the PR attribution lines from this session's reminder. No `@`-mentions (write roles and package names in backticks). Write bodies to a per-PR path (`<scratchpad>/pr-<branch>/body.md`; the scratchpad is shared by every agent) and read the body back after `gh pr create`/`gh pr edit`. Never `gh pr edit --body` with an empty or unchecked body.

## Step 5: Verify — mutation per fix, ONE batch suite

**The Playwright wrapper (DEV box).** No bundled browsers are installed; tests use system Chrome. Keep this wrapper at `<scratchpad>/pw.config.js` (create it if missing). It loads the clone's own `playwright.config.js` (service workers blocked, `America/Los_Angeles`, external hosts unresolvable) and changes only the browser channel, the reporter and the port:

```js
// Usage, from inside a clone: PW_ROOT=$PWD PW_PORT=8101 npx playwright test -c <scratchpad>/pw.config.js tests/unit/foo.spec.js
const path = require('path');
const root = process.env.PW_ROOT;
const port = process.env.PW_PORT || '8080';
if (!root) throw new Error('set PW_ROOT to the clone directory');
const base = require(path.join(root, 'playwright.config.js'));
const url = 'http://127.0.0.1:' + port;
module.exports = {
  ...base,
  testDir: path.join(root, 'tests'),
  reporter: 'list',
  use: { ...base.use, channel: 'chrome', baseURL: url },
  projects: (base.projects || []).map(p => ({ ...p, use: { ...p.use, channel: 'chrome', baseURL: url } })),
  webServer: { ...base.webServer, command: 'npx http-server -a 127.0.0.1 -p ' + port + ' -c-1', url, cwd: root, reuseExistingServer: false },
};
```

Give every clone its own port (8101–8199; check it is free with `ss -tln | grep ":$PORT "`), so parallel agents never share an http-server or test the wrong tree. `reuseExistingServer: false` makes a port clash fail loudly instead of silently serving another clone.

1. **Rebase** every branch onto current `origin/main`.
2. **Mutation-check every fix** (author designs, haiku runs): commit the fix, revert the fix body keeping the test, confirm the regression test fails with an assertion that names the defect, restore, and confirm the restore by grepping for a line you wrote (not by reading `git status`).
3. **ONE batch suite on the merge result**, from the main session, after every review below has reported and its findings are applied (a suite of a tree that review is about to change is not evidence): a scratch clone at `origin/main`, then `git merge --no-edit origin/<branch>` for each candidate in merge order (stop and record the first conflict; resolve sibling conflicts by stacking, never by hand-merging in the batch tree), `npm ci`, then
   ```bash
   PW_ROOT=$PWD PW_PORT=<port> npx playwright test -c <scratchpad>/pw.config.js tests/unit
   PW_ROOT=$PWD PW_PORT=<port> npx playwright test -c <scratchpad>/pw.config.js tests/e2e
   ```
   Red → first rerun just the failing specs: several agents' suites on one box push the load past `nproc` (compare `/proc/loadavg`), and e2e tests then hit the 30 s timeout and pass alone. Still red → run the same spec on unmodified `origin/main`: that separates "this batch broke it" from "already broken". `tests/e2e/visual-regression.spec.js` keeps network access for its webfonts and compares against committed Linux snapshots, so it can be red on `origin/main` on this box (on 2026-12-01 all three snapshots failed there, page heights changed); never call it a branch regression without that comparison. Then bisect by halving the merged set; the offending branch drops out of this run. Quote known-red specs in the stamp as "red on origin/main too", never silently.
4. **Stamp every PR body:**

```
## Verification
- Suite: unit <N> passed / e2e <M> passed / <K> skipped / <F> failed — batch run, system Chrome, merge result of [<branches>] on origin/main@<short-sha>
- Regression: reverted <what> → <test> failed: "<assertion>"
- Checks: restricted-word grep on added lines clean · content-guidelines.md unchanged · ?v= bumped for <files> · CACHE_VERSION <old> → <new> (or "no shared file changed")
```

A stamp without the `origin/main` SHA is not a stamp.

## Step 6: Adversarial Review — fresh context, not the author

Every diff (this run's PRs and the external ones) gets a reviewer agent that did not write it: **fable/xhigh** for the critical set, else **sonnet/medium**. Give it the diff, the issue, the PR head SHA and this checklist, not the author's reasoning:

- Correctness, regressions, untested paths; behaviour at 390px, on iPad (touch: `:hover` sticks after a tap) and on desktop; every age tier.
- **Saved progress**: can any existing kid's stored data fail to load, lose a field, or be overwritten by an older copy? Is there a migration test with an old-shape record?
- **Sync** (`js/sync.js`, `vps/**`): `KEY_MAP` entries for new keys, per-device keys kept local (daily timer, chores/tokens, chess limits must not sync), last-writer and merge behaviour (`_syncedAt`, `vps/routines-merge.js`), offline behaviour, server binds `127.0.0.1`, no new unauthenticated endpoint that writes family data without a stated reason, no secret or `.env` value in code or logs.
- **Deploy safety for `vps/**`**: would `npm ci --omit=dev` and a restart succeed on the live box (new dependency in `vps/package.json` and its lock? a new env var with a safe default when unset?). A server that fails to start is an outage for every device.
- **Kids and content**: kid-visible text free of content specifics; content factual and neutral; restricted-word hits on added lines explained; `content-guidelines.md` untouched.
- **Privacy**: no family data in code, fixtures, tests, screenshots or the PR body.
- **Chores**: `?v=` and `CACHE_VERSION` complete; new-app checklist complete; offline-first (no CDN, no runtime fetch); XSS escaping.
- **Root cause vs symptom**, in one sentence; and whether the diff adds mechanism the bug did not earn.

The reviewer re-reads `gh pr view <n> --json headRefOid` just before sending its verdict and heads the verdict with the SHA it reviewed; a review of a superseded commit is not a review. Findings go back to the author agent to fix in-branch, then re-review. Duplicate PRs: keep the one with the better regression test and idiom fit, close the other with a pointer. External PRs that fail review get a comment with the concrete fix list, or are closed with an explanation when the value case fails. Dependabot PRs touching `vps/package*.json` deploy on merge like any `vps/**` change: review them as critical.

If a reviewer cannot be obtained (it goes idle without a verdict; ping once, re-dispatch once), say so in the merge plan and let the parent decide. A diff the lead checked is not an adversarially reviewed one.

## Step 7: Merge Plan — the ONE parent gate

Present one table and STOP. Never merge, and never let a fixer or reviewer agent merge, before the parent answers:

```
| PR | Issues | Critical set? | Deploys server? | Reviewer verdict (SHA) | Suite | Merge order | Recommendation |
```

Plus one line each for issues closed at validation, questions for the parent, skipped or in-flight items, and PRs with no independent review.

On approval:

- **Squash-merge** (`gh pr merge <n> --squash`), in the planned order. Right after a push, `gh pr merge` can report "not mergeable" while GitHub computes it: poll `gh pr view <n> --json mergeable` until it is `MERGEABLE`.
- **Stacks:** the repo auto-deletes head branches on merge, and a PR whose base branch disappears can be closed and can no longer be retargeted. **Retarget each dependent to `main` before merging its base** (`gh pr edit <B> --base main`), and never pass `--delete-branch` on a stack. A squash-merged base leaves the dependent carrying the base's original commits, so it conflicts: rebuild it on a new branch from `origin/main` with `git cherry-pick <A-head>..<B-head>` (only B's own commits), resolve (usually `?v=` tags), grep for conflict markers, run the suite, and open a replacement PR that closes the old one with a pointer. Force-pushing PR branches has been blocked by the permission classifier, which is why the replacement PR is the route.
- **`Closes #n` closes the issue even when the PR is only a first version.** If real work remains, reopen it with a comment saying what is left.
- **After a `vps/**` merge**, watch the deploy and the server, read-only:
  ```bash
  gh run list -R rozavala/apps -w deploy-vps.yml -L 1 --json databaseId,headSha,status,conclusion
  gh run watch <id> -R rozavala/apps --exit-status
  systemctl show zavala-sync.service -p ActiveState,ActiveEnterTimestamp,NRestarts
  curl -s -m 5 http://127.0.0.1:3333/api/ping
  journalctl -u zavala-sync.service --since '-10 min' -p warning --no-pager | wc -l
  ```
  A red run, an inactive service or a failed ping is an outage: tell the parent at once and recommend a revert PR. Never restart the service or edit `/opt/zavala-sync` by hand.
- **After any merge**, confirm Pages published it: `gh api repos/rozavala/apps/pages/builds/latest --jq '.status,.commit'` names the new `main` SHA, and `curl -s https://rozavala.github.io/apps/sw.js | grep 'CACHE_VERSION ='` matches `git show origin/main:sw.js`.
- Remove this run's clones and stop every server it started; file reviewer follow-ups as issues.

## Step 8: Summary

One table: Issue/PR · Title · Verdict · Action · Link. Include fixes shipped, issues closed and why, questions waiting on the parent, the batch stamp and the post-merge checks. Remind the parent that `/triage` re-checks merged fixes after a few days.

**Compile-pass:** for each mistake this run made and corrected, decide: a rule in the SKILL.md step it governs, a memory, or neither (already covered, or a one-off). When a skill rule changes, add a row to `.claude/skills/skill-impact.md` in the same PR.

## What NOT To Do

- Never work, test, `npm ci` or write in `/opt/zavala-sync`, and never read its `data/`.
- Never let a headless browser reach `*.tail57521e.ts.net`; never bind a server to `0.0.0.0`.
- Never merge before the parent approves the Step 7 table; never push to `main`; never force-push.
- Never loosen or add an exception to `content-guidelines.md`; never show kids content specifics.
- Never put family data in the repo, fixtures, tests, screenshots, PR bodies or issues.
- Never drop or rename a stored field without a migration; never ship a shared JS/CSS change without its `?v=` bump.
- Never open a PR on a red suite or an unchecked regression test; never fabricate a stamp.
