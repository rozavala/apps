---
name: handoff
description: End-of-session handoff for the Zavala Serra Apps suite (rozavala/apps). Saves durable learnings to memory, then prepares a concise copy-paste prompt for a fresh session (open PRs and their merge order, unpushed work in scratchpad clones, running previews, sync server and site state, questions waiting on the parent, next steps), so you can /clear and continue without losing context. Use when wrapping up a session, before /clear, or when the user asks for a handoff.
argument-hint: "[optional: a focus note, e.g. 'emphasize the Árbol PR stack']"
disable-model-invocation: true
---

# Session Handoff Skill — Zavala Serra Apps

Wrap up cleanly: **(1)** flush durable learnings into memory, **(2)** prepare a self-contained handoff prompt, **(3)** hand it back with instructions to `/clear` and paste.

> `/clear` is a built-in, user-only command; an agent cannot run it. This skill does everything up to the clear.

## Phase 1 — Flush learnings to memory

Memory dir: `~/.claude/projects/-opt-zavala-sync/memory/` (sessions start in `/opt/zavala-sync`; index: `MEMORY.md`). It exists: write directly.

Scan the session for **durable, non-obvious** learnings that memory does not already hold:

- **`user`** — the parent's preferences and rules (how they want PRs titled, what they approve, content and privacy rules they stated).
- **`feedback`** — corrections or confirmed approaches, each with **Why:** and **How to apply:**.
- **`project`** — state that the repo does not record: an app's agreed scope, a decision the parent made, a dated plan. Convert relative dates to absolute ones (the family is on Pacific time).
- **`reference`** — where things live (the diag branch, service names, URLs).

For each candidate:

1. **Dedup first** (`grep -ril <keyword> <memory-dir>`); update an existing file rather than adding a near-duplicate. Delete memories that proved wrong.
2. **Don't save what the repo records**: code structure, git history, `CLAUDE.md`, `CONTRIBUTING.md`, `content-guidelines.md`, these skills.
3. **No family data in memory beyond what the parent has asked you to keep**, and never a secret.
4. **Format:** frontmatter (`name`, `description`, `metadata.type`), then the fact; `[[name]]` links to related memories.
5. **Update `MEMORY.md`**: one line per memory, no content in the index.

Be selective: a few high-signal memories beat padding. If nothing durable surfaced, say so and write nothing. Then the **compile-pass**: for each mistake this session made and corrected, decide whether it belongs as a rule in a `.claude/skills/*/SKILL.md` step (propose it as a PR in the next session; list it in the handoff), as a memory, or nowhere.

Print a one-line list of **created / updated / deleted** memory files.

## Phase 2 — Prepare the handoff prompt

Compose a **concise, self-contained** prompt the next session can act on at once. It complements memory: focus on **live state and next actions**. Verify every claim now, read-only, before writing it:

```bash
gh pr list -R rozavala/apps --state open --json number,title,headRefName,baseRefName,mergeable
gh pr list -R rozavala/apps --state merged --limit 10 --json number,title,mergedAt
gh issue list -R rozavala/apps --state open --limit 30 --json number,title,labels
for d in <scratchpad>/*/; do [ -d "$d/.git" ] && echo "$d: $(git -C "$d" branch --show-current) $(git -C "$d" status --porcelain | wc -l) dirty, $(git -C "$d" rev-parse -q --verify @{u} >/dev/null && echo "$(git -C "$d" log --oneline @{u}.. | wc -l) unpushed" || echo "NO UPSTREAM, $(git -C "$d" log --oneline origin/main.. | wc -l) commits not on main")"; done
ss -tlnp 2>/dev/null | grep -E '127\.0\.0\.1:(8[01][0-9]{2})' # previews / test servers this session left running
tailscale serve status                                         # a mapping left by tools/preview.sh --tailnet
systemctl show zavala-sync.service -p ActiveState,ActiveEnterTimestamp; curl -s -m 5 http://127.0.0.1:3333/api/ping
gh run list -R rozavala/apps -L 5 --json workflowName,conclusion,headSha,createdAt
```

Include, where applicable:

- **One-line context**: what this session worked on.
- **Open PRs**: number, title, state (reviewed? suite stamp? approved?), stacks and the agreed merge order, and whether a PR touches `vps/**` (it deploys the sync server when merged).
- **Unpushed or uncommitted work**: scratchpad clones disappear on reboot and the next session gets a new scratchpad, so push branches first or name exactly what will be lost.
- **Things left running**: preview servers, test servers, `tailscale serve` mappings, background agents. Stop them before handing off, or say why they stay.
- **Live state**: sync server up or down; the last Pages build and Deploy VPS run; anything the parent was told to watch.
- **Questions waiting on the parent**: merges to approve, content decisions, scope choices.
- **Next steps**, prioritized (1–3).
- **Already decided / don't re-derive**, with `[[memory-name]]` pointers.

Keep it to a screenful, bulleted. If `$ARGUMENTS` is present, weight the handoff toward that focus. No family data and no secrets in the prompt.

**Write the prompt to** `~/.cache/zavala-apps/last-handoff.md` (outside the repo and the production checkout; never write it under `/opt/zavala-sync`; `mkdir -p ~/.cache/zavala-apps` first). Overwrite the previous one.

## Phase 3 — Hand back for /clear

Print, in order:

1. The memory-flush summary.
2. The handoff prompt **inside a single fenced code block**.
3. **"Memory saved + handoff written to `~/.cache/zavala-apps/last-handoff.md`. Run `/clear`, then paste the block above into the fresh session."**

Do not call `/clear`. Do not start new work after this.

## Important rules

- **No code, PR, merge or server changes in this skill**, and nothing under `/opt/zavala-sync`. If a clone has uncommitted work, the handoff *reports* it; it does not commit, stash or discard it.
- **Verify before asserting**: a wrong PR state or merge order in the handoff costs the next session more than a missing line.
- **Don't over-save.** The memory index loads every session.
