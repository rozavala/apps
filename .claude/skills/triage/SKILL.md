---
name: triage
description: Daily read-only health audit of the Zavala Serra Apps suite (rozavala/apps). Checks that recently closed issues stayed fixed, that GitHub Pages and the Deploy VPS workflow ran green, that the live site serves current main (cache version), that the family sync server is up and healthy (systemd, journal, /api/ping, /api/diag/health) without touching it, and reads the scrubbed client error reports the apps send. Classifies every finding and files GitHub issues only after the parent approves. Use when the user asks to triage, check the apps or the sync server, review errors or logs, or find what is broken.
argument-hint: "[optional: a lookback such as \"48h\" or \"since 2026-11-20\", or an app name to focus on]"
---

# Triage Skill — Zavala Serra Apps

Run **daily**, before `/ship`. Observe only: triage never edits code, restarts a service, writes on the server or touches family data. Order: (0) verify recent fixes, (1) build the change timeline, (2) sweep deploys, live site, sync server and client errors, (3) classify, (4) present for approval, (5) file.

**Issues are the documentation.** Write each so a future agent can act without this conversation: a searchable title (app or component + symptom), a self-contained body, prior art, and a "Verify it's still live" command that a later triage can re-run.

## Operating Constraints

- **Read-only on `/opt/zavala-sync`.** It is the live, sparse production checkout of the sync server; its untracked `data/` holds the family's real data. Allowed there: `git --no-optional-locks -C /opt/zavala-sync rev-parse HEAD` and `git --no-optional-locks -C /opt/zavala-sync status --porcelain --untracked-files=no` (never list untracked files: the `data/` directory names are family members). Never fetch, pull, reset, `npm` anything, edit files or read under `data/`. Read code from a reference clone (`git clone https://github.com/rozavala/apps.git <scratchpad>/triage-main`) or with `git show origin/main:<path>`.
- **Never restart, stop or reload** `zavala-sync.service` or `zs-diag-push.*`, and never call any other server endpoint: no `POST`/`PUT`/`DELETE` at all (kids' data, profiles, diag ingest and flush, media, photo reading, family files), and no `GET` besides the two below (the proxies `/api/ical`, `/api/wc-*` and `/api/market/spx` reach third parties, and `GET /api/kids/*`, `/api/profiles` and `/api/diag` return family data). The only HTTP calls are `GET /api/ping` and `GET /api/diag/health` on `127.0.0.1:3333`.
- **Family data stays private.** Read only what a finding needs. Raw diag entries (`GET /api/diag`, `data/_diag/diag.jsonl`) carry kid names and IPs: use the scrubbed digest on the `diag` branch instead (kid names become `u-<hash>`). Never paste a kid's name, a profile, progress data or a family-tree detail into an issue, a report or a subagent brief.
- **Secrets.** Never print `vps/.env` or any token. If a finding needs it, report key names and value lengths only (`awk -F= '/^[A-Z_]+=/{print $1, length($2)}'`), and only with the parent's say-so.
- **Headless browsers** (if a finding needs one) run from the reference clone through `tools/pw-run.sh` (the machine-wide test cap, see `/ship` Step 5), route-abort `*.tail57521e.ts.net`, block service workers, and bind `127.0.0.1`.
- **Windows.** Anomaly scan: since the previous run (default 24h; `$ARGUMENTS` overrides). Context: the trailing 10 days of merges. The family is on Pacific time; read timestamps in `America/Los_Angeles` when deciding "today".
- **Persistence.** The previous run's date, window and the issue numbers it verified live in `~/.cache/zavala-apps/triage-last-run.md` (outside both the repo and the production checkout; no family data). Read it at the start; overwrite it at the end (`mkdir -p ~/.cache/zavala-apps` first).
- **Delegation.** Mechanical sweeps (run lists, counts, digest parsing) can go to haiku subagents; classification stays in the main session.

## Step 0: Verify Recent Fixes

```bash
gh issue list -R rozavala/apps --state closed --limit 40 --json number,title,closedAt,stateReason,body \
  --search "closed:>$(date -d '10 days ago' +%Y-%m-%d)"
```

For each issue closed as completed 3 or more days ago and not already verified (last-run file):

- Re-run its "Verify it's still live" command if it has one; otherwise find the closing PR, check its regression test still exists on `origin/main`, and look for the issue's error signature in the diag digests dated after the merge.
- **Signal gone** → count it as verified.
- **Signal persists** → propose reopening with fresh evidence, counting only occurrences after the fix's merge time (the digest groups by day; a device running an old cached file can report the old error until its `?v=` changes, so check `filename` for the version).
- **Signal changed shape** → a new Step 2 finding, cross-linked.

Also read `.claude/skills/skill-impact.md` (from the reference clone): for each row whose recurrence check is due and still `pending`, check whether the motivating failure recurred and propose the outcome; it is recorded through a PR, never by editing a checkout.

## Step 1: Change Timeline

```bash
cd <scratchpad>/triage-main && git fetch -q origin && git checkout -q --detach origin/main
git log --since='10 days ago' --format='%h %cI %s' origin/main
gh pr list -R rozavala/apps --state merged --limit 40 --json number,title,mergedAt,files \
  --search "merged:>=$(date -d '10 days ago' +%Y-%m-%d)"
git log -1 --format='%h %cI %s' origin/main -- vps        # the newest commit that should be deployed to the server
```

Mark which merges touched the critical set (`js/sync.js`, `vps/**`, `js/auth.js`, `sw.js`, saved-progress keys or migrations). A new error that starts right after one of them is tied to it.

## Step 2: Sweep

**A. Deploys (GitHub Actions).**

```bash
gh run list -R rozavala/apps -L 20 --json workflowName,headSha,status,conclusion,createdAt \
  --jq '.[] | [.workflowName, .headSha[0:7], .status, .conclusion, .createdAt] | @tsv'
gh api repos/rozavala/apps/pages/builds/latest --jq '{status, commit, created_at, error: .error.message}'
gh api repos/rozavala/apps/commits/main --jq .sha
```

Findings: any failed `pages-build-deployment` or `Deploy VPS` run; a Pages build whose `commit` is not `main`'s SHA more than ~15 minutes after the merge; a `Deploy VPS` run missing for a `vps/**` merge; a failing `Dependabot Updates` run, if any ran.

**B. Live site serves current `main`.**

```bash
live=$(curl -s https://rozavala.github.io/apps/sw.js | grep -o "CACHE_VERSION = '[^']*'")
want=$(git show origin/main:sw.js | grep -o "CACHE_VERSION = '[^']*'")
echo "live: $live | main: $want"
diff <(curl -s https://rozavala.github.io/apps/index.html | grep -o '[A-Za-z0-9_/.-]*\.\(js\|css\)?v=[0-9A-Za-z.]*' | sort -u) \
     <(git show origin/main:index.html | grep -o '[A-Za-z0-9_/.-]*\.\(js\|css\)?v=[0-9A-Za-z.]*' | sort -u)
```

A mismatch after the Pages build finished is a finding (stale publish or CDN). Also look for shared files changed on `main` in the window without a `?v=` bump (devices keep the old file): for each `js/`/`css/` file in the timeline, its `?v=` on `origin/main` must differ from its value before the change, and all pages must agree.

**C. Sync server (read-only).** The server is `zavala-sync.service` (Node, `/opt/zavala-sync/vps/server.js`, port 3333 on `127.0.0.1`), published to the tailnet by `tailscale serve` at `https://all-options-dev.tail57521e.ts.net/`. The diag bridge is `zs-diag-push.timer` → `zs-diag-push.service` (every 15 min).

```bash
systemctl show zavala-sync.service -p ActiveState,SubState,ActiveEnterTimestamp,NRestarts,ExecMainStatus
curl -s -m 5 http://127.0.0.1:3333/api/ping
curl -s -m 5 http://127.0.0.1:3333/api/diag/health          # status, jsonl_bytes, window_hours, entries_in_window
journalctl -u zavala-sync.service --since '24 hours ago' --no-pager | wc -l
journalctl -u zavala-sync.service --since '24 hours ago' --no-pager -p warning | tail -20
systemctl show zs-diag-push.service -p Result,ExecMainStatus,ExecMainExitTimestamp
journalctl -u zs-diag-push.service --since '24 hours ago' --no-pager -p err | tail -5
systemctl list-timers zs-diag-push.timer --no-pager
tailscale serve status | grep -A1 'all-options-dev.tail57521e.ts.net (' | head -2   # / proxy http://127.0.0.1:3333
git --no-optional-locks -C /opt/zavala-sync rev-parse HEAD
git --no-optional-locks -C /opt/zavala-sync status --porcelain --untracked-files=no
df -h /opt | tail -1
```

Findings:
- The service not `active`/`running`, `NRestarts` above 0, a failed ping, or `ActiveEnterTimestamp` earlier than the last successful `Deploy VPS` run (the restart did not take).
- The deployed `HEAD` not containing the newest `vps/**` commit (`git merge-base --is-ancestor <newest vps sha> <deployed HEAD>` in the reference clone), or tracked files modified in the production checkout.
- Server warnings and errors in the journal: `[routines] merge failed`, `[diag] rotate failed`, stack traces, `EACCES`, `Cannot find module`, `EADDRINUSE`. **Journal lines can carry family data** (kid names in paths or payloads): quote them in the report only with names replaced by a role ("a kid's routines file"), and never in an issue verbatim.
- `zs-diag-push.service` `Result` not `success`, or the timer not scheduled. A disk at or above ~90%.
- The tailnet mapping for port 3333 missing.

**D. Client error reports.** The apps post errors to `POST /api/diag`; `zs-diag-push` scrubs them (profile names → `u-<hash>`, no IPs, no breadcrumb data payloads) and commits digests to the `diag` branch. Read only those. The scrub is partial: `message`, `stack`, `page`, `ua` and breadcrumb labels are kept verbatim, and an error message can quote a kid's name or typed text. Check every excerpt before it goes into a report or an issue and replace any name with a role ("a kid"); a `u-<hash>` is only as private as `DIAG_SALT` (if the server runs on the public default salt, that is itself a finding for the parent, reported without the value).

```bash
cd <scratchpad>/triage-main && git fetch -q origin diag
git log -5 --format='%h %cI %s' origin/diag
git show origin/diag:diag/latest.json        # top groups over the digest window: app, page, message, filename (with ?v=), lineno, count, users
git ls-tree --name-only origin/diag diag/ | tail -10
git show origin/diag:diag/<YYYY-MM-DD>.json  # one day's groups, for "first seen" and trends
```

For each error group: the app and page, the file and line on the version reported (map `filename?v=N` to the commit that set that version, and read the line at that commit), the first and latest day, the count and number of distinct users, and whether the line still exists on `origin/main`. An error only from an old `?v=` that main has since fixed is not a new finding. A digest that has not refreshed while `entries_in_window` is above 0 means the bridge is failing (C). `/api/diag/health` with `entries_in_window` at 0 for days can also mean the devices are not reaching the server: check the ping first.

**E. Privacy and content hygiene on new commits** (the window's diff on `main`):
- Files added under `tests/fixtures/`, `data/` (tracked) or image folders: confirm they hold invented data only. Never open a file that looks like real family data any further than needed to say so; report it to the parent directly instead of in an issue.
- `content-guidelines.md` changed in the window: always a finding for the parent.
- Restricted-word grep (the pattern in `CONTRIBUTING.md`) over the lines added in the window; judge each hit in context.

For each candidate finding capture: the most recent occurrence (verbatim, scrubbed), first appearance in the window, frequency, the affected app or file, and a copy-pasteable verification command.

## Step 3: Classify Every Finding

| Class | Test | Proposed label |
|---|---|---|
| **OUTAGE** | Sync server down, deploy failed, live site not serving `main`, a page that does not load | `bug`, `system` — highest priority, tell the parent at once |
| **PROGRESS** | Saved progress could be lost, overwritten or not synced; a migration gap | `bug`, `system` |
| **KIDS** | A kid can see content-specific or inappropriate text, or a content-rule breach; family data in the public repo | `bug` — tell the parent directly; never quote the content or the data in the issue |
| **BROKEN** | An error kids hit in an app (diag group), a feature that does not work on iPad/phone | `bug`, `existing-app` |
| **DEBUGGABILITY** | The diag bridge, journal or health endpoint stops telling the truth | `system` |
| **HYGIENE** | Missed `?v=` bump, noisy logs, dead code, stale docs | `existing-app` or `system`, low priority |
| **NOT WORTH IT** | The fix would add more mechanism than the problem costs (a one-off error, a self-healing blip) | Propose won't-fix; record the reason |

## Step 4: Origin, Prior Art and Dedup

- **Origin:** tie each finding to a commit or PR from the Step 1 timeline, or say "no clear origin".
- **Prior art:** `gh issue list -R rozavala/apps --state all --search "<app or component>"` and `gh pr list --state all --search "..."`; memory too.
- **Dedup:** an open issue on the same topic gets a comment; a recently closed one with the same fingerprint is proposed for reopening; only a truly new root cause gets a new issue.

## Step 5: Present for Approval — STOP HERE

No `gh` writes until the parent approves. Lead with a two-line health summary (site, server, deploys, error count), then Step 0's results, then one table:

```
| # | Class | Finding | App / component | First seen | Count | Origin | Proposed action |
```

Order: OUTAGE → PROGRESS → KIDS → BROKEN → DEBUGGABILITY → HYGIENE → NOT WORTH IT. Under the table, for each finding: a scrubbed excerpt (8 lines at most) and the exact issue body you would file. Ask: "File all, a subset, or none? Won't-fix proposals need your OK too."

## Step 6: File After Approval

Issue body (HEREDOC): Summary · Most recent occurrence · First appearance · Frequency · Why it matters (what a kid or parent experiences) · Likely origin · Prior art (or "none found") · **Verify it's still live** (exact command) · Proposed next step. Apply the labels. No family data, no secrets, no `@`-mentions. Footer: `*Filed by /triage on <date>.*` Then write the last-run file.

## What NOT To Do

- Never write, fetch, reset or `npm` in `/opt/zavala-sync`; never read its `data/`; never list its untracked files.
- Never restart or reload the sync service or the diag timer, and never call a server endpoint that writes.
- Never read raw diag entries when the scrubbed digest answers the question; never copy a kid's name or data into an issue.
- Never print secrets; key names and lengths only.
- Never file without parent approval, a verbatim (scrubbed) excerpt and a verification command.
