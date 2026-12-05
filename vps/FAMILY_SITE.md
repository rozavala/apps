# apps.rozavala.com — the extended-family site

*Un sitio para los abuelos, tíos y primos: cada uno entra con su cuenta de Google y comparten un árbol familiar propio, aparte del de la casa.*

The same server code as the household sync server (`vps/server.js`), run a
second time as `zavala-family.service` with `ZS_SITE=family`, its own port
(3360) and its own data folder. A Cloudflare Tunnel publishes it as
`https://apps.rozavala.com`, and Cloudflare Access (Google login) stands in
front of it. It follows the pattern of `casas.rozavala.com`.

What the family gets:

- **A hub page** (`familia.html`, served at `/`): a greeting with their name
  (they can change it), cards for the apps an admin turned on, link cards
  (Casas, https://casas.rozavala.com, to start), "Próximos cumpleaños"
  (the family's birthdays in the next 30 days, from the tree), and who is
  in the family. Spanish first, English with one tap.
- **One family roster**: everyone in the family, whether they sign in or
  not (the grandchildren too), so an app can sign everyone up (a summer
  tennis tournament, say). Each member has a stable id (`p` + 12 hex
  digits) that apps key their data by, and may be tied to a person in the
  tree (for the birthday).
- **Árbol familiar**: a family tree that is theirs, not the household's.
  The first time, it asks who they are in the tree, with the search already
  filled in with the name they gave on the hub (living people first); it
  links only when they tap themselves. An admin can link an email to a
  person in the tree beforehand (Árbol → Administrar → Vincular por
  correo), and then the tree starts from that person on their first visit,
  with no question.
- **An admin panel** on the hub (admins only): turn catalog apps on or off,
  edit the link cards, and the members: add one (search the tree by name;
  the name starts as the tree's), rename, change their tree person,
  give an email they will sign in with, remove.

The household server is unchanged: with `ZS_SITE` unset it starts exactly as
before (port 3333, `../data`, tailnet only).

## Security model

- **Every request is checked.** `vps/cf-access.js` verifies the Cloudflare
  Access JWT on every request, static files included: the
  `Cf-Access-Jwt-Assertion` header, or the `CF_Authorization` cookie.
  RS256 only, against the team's keys at
  `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs` (kept an hour,
  fetched again when a token names an unknown key, at most every 30 s). It
  checks the signature, `aud` (the application's AUD tag), `iss`, `exp` and
  `nbf` (a minute of skew) and a non-empty `email`. No valid token: 403,
  before any routing. An email header on its own is never trusted.
- **Fails closed.** The server refuses to start in family mode without
  `CLOUDFLARE_ACCESS_TEAM`, `CLOUDFLARE_ACCESS_AUD` and `DATA_DIR`, if
  `DATA_DIR` is the household's `data/`, if `PORT` is 3333, or if `ZS_SITE`
  has any value other than `family` (a typo never starts the household
  server where the family one was meant to run).
- **Only what it needs.** `/api/kids…` (sync), `/api/files/arbol/…` (the
  tree's photos, documents and voice notes), `/api/ping`, `/api/me`,
  `/api/family/people`, `/api/family/config`, `/api/family/links`,
  `/api/family/members` and `/api/family/tree-search`. No media, photo reading,
  diag, calendars, scores, market, `/private` or profiles.
- **Who may write what.**
  - A person writes only their own bucket (`DATA_DIR/<their id>/`).
  - The shared bucket (`_household`) takes only the items of an enabled
    catalog app (for Árbol: `family_tree` and its pieces). Every write there
    keeps the copy it replaces in `DATA_DIR/.history/` (the last 10 of each),
    because the tree is one document with many writers.
  - Emptying the tree, changing the settings, and deleting a photo or a
    recording someone else added are for admins (`FAMILY_ADMINS`). Anyone
    may delete what they added themselves.
  - The email links (`/api/family/links`, email → a person in the tree) are
    for admins only, to read as well as to change. A person gets only their
    own link, as `treeId` in `/api/me` and in the page's `zs-family` tag;
    nobody else's email ever reaches them. Emails follow the login's rule
    (trimmed, lower case, one `@`, no spaces, at most 254 characters), a tree
    id is 1–40 letters, digits, `_` or `-`, and there are at most 500 links.
  - The members (`POST /api/family/members`, `PUT`/`DELETE
    /api/family/members/<id>`) and the tree search behind them are for
    admins only. Someone who signs in is not removed there (that is
    Cloudflare Access's job), and their login email is not changed there.
    One member per tree person and per email.
  - Nobody writes a member's data but the member themselves (when they
    sign in). A hook for "a parent may act for their own kids" is in
    `mayActFor()` in `vps/family-site.js`, off unless the service has
    `FAMILY_PARENTS_ACT_FOR_KIDS=1`: then a member who does not sign in
    may have their data written by a signed-in person whose tree person
    (as an admin set it: the roster or an email link) is a parent of
    theirs in the tree. It is off because the tree itself (who is whose
    parent) can be changed by anyone signed in.
  - `/api/family/people` gives everyone the roster: id, name, `signsIn`,
    `treeId` and `birthday` (`{ m, d, y? }`). Emails, admin flags and
    dates are added for admins only. The birthday is no secret beyond
    the tree, which everyone signed in can already read.
  - Everyone signed in can read everything (shared stats, the tree).
- **Names are checked** (`vps/kids-store.js`, both servers): a kid or app
  name never has `/`, `\`, NUL, a control character or `..`, and never
  starts with a dot.
- **Static files are an exact list**, worked out at start from the hub page
  and the catalog pages' own `<script>`/`<link>` tags (`js/`, `css/`,
  `icons/` only). `/` is the hub; an app page is served only while it is
  turned on. Never `vps/`, any data folder, `.git`, dotfiles or a directory
  listing. A file path is never built from the request.
- **No service worker** on this site (`js/pwa.js`): every request must pass
  Access, and a cached page would outlive a sign-out. It is online-only.
- **The port is the family site's alone.** 3334 is taken on the DEV box by
  the private Finance app; the first install pointed the tunnel at it and
  the family service could not start (EADDRINUSE), so the tunnel reached
  Finance instead. Before installing or changing the port, check that
  `ss -tlnp | grep ':3360 '` prints nothing, and after starting check that
  the listener on 3360 is `zavala-family.service` before starting the tunnel.
- **Loopback only** (127.0.0.1:3360): the tunnel is the way in. The unit
  file also makes the household's `data/`, `private/`, `vps/.env` and `.git`
  invisible to this process.
- **People.** The account is the verified email. `DATA_DIR/_people.json`
  maps it to a stable id (`p` + 12 hex digits), a display name and a
  language; a person is added on their first visit. On that first visit
  they become a member an admin added before, if there is one for them
  (the member's email, else an email link to the member's tree person),
  and take that member's id: one member, never two. Emails are shown only
  to admins. Who can sign in at all is decided by the Access policy.
- **Birthdays** come from the tree, read on the server
  (`vps/family-tree.js`) and kept in memory until the tree's manifest
  `ts` changes. Only the BIRT event counts; a day and a month are needed
  (the year is optional). "About" dates keep the day and month; before,
  after, between, a year alone, or a date like 03/06/1986 that reads two
  ways give none.

## Data

```
/opt/zavala-sync/data-family/
  _people.json          email -> { id, name, lang, createdAt }
  _config.json          apps on/off, link cards
  _file_owners.json     photo/recording id -> who added it
  _links.json           email -> a person in the tree (admins' links)
  _members.json         the roster's own entries: id -> { name, treeId?, email?, createdAt }
  _household/           the shared tree (family_tree*.json) and files/ (photos, recordings)
  p<id>/                each person's own app data
  .history/             the last 10 copies of each shared item
```

Back it up like `data/`. It is untracked in the checkout (and ignored by
`.gitignore`), so the deploy's `git reset --hard` never touches it.

## Install (once)

The commands below are plain shell commands: run them in a terminal on the
DEV box. A leading `!` (for example `! sudo systemctl status zavala-family`)
is only for running a command from the Claude Code prompt; leave it out in
a terminal.

1. **Files the site serves.** The production checkout is sparse; the root
   pages, `js/` and `css/` are already there. Add the icons:

   ```bash
   git -C /opt/zavala-sync sparse-checkout add /icons/
   ```

2. **Data folder** (before the service's first start: the unit's
   `ReadWritePaths=` names it, and systemd fails with `226/NAMESPACE` when it
   is missing).

   ```bash
   sudo install -d -o rozavala -g rozavala -m 700 /opt/zavala-sync/data-family
   ls -ld /opt/zavala-sync/data-family      # drwx------ rozavala rozavala
   ```

3. **Settings** (`/etc/zavala-sync/family.env`, root-owned, `chmod 600`).
   Put in your values for the three `<…>` (the team name is the part before
   `.cloudflareaccess.com`; the AUD is the Access application's Application
   Audience tag). The file is made empty and private first, so it is never
   readable while it is written:

   ```bash
   sudo touch /etc/zavala-sync/family.env
   sudo chmod 600 /etc/zavala-sync/family.env
   printf '%s\n' \
     'CLOUDFLARE_ACCESS_TEAM=<team name>' \
     'CLOUDFLARE_ACCESS_AUD=<AUD tag>' \
     'FAMILY_ADMINS=<admin email>,<another admin email>' \
     | sudo tee /etc/zavala-sync/family.env >/dev/null
   sudo chown root:root /etc/zavala-sync/family.env
   sudo chmod 600 /etc/zavala-sync/family.env
   sudo ls -l /etc/zavala-sync/family.env       # -rw------- 1 root root
   sudo grep -c '=' /etc/zavala-sync/family.env  # 3 (counts lines, prints no values)
   ```

   (`sudo install -m 600 /dev/stdin <file>` does not work here: it fails with
   "install: No such file or directory".)

   Then check that the household server's settings set none of `PORT`,
   `DATA_DIR` or `ZS_SITE`: it now reads `PORT` and `DATA_DIR` from its service
   environment (`vps/.env` cannot move it; it is read after them), and
   `ZS_SITE` would switch it to the family site. This counts the lines without
   printing any value; both must print `0`:

   ```bash
   sudo grep -cE '^(PORT|DATA_DIR|ZS_SITE)=' /etc/zavala-sync/env
   grep -cE '^(PORT|DATA_DIR|ZS_SITE)=' /opt/zavala-sync/vps/.env
   ```

4. **The server.**

   ```bash
   sudo cp /opt/zavala-sync/vps/deploy/zavala-family.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now zavala-family.service
   journalctl -u zavala-family.service -n 20     # "Zavala family site running on 127.0.0.1:3360"
   curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3360/   # 403: no Access token
   ```

5. **Deploys.** The deploy workflow restarts `zavala-family.service` when it
   is installed, with `sudo -n`. Add a sudoers entry like the household one.
   It is written under a name with a dot first (sudo skips such files in
   `/etc/sudoers.d`), checked with `visudo -cf`, and only then renamed into
   place, so a typo can never lock sudo:

   ```bash
   printf '%s\n' 'rozavala ALL=(root) NOPASSWD: /usr/bin/systemctl restart zavala-family.service' \
     | sudo tee /etc/sudoers.d/zavala-family.new >/dev/null
   sudo chown root:root /etc/sudoers.d/zavala-family.new
   sudo chmod 440 /etc/sudoers.d/zavala-family.new
   sudo visudo -cf /etc/sudoers.d/zavala-family.new \
     && sudo mv /etc/sudoers.d/zavala-family.new /etc/sudoers.d/zavala-family
   sudo ls -l /etc/sudoers.d/zavala-family      # -r--r----- 1 root root
   sudo -n -l /usr/bin/systemctl restart zavala-family.service   # prints the command: allowed
   ```

   If `visudo -cf` reports an error, nothing changed; remove the draft with
   `sudo rm /etc/sudoers.d/zavala-family.new`.

   Without it the deploy still succeeds, with a warning, and the family site
   keeps running the code it started with.

6. **Cloudflare** (dashboard, as for casas.rozavala.com):
   - a tunnel with the public hostname `apps.rozavala.com` → `http://127.0.0.1:3360`;
   - a self-hosted Access application for `apps.rozavala.com` with the Google
     login and an Allow policy listing the family's emails;
   - copy its AUD tag into `family.env` (step 3), then
     `sudo systemctl restart zavala-family.service`.

7. **The tunnel** (a user unit, like `house-cloudflared.service`):

   ```bash
   mkdir -p ~/.local/state/zavala-family
   install -m 600 /dev/null ~/.local/state/zavala-family/cloudflared.env
   # edit it: TUNNEL_TOKEN=<the tunnel's token>
   cp /opt/zavala-sync/vps/deploy/zavala-family-cloudflared.service ~/.config/systemd/user/
   systemctl --user daemon-reload
   systemctl --user enable --now zavala-family-cloudflared.service
   ```

8. Open https://apps.rozavala.com, sign in, and set your name. As an admin,
   open Árbol familiar → Administrar to import the family's GEDCOM file.

## Everyday

- **Someone new:** add their email to the Access policy. They appear in
  `_people.json` on their first visit. To spare them the "who are you in the
  tree?" question, link their email to their person in Árbol → Administrar →
  Vincular por correo before they come (it can be changed or removed there;
  a link they or an admin later make in the tree itself wins).
- **The roster:** hub → Ajustes → Miembros de la familia. Add everyone,
  grandchildren included: search their name in the tree and save. For
  someone who will sign in, add the email they use; when they first come
  in, they are that member. Tie yourself and anyone who already signed in
  to their tree person with Editar, so their birthday shows.
- **Someone leaves:** remove them from the Access policy. Their data stays.
- **A new admin:** add the email to `FAMILY_ADMINS`, restart the service.
- **Turn the site off:** `systemctl --user stop zavala-family-cloudflared.service`
  (the server keeps running on loopback, unreachable).
- **A tree change to undo:** the last 10 copies of each tree piece are in
  `DATA_DIR/.history/_household/`. Copy a manifest (`family_tree`) and its
  pieces with the same `ts` back into `_household/`.

## For developers

- Code: `vps/family-site.js` (routes, people, roster and members, settings, email links, static list),
  `vps/family-tree.js` (the shared tree read on the server: names, birthdays, parents),
  `vps/cf-access.js` (JWT), `vps/kids-store.js` (sync storage, shared with
  the household server).
- The catalog of apps the site can offer is `CATALOG` in
  `vps/family-site.js`: an app's page, its titles, and the shared items it
  may write. Its page must work with `js/auth.js`'s family mode (the active
  user is the signed-in person, keyed by id via `zsUserKey`).
- Client: `js/auth.js` (`zsFamilySite`, `zsFamilyMe`, `zsUserKey`),
  `js/sync.js` (same-origin server, only the person's data),
  `js/nav.js` (home is `/`), `js/pwa.js` (no service worker),
  `js/timer.js` and `js/off-hours.js` (off), `js/familia.js` (the hub).
- Tests: `tests/unit/cf-access.spec.js`, `tests/unit/family-site-server.spec.js`,
  `tests/unit/family-members-server.spec.js`, `tests/unit/family-tree.spec.js`,
  `tests/unit/kids-store.spec.js`, `tests/e2e/familia.spec.js`,
  `tests/e2e/arbol-family.spec.js`.
  `tests/helpers/fake-access.js` stands in for Cloudflare Access.
- Árbol's "who am I" (`meId()` in `js/arbol.js`): the tree's own link
  (`cfg.map[<person id>]`) first; on this site, while there is none, the
  admin's email link (`treeId`) if that person is in the tree. The email link
  is not copied into the tree: that would push the whole tree as the person
  on their first visit, just to repeat what the server knows, and a changed
  or removed email link would no longer take effect.
- Árbol's tree may hold people and families added by hand (`man: 1`).
  `merge()` in `js/arbol-store.js` keeps them across a GEDCOM re-import,
  with their ids, and puts their links back on both sides; see its
  comment.
