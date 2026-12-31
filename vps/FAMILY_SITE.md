# zavalaguzman.com — the extended-family site

*Un sitio para los abuelos, tíos y primos: cada uno entra con su cuenta de Google y comparten un árbol familiar propio, aparte del de la casa.*

The same server code as the household sync server (`vps/server.js`), run a
second time as `zavala-family.service` with `ZS_SITE=family`, its own port
(3360) and its own data folder. A Cloudflare Tunnel publishes it as
`https://zavalaguzman.com`, and Cloudflare Access (Google login) stands in
front of it. It follows the pattern of `casas.rozavala.com`.

What the family gets:

- **A hub page** (`familia.html`, served at `/`), a front door a
  grandparent understands at a glance (see **The hub's front door** below):
  a one-line greeting with their first given name in the top bar (the
  family's own name for them, see **Names**; nobody is asked for one); then
  "Un día como hoy", big; "Ponme recuerdos"; three big choices, **Ver**,
  **Escuchar** and **Personas**, each opening its places in place; the
  Navidad and Tenis cards, soonest first (one that is over is not shown) and
  the song of the day; then, quieter, the family photo an admin chose (a
  wide photo of everyone together, with a caption like "Panguipulli, enero
  de 2020"; see "The family photo" below), "Más" (the apps in no choice and
  the link cards: Casas, https://casas.rozavala.com, to start), the install
  hint and the settings. The roster is not listed on the hub (only in the
  admins' settings). Spanish first, English with one tap.
- **One family roster**: everyone in the family, whether they sign in or
  not (the grandchildren too), so an app can sign everyone up (a summer
  tennis tournament, say). Each member has a stable id (`p` + 12 hex
  digits) that apps key their data by, and may be tied to a person in the
  tree (for the birthday). Guests ("invitados", see **Invitados** below)
  are on it too, apart: people an event invites who are not of the family
  itself.
- **Árbol familiar**: a family tree that is theirs, not the household's.
  The first time, it asks who they are in the tree, with the search already
  filled in with their name (see **Names**; living people first); it
  links only when they tap themselves. An admin can link an email to a
  person in the tree beforehand (Árbol → Administrar → Vincular por
  correo), and then the tree starts from that person on their first visit,
  with no question.
- **Tenis** (`tenis.html`, off until an admin turns it on): the summer
  doubles tournament. Everyone on the roster is listed; each person says
  whether they play, their level (1–5), the days they can't and a note,
  for themselves and their own kids. The organizer makes balanced pairs,
  groups and a one-court schedule, publishes them, and the players enter
  the results. While it is on and the tournament is under way or at most
  14 days off, the hub shows a card with the next match (or "sign up").
  See "Tenis" below.
- **Navidad** (`navidad.html`, off until an admin turns it on): the
  Christmas nativity play and lunch. The cast like the family's poster
  (round costume pictures by group, "Nombre (edad)" and the role) with
  each role's costume checklist (falta / "lo saco de <closet>" / listo); the script, with "Mis
  líneas" and a practice mode (the cue, then "Ver mi línea"); and the day:
  date, place, program, who comes (sí / no / quizás) and who brings what.
  From 30 days before until the day, the hub shows a card with the
  person's and their kids' roles, costume progress and a quick answer.
  See "Navidad" below.
- **Canciones y poemas** (`cancionero.html`, internal id `cancionero`, off until an admin turns it on): the
  family's songs and poems. A searchable list (songs or poems, occasions
  like cumpleaños or sobremesa); each song with its chords over the
  syllables, transposition, a capo, the guitar box and piano keys of every
  chord (tap to hear), "Tocar acordes" to practise along, the melody on a
  staff, recordings (audio or video), a music-stand mode and printing.
  Anyone signed in adds and edits. While it is on and has a song, the hub
  shows "Canción del día" (on someone's birthday, a song tagged
  cumpleaños). See "Cancionero" below.
- **Recuerdos** (`recuerdos.html`, internal id `recuerdos`, off until an
  admin turns it on): one timeline of the family's memories, newest first,
  by decade and year: the moments of the digitized home-video tapes (each
  plays on the page, with the moment before and after on the same tape and
  "Abrir la cinta en Google Fotos"), the family's photo albums (the Google
  Photos shared albums of the days the whole family, or most of it, was
  together: anyone adds one with "Agregar un álbum"; each opens in a sheet
  with its cover, who was there and "Abrir el álbum en Google Fotos") and
  the dated recordings of Canciones y poemas (while that app is on). Search
  (accents don't matter), filters by kind, person, place and occasion (in
  the address, so a filtered view can be shared). While it is on, the
  hub's memories card becomes "Un día como hoy" (a memory of this day in a
  past year, else this month, else one of the day) and opens it in
  Recuerdos. See "Recuerdos" and "Álbumes de fotos" below.
- **Álbumes de fotos** (`albumes.html`, internal id `albumes`) is part of
  Recuerdos now: while Recuerdos is on, the albums are on with it and
  Álbumes is not an app of its own (no card, no switch), and its old
  address leads to the albums in Recuerdos. Its old switch still counts
  only where Recuerdos is off. See "Álbumes de fotos" below.
- **Patrón de lancha** (`patron-lancha.html`, internal id `patron`, off
  until an admin turns it on): the household's study app for Chile's
  recreational boat licence exam (Patrón Deportivo de Bahía, DIRECTEMAR):
  learn, practise, spaced review, a mock exam and progress. For the boat at
  Panguipulli. Each person's progress is their own: the page keeps it under
  `zs_patron_<their id>` and `js/sync.js` saves it on this server as their
  own item (`p<id>/patron.json`, written only by them), so it follows them
  from phone to computer. On this site its arrow says "Familia" and goes
  back to the hub, and it does not use the household's Repaso.
- **Recetas** (`recetas.html`, internal id `recetas`, off until an admin
  turns it on): the family's recipes. Each has its title, whose recipe it
  is, the ingredients and the steps, optionally its story, portions, time,
  occasions and people from the roster, and photos of the dish and of the
  handwritten card. A photographed card alone is enough ("Falta
  escribirla": anyone types it in later). Search (accents don't matter),
  tags, a portions control that scales only what reads safely, ingredients
  to tick off, "Cocinar" (one step at a time, large, the screen kept awake)
  and printing. Not for people limited to a circle. See "Recetas" below.
- **¿Cuánto sabes de la familia?** (`trivia.html`, internal id `trivia`,
  off until an admin turns it on): a quiz made from Recuerdos and the
  family tree (the year, the place, who was there, who said it, how two
  people are related), on one phone or "En la mesa" for a TV or an iPad.
  Not for people limited to a circle. Not the household's Trivia Familiar.
  See "Trivia" below.
- **An admin panel** on the hub (admins only): the family photo (upload,
  caption, focus, remove), turn catalog apps on or off,
  edit the link cards, and the members: add one (search the tree by name;
  the name starts as the tree's), rename, give a nickname (what the family
  calls them, up to 20 characters: shown next to the name in the hub's
  list, Navidad and Tenis, and found by the member search), change their
  tree person, give an email they will sign in with, remove.
- **Actividad** (`actividad.html`, for the site's organizer only:
  `FAMILY_STATS_VIEWERS`, else the admins): who comes in, how often, for
  how long (estimated) and what they open; the latest visits, and the time spent
  in each app; a link on the hub, just above the settings.
  Everyone else gets a 404 and sees no link. The hub's footer says, for
  everyone, that the site notes which pages are visited and that only the
  organizer sees it. See "Actividad" below.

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
  `/api/family/members`, `/api/family/tree-search`, `/api/family/circulos` and
  `/api/family/preview` (admins; see "Círculos") and, while Tenis is
  on, `/api/family/tenis/…` (while Navidad is on, `/api/family/navidad/…`; while Cancionero is on, `/api/family/cancionero/…`; while Recuerdos, or the old Álbumes switch, is on, `/api/family/albumes/…`; while Recuerdos is on, `/api/family/recuerdos…`; while Recetas is on, `/api/family/recetas/…`; while the quiz is on, `GET /api/family/trivia…`), `/api/family/seen` (the pages' beacon for Actividad) and, for
  Actividad's viewers only, `/api/family/activity…` (a 404 for everyone else). No media, photo reading,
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
    `treeId`, `birthday` (`{ m, d, y? }`), `nick` (set by an admin; a
    person's own is in `/api/me` too), and for a guest `guest: true` and
    `host` (a roster id). The family comes first, then the guests. Emails, admin flags and
    dates are added for admins only. The birthday is no secret beyond
    the tree, which everyone signed in can already read.
  - Everyone signed in can read everything (shared stats, the tree), except
    a member an admin limited to some circles, and someone still waiting
    for an admin: see **Círculos** below.
- **Names are checked** (`vps/kids-store.js`, both servers): a kid or app
  name never has `/`, `\`, NUL, a control character or `..`, and never
  starts with a dot.
- **Static files are an exact list**, worked out at start from the hub page
  and the catalog pages' own `<script>`/`<link>` tags (`js/`, `css/`,
  `icons/` only), plus the app's manifest and icons (`familia.webmanifest`,
  see "Instalar como app"). `/` is the hub; an app page is served only while it is
  turned on. Never `vps/`, any data folder, `.git`, dotfiles or a directory
  listing. A file path is never built from the request.
- **No service worker** on this site (`js/pwa.js`): every request must pass
  Access, and a cached page would outlive a sign-out. It is online-only,
  installed as an app too (see "Instalar como app").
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
  Someone the Access policy lets in whom nobody expected (no member with
  their email, no email link, not an admin) gets nothing until an admin
  says what they may see: a "Falta que te den acceso" page and a 403 on
  every API ("Esperando acceso", see **Círculos**). Everyone already in
  `_people.json` before Círculos keeps their access.
- **Names** come from the family's own data, worked out on every request
  (`nameOf()` in `vps/family-site.js`), the same in the hub's greeting and
  people list, the birthdays, Tenis, Árbol and the page's `zs-family` tag:
  1. the roster member's name (an admin set it, or it is the tree name of
     the person an admin picked); else
  2. the tree person the email is linked to (Vincular por correo), as the
     tree has it (given names and surname); else
  3. the name stored in `_people.json`: one chosen on the hub before it
     stopped asking, or one made from the email ("tio.pedro@…" → "Tio").
  The hub greets with the first given name ("Hola, Pedro"; a family title
  stays with it: "Hola, Tía Carmen") and lists the full one. Only admins
  change names (hub → Ajustes → Miembros de la familia → Editar), and the
  new name shows on that person's next page load. `PUT /api/me` changes
  only the language: a `name` in it gets a 400 ("names are set by an
  admin"), so a page from before this change says it was not saved rather
  than seeming to save. `_people.json` is not rewritten: a name someone
  chose there stays in the file and shows only while they have neither a
  member nor an email link.
- **Birthdays** come from the tree, read on the server
  (`vps/family-tree.js`) and kept in memory until the tree's manifest
  `ts` changes. Only the BIRT event counts; a day and a month are needed
  (the year is optional). "About" dates keep the day and month; before,
  after, between, a year alone, or a date like 03/06/1986 that reads two
  ways give none.

## Data

```
/opt/zavala-sync/data-family/
  _people.json          email -> { id, name, named, lang, createdAt, waiting? } (name: see "Names"; waiting: see "Círculos")
  _config.json          apps on/off, link cards, the hub photo's caption and focus
  _hub/photo.<ext>      the hub's family photo (jpg, png or webp); photo.prev.<ext>: the one before it
  _hub/photo.json       { ext, etag, size, at } of the photo shown
  _file_owners.json     photo/recording id -> who added it
  _links.json           email -> a person in the tree (admins' links)
  _members.json         the roster's own entries: id -> { name, nick?, treeId?, email?, guest?, host?, circles?, createdAt }
                        (circles: the ids of the circles that member sees; no circles: everything; see "Círculos")
  _circulos.json        the circles: { v: 1, circles: { <id>: { name, people, include, exclude, albums } } } (see "Círculos")
  _tenis/<year>.json    the tennis tournament of that year (see "Tenis")
  _navidad/<year>.json  that year's Christmas play and lunch (see "Navidad")
  _navidad/files/<id>.<ext>      its poster pictures (jpg, png, webp)
  _cancionero/songs/<id>.json   one song or poem each (see "Cancionero")
  _cancionero/files/<id>.<ext>  their recordings (audio and video)
  _albumes/albums/<id>.json      one photo album each (see "Álbumes de fotos"; shown in Recuerdos)
  _albumes/covers/<id>.<ext>     their cover pictures (jpg, png, webp)
  _recuerdos/videos/<tape id>.json   one home-video tape each: its moments (see "Recuerdos"); written by hand
                                     (and by an admin's edit or approval on the page)
  _recuerdos/clips/<name>.mp4        the moments' video clips
  _recuerdos/posters/<name>.jpg      their still pictures
  _recuerdos/voces/<dicho id>.m4a    a dicho's own audio, AAC mono (optional; tools/build-recuerdos-voces.js
                                     cuts them, see "Voces"); <dicho id>.json beside it: the stretch it was cut
                                     for; old/: files cut again, moved aside (never deleted)
  _recuerdos/transcripts/<tape id>.txt  what is said on each tape (Whisper, "H:MM:SS text" lines; optional);
                                     searched on the server, never sent to a browser (see "Recuerdos")
  _recuerdos/suggestions/<id>.json   the family's suggestions waiting for review; archive/: the reviewed ones
  _recuerdos/notas/<memory id>.json  the family's notes under a memory ("Lo que recuerda la familia"); history/_notas/<memory id>/: before each write (the last 30)
  _recuerdos/history/<tape id>/      the tape file before each edit or approval (the last 30)
  _recuerdos/people.json             display names for people whose tree name is wrong or too long (optional)
  _recuerdos/history/_people/        people.json before each admin's change (the last 30)
  _recetas/recipes/<id>.json     one recipe each (see "Recetas")
  _recetas/photos/<32 hex>.<ext> its photos (jpg, png, webp), <32 hex>.json beside each: who sent it, when
  _activity/<YYYY-MM-DD>.jsonl   what was opened that Pacific day, one event a line (see "Actividad"); kept ~400 days
  _household/           the shared tree (family_tree*.json) and files/ (photos, recordings)
  p<id>/                each person's own app data
  .history/             the last 10 copies of each shared item; _tenis/<year>/ and _navidad/<year>/: the last 30;
                        _cancionero/<song id>/: the last 30 versions of each song (and a deleted song's last one);
                        _albumes/<album id>/ and _recetas/<recipe id>/: likewise for each album and recipe; _circulos/: _circulos.json before each change (the last 30)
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
     'FAMILY_STATS_VIEWERS=<the organizer email>' \
     | sudo tee /etc/zavala-sync/family.env >/dev/null
   sudo chown root:root /etc/zavala-sync/family.env
   sudo chmod 600 /etc/zavala-sync/family.env
   sudo ls -l /etc/zavala-sync/family.env       # -rw------- 1 root root
   sudo grep -c '=' /etc/zavala-sync/family.env  # 4 (counts lines, prints no values)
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
   - a tunnel with the public hostnames `zavalaguzman.com` and
     `www.zavalaguzman.com` → `http://127.0.0.1:3360` (and `apps.rozavala.com`,
     the site's first address, which still works);
   - a self-hosted Access application for all three hostnames with the Google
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

8. Open https://zavalaguzman.com and sign in. As an admin, open Árbol
   familiar → Administrar to import the family's GEDCOM file, then add
   yourself to the roster (Ajustes → Miembros de la familia) so the hub
   greets you by your own name rather than one made from your email.

### The older address

The site began at `apps.rozavala.com`. That name and `www.zavalaguzman.com`
stay on the same tunnel and the same Access application, and the server
(`FAMILY_HOST` / `FAMILY_OLD_HOSTS` in `vps/family-site.js`) answers a page
asked for on either with a 302 to the same path on `zavalaguzman.com`. The
API answers on every address, so a page left open on the old one keeps
working until it is reloaded. Each address has its own browser storage, so
the few things a browser keeps for itself (not the synced data) start over
once on the new one.

## Everyday

- **Someone new:** add their email to the Access policy **and** to the
  roster first (hub → Ajustes → Miembros de la familia → Agregar un miembro,
  with their email), or link their email to their tree person in Árbol →
  Administrar → Vincular por correo. Then they are in on their first visit.
  Someone who signs in without either waits ("Falta que te den acceso"): they
  show at the top of Ajustes under "Esperando acceso"; "Dar acceso" → "Qué
  puede ver" → Guardar lets them in.
- **Someone who should see only part of the memories** (another branch of
  the family, say):
  1. hub → Ajustes → Círculos → "Un círculo nuevo": a name, Crear;
  2. add the people of the tree whose memories they may see (search, tap);
  3. "Qué ve": check the list; "Quitar" anything that should not be there;
     put a memory or an album in by hand from its sheet in Recuerdos
     (admin box "Quién lo ve (círculos)" → "Poner a mano");
  4. "Ver como este círculo" to see the site exactly as they will (a bar at
     the bottom; "Salir de la vista previa" to come back);
  5. add them as a member with their email, and in "Qué puede ver" choose
     "Solo lo de algunos círculos" and tick the circle; Guardar;
  6. add their email to the Access policy and send them the address.
  They see the hub, Recuerdos (their memories only) and the tree to look at.
- **The roster:** hub → Ajustes → Miembros de la familia. Add everyone,
  grandchildren included: search their name in the tree and save. For
  someone who will sign in, add the email they use; when they first come
  in, they are that member. Tie yourself and anyone who already signed in
  to their tree person with Editar, so their birthday shows.
- **Guests (Invitados):** hub → Ajustes → Miembros de la familia →
  Invitados → Agregar invitado: the name, a nickname, who invited them /
  is responsible for them ("Invitado por / a cargo de"), and if there is
  one their tree person and an email. Someone already on the list moves
  between Familia and Invitado with Editar → "Es de". See **Invitados**.
- **Someone leaves:** remove them from the Access policy. Their data stays.
- **A new admin:** add the email to `FAMILY_ADMINS`, restart the service.
- **Who sees Actividad:** `FAMILY_STATS_VIEWERS` in `/etc/zavala-sync/family.env`
  (see "Actividad"), then restart the service.
- **Turn the site off:** `systemctl --user stop zavala-family-cloudflared.service`
  (the server keeps running on loopback, unreachable).
- **The family photo:** hub → Ajustes → Foto de la familia → Subir una
  foto (JPEG, PNG or WebP, up to 10 MB; from a phone, pick it from the
  photo library). It shows at once. Write the caption (up to 80
  characters) and pick what part shows on a phone (Arriba, Centro, Abajo:
  the photo is cut to a wide strip), then Guardar ajustes. "Quitar la foto"
  leaves just the greeting. See "The family photo" below.
- **A tree change to undo:** the last 10 copies of each tree piece are in
  `DATA_DIR/.history/_household/`. Copy a manifest (`family_tree`) and its
  pieces with the same `ts` back into `_household/`.

## Instalar como app

*El sitio se puede poner en la pantalla de inicio del teléfono, del iPad o
del computador y abrirse como una app: con su nombre («Zavala Guzmán»,
«Familia» bajo el ícono), su ícono (un árbol sobre «ZG») y a pantalla
completa, en la página de la familia. Sigue necesitando internet y la
sesión de Google, igual que en el navegador.*

**How to install it**

- **iPhone, iPad (Safari):** open zavalaguzman.com, tap Compartir (Share),
  then «Agregar a inicio» (Add to Home Screen). The name is already filled in.
- **Android (Chrome), computer (Chrome, Edge):** the hub shows «Instalar como
  app» with an «Instalar» button when the browser offers it; or the browser's
  menu → «Instalar app» / «Agregar a la pantalla principal».
- The hub's hint («Instalar como app», low on the page, after "Más") only shows where
  it helps: an «Instalar» button on Chrome and Edge once the browser offers to
  install (`beforeinstallprompt`), the steps on an iPhone or iPad (iPadOS says
  it is a Mac: a Mac with a touch screen is taken for an iPad). Never inside the
  app itself (`display-mode: standalone`, `navigator.standalone`), never on
  other browsers. «×» hides it for good in that browser
  (`localStorage` `zs_fam_install_hint`); the browser's own install menu stays.
- Inside the app there is no browser back button on an iPhone: every page has
  «‹ Familia» at the top, and Android's back gesture works as usual.

**How it works**

- `familia.webmanifest` (the repo root; `application/manifest+json`): name,
  short name, `start_url` and `scope` `/`, `display: standalone`, the hub's
  colours, and the icons `icons/familia-192.png`, `icons/familia-512.png` and
  `icons/familia-maskable-512.png` (the drawing inside the safe zone).
- The family server writes the app's tags into every page it serves
  (`injectPage` in `vps/family-site.js`), at the end of the head: the manifest
  link with `crossorigin="use-credentials"` (without it Chrome fetches the
  manifest without the Access cookie and gets a 403), `icons/familia.svg` as the
  tab icon, `icons/familia-180.png` as the `apple-touch-icon` (iOS ignores an
  SVG one), `apple-mobile-web-app-capable` and `mobile-web-app-capable` `yes`,
  `apple-mobile-web-app-title` «Zavala Guzmán» and the status bar style
  `default`. The page's own manifest, icon and `apple-mobile-web-app-*` tags
  (the household's) are taken out first. The html files themselves are not
  changed: the household site keeps its own manifest, icon and tags.
- The manifest and the icons are on the static list with the hub: like every
  other file, only with an Access login (a 403 without one).
- **No service worker.** Chrome installs a site with a manifest without one
  (checked with Chrome 159's installability check, `Page.getInstallabilityErrors`:
  no errors on the local family server with a fake Access login). The app is
  online-only: no page or API answer is cached, so nothing outlives a sign-out.
- The icons are drawn in `icons/familia.svg` and `icons/familia-maskable.svg`;
  `node tools/render-family-icons.js` makes the PNGs (system Chrome via
  Playwright). Run it after changing either SVG and commit the PNGs.

**How often it asks to sign in again (operator).** The installed app keeps
the browser's cookies, so the Cloudflare Access session decides it: when the
session ends, the next start shows the Google login again. Set it in the
Cloudflare dashboard: Zero Trust → Access → Applications → the family site's
application → Session duration. A long one (1 month) suits the family; with
the default (24 hours) the app asks every day. The Access session duration is
a dashboard setting only: nothing in this repository changes it.

## Invitados (guests)

*Los que vienen a un evento sin ser de la familia: en la Navidad, los
tíos y primos de la otra rama y sus hijos. Se eligen en las apps como
cualquiera, después de la familia, con la marca «invitado».*

**Data.** A roster entry (`_members.json`) may carry:

- `guest: true`: a guest. Anything but `true` is no guest.
- `host: <roster id>`: who invited them and is responsible for them. Only
  on a guest; it must be someone on the roster (a member, or someone who
  signs in) and not the guest themselves; it may be a guest too (a
  cousin's kids → the cousin). Anything else is dropped when the file is
  read and when an admin saves (`PUT`/`POST /api/family/members` answer
  400 to a bad one: "bad host", "a guest is not their own host", "that
  host is not on the roster", "only a guest has a host"). Back to the
  family (`guest: false`) drops the host. Removing a member drops them as
  host of their guests (the guests stay).

A guest may have a `treeId` (some relatives are in the tree) and an
`email` (rare: a guest who signs in), checked like anyone's.

**Where guests are included** (pickable, after the family, in an
"Invitados" group or with a small «invitado» tag):

- Navidad: who plays a role, who brings what (the organizer's "Quién lo
  trae" on each item), the script's and practice's people, the cast card;
- Tenis: the player lists (an "Invitados" heading in each category), the
  organizer's partner and "left over" pickers;
- Recuerdos: "¿Sabes quién es?" and the moment editor's search (guests
  last, tagged), a guest on a memory's people (tagged); Álbumes'
  "Quiénes estaban" and Cancionero's people (the name list marks them);
- Actividad: listed like anyone who signs in, with « · invitado».

**Where they are not** (the family's own views):

- the hub's "Próximos cumpleaños", and Cancionero's birthday song;
- Recuerdos' person pages and person filter: a guest who is not in the
  tree has no page (their name shows on a memory without a link). A guest
  tied to a tree person is shown through the tree like anyone there;
- Árbol and its relatives are the tree's: nothing changes there;
- the admins' member list keeps them in a list of their own.

**The host acts for their guests.** Wherever "own kids" grants something
(`vps/family-kin.js`: Navidad's costume ticks and answers, Tenis's
sign-up), a guest's `host` counts like a parent: the host may act for
their guests, on the same terms (the guest does not sign in, or is under
18). Only the guest's own host: the host's host does not. The host is set
by an admin, never by the tree. The tree-parent rule is unchanged.
`FAMILY_PARENTS_ACT_FOR_KIDS` (the sync buckets) is not affected.

**Tenis.** A guest usually has no tree birth date, so no category by age
("Sin categoría todavía"). The organizer gives one with the entry's
"Categoría (organizador)" (Adultos, Niños or No juega), the same manual
category anyone can get. A kid with no age counts as 8 for the pairs'
balance. There is no birth year field: tie the guest to a tree person with
a birth date if their age matters.

## The hub's front door

The hub is the family's front door, for every age and mostly on phones:
the first screen says what there is in a few big words, and every place of
the site is at most two taps away. Top to bottom (`js/familia.js`):

1. **"Un día como hoy"**, big, its poster across the top on a phone (beside
   the words from 620 px). With Recuerdos off, Álbumes' album card instead.
2. **"Ponme recuerdos"** (while Recuerdos is on): one tap and Recuerdos plays
   every memory one after another, shuffled, starting by itself:
   `recuerdos.html?seguido=1&azar=<seed>&ya=1` (a new order each visit). The
   page takes `&ya` out of the address and plays as if "Empezar" were
   pressed; a browser that will not play with sound before a tap on that
   page (Safari on an iPhone or iPad, say) stops at the first clip with
   "Empezar". Everything else is "Ver seguido" as below.
3. **Three choices**, big buttons, one under the other on a phone and in a
   row from 620 px. A tap opens its places right under it (one at a time;
   the address gets `#ver`, `#escuchar` or `#personas`, so Back closes it
   and a link can open it):
   - **Ver:** Todos los recuerdos (`recuerdos.html`), Colecciones
     (`?colecciones=1`), Mapa (`?mapa=1`), Álbumes de fotos
     (`?tipo=albumes`; with Recuerdos off and the old `albumes` switch on,
     `albumes.html`), Navidad en familia.
   - **Escuchar:** Voces (`recuerdos.html?voces=1`), Dichos y brindis
     (`?dichos=1`), Canciones y poemas.
   - **Personas:** the people of Recuerdos, most memories first (8, then
     "Ver a todos"), each to their page (`recuerdos.html?persona=<key>`);
     Recuerdos' list is fetched only when Personas is opened. Then
     "Próximos cumpleaños" and the Árbol familiar. Someone's birthday today
     is said on the button itself ("Hoy está de cumpleaños Rosa").
   An app that is off is not offered (Recuerdos off: no Colecciones, Mapa,
   Voces, Dichos nor people), and a choice with nothing in it is not drawn.
   The Recuerdos places are offered while Recuerdos is on, whether or not
   they have anything yet (the hub does not load Recuerdos' list to count).
4. What is coming (Navidad, Tenis) and the song of the day.
5. Quieter: the family photo, **"Más"** (Tenis, Patrón de lancha, any other
   app, the link cards; a small row each), the install hint, the settings
   (admins, Actividad's viewers) and the footer.

Every old address still works (`albumes.html`, `recuerdos.html?...`, the
app pages); the hub only links to them.

## The family photo

One wide photo of the whole family on the hub, under the three choices (the last time
everyone was together, say), chosen by an admin in the hub's settings.

- **Size and look:** as wide as the page and 168–320 px tall (about 180 px
  on a phone), cut to fit (`object-fit: cover`); the focus setting (arriba
  / centro / abajo) picks which band of the photo stays in view. The
  caption sits over its foot on a soft shadow.
- **Files:** `DATA_DIR/_hub/photo.<jpg|png|webp>` and `photo.json`
  (`{ ext, etag, size, at }`). An upload is read whole (10 MB at most), its
  type comes from its first bytes (JPEG, PNG or WebP; anything else, 415),
  it is written to a temporary file and renamed into place; the photo it
  replaces is kept as `photo.prev.<ext>` (one only). Removing the photo
  keeps it the same way. To bring the previous one back, copy
  `photo.prev.<ext>` off the server and upload it again from the hub.
- **Settings:** the caption (up to 80 characters) and the focus are in
  `_config.json` (`hub: { caption, focus }`), saved with the other settings
  (`PUT /api/family/config`, admins). `GET /api/family/config` gives
  everyone `hub: { photo, caption, focus }`, `photo` being the picture's
  address (with a version that changes with the photo) or null.
- **Serving:** `GET /api/family/hub/photo` for anyone signed in (like every
  request here, behind Cloudflare Access; never public), with
  `Cache-Control: private, max-age=86400`, an `ETag` (304 on
  `If-None-Match`) and `nosniff`. `PUT` (the bytes) and `DELETE` are for
  admins (403 for anyone else). Code: `vps/family-hub.js`.

## Tenis

*El campeonato de tenis de dobles de la familia: inscripciones, parejas
equilibradas, grupos, el programa en una cancha y los resultados.*

**What the organizer does (an admin):**

1. Hub → Ajustes → Apps: turn on "Campeonato de tenis".
2. Tenis → (first time) "Crear el campeonato": the year, name, place,
   first and last day, courts (1), the daily playing windows (e.g.
   10:00–13:30 and 17:00–20:30), minutes and format per category (adults
   ~45 min, one set to 6; kids ~25 min, one set to 4), a 3rd-place match,
   the youngest age (4), adults from (18), days kept for the semifinals
   and final (1). Next year: "Un campeonato nuevo (otro año)"; the old one
   stays and can be picked by year.
3. Jugadores: everyone on the roster is there. The category comes from
   the age on the first day (the tree's date of birth through the roster);
   someone without a birth year is under "Sin categoría" until the
   organizer picks one (Editar → Categoría), and the organizer can move
   anyone (a 3-year-old who already plays, say). Check that everyone
   said yes or no and has a level.
4. Parejas, per category: "Armar parejas" (with "Separar hermanos", on by
   default for kids). With an odd number someone is left over: they sit
   out, or play with a partner the organizer picks from the roster, or
   someone else is left over instead. Tap one player and then another to
   swap them; the lock keeps a pair when drawing again. Then "Armar
   grupos" (3 or 4 pairs a group; the suggested count fits the court
   time), "Armar el programa", and "Publicar".
5. During the tournament: Hoy shows today's matches; the players enter
   their own results; Programa → Mover moves a match.

**The rules** (in `js/tenis-engine.js`, the same on the server and the
page): strength = the level (adults) or the level + 0.15 × age, age
counted from 4 to 14 (kids); no level counts as 3. Pairs: strongest with
weakest, then swaps that lower the gap between the strongest and the
weakest pair; siblings (a parent in common in the tree) are kept apart
when asked, even at some cost in balance. Groups: snake seeding. One
group: 1st v 4th and 2nd v 3rd; two groups: A1 v B2 and B1 v A2; three:
the winners and the best runner-up; four: the winners; three pairs: a
final; two pairs: just the final. Standings: matches won, game
difference, the match between the tied teams (for three or more, the
wins and difference among them), games won. Schedule: the group matches
spread over the days before the finals days, kids first in each window,
nobody on a day they said they can't, no team twice in a row nor more
than twice a day when it can be helped; semifinals on the first finals
day, the final and 3rd place in its last window. Played matches and
matches moved by hand keep their place when the schedule is made again.
If something doesn't fit, it says how many matches and what would help.
The court's clock is America/Santiago.

**Who may do what** (server-side, `vps/family-tennis.js`): everyone
signed in reads the players and settings, and the draw, schedule and
results once published. A person changes only their own entry and their
own kids': roster members whose tree person is a child in a family where
the person's tree person is the father or mother, and who don't sign in
or are under the adult age; and their guests (roster `host`, see
**Invitados**), on the same terms. Their tree person is the one an admin set
(the roster or an email link). Only admins change the settings, anyone
else's entry, a category, the draw, the schedule and publishing. A
result: an admin or a player in that match. The tree can be changed by
anyone signed in, so someone could make themselves a parent there; the
most that gives them is another child's participation, level, days and
note, which the organizer sees before the draw (an entry changed after
the draw is marked). `FAMILY_PARENTS_ACT_FOR_KIDS` stays off: it is not
used here.

**Data:** `DATA_DIR/_tenis/<year>.json`, written whole and atomically
after each change (the copy it replaces goes to
`.history/_tenis/<year>/`, the last 30). The format is in the header of
`vps/family-tennis.js`.

## Navidad

*La Navidad de la familia: el pesebre viviente (reparto, disfraces y
guion para ensayar) y el almuerzo (el programa y quién trae qué).*

**What the organizer does (an admin):**

1. Hub → Ajustes → Apps: turn on "Navidad en familia".
2. Navidad → (first time) "Preparar la Navidad": title, date, time,
   place, an https map link, where costumes are kept (optional, e.g.
   "Casa de los abuelos": then each costume item may also be ticked "Lo
   saco de Casa de los abuelos") and the day's program (time + text). Next
   year: Ajustes → "Una Navidad nueva (otro año)", which may copy the
   roles and the script (nobody cast, nothing ticked); the old one stays
   and can be picked by year.
3. Reparto → "Agregar papel": one role per part (María, Rey Melchor,
   Pastor 2…), its group (Sagrada Familia, Reyes Magos, Pastores, Ángeles,
   Animales, Posaderos, Otros), its picture (the costume kind), who plays
   it (anyone on the roster; a role may wait for someone, a person may
   have several) and the costume checklist ("corona", "capa roja"…).
   Open a card for "Editar papel", the arrows (order within the group) and
   "Quitar".
4. Guion → "Editar el guion": add scene headings, stage directions
   (shown in italics), lines and songs, below any item; a line or song
   belongs to roles and/or whole groups, and may be named its own way
   ("Pastores restantes"). Song lyrics are typed in by the organizer
   (none ship with the app). The arrows move an item, "Quitar" removes it.
5. El día: add what is needed ("Ensaladas", "Hielo"); anyone says "Lo
   llevo yo" or adds something they will bring.
6. Afiche → "Subir el afiche": the year's poster (who plays whom, when
   and where) as a JPEG, PNG or WebP picture of up to 8 MB, never shrunk
   so the names stay readable. From then on it is the page Navidad opens
   on, for everyone; "Cambiar el afiche" replaces it and "Quitar el
   afiche" takes it away (then Navidad opens on Reparto, and members see
   no Afiche tab). Only admins see the tab while there is no poster.
7. Another celebration (optional): when the family also goes to another
   Christmas lunch whose organizers hand out a list (things to bring with
   quantities, and tasks before, during and after), Ajustes → "Otras
   celebraciones" → "Agregar celebración": its name (the tab's, e.g.
   "Campo"), date, time, place and a note. In its tab, "Importar lista":
   choose "Qué llevamos" or "Qué hacemos", paste the rows copied from the
   organizers' sheet, "Ver cómo queda" (a preview: nothing is saved yet),
   then "Agregar N". Items and tasks can also be added, edited ("Editar"),
   moved (the arrows, within their group or moment) and removed one by
   one, and "Quién lo lleva" / "Quién lo hace" assigns anyone on the
   roster, guests included, or "Todos" for a task. "Editar datos" and
   "Quitar celebración" are at the top of the tab. At most 5 celebrations
   a year, 100 items and 100 tasks each.

   The pasted list, one row per line, columns separated by tabs (as a
   sheet copies them) or by `|`:

   - Qué llevamos: `group | what | quantity | note`, e.g.
     `Almuerzo | Pernil | 8 kg`. An empty group keeps the one above; a
     line with one cell is just the item.
   - Qué hacemos: `moment | task | note`, the moment being Antes, Durante,
     Después or Otros (any case, with or without accents). "TODOS" in a
     column after the task makes it everyone's. A line with only "ANTES"
     sets the moment of the lines below; a line with no moment column
     keeps the one above.

   Blank lines and a header row ("Grupo | Qué | Cantidad") are skipped;
   the preview says how many lines were not read.

The cast and the script can also be written straight into
`DATA_DIR/_navidad/<year>.json` (format in the header of
`vps/family-navidad.js`); it is read and checked on every request, so a
hand edit shows at once and a bad entry is dropped, not served. Make a
copy of the file first.

**For everyone:** Navidad opens on the poster when there is one (a tap
shows it full size; "Ver los papeles y disfraces" goes to Reparto).
Reparto shows "Tú y tus hijos" first with the checklists
to tick and a note; the summary says how many costumes are complete
(only "Listo" counts), what each still lacks, and, apart, what will be
taken from the costume closet. A name shows with its nickname, "Sofía
«Sofi» (9)". Guion → Ver: one's own and one's kids' lines
highlighted with how many each has ("Sofía tiene 2 líneas y 1 canción"),
any person or role, or the whole script; "Imprimir" prints it clean.
Ensayar: pick a child or a role; the line before (and who says it) in big
type, "Escuchar" reads it aloud in Spanish when the device has a voice,
and "Ver mi línea" shows theirs. El día: the details, the program and who
brings what. There is no RSVP: everyone has already said they are coming
(it was taken out after the first year's setup; an old file's `rsvp` is
ignored and dropped at the next write).
Each other celebration has its own tab, named by its title: the details,
"Quién lleva y hace qué" (one line per person, «Sofía: Pernil, Armar los
toldos», and "Faltan 5": how many nobody has taken yet; everyone's tasks
don't count), "Qué llevamos" by group and "Qué hacemos" by moment. Anyone
signed in takes a free one ("Lo llevo yo" / "Lo hago yo") or lets go of
their own ("Ya no lo llevo"). The family's own Christmas tabs don't change.

**Ages** are on the day of the play, from the tree's date of birth
(none without a birth year); only under-18s show one.

**Who may do what** (server-side, `vps/family-navidad.js`): everyone
signed in reads everything. A person answers for themselves and their
own kids, ticks the costume and note of roles played by themselves or
their own kids, claims or lets go a bring item for themselves, and adds
items they bring (theirs to change or delete). In another celebration, a
person takes an item or task nobody has (not an everyone task) or lets go
of their own; only admins add, change, move, import, remove and assign
them (anyone on the roster, guests included) and change the celebration. "Own kids" is Tenis's rule,
shared in `vps/family-kin.js`: a child in the tree of the person's tree
person, or a guest whose host they are, under 18 on the day or not
signing in. Guests play roles and bring things like anyone; the organizer
says who brings an item ("Quién lo trae") from the whole roster. Only admins change the
settings, poster, roles, cast, costume lists, script and songs, the organizer's
bring items, and anything for anyone. The same residual risk as Tenis
(the tree is editable by anyone signed in): the most a false "parent"
gets is ticking a child's costume or answering for them.

**Data:** `DATA_DIR/_navidad/<year>.json`, written whole and atomically
(the copy it replaces goes to `.history/_navidad/<year>/`, the last 30);
the poster in `DATA_DIR/_navidad/files/<32 hex>.<jpg|png|webp>` (mode
600, its first bytes checked, served with `nosniff` and a sandbox CSP;
a new upload gets a new name and the old file is deleted).
Limits: 100 roles (20 costume items each), 600 script items, 100 bring
items (10 of one's own), 30 program items, 5 other celebrations (100
items and 100 tasks each). The other celebrations are the year file's
`others` (format in the header of `vps/family-navidad.js`); a new year
starts without them. "Today" for the hub card is
America/Santiago.

## Canciones y poemas (Cancionero)

*El cancionero de la familia: las canciones y poemas de siempre, con
acordes para guitarra y piano, la melodía y grabaciones.*

**What the organizer does (an admin):**

1. Hub → Ajustes → Apps: turn on "Canciones y poemas". It starts empty: no songs
   ship with the app.
2. Add the first songs (or ask the family to): "Agregar" → title, kind
   (canción / poema), "De quién es" (who wrote it, who made it known), "En
   la familia" (who sings it, where it comes from; and, optionally, people
   from the roster), the year it came into the family, occasions
   (cumpleaños, navidad, sobremesa… or one's own), notes, the lyrics with
   chords, optionally the melody in ABC, and
   "Álbum de fotos": a Google Photos album link, shown on the song as "Ver
   fotos en Google Fotos" (a new tab; checked and cleaned as in Álbumes). The preview shows the result
   as it is typed.
3. Tag the birthday song(s) `cumpleaños`: on a member's birthday the hub's
   card offers one of them instead of the song of the day.
4. Recordings: on a song, "Agregar una grabación" (audio or video, up to
   95 MB; a phone's video is MP4 or MOV). Larger videos: shorten or
   compress them first (Cloudflare's free plan refuses a request over 100
   MB). Optionally when it was recorded (a year, a month or a day) and
   where; a recording with a date also shows in Recuerdos. Whoever added
   it, or an admin, changes its title, date and place later (the pencil on
   the recording). A link `cancionero.html#/s/<song id>/g/<recording id>`
   opens the song at that recording.

**Lyrics with chords** (a ChordPro dialect, `parseSong` in
`js/cancionero-engine.js`): the chord in brackets right before the
syllable, `[Am]Que los ma[E7]tices`; English (`Am F#7 Bb/D Cmaj7 C7M Bø`)
or Spanish names (`Lam Fa#7 Sib/Re`). A line `Estribillo:` / `Coro:` /
`Estrofa 2:` / `Puente:` / `Intro:` (also English) starts a labelled
section, which ends at a blank line; a line `Estribillo` alone (no colon,
nothing under it) means "the chorus again". ChordPro directives work too:
`{title}`, `{key: Am}` (picks sharps or flats when transposing), `{capo: 2}`
(shown as a note: the chords are written as the shapes to play with that capo),
`{tempo: 90}` (the play-along's tempo), `{start_of_chorus}` /
`{soc}`…`{eoc}`, verse, bridge and tab sections, `{chorus}`, and comments
`{c: lento}`. A line of only chords (`[Am] [E7] | [Am]`) is shown as a
chord line; `[*rasgueo]` or other non-chords in brackets are shown as
notes; `#` lines are skipped.

**Melody** (ABC, a subset, `parseAbc` there): headers `T: M: L: Q: K:`
(keys and modes), notes `C D E … c d e`, octaves `,` and `'`, accidentals
`^ _ =`, lengths `2 /2 3/2`, rests `z`, bars `| || |] |: :|` with endings
`[1 [2`, ties `-`, dotted pairs `> <`, triplets `(3`, chords `[CEG]` and
chord names `"Am"`. Decorations, grace notes and `w:` lyrics are skipped.

**For everyone:** search by title, author or any line of the lyrics
(accents don't matter); filter by songs or poems and by occasion. A song:
"Tono" ± (half steps), "Cejilla" (the chords shown become the shapes to
play, with "suena en …"; a suggested capo for easier shapes), sharps or
flats, English or Spanish names, "Solo letra"; all of this is remembered
per person on the device. The chords' boxes and keys play on a tap.
"Tocar acordes" plays the song's chords in order (the chorus repeats) on
the guitar or the piano: strum 4/4, tango 2/4 marcato or waltz 3/4, 1, 2
or 4 bars a chord (a song tagged tango or vals starts in its rhythm; a
rhythm picked for a song is remembered for it), a tempo slider, and the
current chord lit in the lyrics. While it plays, a bar at the bottom of
the screen shows the chord and pauses ("Pausa"; "Seguir" goes on from that
chord) or stops; the page follows the lyrics until the reader scrolls by
hand, and "Seguir la letra" brings it back. A poem has "Leer en voz alta"
instead: the device's own voice (Spanish when it has one) reads it line
by line, normal or slow, with the same bar and the line lit. An iPhone
in silent mode still plays the chords (the page asks for "playback"
sound, like a music app). Nothing sings: the songs' sound is the chords
(and the melody when one is written in ABC) and the family's recordings.
"Modo atril": the lyrics full screen in big type (A− A+), an
optional slow auto-scroll, the screen kept awake. "Imprimir" prints the
song; on the list, "Imprimir el cancionero" prints what the list shows as
a booklet (a cover with the contents, one song per page).

**Who may do what** (server-side, `vps/family-songs.js`): everyone signed
in reads everything and plays every recording; adds a song or poem;
edits any (the last editor and time are kept, the replaced version goes to
the history); and attaches recordings. The person who added a song, or an
admin, deletes it; the person who added a recording, or an admin, renames
or deletes it. Admins see a song's earlier versions and put one back, and
bring back a deleted song ("Administrar: canciones borradas" on the list).

**Data:** one file per song, `DATA_DIR/_cancionero/songs/<id>.json`
(format in the header of `vps/family-songs.js`), written atomically;
recordings in `DATA_DIR/_cancionero/files/<32 hex>.<ext>`. Everything is
re-read and checked on every request. Limits: 1000 songs, lyrics 20 000
characters, 10 tags, 12 recordings a song, 95 MB a recording, 5 GB of
recordings in all. A recording's first bytes must match its type (MP3,
M4A/AAC, Ogg, WebM, WAV; MP4, MOV, WebM). Files are served with byte
ranges (phones need them for video), `nosniff` and a sandbox CSP.
Deleting a song keeps its recording files, so bringing it back keeps
them too; deleting a recording removes its file.

**By hand** (on the server; make a copy first): write
`DATA_DIR/_cancionero/songs/<name>.json` (`<name>`: 1–40 of a–z, 0–9, `_`,
`-`), e.g. `{ "title": "…", "kind": "cancion", "body": "[G]…", "tags":
["cumpleaños"] }`; missing fields take their defaults. A photo album: `"album":
"https://photos.app.goo.gl/<code>"` (or a `photos.google.com/share/<id>?key=<key>`
or `/album/<id>` link; other query parameters are dropped when read, and a
link that is not Google Photos reads as none; `""` or no field: none). To attach a
recording by hand: copy the file to
`DATA_DIR/_cancionero/files/<32 random hex digits>.<ext>` (`openssl rand
-hex 16`; ext one of mp3 m4a aac ogg weba wav mp4 mov webm), owned by the
service user, then add `{ "id": "<the hex>", "type": "video/mp4", "title":
"…", "size": <bytes> }` to the song's `recordings` (optionally `"date":
"2003-05"` — `YYYY`, `YYYY-MM` or `YYYY-MM-DD` — and `"place": "…"`, up to
80 characters; a bad date reads as none). "Today" for the hub
card is America/Santiago.

## Álbumes de fotos (Álbumes)

*Los álbumes de Google Fotos de cuando estuvimos toda la familia junta:
Navidades, veranos, bautizos, matrimonios. Las fotos siguen en Google
Fotos; aquí van los enlaces. Viven en Recuerdos.*

**Part of Recuerdos.** The albums used to be an app of their own
(`albumes.html`). They live in Recuerdos now: on its timeline with the
videos and the recordings, added there ("Agregar un álbum") and opened
there (an album's sheet). Nothing moved on the server: the same API
(`/api/family/albumes/…`, `vps/family-albums.js`), the same rules and
the same data folders (`_albumes/albums/`, `_albumes/covers/`,
`.history/_albumes/`). The add and edit form is `js/albumes-form.js`,
which Recuerdos draws in its sheet.

**The rule (on, off, the old switch)** (`ALIAS` in `vps/family-site.js`):

- Recuerdos on: the albums are on (their API, their covers, their files),
  whatever the old `albumes` switch in `_config.json` says. Álbumes is
  not listed as an app: no card on the hub, no switch in Ajustes → Apps
  (`GET /api/family/config` leaves it out). `albumes.html` answers with
  a redirect (302) to `recuerdos.html?tipo=albumes`; the browser keeps the
  address's `#`, so an old `albumes.html#/nuevo` opens "Agregar un álbum"
  and `albumes.html#/a/<id>/editar` that album's sheet (and its editor,
  for who may edit it).
- Recuerdos off: the old `albumes` switch works as it always did: on, the
  old page (`albumes.html`, the same form), its hub card ("Recuerdos", an
  album from around this date) and its switch in Ajustes; off, no albums
  at all (a 404 for the API, the covers and the page).
- So a site that never turned Recuerdos on keeps Álbumes as it was, and
  one that did needs nothing else: the `albumes` switch can stay as it is.

**Actividad:** an album opened (and anything else of the old app) counts
for Recuerdos while it is on; the dashboard also shows the days before
the move (events recorded as `albumes`) under Recuerdos. The day files
are not rewritten: with Recuerdos off, they show as Álbumes again.

**Why links and not the Google Photos API:** since 2025 the Photos Library
API no longer lets an app list a person's albums (only what the app itself
uploaded), so the family pastes each album's share link.

**What the organizer does (an admin):**

1. Hub → Ajustes → Apps: turn on "Recuerdos" (the albums come with it).
2. Add albums (or ask the family to): Recuerdos → "Agregar un álbum" →
   paste the album's share link (Google Photos → the album → Compartir →
   Copiar enlace; a link that came by email works too) → "Buscar el álbum":
   the server checks it, looks it up once and fills in the title and the
   cover → the date (a year, a month or a day), place, occasions (navidad,
   año nuevo, verano, cumpleaños, bautizo, matrimonio, aniversario, viaje,
   paseo… or one's own), who was there (from the roster), a note →
   "Guardar el álbum". The album's sheet opens, and it is on the timeline.
3. An album Google gives no cover for (a private album, or an `/album/`
   link rather than a share link) shows a drawn picture; whoever added it,
   or an admin, uploads a cover in its sheet → "Editar el álbum" (the
   phone makes it about 1200 px JPEG first).
4. Admins: at the bottom of Recuerdos, "Administrar los álbumes": "Buscar
   portadas que faltan" and the deleted albums (to bring one back); an
   album's earlier versions are in its editor ("Versiones anteriores").

**Links** (`normalizeUrl` in `js/albumes-engine.js`, the same on the page
and the server): only `https://photos.google.com/share/<id>?key=<key>`,
`https://photos.app.goo.gl/<code>` and (with a warning: it may be private
to its owner) `https://photos.google.com/album/<id>`. Every query parameter
but `key` is dropped, so a link from an email never keeps the recipient's
`obfsgid=` or `email=`; `/u/<n>/` and a photo inside the album are dropped
too. An album is there once: the same share id, the same short code, or a
short link that leads to a share id already there is refused.

**Covers and what goes to Google** (`vps/album-cover.js`): when an album
is pasted (and on "Actualizar portada"), the server makes one anonymous
GET of the share page and one of the picture its `og:image` names: no
cookies, no account, no API key, nothing about who asked (what any chat
app does to preview a link, for a link that already works for anyone who
has it). Rules on every hop: https only, no user name or port; the page
only from photos.google.com or photos.app.goo.gl (a sign-in page means
private) and the picture only from googleusercontent.com hosts; at most 3
redirects; 8 s; the page read up to 1 MB, the picture up to 2 MB; the
picture must be JPEG, PNG or WebP by its type and its first bytes. It is
asked for at about 800×600 (`=w800-h600-p`). The picture is kept in
`_albumes/covers/` and served by the site (`nosniff`, a sandbox CSP), so
pages never load anything from Google. At most 40 fetches an hour for the
whole site.

**Who may do what** (server-side, `vps/family-albums.js`): everyone signed
in sees every album and cover; anyone signed in adds one; whoever added it,
or an admin, edits it, deletes it, refreshes or uploads its cover (the
sheet shows "Editar el álbum" only to them). Admins see an album's earlier
versions and put one back, bring back a deleted album ("Administrar los
álbumes", at the bottom of Recuerdos), and "Buscar portadas que faltan".

**Data:** one file per album, `DATA_DIR/_albumes/albums/<id>.json` (format
in the header of `vps/family-albums.js`), written atomically; an edit keeps
the copy it replaces in `.history/_albumes/<id>/` (the last 30). Re-read
and checked on every request. Limits: 2000 albums, title and place 100
characters, 8 occasions, 80 people, a note of 500. Deleting an album keeps
its cover, so bringing it back keeps it too. "Today" for the hub card is
America/Santiago.

**By hand** (on the server; no restart needed): write
`DATA_DIR/_albumes/albums/<name>.json` (`<name>`: 1–40 of a–z, 0–9, `_`,
`-`), owned by the service user, e.g.

```json
{ "url": "https://photos.app.goo.gl/<code>", "title": "Navidad en el campo",
  "date": "2022-12-24", "place": "El campo", "tags": ["navidad"] }
```

`date` is `"2022"`, `"2022-12"` or `"2022-12-24"`; `title` may be left out
(the album's own title from Google fills it in); `members` takes roster ids
(`p` + 12 hex digits); tracking parameters in `url` are dropped when read;
a file with a link that is not Google Photos is skipped. The cover comes by
itself: the next time anyone opens Recuerdos (or the old Álbumes page),
albums with no cover are fetched in the background, one every 3 seconds
(the page looks again a few times while they come). One that fails is tried again after 6 hours, or at
once with "Buscar portadas que faltan". An album nobody added through the
page is edited by admins only.

### "Las casas"

`recuerdos.html?casas=1` (a link at the top of Recuerdos when there is at
least one): the houses the family lived in, from
`DATA_DIR/_recuerdos/casas.json`, written by hand and read again when it
changes (`normalizeCasas` in `vps/family-recuerdos.js` has the format and
checks it; `[words](v-<moment>)` links a memory). Its photos are files of the
tree (`/api/files/arbol/<id>`), so none show while Árbol is off. Someone
limited to a circle does not get it.

### Google Photos albums on a person (Árbol)

`P[id].a.links = [{ u, t, by, ts }]`: at most 6, only links to a Google
Photos album (checked when added and again when shown). Anyone with full
access adds one; an admin or who added it removes it.

## Recuerdos

*Los videos de la familia, los álbumes de fotos y las grabaciones, en una
sola línea del tiempo: de lo más nuevo a lo más antiguo.*

**What the organizer does (an admin):**

1. Put the tapes' files on the server (below). No restart: a tape added,
   changed or removed shows on the next request.
2. Hub → Ajustes → Apps: turn on "Recuerdos". The photo albums are part
   of it (see "Álbumes de fotos": added and edited here). Recordings with
   a date (from Canciones y poemas) join the timeline while that app is
   on; with it off, they are left out.
3. The hub's memories card becomes "Un día como hoy" (there is no Álbumes
   card or switch while Recuerdos is on). Turning Recuerdos off brings back
   Álbumes' "Recuerdos" album card as before, if the old `albumes` switch
   is on.

**The memories** (`vps/family-recuerdos.js` builds them, read only; the
page never sees the files): each is `{ id, kind, date, title, lead,
summary, place, people, tags, cover, open }`:

- `kind`: `video` (a moment of a tape: id `v-<segment id>`), `album` (a
  photo album: `a-<album id>`, its date, place, occasions and who was
  there, by roster nickname or name) or `recording` (a recording of
  Canciones y poemas with a date: `r-<recording id>`; its song's people and
  occasions).
- `date`: `{ y, m, d, approx, label }`; any of `y`, `m`, `d` may be null.
  Newest first; a missing month or day sorts as the start of its period
  (`1994` as 1 January 1994, so after everything later that year); on the
  same day the more precise date first, then a tape's moments in tape order, then videos, albums,
  recordings. No year: "Sin fecha", last, in each tape's order.
- `title`: a moment's own `title`, else its summary's first sentence (cut
  at 72 characters when it is longer than 90); `lead` is the rest.
- `open`: a video's `{ clip, tape, tapeTitle, collection, google, start,
  end, length, prev, next, index, count }` (`prev`/`next`: the moments
  before and after on the same tape); an album's `{ url, album }`; a
  recording's `{ href, song, rec, songTitle, songKind, media }`.

- `people`: `[{ key, name, unsure }]`. `key` is `t:<tree id>` for a
  person of the family tree, `m:<roster id>` for a member of the roster who
  is not in the tree (a member tied to a tree person is `t:`), and absent
  for a name nobody has linked yet (free text). `name` is what the page
  shows: for a linked person the member's nickname (set by an admin on the
  roster) if they have one, else a display name from `people.json` (see
  "Display names" below), else the tree's given names and first surname
  ("Fernando José Ejemplo" for Fernando José / Ejemplo Prueba: short enough
  for a phone's chips, and the given names are what tell three Fernandos
  apart; a surname that starts with "de", "del", "de la"… keeps it), else
  the member's roster name; never the tape's own spelling. Free text shows
  as written. `unsure`: the "por confirmar" mark.
- An album's people are its "quiénes estaban" (roster ids) and a
  recording's its song's members, linked the same way.
- The list also gives `persons`: `{ <key>: { name, full, by, dy, tree,
  member } }` for everyone linked (the person pages' headers), `notas`:
  `{ counts, latest }` (see "Lo que recuerda la familia" below), and, for
  admins only, `suggestions`: how many wait for review.

A name with `(revisar)` (or `(por confirmar)`, `(?)`), or `"unsure": true`,
is shown as the name with a "por confirmar" mark; the search uses the name
without it. The person filter lists only the linked people (with their
counts, most memories first; two people with the same name get their birth
year after it); free-text names stay on the cards and are found by the
search.

**The tapes' files.** One JSON file a tape,
`DATA_DIR/_recuerdos/videos/<tape id>.json` (`<tape id>`: 1–40 of a–z,
0–9, `-`; the file name is the tape's id), owned by the service user:

```json
{
  "v": 1,
  "title": "Cinta 4",
  "collection": "Videos de la familia",
  "google": "https://photos.google.com/share/<id>/photo/<id>?key=<key>",
  "duration": 5400,
  "segments": [
    {
      "id": "cinta-04-03",
      "start": 4780, "end": 5300,
      "date": { "y": 1994, "m": 12, "d": 7, "approx": false, "label": "7 de diciembre de 1994" },
      "title": "Asado en el campo",
      "place": "El campo",
      "summary": "Asado en el campo. Los primos juegan a la pelota.",
      "people": ["Ana", "Diego (revisar)", { "name": "el Tata", "tree": "I1" },
                 { "name": "Hugo", "member": "p0123456789ab", "unsure": true }],
      "tags": ["verano", "asado"],
      "clip": "cinta-04-03.mp4",
      "poster": "cinta-04-03.jpg"
    }
  ]
}
```

- `v` must be 1. `title` (else the tape id), `collection` and `duration`
  are optional; `google` is the tape in Google Photos (https,
  photos.google.com or photos.app.goo.gl only; every query parameter but
  `key` dropped; anything else reads as none).
- A segment: `id` (1–40 of a–z, 0–9, `-`, unique across all tapes),
  `start` and `end` in seconds (`end` after `start`, or null), `date`
  (`y` 1850–this year, a month needs a year, a day needs a month and must
  exist; `approx` shows "Hacia …"; `label` replaces the date's words, e.g.
  "Nochebuena de 1994"; no `date` or `y: null`: undated), `title`
  (optional), `place`, `summary`, `people`, `tags`, `clip` (a file in
  `_recuerdos/clips/`: 1–40 of a–z, 0–9, `-`, then `.mp4`) and `poster` (in
  `_recuerdos/posters/`, the same with `.jpg`), and `aparte` (optional:
  the moment is set apart, see "Moments set apart" below).
- `people`: each a name as written (`"Ana"`; `" (revisar)"` at the end:
  not sure) or a person linked to someone real: `{ "name": "Rodrigo",
  "tree": "I1" }` (a person in the family tree: `I` and 1–7 digits, as
  Árbol's GEDCOM ids) or `{ "name": "Hugo", "member": "p<12 hex>" }` (on the
  roster), with `"unsure": true` optional. `name` is the tape's own
  spelling, kept for when the link breaks (it is not what the page shows).
  A bad id (`"T1"`, `"I12345678"`) keeps the name as free text, logged
  once; both `tree` and `member`: the tree id counts. A tree person or
  member that is not there (any more) is checked on every request: the
  name shows as written and it is logged once. The same person (link or
  name) twice in a moment: once.
- Limits: 500 tapes, 1000 segments a tape; title and collection 100
  characters, place 80, summary 3000, label 60, 40 people (60 characters
  each), 12 tags (30 each), times up to 100 hours.
- Checked on every read (cached by file size and time). A file that is
  not JSON or not format 1 is skipped; a segment with a bad id, start, end
  or date, or a bad clip name, is skipped; a bad poster name is dropped
  (the moment shows a drawn picture); a segment id already used by another
  tape is skipped in the later one. Each problem is logged once
  (`[family] recuerdos: <file>: …`), and nothing crashes.
- A clip or poster named but not there: the moment shows without it (no
  player, or a drawn picture). The clip can be added later.

**Clips and posters** (`/api/family/recuerdos/clip/<name>.mp4` and
`/poster/<name>.jpg`): GET and HEAD only, only names of the pattern above
(anything else, `..` or `%2e%2e` included, is a 404), only from their own
folder. Streamed (never read whole), with byte ranges (`Accept-Ranges:
bytes`; one range, `bytes=a-b`, `a-` or `-n`; 206, or 416 with `bytes
*/size`; several ranges or another unit get the whole file), an ETag
(size and time; `If-None-Match` → 304, `If-Range` honoured),
`Cache-Control: private, max-age=86400`, `nosniff` and a sandbox CSP. The
service worker never caches `/api/`. Make clips H.264/AAC MP4 with
`-movflags +faststart` (phones need it to start playing before the end
arrives); about 800 px wide is plenty.
**Descargar**: under each video, here and in Canciones y poemas, a link to
the same file with `?descargar=1` (`Content-Disposition: attachment`), named
after the video. Same rules as watching: a limited person can save only a
clip they can see.

**The hub's "Un día como hoy"** (`GET /api/family/recuerdos/today?date=YYYY-MM-DD`):

- "Today" is the viewer's: the hub sends its device's own day (`date`;
  the family lives in Chile and California, so near midnight the two
  disagree). Without a valid `date` the server uses Santiago's day.
- In this order, the first that has one:
  1. A memory with an exact date (year, month and day, not approximate;
     videos, albums and dated recordings alike) on this very day and month
     in an earlier year: "Un día como hoy · hace N años".
  2. The nearest day within 3 days either side, tried in the order −1, +1,
     −2, +2, −3, +3 on the calendar (so 1 January looks back at
     31 December, 30 December looks ahead to 2 January), exact dates only:
     "Un día como ayer" / "Un día como mañana · hace N años", and from 2
     days away "Por estas fechas, el 12 de diciembre de 1994" (the place
     and "hace N años" under the title).
  3. A memory of a past year with this month (an approximate date or one
     without a day counts here): "Un mes como este · hace N años", as
     before.
  4. One picked for the day from all of them: "Un recuerdo de la familia",
     as before. So the card shows every day there is a memory.
- 29 February counts on 28 February in a year without one (and on its own
  day in a leap year).
- Several memories: one, the same all day for everyone (picked by the day
  from their ids). On this very day, the others are "y N más de ese día"
  under the card, a link to `recuerdos.html?dia=MM-DD` (the timeline
  filtered to that day and month in every year, with a chip "Del 12 de
  diciembre, todos los años" to take it away).
- Moments set apart are left out unless `?aparte=` turns their group on
  (the hub sends what the person ticked in Recuerdos).
- The answer: `{ show: false, day }` (no memory at all) or `{ show: true,
  day, mode ('day' | 'near' | 'month' | 'any'), offset (−3..3; null for
  month and any), years, match (the day matched, YYYY-MM-DD) and md
  (MM-DD) for day and near, more (the other memories of this very day;
  0 unless day), memory: { id, kind, title, date, place, cover, length } }`.
  It links to `recuerdos.html#<id>`. Nothing is read again for it beyond
  what the list reads.

**"Dichos y brindis" — short spoken moments.** A toast, a speech, a
saying, a poem or a song: a stretch of a tape moment's clip with its words
written out by an admin. No new media: it plays the moment's own clip from
`t0` to `t1`. One file, `DATA_DIR/_recuerdos/dichos.json`, owned by the
service user:

```json
{
  "v": 1,
  "dichos": [
    {
      "id": "brindis-1",
      "seg": "cinta-04-03",
      "t0": 65, "t1": 92.5,
      "kind": "brindis",
      "title": "El brindis de fin de año",
      "text": "Salud por los que están\ny por los que vendrán.",
      "who": [{ "name": "Ana", "tree": "I1" }, "Tío Lucho"],
      "note": "Antes de las doce.",
      "song": "s0123456789",
      "addedBy": "p0123456789ab", "addedAt": "2026-12-14T20:00:00.000Z",
      "updatedBy": "p0123456789ab", "updatedAt": "2026-12-15T09:00:00.000Z"
    }
  ]
}
```

- `id`: 1–40 of a–z, 0–9, `-`, unique (the page makes `d-<8 hex>`).
  `seg`: a tape moment's id. `t0`, `t1`: seconds **into that moment's
  clip** (not the tape), `t1` after `t0`, at most 30 minutes apart.
  `kind`: `brindis`, `discurso`, `dicho`, `poema`, `cancion` or `voz`
  (`DICHO_KINDS` in `js/recuerdos-engine.js`, with their words; `voz` is
  just someone's voice, a greeting or a story that is not a saying: it is
  in "Voces" and on the person's page, never in the "Dichos y brindis"
  list, see "Voces" below). `title`:
  1–80 characters. `text`: up to 1500 characters, line breaks kept.
  `who`: up to 20 people, each as a moment's `people` (a name, or `{ name,
  tree | member, unsure? }`). `note` (300), `song` (a song id of Canciones
  y poemas: "Ver en Canciones y poemas" while that app is on and the song
  is there), `revisar` (`true` while an admin has still to check who
  speaks and where it starts and ends; see "Por revisar" under "Voces"),
  and who added and changed it, when: optional.
- Checked on every read (cached by the file's size and time: **a hand
  edit shows on the next request, no restart**). A bad entry is left out
  and logged once (`[family] recuerdos: dichos.json: dicho 3 (x): …`), an
  id used twice keeps the first, at most 500 are read, a title, text or
  note too long is cut (logged); a file that is not JSON shows none.
  Nothing in it can crash a request.
- A dicho whose moment is not there (any more) is hidden (logged once),
  and so is one that starts after its moment's clip ends; `t1` is cut to
  the clip's end. The date, the place, the picture and the clip are the
  moment's; so is `aparte` (a dicho of a moment set apart is hidden in the
  list unless its group is switched on).
- **Check a file before loading it by hand:** `normalizeDichos(data)` in
  `vps/family-recuerdos.js` → `{ dichos, problems }` (never throws):

  ```
  node -e 'const r = require("./vps/family-recuerdos.js").normalizeDichos(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))); console.log(r.dichos.length + " ok"); r.problems.forEach(p => console.log(p))' dichos.json
  ```

  (It cannot know which moments exist; a `seg` not there shows in the log
  after loading: `… moment <seg> is not there; hidden`.)

The list (`GET /api/family/recuerdos`) gives `dichos: [{ id, memory, t0,
t1, kind, title, text, who: [{ key?, name, unsure }], note, date, place,
moment, cover, clip, aparte?, song?: { id, title }, audio? }]` (`audio`:
its own file, see "Voces"), by their moment's
place on the timeline, then their time, to everyone signed in. A dicho's
`text` is written by an admin and is sent; the speech search (`GET
dicho`) still never sends what is said in the transcripts.

On the page:

- "Dichos y brindis (N)" under the title leads to the list
  (`recuerdos.html?dichos=1`): cards with the kind, the title, who says
  it (a linked person leads to their page), the date and place, the words
  as a quote and the note; "Escuchar" plays it in the voices' bar at the
  bottom (see "Voces"; the list goes on after it); "Ver" plays just that
  stretch of the video in the card (the clip with `#t=t0,t1`, paused at
  `t1` too, since a phone may ignore a fragment's end; one at a time);
  "Ver el momento completo" opens the
  moment's sheet. Filters by kind and by person (`&clase=brindis`,
  `&quien=<a person's key or a name>`), in the address.
- A person's page lists "Sus dichos y brindis" over their memories (all
  of them, set apart or not, like the rest of a person's page; not the
  `voz` ones, which are in "Su voz").
- A video's sheet lists "En este momento": each dicho in it with its
  words and its times, a tap moving the clip there.
- Admins: "Agregar dicho" on a video's sheet (the kind, the title, where
  it starts and ends — "Ahora" takes where the video is, and the start
  comes filled in with it —, "Probar el trozo", the words, who says it:
  the moment's people to tick and other names, a note, the song), and
  "Editar" on any dicho (the list's "Editar" opens its moment with the
  form; "Borrar" there). `POST /api/family/recuerdos/dichos`, `PUT` and
  `DELETE /api/family/recuerdos/dichos/<id>` with `{ seg, t0, t1, kind,
  title, text, who, note, song }`; a 404 for anyone but an admin. Checked
  strictly (a limit passed is a 400, never cut; the moment must exist,
  the stretch be inside its clip, a linked person exist). The file is
  written whole, the one before first copied to
  `DATA_DIR/_recuerdos/history/_dichos/<time>.json` (the last 30); the
  entries it does not touch stay as they were. Each change is a log line
  (`[family] recuerdos: dicho d-1a2b3c4d added by p…`), as the other
  Recuerdos edits.

**"Voces" — the family's voices as audio.** Every dicho is someone's
voice; Voces lets the family listen to them one after another, on a phone
in a pocket too.

- **Audio files (optional).** `DATA_DIR/_recuerdos/voces/<dicho id>.m4a`:
  AAC, mono, just the stretch (`t0` to `t1`), with its **sidecar**
  `<dicho id>.json`, `{ "v": 1, "t0": 65, "t1": 92.5 }`: the stretch it
  was cut for, as `dichos.json` said then (the tool writes both). The list
  gives the dicho `audio: "/api/family/recuerdos/voz/<id>.m4a"` only while
  the sidecar matches its `t0` and `t1` (to a twentieth of a second); a
  file cut for another stretch (an admin nudged the start or the end), or
  without a sidecar, is **stale**: admins see `audioStale: true` and the
  page plays the clip instead until the tool cuts it again. The folder is
  looked at on every request (a file added shows on the next one, no
  restart). Without a file, every player plays the moment's clip from `t0`
  to `t1` (its sound; the screen must stay on for that one). A file made
  by hand needs its sidecar too.
- **Cut them with `tools/build-recuerdos-voces.js`** (as the service user,
  so the files are theirs):

  ```
  node tools/build-recuerdos-voces.js /opt/zavala-sync/data-family --dry-run   # what it would cut
  node tools/build-recuerdos-voces.js /opt/zavala-sync/data-family
  ```

  For each dicho of `dichos.json` (checked with `normalizeDichos`) whose
  file is not there, it finds its moment's clip and runs ffmpeg: `-ss t0
  -to t1 -vn -ac 1 -c:a aac -b:a 96k`, `loudnorm=I=-18:TP=-2`, a 0.3 s fade
  in and a 1 s fade out, `+faststart`; through `taskset -c 6,7 nice -n 10`
  when those are there. Each file is written as `.<id>.part.m4a` and renamed
  when ffmpeg is done (the site never serves half a file; a failed one is
  left for a look), then its sidecar. A file whose sidecar matches is kept;
  a stale one is cut again, the old file and its sidecar first moved to
  `voces/old/<id>-<time>.m4a` (never deleted; clear that folder by hand when
  you like). `--dry-run` says which are stale and why. A dicho without its
  moment or clip is skipped and said. Run it again after adding dichos or
  after a review session.
- **Served** at `/api/family/recuerdos/voz/<dicho id>.m4a` like the clips:
  anyone signed in while Recuerdos is on, GET and HEAD, only names of the
  pattern (1–40 of a–z, 0–9, `-`, then `.m4a`; anything else, `..` and
  `%2e%2e` included, is a 404), only from that folder, `audio/mp4`, byte
  ranges (iOS needs them to seek), ETag, `nosniff`.
- **The view** (`recuerdos.html?voces=1`, "Voces (N)" under the title next
  to "Dichos y brindis"; N: how many people): a card a person who speaks in
  some entry (initials, the name, linked to their page when linked, how
  many recordings and the years), most first; "Escuchar todas" plays that
  person's in date order (oldest first, undated last); "Escuchar todo"
  plays everyone's. Moments set apart follow the switch, as on the
  timeline.
- **A person's page:** "Su voz" (only when they speak in some entry,
  matched by their tree or roster link like the rest of the page; all of
  them, set apart or not): a row each, oldest first, with a play button,
  the title ("(¿?)" when their part is "por confirmar"), the date, how
  long, and "Ver el video" (the moment's sheet, its clip from `t0`).
- **The player:** one bar at the bottom of the page for all of these (the
  title, who, the date, previous / play-pause / next, the progress to drag,
  "3 de 12"); it stays while moving around Recuerdos. A plain `<audio>`
  with the Media Session API (the lock screen shows the title, who as the
  artist, the moment's picture, and previous / next), so it goes on with
  the screen locked. An entry without its own file plays its clip's
  stretch in a hidden `<video>`, stopped at `t1`. A video started anywhere
  on the page pauses the bar; "Escuchar" pauses the videos.
- **Por revisar (admins).** Entries loaded with `"revisar": true` (the
  speaker is a guess, the stretch rough) show a "Por revisar" badge to
  admins only (the family sees them as any other, a name marked unsure
  with "(¿?)"; the list sends `revisar` and `audioStale` to admins only).
  Voces has "Por revisar (N)" (`recuerdos.html?voces=1&revisar=1`): those
  entries, oldest first, "Escuchar todas (N)" plays them in the bar. On
  each row and in the bar, on the entry playing, an admin may:
  - **Confirmar**: `revisar` and every unsure mark on it go;
  - **Cambiar persona**: who speaks, one or more, searched in the tree and
    the family (the same search as "¿Nos ayudas?"; kept as a tree or roster
    link with the name); the people picked count as sure, `revisar` stays
    until "Confirmar";
  - **Editar**: the title, the kind, and the start and end by ±1 s (the end
    at least half a second after the start). A new start or end makes the
    cut audio stale (above): the bar plays the clip from the new start
    until the tool cuts it again;
  - **No es voz / Quitar** (asked once): the entry is deleted.

  A row's "Cambiar persona", "Editar" or "Quitar" plays that entry in the
  bar and opens the form there, so it is corrected while it sounds. They
  are the dichos' own admin routes (`PUT` / `DELETE
  /api/family/recuerdos/dichos/<id>`: a 404 for anyone else, checked
  strictly, the file before copied to `history/_dichos/`, a log line); a
  `PUT` without `revisar` keeps it as it was (so the "Dichos y brindis"
  form does not clear it).
- **Actividad:** a listen counts as its moment played (`play`, the moment's
  id), once per entry in a browser tab's session.
- **After deploying:** nothing is needed; the voices play from the clips.
  For the lock screen, run the tool (above) on the server.

**"Mapa" — the memories on a map.** Where each memory happened, as dots
on a map of Chile or of the world. The map is drawn on the page from
outlines that come with the site (`js/recuerdos-geo.js`, about 120 KB,
loaded only when someone opens the map): no map service, no tiles, no
request to anyone else, so no outside server learns who looks at what.

*Fuente de los contornos / Outline source:* Natural Earth v5.1.2
(naturalearthdata.com, **public domain**; "Made with Natural Earth"), the
GeoJSON of github.com/nvkelso/natural-earth-vector: the countries from
1:50m Admin 0, Chile from 1:10m Admin 0 (finer: most memories are
there), Chile's 16 regions from 1:10m Admin 1. Simplified, rounded to
0.01° and written by `tools/build-recuerdos-geo.js` (run it again on the
three files to rebuild; it says how). Somaliland is drawn with Somalia and
northern Cyprus with Cyprus, as World Explorer's map is.

A memory's place is free text (a moment's `place`, an album's or a dated
recording's). One file says which spots of the map each text is, owned by
the service user:

```json
{
  "v": 1,
  "spots": [
    { "id": "villa-ejemplo", "name": "Villa Ejemplo", "lat": -33.05, "lng": -71.4 },
    { "id": "pueblo-norte", "name": "Pueblo Norte", "lat": -29.9, "lng": -71.25 },
    { "id": "caleta-sur", "name": "Caleta Sur", "lat": -41.4, "lng": -73.1 }
  ],
  "places": {
    "Villa Ejemplo": ["villa-ejemplo"],
    "Viaje por Pueblo Norte y Caleta Sur": ["pueblo-norte", "caleta-sur"]
  }
}
```

`DATA_DIR/_recuerdos/lugares.json`:

- A spot: `id` (1–40 of a–z, 0–9, `-`, not starting with `-`; the page
  makes it from the name: "Caleta Ñandú" → `caleta-nandu`, `-2` when
  taken), `name` (1–60 characters), `lat` (−90 to 90) and `lng` (−180 to
  180), numbers in degrees (rounded to 5 decimals). **Spots are towns or
  communes, never a home's address.** At most 1000.
- `places`: a memory's place text **exactly as the memory has it** (after
  the site's usual cleaning: control characters gone, runs of spaces made
  one, the ends trimmed; capitals and accents count), 1–100 characters →
  its spots (a list of ids; one id as text also reads; each once, at most
  20: a trip through two towns is on both). At most 2000. A place text not
  in the table is simply not on the map.
- Checked on every read (cached by the file's size and time: **a hand edit
  shows on the next request, no restart**). A bad spot is left out and
  logged once (`[family] recuerdos: lugares.json: spot 3 (x): …`), an id
  used twice keeps the first, a name over 60 is cut (logged); a place's
  unknown spot ids are left out of it (logged), and a place left with
  none is left out; a file that is not JSON is no map at all. Nothing in it
  can crash a request.
- **Check a file before loading it by hand:** `normalizeLugares(data)` in
  `vps/family-recuerdos.js` → `{ v: 1, spots, places, problems }` (never
  throws; `places` is an object without a prototype):

  ```
  node -e 'const r = require("./vps/family-recuerdos.js").normalizeLugares(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))); console.log(r.spots.length + " spots, " + Object.keys(r.places).length + " places"); r.problems.forEach(p => console.log(p))' lugares.json
  ```

The list (`GET /api/family/recuerdos`) gives each memory whose place text
is in the table `spots: [ids]` (videos, albums and dated recordings
alike), and `lugares: { spots }`; to admins also `lugares.places` (to edit
them).

On the page:

- "Mapa (N lugares)" under the title leads to the map
  (`recuerdos.html?mapa=1`), when some memory shown is on it (or, for an
  admin, when some memory has a place).
- Two framings: **Chile** (Arica to Cape Horn, true to shape there) and
  **Mundo** (Equal Earth; it starts around the places that have
  memories). Drag to move, pinch or the wheel to zoom, the +, − and "Ver
  todo" buttons; on the map with a keyboard: the arrows move it, `+` / `-`
  zoom, `0` starts again, Tab goes through the dots (Enter opens one).
- A dot is a spot, sized by how many memories it holds, with the number.
  Dots that would touch merge (one dot with the sum); tapping a merged dot
  zooms in until they part (if they cannot, a sheet lists them).
- A dot opens a sheet: the spot's name, its region of Chile or its
  country, its memories as small cards (year, title, picture; newest or
  oldest first), a tap opens the memory over it (Back returns to the
  sheet), and "Ver todos en la línea de tiempo": the timeline filtered to
  that spot (`recuerdos.html?sitio=<spot id>`, with a chip "En Villa
  Ejemplo (en el mapa)" to take it away). `lugar=` stays the place's text,
  as before; `sitio=` is the map's spot, which may hold several texts.
- Filters: the decades ("Desde", "Hasta"; an undated memory is left out
  while there is a range) and "¿Dónde aparece…?" (a person), in the
  address (`&marco=mundo&desde=1980&hasta=1990&persona=t:I2`). Moments set
  apart follow the switch, as on the timeline.
- Under the map, **the same spots as a list** (the map is not the only way
  to them): by region of Chile, north to south, then by country, each with
  how many memories; a tap opens the same sheet.
- Admins: "Lugares sin ubicar (N)": the place texts of every memory (set
  apart or not) that no spot has, each with how many memories. "Ubicar":
  on one or more spots already there (searched by name), or on a new spot
  by its name and coordinates pasted as text ("-33.45, -70.66", or "33.45
  S, 70.66 O"; checked: latitude −90 to 90, longitude −180 to 180). The
  page says to use the town or the commune, not the address. A spot's sheet
  lists the texts that are it ("Quitar" each), "Cambiar nombre o
  coordenadas" and "Borrar el lugar" (its texts lose it; a text left with
  no spot goes back to "sin ubicar"). The routes: `POST
  /api/family/recuerdos/lugares/spots` `{ name, lat, lng, place? }` (a new
  spot; `place`: a text given to it at once), `PUT` / `DELETE
  …/lugares/spots/<id>` `{ name, lat, lng }`, `PUT …/lugares/places`
  `{ place, spots: [ids] }` (`[]` takes the text out); a 404 for anyone but
  an admin. Checked strictly (a limit passed is a 400, never cut; the
  spots must exist). The file is written whole from what was read (an
  entry left out on reading is not written back; the history copy keeps
  it), the one before first copied to
  `DATA_DIR/_recuerdos/history/_lugares/<time>.json` (the last 30); a log
  line each (`[family] recuerdos: spot caleta-nandu added by p…`).
- **After deploying:** nothing is needed (no file: no map yet, and admins
  start from "Lugares sin ubicar"). A file made by hand: check it with
  `normalizeLugares` first, then copy it to `DATA_DIR/_recuerdos/` owned
  by the service user; no restart.

**"Colecciones" — the memories by theme.** A view
(`recuerdos.html?colecciones=1`, "Colecciones (N)" under the title, next to
"Dichos y brindis" and "Mapa") with a card for each theme, made from the
memories' tags ("temas"; videos, albums and dated recordings alike):

- A card for every tag with **at least 3 memories the viewer sees** (the
  moments set apart follow the switch "Incluir …", as on the timeline), most
  memories first. Each card: a cover (the picture of one of its memories,
  picked by the theme's name and the memory's id, so it stays the same from
  one visit to the next), the theme's name, a small drawing, how many and
  the years ("22 recuerdos · 1988–2007").
- Tags are free text. Spellings that fold the same are one theme
  ("Cumpleaños", "cumpleanos"). The common ones have their own words and
  drawing (viaje → "Viajes" and a suitcase, verano → "Veranos" and a sun,
  colegio, cumpleaños, abuelos, navidad, campo, playa, deporte, tenis, casa
  nueva, aniversario, fiestas patrias, bautizo, nacimiento, música…: the
  list is `TEMAS` in `js/recuerdos-colecciones-engine.js`, the drawings
  `tema()` in `js/recuerdos-art.js`). Any other tag shows as written with a
  generic drawing (a label).
- A card opens the timeline filtered by that tag (`?tema=<tag>`, the filter
  that was already there), with the collection's header (name, count, years,
  "Ver seguido") instead of the usual one, and "Colecciones" to go back.

An admin may rename, hide, reorder or pick the cover of a theme, by hand
(there is no form for it yet), in one optional file owned by the service
user:

```json
{
  "v": 1,
  "temas": {
    "verano": { "name": "Los veranos", "cover": "v-cinta-04-02", "order": 1 },
    "familia ejemplo": { "hidden": true }
  }
}
```

`DATA_DIR/_recuerdos/colecciones.json`:

- The keys are tags as the page folds them (lower case, no accents, spaces
  tidied; "Cumpleaños" is read as `cumpleanos`), 1–30 characters; two that
  fold the same keep the first. At most 500.
- `name`: the card's name (1–40 characters; longer is cut). `hidden: true`:
  no card for it (the tag filter still works). `cover`: a memory's id
  (`v-<segment id>`, `a-<album id>`, `r-<recording id>`), used while that
  memory has the tag. `order`: a whole number −999 to 999; themes with one
  come first, smaller first, then the rest by count.
- Checked on every read (cached by the file's size and time: **a hand edit
  shows on the next request, no restart**). A bad field is ignored, a
  theme left with nothing is left out, each logged once (`[family]
  recuerdos: colecciones.json: tema "x": …`); a file that is not JSON is no
  touches at all. Nothing in it can crash a request. The list (`GET
  /api/family/recuerdos`) gives `colecciones: { temas }` as checked.
- **Check a file before loading it by hand:** `normalizeColecciones(data)`
  in `vps/family-recuerdos.js` → `{ v: 1, temas, problems }` (never throws;
  `temas` is an object without a prototype):

  ```
  node -e 'const r = require("./vps/family-recuerdos.js").normalizeColecciones(JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"))); console.log(Object.keys(r.temas).length + " temas"); r.problems.forEach(p => console.log(p))' colecciones.json
  ```

**"Ver seguido" — a set of memories one after another**, for watching
together on a TV or a phone. A full-window player:

- Ways in: "Ver seguido" on a collection's header and on a person's page
  (the timeline as it is filtered then), "Ver 1994 seguido" on a year's
  header (a year with 2 clips or more), "Ver estos N seguidos" under the
  filters of any other filtered timeline, and "Ver seguido (N)" on a spot's
  sheet in Mapa. The address keeps it: the filters plus `&seguido=1`
  (`&anio=1994` for a year, `&azar=<seed>` shuffled; a spot: its `#sitio-`).
  Opened from such a link, the player waits for a tap ("Empezar"): no sound
  before one. Back closes it. With `&ya=1` (the hub's "Ponme recuerdos") it
  starts by itself instead, where the browser lets it (see **The hub's front
  door**).
- Before each clip a title card (about 3 s; "Saltar" skips it): the date,
  the title and the place. Then the clip; at its end the next one's card.
  Play / pause, previous, next, "3 de 22" and a line of how far, "Al azar"
  (shuffled; the clip on screen goes on), "Pantalla completa" where the
  browser has it (not on an iPhone), close. Keys: space, ← →, Esc.
- Oldest first (date, then tape and time; undated last). Only tape moments
  with their clip play: albums and dated recordings are left out (the list
  does not give a recording's file), and the first card says how many
  ("2 recuerdos sin video no se incluyen").
- Where it was left is kept in that browser tab (sessionStorage, per queue):
  closing and opening the same one goes on from there; the end clears it.
- The screen stays awake while it plays (Wake Lock where the browser has
  it; a refusal is fine). Only the next clip's length is asked for ahead of
  time (`preload="metadata"`). The clips are 480p and shown whole, black
  bars around, never cropped. With "reduce motion" on, no fades.
- Actividad: each clip that plays counts as on its sheet, a moment opened
  and played (`memory` and `play`; the same one again within a minute is
  one).
- **After deploying:** nothing is needed (no `colecciones.json`: every
  theme as it comes). A file made by hand: check it with
  `normalizeColecciones` first, then copy it to `DATA_DIR/_recuerdos/`
  owned by the service user; no restart.

**Display names.** The tree comes from a GEDCOM export, and some of its
names are wrong or too long for the page (a grandfather recorded with a
first given name nobody ever called him by). An optional file says how
someone is shown in Recuerdos:

```json
{ "v": 1, "names": { "I6": "Fernando Ejemplo", "p0123456789ab": "Tía Ana" } }
```

`DATA_DIR/_recuerdos/people.json`: keys a tree id (`I` and 1–7 digits) or
a roster id (`p` + 12 hex); values text of at most 60 characters. A bad
key, an empty or longer name, or a bad file is ignored and logged once;
read again when the file changes (no restart). A name under a member's id
also counts for the tree person they are tied to (the tree id's wins).
What shows: the roster nickname > this name > the tree's short name (or
the roster name). With a name here, the person's page does not repeat the
tree's whole name under it. Admins change it from the person's page
("Cambiar nombre": the name, the tree's as a hint, "Volver al nombre del
árbol" to take it away; a note when a nickname shows first) — `PUT
/api/family/recuerdos/names/<tree id | roster id>` `{ "name": "…" }` (`""`
removes it; a 404 for anyone but an admin, or for someone not there; a
400 over 60 characters). The file is written as a tape is (below): the
old one first copied to `DATA_DIR/_recuerdos/history/_people/<time>.json`
(the last 30), the new one renamed over it, its permissions kept (a new
file: 0600); the other entries are kept as they were.

**Person pages.** `recuerdos.html?persona=t:I1` (or `m:p…`): a header
(the name, the tree's whole name when it differs, birth–death years when
the tree has them, how many memories, "Ver en el Árbol" while Árbol is on,
which opens `arbol-familiar.html?person=I1`) over that person's memories on
the same timeline, the other filters still there. Every linked name on a
card or a sheet leads there (on a sheet, in place of the sheet: Back goes
to where it was opened from). In Árbol, a person's page gets "Recuerdos
(N)" linking there while Recuerdos is on and N > 0
(`GET /api/family/recuerdos/counts`: `{ tree: { <tree id>: n } }`, one
request when Árbol loads; a 404 while Recuerdos is off, so no link).

**"Su historia"** (a person's page): their life in a few paragraphs, under
the header. An admin writes it there ("Escribir su historia"), keeps it as a
draft (only admins see it) or publishes it. An empty line starts a new
paragraph; `[las palabras](v-<moment id>)` links the words to a memory.
Plain text otherwise (no HTML), at most 6000 characters. Anyone in the tree
may have one, an ancestor in no memory too: the story gives them a page.
- **In the Árbol** a person's page shows it ("Su historia"), its links opening
  the memories in Recuerdos, while Recuerdos is on; not at the youngest level.
  Admins get "Escribir su historia" on anyone without one. `GET
  /api/family/recuerdos/counts` says who has one (`historias: [<tree id>]`)
  and `GET …/historias/<id>` gives it (`{ key, person, historia }`; a 404 for
  who does not read it; an admin gets `historia: null` when there is none).
- Data: `DATA_DIR/_recuerdos/historias.json` `{ "v": 1, "historias": { "I6":
  { "text": "…", "draft": true, "by": "p…", "at": "…" } } }`, by tree id (or
  roster id); each write keeps the one before in `history/_historias/` (the
  last 30). Read again when it changes. Only `"draft": false` is published.
- `PUT /api/family/recuerdos/historias/<id>` `{ text, draft }` (`""` takes it
  away; a 404 for anyone but an admin). `GET /api/family/recuerdos` gives
  `historias: { <person key>: { text, draft? } }`, drafts to admins only.
- A person limited to a circle reads only those of the people of their
  circles, and a link to a memory they do not see comes as plain words.
- Everyone who reads one and cannot edit it gets **Corregir un dato** under
  it: a private note to the admins (at most 1000 characters), `POST
  /api/family/recuerdos/suggestions` `{ kind: "historia", person: <person
  key>, text }`, kept with the other suggestions (`person` in place of
  `memory`), under the same limits. In the queue it links to the page; an
  admin edits the text there, then marks it **Hecho**. A 404 for a story
  that person does not read.

**"Primera vez en cinta" and "Sus cumpleaños"** (a person's page).
Under the header, one line: "Aparece por primera vez en 1991, a los 3
años · Verlo", their earliest dated tape moment (by date, then tape and
time; an approximate date counts, said "hacia 1991"). The age only when it
can be told for sure: an exact birth date in the tree (BIRT with day,
month and year) and a moment with a month (and a day, in the birth month);
otherwise just the year. Under it, "Sus cumpleaños": their birthdays on
tape, oldest first, as a row of small cards (the picture, "Cumple 7 años",
or "Cumpleaños de 1994" without an exact birth year, the date; a tap opens
the moment).

- A tape moment is a person's birthday when **all** of: they are linked in
  it to their tree person (not "por confirmar"); it reads as a birthday:
  a tag `cumpleaños` / `cumple…` / `birthday` (accents and capitals don't
  matter), or its title says cumpleaños / cumple / birthday (the summary
  alone does not count: summaries mention other people's birthdays in
  passing); and its date is within 10 days of their birthday from the
  tree's BIRT event (read as the hub's "Próximos cumpleaños" reads it; 28
  December is near a 3 January birthday of the next year; 29 February is
  28 February in other years). A date with a month and no day: the same
  month. No month, or no birthday in the tree: not by the rule.
- One card a birthday: the parts of a split moment (`…-b`, `…-c`) and
  other moments of the same birthday are one card, the first of them.
  Moments set apart follow the page (a person's page shows them all).
- Guests, roster-only people (`m:`) and people without a day and month of
  birth in the tree get no section, and nothing breaks.
- An admin's override, per moment: `"birthdayOf": ["I12", …]` in the
  tape's segment (tree ids) says whose birthday it is, whatever the rule
  says (the card's year: the birthday it is near, else the moment's year);
  `"birthdayOf": []` says it is nobody's. In "Editar este momento" →
  Cumpleaños: Automático / Es el cumpleaños de… (the moment's tree people)
  / No es el cumpleaños de nadie. A bad id in the file is logged and left
  out.
- The server works it out (`GET /api/family/recuerdos`: each person in
  `persons` may carry `cumples: [{ id, y, age?, aparte? }]` and `first: { id,
  y, age?, approx?, aparte? }`; `js/recuerdos-engine.js` `cumplesOf`,
  `firstOnTape`). The birthday itself is never sent, nor `birthdayOf`
  (only the editor's `GET moments/<id>` gives that, to admins).

**Moments set apart** ("Incluir viajes de los papás"). Some moments are
not much about the rest of the family (the owner's parents' trips on their
own: Europe, Africa…). A tape's segment may say `"aparte": "<group>"`;
those moments are hidden unless the person turns their group on.

- The groups are a catalog in code, `APARTE` in `js/recuerdos-engine.js`
  (an id of 1–30 of a–z, 0–9, `-`; its words in Spanish and English).
  Today one: `viajes-papas`, "viajes de los papás" / "parents' trips". A
  group that is not there (a typo, or anything else) is logged once
  (`… aparte "x" is not a known group …; ignored`) and the moment shows
  as any other. A new group: add it to `APARTE` (the switch shows its
  words: "Incluir <es>" / "Include <en>").
- Hidden, unless that group is on: the timeline, its counts, the kinds,
  the person / place / tag lists (and their counts: a place only a hidden
  moment has is not offered), the year jump, the search box, "¿Dónde se
  dice…?" and the hub's "Un día como hoy". Shown always: a person's page
  (`?persona=`: someone looking for a person sees all their moments) and a
  link to a moment (`recuerdos.html#v-<id>`, a shared link, the hub's
  card, the moments before and after it on its tape).
- The switch: a checkbox over the filters, "Incluir viajes de los papás
  (N)", only when some moment is in the group (N: how many), never on a
  person's page. Off at first. Kept per person in their browser
  (`localStorage`, `zs_recuerdos_aparte_<member id>`: `{ "on": [ids] }`;
  the family site has no per-person settings on the server besides the
  language), so another device starts off again. The hub reads the same
  key.
- The server: `GET /api/family/recuerdos` gives every memory (a set-apart
  one with `aparte: "<id>"`) and `aparte: [{ id, es, en, n }]` (the groups
  with at least one memory); the page leaves them out. `GET today` and
  `GET dicho` leave them out themselves unless asked with
  `?aparte=<id>[,<id>]` (unknown ids ignored), so "Un día como hoy" never
  picks a hidden moment and the 60 best spoken matches are all shown ones.
  Árbol's "Recuerdos (N)" counts them (it leads to the person's page).
- **After deploying:** add `"aparte": "viajes-papas"` to each of those
  segments in their tapes' files (by hand or a script; no restart), then
  check the log for `aparte` problems. The admin's moment editor keeps
  the field as it is (it does not change it).

**"¿Dónde se dice…?" — a moment by what is said in it.** The search box
also finds the moments where its words are said, from the tapes'
transcripts (`vps/family-recuerdos-dicho.js`). One plain-text UTF-8 file a
tape, only on the server (never in the repository), owned by the service
user:

```
DATA_DIR/_recuerdos/transcripts/<tape id>.txt
0:03:12 Mañana nos vamos todos al campo.
0:03:15 ¿Quién trae la torta?
```

- One phrase a line: a time (`H:MM:SS`, or `M:SS`; a fraction such as
  `.5` and `[ ]` around it are fine) in seconds into the **tape** (like a
  segment's `start` and `end`), a space, the words. A line without a time
  is skipped; so is everything after 40 000 lines (and a line's words
  after 2 000 characters). A file over 4 MB is not searched. Each problem
  is logged once by file name (never with the line's words).
- A tape without a file simply has no search by speech. Files are read
  only when someone searches, and again when one changes (its time or
  size): no restart. `GET /api/family/recuerdos` says how many tapes have
  one (`sources.dicho`); the page only asks when it is more than 0.
- A line belongs to the moment of its tape whose `[start, end)` holds its
  time (a moment without an `end` lasts until the next one starts, or the
  tape's `duration`); a line in no moment is not found.
- `GET /api/family/recuerdos/dicho?q=` (anyone signed in, while Recuerdos
  is on; a 404 otherwise, a 403 without a token): `q` 3 letters or more,
  60 characters at most (else a 400); at most 40 searches a minute a
  person (then a 429). Accents and capitals do not count; each word of 2
  letters or more matches a said word that starts with it ("pasc" finds
  "Pascuero"); every word must be said in the same moment. Moments where
  they are said within 30 seconds of each other come first, then those
  where they are said more. It answers `{ results: [{ id: "v-<segment
  id>", at: [seconds into the clip, up to 3] }] }`, at most 60 moments.
- Some words are never searched (rude, sexual and drug words, Spanish
  and English; a short list, `BLOCK` in `vps/family-recuerdos-dicho.js`):
  a query with one finds nothing (a 200 with no results, so the page shows
  its usual "Ningún recuerdo con eso", with no reason), and they are left
  out of the index, so a prefix cannot reach them. The list is never sent
  or logged.
- **The rule: what is said is never sent to the browser.** Whisper's text
  can hold anything (and garbles names), and children use the site; the
  answer has only ids and times, nothing of the transcript, and the page
  shows only what the person typed: «torta» se dice en 0:12. Keep it that
  way (`tests/unit/family-recuerdos-dicho.spec.js` checks it).
- On the page, the memories found by their title, text, people, place or
  tags come first, as always (with the line too when the words are also
  said there); the ones found only by what is said follow under "Se dice
  en estos videos", best first, the other filters still applying. A tap
  on a time opens the moment's sheet with its clip playing from there (a
  `#t=` media fragment, and `currentTime`); on the sheet the same times
  move the clip.
- **After deploying:** copy each tape's transcript to
  `DATA_DIR/_recuerdos/transcripts/<tape id>.txt` (the tape's file name,
  e.g. `cinta-07.txt`), readable by the service user. Nothing else.

**"¿Sabes quién es?" — the family's suggestions.** On a memory's sheet,
"¿Nos ayudas?" lets anyone signed in:

- for a name nobody has linked, or one "por confirmar": say who it is,
  searching the tree and the family (`GET /api/family/recuerdos/find?q=`:
  the tree while Árbol is on, or for an admin; the roster by name or
  nickname always), or typing a name;
- for an album: say who else was there (a tree or roster person);
- for any memory: leave a note (at most 300 characters) about the date,
  the place or anything else.

`POST /api/family/recuerdos/suggestions` with `{ memory, kind: "person",
name, key?, who: { tree } | { member } | { text } }`, `{ memory, kind:
"album", who: { tree } | { member } }` or `{ memory, kind: "note", text }`;
checked against the memory as it is now (a person suggestion only for a
free-text or unsure name that is on that moment; an album one not for
someone already there). Each is one file,
`DATA_DIR/_recuerdos/suggestions/<16 hex>.json`:

```json
{ "v": 1, "id": "3f2a…", "memory": "v-cinta-04-03", "kind": "person",
  "payload": { "name": "Diego", "who": { "tree": "I9" } },
  "by": "p0123456789ab", "at": "2026-12-07T20:00:00.000Z", "status": "open" }
```

At most 30 a person in a day (a rolling 24 hours; then a 429), and at most
2000 waiting for the whole site. The person sees "Gracias, un
administrador lo revisará".

**The admins' review.** Admins see "Sugerencias (N)" on the page, which
opens the queue (`recuerdos.html?sugerencias=1`; `GET
/api/family/recuerdos/suggestions`, oldest first, each with what it would
do now). For anyone else the queue and its routes are a 404.

- **Aprobar** (`POST …/suggestions/<id>/approve`) makes the change: a
  person suggestion links that name in the moment's `people` (`{ name:
  <the tape's spelling>, tree | member }`; a typed name replaces it as
  free text; "por confirmar" goes), written to the tape file as the editor
  writes it (below); an album suggestion adds the member to the album's
  "quiénes estaban" through Álbumes' own store (its history copy and
  `rev`, as an edit there). Only roster people can be on an album: for
  someone who is only in the tree the queue says so and offers **Guardar
  como nota** (`…/note`: it stays in the queue as a note) — or add them to
  the roster first (Inicio → Ajustes → Miembros) and approve. If the
  moment changed meanwhile (the name is not there any more) it is refused
  (409) and the queue says so.
- A note is "approved" by making the change by hand (a moment's editor
  below; an album's "Editar el álbum"), then **Hecho**.
- **Descartar** (`…/dismiss`).

Approved, done and dismissed suggestions move to
`DATA_DIR/_recuerdos/suggestions/archive/` with their `status`
(`approved`, `dismissed`), `doneBy` and `doneAt`.

**"Lo que recuerda la familia" — the family's own memories under a
moment.** Where "¿Nos ayudas?" is private (a suggestion only an admin
reads), this is open: under any memory (a tape's moment, an album, a dated
recording) anyone signed in taps **Contar un recuerdo** and writes what the
tapes do not say ("ese perro se llamaba…", "ese día llovió…"); the whole
family then reads it there, oldest first, with the author's name and the
day. The sheet says which is which: "Contar un recuerdo — lo verá toda la
familia" and, under "¿Nos ayudas?", "Corregir un dato — solo lo ve un
administrador".

- **What a note is:** plain text, at most 1000 characters, line breaks
  kept (never HTML: the page escapes it). Written while a video is at a
  point (1 second or more), the form offers "En el minuto 1:23 del video"
  (on unless unticked): the note then has `t` (seconds into the clip) and
  shows a time chip that plays the clip from there.
- **Who may do what:** anyone signed in adds. The author is who is signed
  in (Cloudflare Access's identity, the roster id): the body never says.
  Only the author changes the words (and may drop the time); the author or
  an admin deletes it (asked first). An admin has **Ocultar** on anyone
  else's note: one tap, and it is gone for the family (its author too),
  kept for admins with "Oculto: solo lo ven los administradores" and
  **Mostrar** to bring it back. Writes from another site are refused (the
  same Origin check as every write). At most 30 notes a person in a rolling
  24 hours (then a 429, "Ya contaste muchos recuerdos hoy"), at most 200 on
  one memory.
- **Published at once** (the site is the family's only, behind Access). A
  new note is in Actividad (kind `nota`: "Contó un recuerdo en: <the
  memory>", and "Recuerdos donde más contó la familia" in the top lists),
  so an admin sees what was written.
- **Where it shows:** the memory's sheet; a card says "2 recuerdos de la
  familia"; the front has "Lo último que contó la familia" (the latest
  four, newest first, each a link to its memory). A moment set apart
  (`aparte`) keeps its notes with it: on its sheet always (as the moment),
  on the front only while its switch is on. Hidden notes count nowhere; a
  memory that is gone takes its notes out of sight (the file stays).
- **API:** `GET /api/family/recuerdos/notas/<memory id>` (`{ notas: [{ id,
  text, at, edited, by, mine, t?, hidden? }] }`: the author's name as the
  roster has it now, never their id; hidden ones to admins only); `POST
  …/notas/<memory id>` `{ text, t? }`; `PUT …/notas/<memory id>/<note id>`
  `{ text?, t? }` (the author; `t: null` drops the time) or `{ hidden:
  true | false }` (an admin); `DELETE …/notas/<memory id>/<note id>`. A
  write answers the memory's notes again, its `count` and the list's
  `latest`. Not the author: 403; a hidden note for a non-admin, a memory or
  note that is not there: 404.
- **Files:** one a memory, `DATA_DIR/_recuerdos/notas/<memory id>.json`:

```json
{ "v": 1, "memory": "v-cinta-04-03", "notas": [
  { "id": "3f2a9c01b7de", "memory": "v-cinta-04-03",
    "text": "Ese perro se llamaba Canela.\nEra de la vecina.",
    "author": { "id": "p0123456789ab", "name": "Tía Ana" },
    "createdAt": "2026-12-07T20:00:00.000Z", "updatedAt": null, "t": 83.5 } ] }
```

  (`author.name` is the name at the time, used only if they leave the
  roster; a hidden note also has `"hidden": true, "hiddenBy", "hiddenAt"`.)
  Checked on read by `normalizeNotas(data, memoryId)` (exported from
  `vps/family-recuerdos.js`: check a file before loading it by hand): a
  note with a bad id, an id used twice, another memory's id, no author
  (a roster id), no date or no text is left out (logged once); a longer
  text is cut at 1000; a bad `t` is dropped. A file that does not read is
  logged and nothing of it shows; nothing in one can break a request.
  Every write (add, edit, hide, delete) first copies the file it replaces
  to `DATA_DIR/_recuerdos/history/_notas/<memory id>/<time>.json` (the last
  30), then writes the new one beside it and renames it over (never half
  written). To undo, copy a history file back.
- **After deploying:** nothing is needed (no folder: no notes yet).

**The admins' moment editor.** On a video's sheet an admin has "Editar
este momento": title, date (its words, year, month, day, approximate),
place, summary, tags and people (link or unlink each to a tree or roster
person, mark "por confirmar", add or remove). `GET` / `PUT
/api/family/recuerdos/moments/<segment id>` (admins; a 404 for anyone
else). Checked exactly as the reader checks a file, and the moment must
still read after the change (else a 400 with the reason): limits are
refused, not cut; a tree or roster link must exist. The tape file is then
written whole: the file it replaces is first copied to
`DATA_DIR/_recuerdos/history/<tape id>/<time>.json` (the last 30 a tape
kept), and the new file is written next to it and renamed over it (never
half written; its permissions kept). If the copy cannot be made nothing is
written (a 500). Clips, posters, times and the other moments are never
changed. To undo an edit, copy the history file back over the tape file.
The `_recuerdos` folder and the tape files must belong to the service user
(as above) for the page to write them; if not, a save or an approval is a
500 and nothing changes.

**The page:** the timeline by decade and year (a quick jump to a decade or
a year); each memory a card with its picture (lazy), date, place, two
lines of its summary, people and its kind. A tap opens a sheet (Back or
Escape closes it): a video plays there, with "Momento anterior" /
"Momento siguiente" on its tape and "Abrir la cinta en Google Fotos"
"desde 1:19:40" (Google's link cannot jump to a time, so the page says
where); an album shows its cover, date, place, who was there (each a
link to their page), occasions, note and who added it, with "Abrir el
álbum en Google Fotos" (a new tab) and, for whoever added it or an admin,
"Editar el álbum" (the form of "Álbumes de fotos", in the sheet: the
cover, the link and the rest, "Borrar el álbum"; admins: earlier
versions); a recording opens its song in Canciones y poemas at that
recording. `recuerdos.html#<id>` opens a memory and
`recuerdos.html#nuevo-album` "Agregar un álbum"; the filters are in the
query string (`q`, `tipo` = videos / albumes / grabaciones, `persona` = a
person's key, `lugar`, `tema`, `dia` = MM-DD, `sitio` = a spot of the map; an older `persona=<name>` still finds that
name). An album is found by the search, a person, a place and an
occasion like any memory.

## Recetas

*Las recetas de la familia: los ingredientes, la preparación, la historia y
la foto de la tarjeta escrita a mano.*

**What the organizer does (an admin):** Hub → Ajustes → Apps: turn on
"Recetas". It starts empty (no recipes ship with the app; the page invites
the first one) and shows under "Más" on the hub. Nothing else to set up.

**Adding one** ("Agregar", on a phone first): the title, "De quién es" (free
text: whose recipe it is, where it comes from), "Foto de la tarjeta" and
"Foto del plato" (the camera or the gallery; each photo can be switched
between card and dish), the ingredients (one per line; a line ending in
`:` such as `Para la masa:` is a heading) and the steps (one per line; their
own numbers, `1.` `2)` `Paso 3:`, are dropped). Under "Más detalles
(opcional)": portions, time, occasions and kinds (postre, asado, navidad,
once… or one's own), people of the family from the roster, and the story.
Only the title and either something typed in or one photo are needed. A
recipe that is only its photo shows "Falta escribirla", the list counts and
filters them ("¿La escribes tú?"), and "Escribirla ahora" opens the editor
with the card above the boxes. What is typed is kept on the device until
it is saved (a phone's camera can reload the page). Photos are made JPEG on
the device before they go (the card up to 2000 px, a dish 1600 px). Nothing
is read from the photos (no OCR) and nothing goes to any outside service.

**For everyone:** search by every word of the title, whose, the people,
tags and the text (accents and case don't matter); tag filters. A recipe:
the dish's photo and the others large (Back closes them), the portions
control (− / + on the portions when the recipe says how many, else ×½ ×1
×2 ×3), ingredients to tick off (kept on the device), "Cocinar", "Imprimir".
**Scaling** (`js/recetas-engine.js`) changes only an amount at the start of
a line that reads safely: whole numbers, decimals (`1,5` or `1.5`),
fractions (`1/2`, `1 1/2`, `½`), ranges (`2-3`, `2 a 3`) and units glued to
the number (`200g`); the word right after it follows the number
(`1 taza` → `2 tazas`). Anything else (`Una pizca`, `Ralladura de 2
limones`, `180°`, `2x3`, a year) stays exactly as typed and is marked `*`
with a note while scaled. **Cocinar** opens full screen over the recipe
(Back or ✕ closes it): first the ingredients (scaled, to tick off), then
one step at a time, large, with A− A+, swipe or the arrow keys; when only
photos exist it shows them. It asks the browser to keep the screen on
("La pantalla se queda encendida" when allowed) and lets go on close.

**Who may do what** (server-side, `vps/family-recetas.js`, as Cancionero):
everyone with full access reads, adds and edits any recipe (the last
editor and time are kept, the replaced version goes to the history) and
adds photos. Who added a photo, or an admin, takes it out (its file is
deleted). Who added a recipe, or an admin, deletes it. Admins see a
recipe's earlier versions and put one back, and bring back a deleted one
("Administrar: recetas borradas" on the list). An admin's preview of a
circle is read-only, and people limited to a circle get a 404 for the
page, its files and its API, and no card (see "Círculos").

**Data:** one file per recipe, `DATA_DIR/_recetas/recipes/<id>.json`
(format in the header of `vps/family-recetas.js`), written atomically;
photos in `DATA_DIR/_recetas/photos/<32 hex>.<jpg|png|webp>` with a
`<32 hex>.json` beside each (who sent it, when). Everything is re-read and
checked on every request. Limits: 2000 recipes, title 100 characters,
ingredients 200 lines, steps 120 lines, story 4000, portions 1–200, 10
tags, 20 people, 12 photos a recipe, 8 MB a photo, 4 GB of photos in all,
24 photos waiting for a recipe per person. A photo's first bytes must be
JPEG, PNG or WebP; it is served only to the signed-in family, with
`nosniff` and a sandbox CSP. A photo is its sender's (and the admins')
until a recipe names it; one no recipe or version names is removed after
a day. Deleting a recipe keeps its photos, so bringing it back keeps them.

**By hand** (on the server; make a copy first): write
`DATA_DIR/_recetas/recipes/<name>.json` (`<name>`: 1–40 of a–z, 0–9, `_`,
`-`), e.g. `{ "v": 1, "title": "…", "ingredients": "2 tazas de harina\n…",
"steps": "…", "tags": ["postre"] }`; missing or bad fields read as empty and
a recipe with no title is skipped. Only an admin deletes a recipe written by
hand.

## Trivia (¿Cuánto sabes de la familia?)

`trivia.html` (internal id `trivia`, off until an admin turns it on). A quiz
made from what the site already holds: Recuerdos' moments (their years,
places and tagged people), the dichos (who says them) and the family tree
(who is whose what). `vps/family-trivia.js` reads the data on every request
and asks `js/familia-trivia-engine.js` (pure, seeded) for the questions; the
page (`js/familia-trivia.js`, `css/familia-trivia.css`) gets a question's
options and learns which one is right only when it answers. It writes
nothing; its files are named `familia-trivia*` because `trivia*.js` are the
household's Trivia Familiar.

**Kinds** (a person picks which to play; each shows how many it can make now):

- *¿De qué año es?* A moment or an album with an exact year (never "c.",
  "hacia", a range, a label that hedges or says another year; an album's
  photo date only when its title says the same year). Only its picture
  before answering (a camcorder may print the date on the clip), never one
  whose words say a date is on the screen. The other years at least 3
  apart (5 for kids).
- *¿Dónde fue?* A memory whose place is one spot of Recuerdos' map. The
  other spots are used by other memories, at least 80 km away (300 for
  kids; 150 from a lake or valley), never an area (lake, river, valley,
  island…), never a name that contains the right one or a word of its place,
  title or summary.
- *¿Quién sale aquí?* A video moment with someone tagged for sure (not
  "por confirmar", not the one said to be filming). The others are tagged
  nowhere on that tape, nor on the same day, nor named in any free-text
  name, title, summary or dicho there. When the moment has a group or an
  occasion in it ("toda la familia", "los primos", a birthday, a
  Christmas…), the others are only people who could not be there: born
  after that year or no longer alive, from the tree (never said, only used
  to choose).
- *¿Quién lo dijo?* A dicho checked by an admin (not "revisar"), of one
  linked speaker for sure, in one voice (no lines of dialogue), whose
  words do not name them. Its title is never shown (it often says who
  speaks). The voice plays its stretch of the clip, or its Voces audio.
- *¿Qué son entre ellos?* Two linked tree people who are near kin by birth
  (parent, grandparent, child, grandchild, sibling, uncle or aunt, nephew
  or niece, first cousin, husband or wife), by `js/arbol-kin.js`; no half,
  adopted or doubly related pairs. The wrong words are of another
  generation, so they cannot be true as well. Needs Árbol on.

Never asked: living people's birth dates or ages, deaths, illness, anything
from a moment whose words speak of a clinic, hospital, funeral or the like,
moments set apart (aparte), guests who are not in the tree. Names are shown
without the life years people.json's display names may carry. When in
doubt the question is skipped.

**Playing.** "Jugar": 10 questions on one phone. "En la mesa": big type,
two to four teams take turns on one screen and it keeps the score. "Para
niños": three options, the player's close family (their tree person's
grandparents to grandchildren, uncles, cousins and spouses; else the 20
most tagged), more pictures. After each answer: the right one, the
moment's clip, "Ver en Recuerdos", "Ver en el Árbol" (kinship), and
"Corregir un dato": a note to the admins through Recuerdos' own
suggestions (`POST /api/family/recuerdos/suggestions`, kind `note`, the
text starting "Trivia (<kind>):"), reviewed in Recuerdos' queue. The round
in play is kept in the tab (sessionStorage) so it goes on after a visit to
Recuerdos; Back leaves it ("Seguir la partida" brings it back). The
person's own best score per level stays in their browser
(`zs_familia_trivia_<id>`), never sent: no ranking of family members.

**Routes** (GET only, while the app is on; a 405 for anything else):

- `GET /api/family/trivia?nivel=normal|peques` -> `{ kinds: [{ id, n }],
  level, recuerdos, arbol }` (the counts kept a minute for the same data,
  player and level).
- `GET /api/family/trivia/ronda?tipos=anio,lugar,quien,dicho,parentesco&nivel=…&n=1-30&semilla=1-2147483647`
  -> `{ seed, level, questions }`, no answer in them; at most 30 rounds a
  person a minute (429, `code: 'limit'`).
- `GET /api/family/trivia/respuesta?q=<question id>&r=<option id>` ->
  `{ correct, right, label, say, memory, links }`. A question's id says how
  to make it again (kind, level, subject, seed), so nothing is kept between
  requests; when the data changed and it cannot be made again, a 410
  (`code: 'gone'`) and the page moves on.

**Círculos.** Not one of `LIMITED_APPS`: a person limited to circles, or an
admin previewing one, gets a 404 from the page and the API
(`LIMITED_API` entry `hidden: true`) and sees no card.

## Actividad

*Quién entra al sitio, cuánto rato y qué abre. Solo lo ve quien organiza el sitio.*

**Who sees it.** The emails in `FAMILY_STATS_VIEWERS` (comma-separated, in
`/etc/zavala-sync/family.env`); when it is unset or empty, the admins
(`FAMILY_ADMINS`). Everyone else, an admin left off the list included, gets
a 404 for `actividad.html`, its own `js/`/`css/` files and
`/api/family/activity…` (never a 403: the page is not there for them), and
the hub shows them no link. A viewer finds it at hub → Ajustes → Actividad
del sitio (a viewer who is not an admin gets a "Ajustes" with only that).
To set it, add one line and restart:

```bash
printf '%s\n' 'FAMILY_STATS_VIEWERS=<the organizer email>' | sudo tee -a /etc/zavala-sync/family.env >/dev/null
sudo grep -c '^FAMILY_STATS_VIEWERS=' /etc/zavala-sync/family.env   # 1 (prints no values)
sudo systemctl restart zavala-family.service
journalctl -u zavala-family.service -n 5    # "... Actividad for 1 viewer(s)"
```

**What is recorded** (`vps/family-activity.js`), for each signed-in person:

- a page they open: the hub or a catalog page (`page`), when the server
  serves its HTML;
- a song or poem they open (`song`, its id), when the page asks the server
  for it;
- a suggestion they send in Recuerdos (`suggest`, the memory's id), when
  the server stores it;
- a note they write under a memory in Recuerdos ("Lo que recuerda la
  familia": `nota`, the memory's id), when the server stores it (never its
  words; the page cannot send this one itself);
- from the pages' small beacon (`js/family-seen.js`, a same-origin POST to
  `/api/family/seen`): an album opened in Google Photos (from Recuerdos,
  the hub's card or the old Álbumes page; it counts for Recuerdos while
  Recuerdos is on, else for Álbumes; the days before the albums moved
  into Recuerdos show under it too, see "Álbumes de fotos"), a memory opened in
  Recuerdos or from the hub's "Un día como hoy" (`memory`, its id), a
  Recuerdos video played (`play`, its id), a person's page in Recuerdos
  (`persona`, the person's key `t:I12` / `m:p…`), a Navidad tab, a person's page in the tree; "alive"
  when someone uses a page again after 5 minutes or more (a tap, a key, a
  scroll), so a long visit counts its time; "end" when the page is hidden or
  left. At most 120 beacons in 10 minutes a person; an app that is off
  records nothing.

Each event: the time, the person's roster id, the app, what (one of a fixed
list), the item id when there is one (checked against its pattern; a
Navidad tab from its fixed list), phone / tablet / desktop (worked out from
the User-Agent, which is then dropped) and the two-letter country of
`CF-IPCountry` when Cloudflare sends it. **Never** an IP address, the
User-Agent, a query string, a request body or anything someone typed; never
the dashboard's own requests, static files, `/api/ping`, a `HEAD`, the
service worker or any other API call. The beacon sends nothing that
identifies the device and goes nowhere but the site itself.

**Files.** `DATA_DIR/_activity/<YYYY-MM-DD>.jsonl`, one per day in Pacific
time (America/Los_Angeles), one JSON event a line, append only (folder 700,
files 600):

```
{"t":1796500800000,"m":"p0123456789ab","a":"cancionero","k":"song","i":"s1f11c24283","d":"phone","c":"CL"}
```

Events wait in memory and are written every 3 seconds (never on a
request's path); a failure to write is logged (at most once a minute) and
never fails the request. A day file stops at 4 MB (the rest of that day is
dropped, logged once); at most 5000 events wait in memory. Files older than
400 days are deleted at start and then once a day. A line that is not a
clean event is skipped when read. To forget everything: stop the service,
`rm -r DATA_DIR/_activity`, start it.

**Visits and time.** A visit is one person's events with no gap over 30
minutes; its time is its last event minus its first, at least a minute
(a one-page visit). An "end" closes an open visit but starts none. A visit
counts on the Pacific day it started. The page says that times are
estimates.

**The page** (`actividad.html`, `js/actividad.js`, `css/actividad.css`): 7 /
30 / 90 days or everything kept; people, visits and time; visits and people
per day (bars and a line on one axis, a tooltip by pointer or arrow keys,
"Ver como tabla"); the people (name and nickname, last seen, visits, time,
apps, device), with whoever is on the roster with an email and never came
listed as "Todavía no ha entrado" (and those with no email apart); each
app's visits; the most opened songs, albums, memories, videos played, people's pages, suggestions sent and notes written (Recuerdos),
people in the tree and Navidad tabs, titled from their own stores ("(ya no está)" when deleted). A tap on
a person: their recent visits (60 at most), each with when, how long, the
device, the country and what they opened. iPads that ask for the desktop
site count as desktop.

## Círculos

Limited access, for someone who should see only part of the family's
memories. The server enforces it on every request; the pages only leave out
what the server would refuse.

**The model.** `DATA_DIR/_circulos.json` (`vps/family-circulos.js`):

```json
{ "v": 1, "circles": { "c1a2b3c4d": { "name": "Rama del sur", "people": ["I12", "I40"],
  "include": ["v-cinta-03-07"], "exclude": ["v-cinta-01-02"], "albums": ["navidad-2010"] } } }
```

- `people`: tree ids, stored as the admin chose them (never worked out from
  the tree's relations). A memory where one of them is tagged for sure (a
  tag "por confirmar" does not count) is in the circle.
- `include`: memory ids put in by hand (a moment `v-…`, a recording `r-…`).
- `albums`: album ids. An album or a recording is in a circle only when it is
  listed (never by its people).
- `exclude`: memory ids taken out ("Quitar"). Excluded wins, in that circle:
  over its people, the hand and its albums. Another circle of the same
  person may still have it.
- A member's `circles` in `_members.json` (set and read only by admins
  through the members routes): they see the union of those circles. No
  `circles`: everything, as before. `circles: []`: nothing. Admins always see
  everything.
- **Fails closed.** A file that does not read (not JSON, a wrong `v`, a bad
  id, a field of the wrong type, too many entries), an unknown circle id in a
  member's list, or a malformed list: that person sees nothing, never
  everything. A broken file is logged once; admins see the problem in
  Ajustes, and no change is written over it (409) until it is fixed by hand.
- Every change keeps the file before it in `.history/_circulos/` (the last
  30) and logs a line (`[family] circulos: …`), like the other edits. A
  change takes effect on the next request (no restart, no cache to wait for:
  the file is read again when its mtime or size changes).

**Waiting ("Esperando acceso").** On a first visit, someone who is not an
admin and matches no member (by email) and no email link is stored in
`_people.json` with `waiting: true`. Until an admin sets what they may see
(Editar → "Qué puede ver" → Guardar), every page is a short "Falta que te
den acceso" page (403, nothing of the site, no script) and every API answers
403 `{ code: 'waiting' }`. The roster shows them to admins only. A member
added with an email and circles is limited from that person's very first
request: there is no moment of full access.

**What a limited person gets.** The central gate is `LIMITED_API` in
`vps/family-site.js` (default-deny: a route not in the table is refused,
403), then `LIMITED_ROUTES` in `vps/family-recuerdos.js` for each Recuerdos
route (not listed: 404), then per-item filters. A memory they do not see is
a 404 exactly like one that does not exist, and leaves no trace in any
answer: counts, "1 de 3" and the neighbours (worked out over their slice
only), tape titles of tapes with nothing for them, people, places on the
map, themes, notes and their authors, dicho search, song links.

| Route | Limited person |
|---|---|
| Pages | the hub, `recuerdos.html`, `arbol-familiar.html` and their files; every other app page and Actividad: 404 |
| `GET /api/ping`, `GET /api/me` | yes (`limited: true`; never their circles) |
| `PUT /api/me` | their language only |
| `GET/PUT /api/kids/<their id>/…` | their own bucket |
| `GET /api/kids/_household/family_tree*` | to read (Árbol); every write 403 |
| `/api/kids` (list), other people's buckets | 403 |
| `GET /api/files/arbol/<id>` | the tree's photos, documents and recordings, to read; writes and deletes 403 |
| `GET /api/family/people` | themselves, and the name of who wrote a note they can read; no emails, circles, birthdays, tree ids |
| `GET /api/family/config` | Recuerdos and Árbol only; no link cards, no family photo; `PUT` 403 |
| `GET /api/family/recuerdos` | their memories; persons (cumples, "first"), dichos without song links, the map's spots, Colecciones' themes, notes' counts and latest: all from their slice; no tape link to Google Photos, no link to Canciones |
| `…/recuerdos/today` | "Un día como hoy" from their slice |
| `…/recuerdos/clip/<name>` (Range), `poster/<name>`, `voz/<id>` | only of a memory they see; any other: 404 |
| `…/recuerdos/counts` | counts over their slice |
| `…/recuerdos/find` | the tree only (not the roster) |
| `…/recuerdos/dicho?q=` | transcript search in their moments only |
| `…/recuerdos/notas/<memory>` (list, write, edit, delete) | on a memory they see; their own to write |
| `POST …/recuerdos/suggestions` | on a memory they see, or the "Su historia" of someone in their circles; the queue (`GET`) 404 |
| `GET …/recuerdos/historias/<id>` | of someone in their circles; any other 404 |
| `…/recuerdos/moments`, `dichos`, `lugares`, `names` | 404 (admins' editors) |
| `GET /api/family/albumes/covers/<id>` | the cover of an album they see; other covers 404 |
| `/api/family/albumes…` (list, albums, today, deleted, writes) | 403 |
| `POST /api/family/seen` | yes (Actividad) |
| `/api/family/members`, `tree-search`, `links`, `circulos`, `tenis`, `navidad`, `cancionero`, `hub`, `activity` | 403 |
| `/api/family/recetas…` (everything), `recetas.html` and its files | 404, as if it did not exist (an admin's preview too) |
| `POST /api/family/preview` | 403 (admins only); `GET …/preview/salir`: yes |

Árbol is read-only for them: the page shows a notice ("Puedes mirar el
árbol…"), no upload, recording or delete controls, and never stores a
change (choosing "who am I" lasts only that page). A recording of the
Cancionero put in a circle shows in Recuerdos without its link to Canciones
y poemas (that app is not theirs), so it cannot be played from there.

**Admins** (hub → Ajustes → Círculos): create, rename, add or remove
people (tree search), delete (only while no member sees the circle), and
"Qué ve": every memory the circle has or has taken out, with why (who is
tagged, by hand, its album) and one tap "Quitar" / "Volver a poner". From a
memory's sheet in Recuerdos, "Quién lo ve (círculos)" shows each circle's
state and puts the memory (or the album) in by hand. Routes:
`GET /api/family/circulos[?memory=<id>]`, `GET …/circulos/<id>/recuerdos`,
`POST …/circulos { name }`, `PUT …/circulos/<id> { name?, add?, remove? }`
(each `{ people?, include?, exclude?, albums? }`), `DELETE …/circulos/<id>`
(409 while in use). A member's circles: `POST`/`PUT /api/family/members`
with `circles: [ids]`, or `null` for everything.

**Preview** ("Ver como este círculo"): `POST /api/family/preview { circle }`
sets an HttpOnly, SameSite=Strict cookie `zs_circulo` (Secure behind
https, 12 hours). For an admin the site is then exactly that circle's
(not an admin, no Actividad), read-only (every write 403 `code: 'preview'`),
with a bar on every page and "Salir de la vista previa"
(`GET /api/family/preview/salir`: the cookie cleared, back to `/`). It only
ever narrows an admin's view; a cookie naming no circle shows nothing. For
anyone who is not an admin the cookie does nothing at all.

**A roster that does not read.** Who is limited is written in `_members.json`,
so it fails closed too: while the file does not parse (or it is gone and there
are circles), everyone but an admin gets nothing; an entry that does not check
gives that person nothing. Edits are refused over a broken file, so it is never
replaced by an almost empty one. Fix it by hand and restart the service.

## For developers

- Code: `vps/family-site.js` (routes, people, roster and members, settings, email links, static list,
  Círculos' gate `LIMITED_API`, waiting, preview), `vps/family-circulos.js` (Círculos: the file, its
  checks and history, who sees what),
  `vps/family-hub.js` (the hub's family photo: upload, serving, the previous one kept),
  `vps/family-activity.js` (Actividad: the event store, visits, the dashboard's numbers) with
  `js/family-seen.js` (the pages' beacon) and `js/actividad.js` (the dashboard),
  `vps/family-tennis.js` (Tenis: its routes, checks and file) with `js/tenis-engine.js` (its maths, shared with the page),
  `vps/family-navidad.js` (Navidad) with `js/navidad-engine.js` (ages, costume progress, lines and cues, shared with the page)
  and `js/navidad-art.js` (the costume pictures, also on the hub's card),
  `vps/family-trivia.js` (the quiz: questions from Recuerdos and the tree, answers kept on the
  server) with `js/familia-trivia-engine.js` (pure, seeded) and `js/familia-trivia.js`;
  `vps/family-songs.js` (Cancionero: songs, recordings, history) with `js/cancionero-engine.js`
  (ChordPro, chord names, transposition, guitar shapes and piano voicings, ABC, shared with the page)
  and `js/cancionero-art.js` (piano keys, the staff, icons; its logo is also on the hub's card);
  `vps/family-recetas.js` (Recetas: recipes, photos, history) with `js/recetas-engine.js`
  (ingredient and step lines, safe scaling, search; shared with the page) and `js/recetas.js`;
  `vps/family-albums.js` (the albums: covers, the background fetch, history) with
  `vps/album-cover.js` (the one fetch from Google, its rules), `js/albumes-engine.js`
  (links, dates, order, the hub's "Recuerdos", shared with the pages), `js/albumes-form.js`
  (adding and editing an album, and the admins' missing covers and deleted albums: drawn by
  Recuerdos in its sheet, and by the old `albumes.html`) and `js/albumes-art.js`
  (the drawn covers and icons; its logo is also on the hub's card); `ALIAS` and `MOVED` in
  `vps/family-site.js` (albums on with Recuerdos, the old page's redirect);
  `vps/family-recuerdos.js` (Recuerdos: the tapes' files, the memories built from tapes, albums and
  recordings, the people linked to the tree and the roster, suggestions and their review, the
  admins' moment editor and its history, clip and poster serving, the hub's pick) with `js/recuerdos-engine.js` (order, timeline,
  filters, the address, "Un día como hoy", shared with the page and the hub) and `js/recuerdos-art.js`
  (the drawn pictures and icons; the hub loads both); the map: `js/recuerdos-mapa-engine.js`
  (projections, merging dots, coordinates as text, which country and region) and the bundled
  outlines `js/recuerdos-geo.js` (made by `tools/build-recuerdos-geo.js` from Natural Earth);
  the page reuses the household's guitar and piano synths (`js/guitar-jam-audio.js`, `js/oido-audio.js`)
  and chord boxes (`js/guitar-jam-art.js`),
  `vps/family-kin.js` (who may act for whom: oneself, one's own kids and one's guests; Tenis and Navidad),
  `vps/family-tree.js` (the shared tree read on the server: names and short names, birthdays, parents),
  `vps/cf-access.js` (JWT), `vps/kids-store.js` (sync storage, shared with
  the household server).
- The catalog of apps the site can offer is `CATALOG` in
  `vps/family-site.js`: an app's page, its titles, and the shared items it
  may write. Its page must work with `js/auth.js`'s family mode (the active
  user is the signed-in person, keyed by id via `zsUserKey`).
- Client: `js/auth.js` (`zsFamilySite`, `zsFamilyMe`, `zsUserKey`),
  `js/sync.js` (same-origin server, only the person's data),
  `js/nav.js` (home is `/`), `js/pwa.js` (no service worker),
  `js/timer.js` and `js/off-hours.js` (off), `js/familia.js` (the hub, with the
  "Instalar como app" hint); the app: `familia.webmanifest`, `icons/familia*`,
  `tools/render-family-icons.js`, `APP_TAGS` in `vps/family-site.js`.
- Tests: `tests/unit/cf-access.spec.js`, `tests/unit/family-site-server.spec.js`,
  `tests/unit/family-members-server.spec.js`, `tests/unit/family-tree.spec.js`,
  `tests/unit/kids-store.spec.js`, `tests/e2e/familia.spec.js`,
  `tests/e2e/arbol-family.spec.js`, `tests/unit/tenis-engine.spec.js`,
  `tests/unit/family-tennis-server.spec.js`, `tests/e2e/tenis.spec.js`,
  `tests/unit/navidad-engine.spec.js` (with the kin rule), `tests/unit/family-navidad-server.spec.js`,
  `tests/e2e/navidad.spec.js` (`NAVIDAD_SHOTS=<folder>` also saves screenshots),
  `tests/unit/cancionero-engine.spec.js`, `tests/unit/family-songs-server.spec.js`,
  `tests/e2e/cancionero.spec.js` (`CANCIONERO_SHOTS=<folder>` also saves screenshots),
  `tests/unit/recetas-engine.spec.js`, `tests/unit/family-recetas-server.spec.js` (with limited people
  and an admin's preview), `tests/e2e/recetas.spec.js` (`RECETAS_SHOTS=<folder>` also saves screenshots),
  `tests/unit/familia-trivia-engine.spec.js`, `tests/unit/family-trivia-server.spec.js`,
  `tests/e2e/familia-trivia.spec.js` (the quiz; `TRIVIA_SHOTS=<folder>` also saves screenshots),
  `tests/unit/albumes-engine.spec.js`, `tests/unit/album-cover.spec.js` (the fetcher against a stub on
  127.0.0.1), `tests/unit/family-albums-server.spec.js` (with the rule above: on with Recuerdos,
  the old switch, the redirect, Actividad), `tests/e2e/recuerdos-albums.spec.js` (albums in
  Recuerdos: add, the sheet, edit, delete, covers, the old addresses, the hub, Actividad, a phone;
  `RECUERDOS_ALBUMS_SHOTS=<folder>`), `tests/e2e/albumes.spec.js` (the old page;
  `ALBUMES_SHOTS=<folder>`), `tests/unit/recuerdos-engine.spec.js`,
  `tests/unit/family-recuerdos-mapa.spec.js` and `tests/e2e/recuerdos-mapa.spec.js` (the map;
  `MAPA_SHOTS=<folder>`),
  `tests/unit/family-recuerdos-server.spec.js`, `tests/e2e/recuerdos.spec.js` (`RECUERDOS_SHOTS=<folder>`;
  it makes its clip and posters with ffmpeg at run time), `tests/unit/family-recuerdos-people.spec.js`
  and `tests/e2e/recuerdos-people.spec.js` (linked people, person pages, suggestions, the review, the
  moment editor; `RECUERDOS_SHOTS` too), `tests/unit/family-recuerdos-dicho.spec.js` and
  `tests/e2e/recuerdos-dicho.spec.js` (the search by what is said: a line's moment, the query, the
  ranking, the never-the-text rule, a phone; `DICHO_SHOTS=<folder>`),
  `tests/unit/family-recuerdos-aparte.spec.js` and `tests/e2e/recuerdos-aparte.spec.js` (moments set
  apart: the check, where they are hidden and shown, the switch, the hub; `APARTE_SHOTS=<folder>`),
  `tests/unit/family-recuerdos-voces.spec.js` (the kind `voz`, `js/recuerdos-voces-engine.js`, the
  audio route, `tools/build-recuerdos-voces.js` on an invented folder) and
  `tests/e2e/recuerdos-voces.spec.js` (the view, "Su voz", the bar, the clip fallback, "Escuchar" in
  Dichos, Actividad; `VOCES_SHOTS=<folder>`), `tests/unit/family-activity.spec.js`, `tests/e2e/actividad.spec.js`
  (`ACT_SHOTS=<folder>`), `tests/unit/family-hub-server.spec.js` (the family photo, Patrón de lancha's
  catalog entry and each person's own progress), `tests/unit/familia-events.spec.js` (the events' order),
  `tests/e2e/familia-photo.spec.js` (the photo on the hub and in the settings; Patrón de lancha on this
  site; `HUB_SHOTS=<folder>` also saves screenshots). The albums' tests never reach Google: the handler takes
  `albumsFetch` (a fake) and the fetcher takes a `transport`.
  `tests/unit/family-circulos-server.spec.js` (Círculos over every route for each kind of person:
  everything, one circle, two, none, waiting, admin, admin previewing; excluded wins; a broken file;
  direct file addresses and Range; writes; and a test that fails when a route of `vps/family-site.js`
  or of Recuerdos is not in `LIMITED_API` / `LIMITED_ROUTES`) and `tests/e2e/familia-circulos.spec.js`
  (a phone: a limited person's hub, Recuerdos and Árbol, someone waiting, the admin's circles and
  preview; `CIRCULOS_SHOTS=<folder>`). Other tests pass `openDoor: true` to `createHandler` so
  their invented people need no member entry (never set in `main()`).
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
