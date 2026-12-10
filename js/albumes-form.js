/* ================================================================
   ÁLBUMES — adding and editing a photo album (js/albumes-form.js)

   The family site's albums (vps/family-albums.js, /api/family/albumes/…)
   live in Recuerdos: its "Agregar un álbum" sheet and an album's
   "Editar" draw this form (js/recuerdos.js). The older albumes.html page
   uses it too, while an admin has Álbumes on and Recuerdos off
   (js/albumes.js).

     AlbumesForm.create(host)   the add / edit form of one album:
       startNew()               paste the share link, "Buscar el álbum" (the
                                server checks it and brings its title and
                                cover), then the date (a year, a month or a
                                day), place, occasions, who was there, a note
       startEdit(album)         the album as GET /api/family/albumes gives it:
                                the cover ("Actualizar portada", or upload a
                                picture), the link and the rest, delete;
                                admins: earlier versions
       html()                   its markup (drawn by the host into its page)
       click(el) / input(el) / change(el) / keydown(ev) / toggle(el)
                                the host's events on [data-al] / [data-alf]
                                elements; each returns true when it was the
                                form's
     AlbumesForm.admin(host)    admins: "Buscar portadas que faltan" and the
                                deleted albums, to bring one back
   host: { T(es, en), lang(), esc(s), root() (where the form is drawn),
           render(), people() (the roster: [{ id, name, nick }]),
           isAdmin(), heading ('h1' | 'h2'), headingId,
           onSaved(album, isNew, text), onDeleted(id, text), onCancel(),
           onPending(ids) (covers on their way) }
   Who may edit is the server's rule (album.canEdit: who added it, or an
   admin); the form only follows it. Everything from the server or a
   person is drawn through host.esc().
   ================================================================ */
(function () {
  'use strict';

  var E = window.AlbumesEngine, A = window.AlbumesArt;
  var MAX_COVER = 2 * 1024 * 1024;
  var BASE = '/api/family/albumes';
  var MONTHS = {
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };

  function personName(p) { return p ? p.name + (p.nick ? ' «' + p.nick + '»' : '') : ''; }
  function shortName(p) { return p ? (p.nick || String(p.name || '').split(' ')[0]) : ''; }

  function api(method, url, body, raw) {
    var o = { method: method, credentials: 'same-origin', headers: {} };
    if (raw) { o.headers['Content-Type'] = raw.type; o.body = raw; }
    else if (body !== undefined) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    return fetch(url, o).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (d) {
        if (!res.ok) { var e = new Error((d && d.error) || ('http ' + res.status)); e.status = res.status; e.body = d; e.code = d && d.code; throw e; }
        return d;
      });
    });
  }

  /** The words both pages need, in the person's language. */
  function words(T) {
    function linkError(code) {
      return {
        empty: T('Pega el enlace del álbum.', 'Paste the album\'s link.'),
        'not-url': T('Eso no parece un enlace. Copia el enlace del álbum en Google Fotos (Compartir → Copiar enlace).', 'That does not look like a link. Copy the album\'s link in Google Photos (Share → Copy link).'),
        scheme: T('El enlace tiene que empezar con https://', 'The link must start with https://'),
        userinfo: T('Ese enlace no es de Google Fotos.', 'That link is not a Google Photos link.'),
        port: T('Ese enlace no es de Google Fotos.', 'That link is not a Google Photos link.'),
        host: T('Solo enlaces de Google Fotos (photos.app.goo.gl o photos.google.com).', 'Only Google Photos links (photos.app.goo.gl or photos.google.com).'),
        path: T('Ese enlace es de Google Fotos, pero no de un álbum. Abre el álbum y usa Compartir → Copiar enlace.', 'That is a Google Photos link, but not to an album. Open the album and use Share → Copy link.'),
        key: T('A ese enlace le falta su clave (key=…). Copia otra vez el enlace con Compartir → Copiar enlace.', 'That link is missing its key (key=…). Copy the link again with Share → Copy link.')
      }[code] || T('Ese enlace no sirve.', 'That link does not work.');
    }
    function reasonText(r) {
      if (r === 'private' || r === 'host') return T('Google no muestra este álbum sin iniciar sesión: puede ser privado. Revisa que esté compartido con enlace, o sube una imagen de portada.', 'Google does not show this album without signing in: it may be private. Check that it is shared by link, or upload a cover picture.');
      if (r === 'not-found') return T('Google dice que ese álbum no existe (¿lo borraron o dejaron de compartirlo?).', 'Google says that album does not exist (was it deleted or unshared?).');
      if (r === 'busy') return T('Se buscaron muchas portadas esta hora; se intentará más tarde. También puedes subir una imagen.', 'Many covers were fetched this hour; it will try again later. You can also upload a picture.');
      if (r === 'timeout' || r === 'network' || r === 'status') return T('No se pudo llegar a Google Fotos ahora. Prueba «Actualizar portada» más tarde, o sube una imagen.', 'Google Photos could not be reached now. Try "Refresh cover" later, or upload a picture.');
      return T('El álbum no tiene una portada que se pueda traer. Puedes subir una imagen.', 'The album has no cover that can be fetched. You can upload a picture.');
    }
    function errText(e) {
      if (e && e.status === 403) return T('No tienes permiso para eso: solo quien agregó el álbum o un administrador.', 'You are not allowed to do that: only who added the album or an admin.');
      if (e && e.status === 409 && e.body && e.body.code === 'duplicate') return T('Ese álbum ya está aquí: «', 'That album is here already: "') + ((e.body.album && e.body.album.title) || '') + T('».', '".');
      if (e && e.status === 409) return T('Alguien más cambió este álbum mientras lo editabas. Vuelve a abrirlo.', 'Someone else changed this album while you were editing it. Open it again.');
      if (e && e.status === 413) return T('La imagen es demasiado grande (máximo 2 MB).', 'The picture is too large (2 MB at most).');
      if (e && e.status === 415) return T('Esa imagen no se puede usar: tiene que ser JPEG, PNG o WebP.', 'That picture cannot be used: it must be a JPEG, PNG or WebP.');
      if (e && e.status === 429) return reasonText('busy');
      if (e && e.status === 400 && e.body && e.body.code) return linkError(e.body.code);
      if (e && e.status === 400) return T('Revisa: ', 'Check: ') + e.message;
      return T('No se pudo: ', 'It did not work: ') + ((e && e.message) || '');
    }
    return { linkError: linkError, reasonText: reasonText, errText: errText };
  }

  /** An album's cover: the site's own picture, else a drawn one. */
  function coverHtml(a, big, T, esc) {
    if (a.cover && /^\/api\/family\/albumes\/covers\/[a-f0-9]{32}$/.test(a.cover)) return '<img src="' + esc(a.cover) + '" alt="" loading="lazy" decoding="async">';
    return A.placeholder(a.id || 'nuevo', a.tags || [], big ? T('Sin portada todavía', 'No cover yet') : '');
  }
  // an album opened in Google Photos, for the site's Actividad (js/family-seen.js)
  function seenAttr(app, a) { return a && /^[a-z0-9][a-z0-9_-]{0,39}$/.test(a.id || '') ? ' data-seen="' + app + ':album:' + a.id + '"' : ''; }

  // A picture from the phone: made smaller here (about 1200 px, JPEG) so it fits the 2 MB cap.
  function shrink(file) {
    return new Promise(function (resolve) {
      var ok = /^image\/(jpeg|png|webp)$/.test(file.type) && file.size <= MAX_COVER;
      var url;
      try { url = URL.createObjectURL(file); } catch (e) { return resolve(ok ? file : null); }
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, 1200 / Math.max(w, h));
          var c = document.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          URL.revokeObjectURL(url);
          c.toBlob(function (b) { resolve(b && b.size <= MAX_COVER ? b : (ok ? file : null)); }, 'image/jpeg', 0.85);
        } catch (e) { resolve(ok ? file : null); }
      };
      img.onerror = function () { try { URL.revokeObjectURL(url); } catch (e) {} resolve(ok ? file : null); };
      img.src = url;
    });
  }

  // ---------------------------------------------------------------
  // The form
  // ---------------------------------------------------------------
  function create(host) {
    var T = host.T, esc = host.esc;
    var W = function () { return words(T); };
    var X = { form: null, msg: null, busy: false, confirm: null, hist: null };
    var hTag = host.heading === 'h2' ? 'h2' : 'h1';
    var hId = host.headingId ? ' id="' + host.headingId + '" tabindex="-1"' : '';

    function people() { return (host.people && host.people()) || []; }
    function isAdmin() { return !!(host.isAdmin && host.isAdmin()); }
    function dateText(d) { return d ? E.dateLabel(d, host.lang() === 'en' ? 'en' : 'es') : T('Sin fecha', 'No date'); }
    function stamp(iso) {
      var d = iso ? new Date(iso) : null;
      if (!d || isNaN(d)) return '';
      var day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      return E.dateLabel(day, host.lang() === 'en' ? 'en' : 'es') + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    }
    function render() { host.render(); }
    function refocus(sel) { var r = host.root(), el = r && r.querySelector(sel); if (el) el.focus(); }
    function message() {
      if (!X.msg) return '';
      return '<p class="fam-msg al-msg ' + (X.msg.err ? 'err' : 'ok') + '" role="' + (X.msg.err ? 'alert' : 'status') + '">' + esc(X.msg.text) + '</p>';
    }
    function openLink(a, cls, label) {
      return '<a class="' + cls + '" href="' + esc(a.url) + '" target="_blank" rel="noopener noreferrer">' + A.icon.open + '<span>' + esc(label) + '</span></a>';
    }

    function formFrom(a) {
      var p = a && a.date ? E.dateParts(a.date) : null;
      return a ? { id: a.id, rev: a.rev, url: a.url, link: a.url, title: a.title, year: p ? String(p.y) : '', month: p && p.m ? String(p.m) : '', day: p && p.d ? String(p.d) : '',
        place: a.place, tags: a.tags.slice(), members: a.members.filter(function (m) { return !m.gone; }).map(function (m) { return m.id; }), notes: a.notes, newTag: '', who: '', album: a }
        : { id: null, link: '', step: 1, preview: null, title: '', year: '', month: '', day: '', place: '', tags: [], members: [], notes: '', newTag: '', who: '' };
    }
    function field(k, label, extra, help) {
      var F = X.form;
      return '<div class="al-field"><label class="al-lbl" for="al-f-' + k + '">' + esc(label) + '</label><input class="fam-input" id="al-f-' + k + '" type="text" data-alf="' + k + '" value="' + esc(F[k]) + '"' + (extra || '') + '>' + (help ? '<p class="fam-note">' + esc(help) + '</p>' : '') + '</div>';
    }
    function memberChips() {
      return X.form.members.map(function (id) {
        var p = null;
        people().forEach(function (x) { if (x.id === id) p = x; });
        return '<span class="al-mchip">' + esc(p ? personName(p) : '?') + (p && p.guest ? ' <span class="fam-guest">' + esc(T('invitado', 'guest')) + '</span>' : '') + '<button type="button" data-al="mdel" data-id="' + esc(id) + '" aria-label="' + esc(T('Quitar ', 'Remove ') + (p ? p.name : '')) + '">&times;</button></span>';
      }).join('');
    }
    function detailsForm() {
      var F = X.form, l = host.lang() === 'en' ? 'en' : 'es';
      var h = field('title', T('Título', 'Title'), ' maxlength="100" required placeholder="' + esc(T('Navidad en casa de los abuelos', 'Christmas at the grandparents\'')) + '"');
      var days = '';
      for (var d = 1; d <= 31; d++) days += '<option value="' + d + '"' + (String(d) === F.day ? ' selected' : '') + '>' + d + '</option>';
      h += '<fieldset class="al-field al-date"><legend class="al-lbl">' + esc(T('Fecha', 'Date')) + '</legend>' +
        '<label><span>' + esc(T('Año', 'Year')) + '</span><input class="fam-input" id="al-f-year" type="text" inputmode="numeric" maxlength="4" data-alf="year" value="' + esc(F.year) + '" placeholder="2022" required></label>' +
        '<label><span>' + esc(T('Mes (si lo sabes)', 'Month (if known)')) + '</span><select class="fam-input" id="al-f-month" data-alf="month"><option value="">—</option>' +
        MONTHS[l].map(function (m, i) { return '<option value="' + (i + 1) + '"' + (String(i + 1) === F.month ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('') + '</select></label>' +
        '<label><span>' + esc(T('Día', 'Day')) + '</span><select class="fam-input" id="al-f-day" data-alf="day"' + (F.month ? '' : ' disabled') + '><option value="">—</option>' + days + '</select></label></fieldset>';
      h += field('place', T('Lugar', 'Place'), ' maxlength="100" placeholder="' + esc(T('La casa del lago, la playa…', 'The lake, the beach house…')) + '"');
      var sugg = E.TAGS.concat(F.tags.filter(function (t) { return E.TAGS.map(E.fold).indexOf(E.fold(t)) < 0; }));
      h += '<div class="al-field"><span class="al-lbl" id="al-tags-l">' + esc(T('Ocasión', 'Occasion')) + '</span><div class="al-chips" role="group" aria-labelledby="al-tags-l">' +
        sugg.map(function (t) {
          var on = F.tags.some(function (x) { return E.fold(x) === E.fold(t); });
          return '<button type="button" class="al-chip" data-al="ftag" data-v="' + esc(t) + '" aria-pressed="' + on + '">' + esc(t) + '</button>';
        }).join('') + '</div><div class="al-inline"><input class="fam-input" type="text" maxlength="30" data-alf="newTag" value="' + esc(F.newTag) + '" placeholder="' + esc(T('Otra (una o dos palabras)', 'Another (a word or two)')) + '" aria-label="' + esc(T('Otra ocasión', 'Another occasion')) + '">' +
        '<button class="fam-btn small ghost" type="button" data-al="tagadd">' + esc(T('Agregar', 'Add')) + '</button></div></div>';
      h += '<div class="al-field"><label class="al-lbl" for="al-f-who">' + esc(T('Quiénes estaban (opcional)', 'Who was there (optional)')) + '</label>' +
        '<div class="al-mchips">' + memberChips() + '</div>' +
        '<div class="al-inline"><input class="fam-input" id="al-f-who" type="text" list="al-people" data-alf="who" value="' + esc(F.who) + '" placeholder="' + esc(T('Escribe un nombre', 'Type a name')) + '" autocomplete="off">' +
        '<button class="fam-btn small ghost" type="button" data-al="madd">' + esc(T('Agregar', 'Add')) + '</button></div>' +
        '<datalist id="al-people">' + people().map(function (p) { return '<option value="' + esc(personName(p)) + '"' + (p.guest ? ' label="' + esc(T('invitado', 'guest')) + '"' : '') + '></option>'; }).join('') + '</datalist></div>';
      h += '<div class="al-field"><label class="al-lbl" for="al-f-notes">' + esc(T('Nota (opcional)', 'Note (optional)')) + '</label><textarea class="fam-input" id="al-f-notes" data-alf="notes" rows="2" maxlength="500" placeholder="' + esc(T('Quién sacó las fotos, qué se celebraba…', 'Who took the photos, what was celebrated…')) + '">' + esc(F.notes) + '</textarea></div>';
      return h;
    }
    function cancelBtn() { return '<button class="fam-btn ghost" type="button" data-al="cancel">' + esc(T('Cancelar', 'Cancel')) + '</button>'; }
    function newHtml() {
      var F = X.form;
      var h = '<section class="fam-sec al-edit"><' + hTag + ' class="al-etitle"' + hId + '>' + esc(T('Agregar un álbum', 'Add an album')) + '</' + hTag + '>' +
        '<p class="al-lead">' + esc(T('Solo álbumes de cuando estuvo toda la familia (o casi toda): Navidades, veranos, bautizos, matrimonios… Los de cada casa, mejor no.', 'Only albums of the days the whole family (or most of it) was together: Christmases, summers, christenings, weddings… Not a household\'s own.')) + '</p>' + message();
      h += '<div class="al-field"><label class="al-lbl" for="al-f-link">' + esc(T('Enlace del álbum en Google Fotos', 'The album\'s Google Photos link')) + '</label>' +
        '<div class="al-inline"><input class="fam-input" id="al-f-link" type="url" inputmode="url" data-alf="link" value="' + esc(F.link) + '" placeholder="https://photos.app.goo.gl/…" autocomplete="off" spellcheck="false">' +
        '<button class="fam-btn small" type="button" data-al="preview"' + (X.busy ? ' disabled' : '') + '>' + esc(X.busy && F.step === 1 ? T('Buscando…', 'Looking…') : T('Buscar el álbum', 'Find the album')) + '</button></div>' +
        '<p class="fam-note">' + esc(T('En Google Fotos abre el álbum compartido y toca Compartir → Copiar enlace. Un enlace que llegó por correo también sirve: se guarda sin los datos de quien lo recibió.', 'In Google Photos open the shared album and tap Share → Copy link. A link that came by email works too: it is kept without the recipient\'s details.')) + '</p></div>';
      if (F.step === 2 && F.preview) {
        var p = F.preview;
        h += '<div class="al-prev"><div class="al-prevcover">' + (p.cover ? '<img src="' + esc(p.cover) + '" alt="' + esc(T('Portada del álbum', 'The album\'s cover')) + '">' : A.placeholder('nuevo', F.tags, T('Sin portada', 'No cover'))) + '</div>' +
          '<div><p class="al-prevurl">' + A.icon.link + '<span>' + esc(p.url) + '</span></p>' +
          (p.warn === 'private' ? '<p class="al-warn">' + A.icon.warn + '<span>' + esc(T('Este es el enlace de un álbum, no un enlace para compartir: puede que solo lo vea su dueño. Mejor usa Compartir → Copiar enlace.', 'This is an album link, not a share link: maybe only its owner sees it. Better use Share → Copy link.')) + '</span></p>' : '') +
          (!p.cover ? '<p class="al-warn">' + A.icon.warn + '<span>' + esc(W().reasonText(p.reason)) + '</span></p>' : '') +
          openLink({ url: p.url }, 'al-plain', T('Ver en Google Fotos', 'See it in Google Photos')) + '</div></div>';
        h += detailsForm();
        h += '<div class="fam-row al-save"><button class="fam-btn" type="button" data-al="save"' + (X.busy ? ' disabled' : '') + '>' + esc(T('Guardar el álbum', 'Save the album')) + '</button>' + cancelBtn() + '</div>';
      } else h += '<div class="fam-row">' + cancelBtn() + '</div>';
      return h + '</section>';
    }
    function coverBox(a) { return coverHtml(a, true, T, esc); }
    function editHtml() {
      var F = X.form, a = F.album;
      var h = '<section class="fam-sec al-edit"><' + hTag + ' class="al-etitle"' + hId + '>' + esc(T('Editar: ', 'Edit: ') + (F.title || '')) + '</' + hTag + '>' + message();
      h += '<div class="al-coverbox"><div class="al-prevcover">' + coverBox(a) + '</div><div>' +
        '<p class="al-lbl">' + esc(T('Portada', 'Cover')) + '</p>' +
        '<p class="fam-note">' + esc(a.cover ? (a.coverSrc === 'upload' ? T('Una imagen subida a mano.', 'A picture uploaded by hand.') : T('La portada del álbum en Google Fotos.', 'The album\'s cover in Google Photos.'))
          : a.coverState === 'pending' ? T('Buscando la portada…', 'Fetching the cover…') : a.coverReason ? W().reasonText(a.coverReason) : T('Todavía no tiene portada.', 'No cover yet.')) + '</p>' +
        '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-al="refresh"' + (X.busy ? ' disabled' : '') + '>' + A.icon.refresh + '<span>' + esc(T('Actualizar portada', 'Refresh cover')) + '</span></button>' +
        '<label class="fam-btn small ghost al-file">' + A.icon.upload + '<span>' + esc(T('Subir una imagen', 'Upload a picture')) + '</span><input type="file" id="al-upfile" data-al="upload" accept="image/jpeg,image/png,image/webp,image/*"></label></div>' +
        '</div></div>';
      h += '<div class="al-field"><label class="al-lbl" for="al-f-link">' + esc(T('Enlace del álbum', 'The album\'s link')) + '</label>' +
        '<input class="fam-input" id="al-f-link" type="url" data-alf="link" value="' + esc(F.link) + '" autocomplete="off" spellcheck="false">' +
        '<p class="fam-note">' + esc(T('Si cambias el enlace se busca la portada del álbum nuevo.', 'If you change the link, the new album\'s cover is fetched.')) + '</p></div>';
      h += detailsForm();
      h += '<div class="fam-row al-save"><button class="fam-btn" type="button" data-al="save"' + (X.busy ? ' disabled' : '') + '>' + esc(T('Guardar cambios', 'Save changes')) + '</button>' + cancelBtn() + '</div>';
      h += '<div class="al-danger">' + (X.confirm === 'delete'
        ? '<p><b>' + esc(T('¿Borrar este álbum?', 'Delete this album?')) + '</b> ' + esc(T('Las fotos siguen en Google Fotos; un administrador puede traerlo de vuelta.', 'The photos stay in Google Photos; an admin can bring it back.')) + '</p>' +
          '<div class="fam-row"><button class="fam-btn danger" type="button" data-al="delete-yes">' + A.icon.trash + '<span>' + esc(T('Sí, borrar', 'Yes, delete')) + '</span></button><button class="fam-btn ghost" type="button" data-al="delete-no">' + esc(T('No', 'No')) + '</button></div>'
        : '<button class="fam-btn small danger ghost" type="button" data-al="delete">' + A.icon.trash + '<span>' + esc(T('Borrar el álbum', 'Delete the album')) + '</span></button>') + '</div>';
      if (isAdmin()) {
        h += '<details class="al-admin" data-almore="hist"' + (X.hist ? ' open' : '') + '><summary>' + A.icon.history + '<span>' + esc(T('Versiones anteriores', 'Earlier versions')) + '</span></summary>';
        if (!X.hist) h += '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p>';
        else if (!X.hist.length) h += '<p class="fam-note">' + esc(T('No hay versiones anteriores.', 'No earlier versions.')) + '</p>';
        else h += '<ul class="al-hist">' + X.hist.map(function (v) {
          return '<li><span><b>' + esc(v.title || '—') + '</b><small>' + esc(dateText(v.date) + ' · ' + stamp(v.at) + (v.by ? ' · ' + shortName(v.by) : '')) + '</small></span>' +
            '<button class="fam-btn small ghost" type="button" data-al="restore" data-ver="' + esc(v.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button></li>';
        }).join('') + '</ul>';
        h += '</details>';
      }
      return h + '</section>';
    }

    // ---- actions ----
    function preview() {
      var F = X.form;
      if (X.busy) return;
      var u = E.normalizeUrl(F.link);
      if (u.error) { X.msg = { err: 1, text: W().linkError(u.error) }; render(); refocus('#al-f-link'); return; }
      X.busy = true; X.msg = null; render();
      api('POST', BASE + '/preview', { url: F.link }).then(function (d) {
        X.busy = false;
        if (X.form !== F) return;
        F.preview = d; F.step = 2; F.link = d.url;
        if (d.title && !F.title) F.title = d.title;
        var dp = d.date && !F.year ? E.dateParts(d.date) : null;
        if (dp) { F.year = String(dp.y); F.month = dp.m ? String(dp.m) : ''; F.day = dp.d ? String(dp.d) : ''; }
        render();
        refocus(!d.title ? '#al-f-title' : dp ? '#al-f-place' : '#al-f-year');
      }, function (e) {
        X.busy = false;
        if (X.form !== F) return;
        X.msg = { err: 1, text: W().errText(e) };
        render(); refocus('#al-f-link');
      });
    }
    function formBody() {
      var F = X.form;
      var title = String(F.title || '').trim();
      if (!title) return { error: T('Falta el título.', 'The title is missing.'), focus: '#al-f-title' };
      var y = String(F.year || '').trim();
      if (!/^\d{4}$/.test(y)) return { error: T('Escribe el año con cuatro cifras, por ejemplo 2022.', 'Type the year with four digits, for example 2022.'), focus: '#al-f-year' };
      var date = y + (F.month ? '-' + String(F.month).padStart(2, '0') + (F.day ? '-' + String(F.day).padStart(2, '0') : '') : '');
      if (!E.checkDate(date, 9999)) return { error: T('Esa fecha no existe.', 'That date does not exist.'), focus: '#al-f-day' };
      var tags = F.tags.slice();
      if (F.newTag && F.newTag.trim()) tags.push(F.newTag.trim().toLowerCase());
      return { body: { url: F.link, title: title, date: date, place: F.place, tags: tags, members: F.members, notes: F.notes } };
    }
    function save() {
      var F = X.form;
      if (X.busy) return;
      var b = formBody();
      if (b.error) { X.msg = { err: 1, text: b.error }; render(); refocus(b.focus); return; }
      if (F.id) b.body.rev = F.rev;
      else if (F.preview && F.preview.token) b.body.token = F.preview.token;
      X.busy = true; X.msg = null; render();
      var req = F.id ? api('PUT', BASE + '/albums/' + encodeURIComponent(F.id), b.body) : api('POST', BASE + '/albums', b.body);
      req.then(function (d) {
        X.busy = false; X.form = null;
        host.onSaved(d.album, !F.id, F.id ? T('Cambios guardados.', 'Changes saved.') : T('¡Listo! El álbum está en Recuerdos.', 'Done! The album is in Memories.'));
      }, function (e) {
        X.busy = false;
        X.msg = { err: 1, text: W().errText(e) };
        render();
        var r = host.root(), er = r && r.querySelector('.al-msg.err'); if (er && er.scrollIntoView) er.scrollIntoView({ block: 'center' });
      });
    }
    function refreshCover() {
      var F = X.form;
      if (X.busy || !F || !F.id) return;
      X.busy = true; X.msg = null; render();
      api('POST', BASE + '/albums/' + encodeURIComponent(F.id) + '/refresh').then(function (d) {
        X.busy = false; if (X.form !== F) return; F.album = d.album;
        X.msg = d.reason ? { err: 1, text: W().reasonText(d.reason) } : { text: T('Portada actualizada.', 'Cover updated.') };
        render();
        if (host.onAlbum) host.onAlbum(d.album);
      }, function (e) { X.busy = false; X.msg = { err: 1, text: W().errText(e) }; render(); });
    }
    function uploadCover(input) {
      var F = X.form, f = input && input.files && input.files[0];
      if (!f || !F || !F.id || X.busy) return;
      X.busy = true; X.msg = { text: T('Subiendo la imagen…', 'Uploading the picture…') }; render();
      shrink(f).then(function (blob) {
        if (!blob) { X.busy = false; X.msg = { err: 1, text: W().errText({ status: 415 }) }; render(); return; }
        return api('POST', BASE + '/albums/' + encodeURIComponent(F.id) + '/cover', undefined, blob).then(function (d) {
          X.busy = false; if (X.form !== F) return; F.album = d.album;
          X.msg = { text: T('Portada guardada.', 'Cover saved.') };
          render();
          if (host.onAlbum) host.onAlbum(d.album);
        });
      }).catch(function (e) { X.busy = false; X.msg = { err: 1, text: W().errText(e) }; render(); });
    }
    function del() {
      var F = X.form;
      if (X.busy) return;
      X.busy = true;
      api('DELETE', BASE + '/albums/' + encodeURIComponent(F.id)).then(function () {
        X.busy = false; X.form = null;
        host.onDeleted(F.id, T('Álbum borrado.', 'Album deleted.'));
      }, function (e) { X.busy = false; X.confirm = null; X.msg = { err: 1, text: W().errText(e) }; render(); });
    }
    function restore(ver) {
      var F = X.form;
      api('POST', BASE + '/albums/' + encodeURIComponent(F.id) + '/restore', { ver: ver }).then(function (d) {
        X.form = null; X.hist = null;
        host.onSaved(d.album, false, T('Restaurado.', 'Restored.'));
      }, function (e) { X.msg = { err: 1, text: W().errText(e) }; render(); });
    }
    function loadHist() {
      var F = X.form;
      if (!F || !F.id) return;
      api('GET', BASE + '/albums/' + encodeURIComponent(F.id) + '/history').then(function (d) { if (X.form === F) { X.hist = d.history || []; render(); } }, function () { if (X.form === F) { X.hist = []; render(); } });
    }

    return {
      active: function () { return !!X.form; },
      isNew: function () { return !!X.form && !X.form.id; },
      id: function () { return X.form && X.form.id; },
      startNew: function () { X.form = formFrom(null); X.msg = null; X.busy = false; X.confirm = null; X.hist = null; },
      startEdit: function (a) { X.form = formFrom(a); X.msg = null; X.busy = false; X.confirm = null; X.hist = null; },
      stop: function () { X.form = null; X.msg = null; X.confirm = null; X.hist = null; X.busy = false; },
      html: function () { return !X.form ? '' : X.form.id ? editHtml() : newHtml(); },
      /** A newer copy of the album being edited (its cover came): true when it was this one. */
      setAlbum: function (a) {
        if (!X.form || !X.form.id || !a || a.id !== X.form.id) return false;
        X.form.album = a;
        var r = host.root(), c = r && r.querySelector('.al-coverbox .al-prevcover');
        if (c) c.innerHTML = coverBox(a);
        return true;
      },
      click: function (el) {
        var a = el.getAttribute('data-al'), v = el.getAttribute('data-v'), id = el.getAttribute('data-id');
        if (!X.form || !a || a === 'upload') return false;
        var F = X.form;
        if (a === 'cancel') { X.form = null; host.onCancel(); return true; }
        if (a === 'preview') { preview(); return true; }
        if (a === 'save') { save(); return true; }
        if (a === 'refresh') { refreshCover(); return true; }
        if (a === 'delete') { X.confirm = 'delete'; render(); refocus('[data-al="delete-no"]'); return true; }
        if (a === 'delete-no') { X.confirm = null; render(); refocus('[data-al="delete"]'); return true; }
        if (a === 'delete-yes') { del(); return true; }
        if (a === 'restore') { restore(el.getAttribute('data-ver')); return true; }
        if (a === 'ftag') {
          var has = F.tags.some(function (x) { return E.fold(x) === E.fold(v); });
          F.tags = has ? F.tags.filter(function (x) { return E.fold(x) !== E.fold(v); }) : F.tags.concat([v]);
          el.setAttribute('aria-pressed', String(!has));
          return true;
        }
        if (a === 'tagadd') {
          var t = String(F.newTag || '').trim().toLowerCase().replace(/\s+/g, ' ');
          if (t && !F.tags.some(function (x) { return E.fold(x) === E.fold(t); })) F.tags.push(t);
          F.newTag = ''; render(); refocus('[data-alf="newTag"]'); return true;
        }
        if (a === 'madd') {
          var w = E.fold(F.who), hit = null, ps = people();
          if (!w) return true;
          ps.forEach(function (p) { if (!hit && (E.fold(personName(p)) === w || E.fold(p.name) === w || (p.nick && E.fold(p.nick) === w))) hit = p; });
          if (!hit) { var some = ps.filter(function (p) { return E.fold(personName(p)).indexOf(w) >= 0; }); if (some.length === 1) hit = some[0]; }
          if (!hit) { X.msg = { err: 1, text: T('No encuentro a esa persona en la familia. Elige un nombre de la lista.', 'That person is not in the family list. Pick a name from the list.') }; render(); refocus('#al-f-who'); return true; }
          if (F.members.indexOf(hit.id) < 0) F.members.push(hit.id);
          F.who = ''; X.msg = null; render(); refocus('#al-f-who'); return true;
        }
        if (a === 'mdel') { F.members = F.members.filter(function (x) { return x !== id; }); render(); refocus('#al-f-who'); return true; }
        return false;
      },
      input: function (t) {
        var f = t.getAttribute('data-alf');
        if (!f || !X.form) return false;
        X.form[f] = t.value;
        // a new link: look it up again
        if (f === 'link' && X.form.step === 2 && !X.form.id && X.form.preview && E.normalizeUrl(t.value).url !== X.form.preview.url) { X.form.step = 1; X.form.preview = null; render(); refocus('#al-f-link'); }
        return true;
      },
      change: function (t) {
        if (!X.form) return false;
        if (t.getAttribute('data-al') === 'upload') { uploadCover(t); return true; }
        var f = t.getAttribute('data-alf');
        if (f === 'month') {
          X.form.month = t.value; if (!t.value) X.form.day = '';
          var r = host.root(), d = r && r.querySelector('#al-f-day'); if (d) { d.disabled = !t.value; if (!t.value) d.value = ''; }
          return true;
        }
        if (f === 'day') { X.form.day = t.value; return true; }
        return !!f;
      },
      keydown: function (ev) {
        var t = ev.target;
        if (ev.key !== 'Enter' || !t || !t.getAttribute || !X.form) return false;
        var f = t.getAttribute('data-alf'), r = host.root();
        if (f === 'newTag') { ev.preventDefault(); var b = r.querySelector('[data-al="tagadd"]'); if (b) b.click(); return true; }
        if (f === 'who') { ev.preventDefault(); var c = r.querySelector('[data-al="madd"]'); if (c) c.click(); return true; }
        if (f === 'link' && !X.form.id) { ev.preventDefault(); preview(); return true; }
        return false;
      },
      toggle: function (t) {
        if (!t.open || t.getAttribute('data-almore') !== 'hist' || X.hist) return false;
        loadHist(); return true;
      }
    };
  }

  // ---------------------------------------------------------------
  // Admins: the covers that are missing, and the deleted albums
  // ---------------------------------------------------------------
  function admin(host) {
    var T = host.T, esc = host.esc;
    var X = { deleted: null, busy: false, msg: null };
    function dateText(d) { return d ? E.dateLabel(d, host.lang() === 'en' ? 'en' : 'es') : T('Sin fecha', 'No date'); }
    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
    return {
      html: function (title) {
        var h = '<details class="al-admin" data-almore="admin"' + (X.deleted ? ' open' : '') + '><summary>' + esc(title || T('Administrar', 'Admin')) + '</summary>' +
          (X.msg ? '<p class="fam-msg al-msg ' + (X.msg.err ? 'err' : 'ok') + '" role="status">' + esc(X.msg.text) + '</p>' : '') +
          '<div class="fam-row"><button class="fam-btn small ghost" type="button" data-al="covers"' + (X.busy ? ' disabled' : '') + '>' + A.icon.refresh + '<span>' + esc(T('Buscar portadas que faltan', 'Fetch missing covers')) + '</span></button></div>' +
          '<p class="fam-note">' + esc(T('Para álbumes agregados a mano en el servidor o cuyas portadas fallaron. Se buscan de a una, sin apuro.', 'For albums added by hand on the server, or whose covers failed. They are fetched one at a time.')) + '</p>' +
          '<h3 class="al-h3">' + esc(T('Álbumes borrados', 'Deleted albums')) + '</h3>';
        if (!X.deleted) return h + '<p class="fam-note">' + esc(T('Cargando…', 'Loading…')) + '</p></details>';
        if (!X.deleted.length) return h + '<p class="fam-note">' + esc(T('No hay álbumes borrados.', 'No deleted albums.')) + '</p></details>';
        return h + '<ul class="al-hist">' + X.deleted.map(function (d) {
          return '<li><span><b>' + esc(d.title || '—') + '</b><small>' + esc(dateText(d.date) + (d.addedBy ? T(' · lo agregó ', ' · added by ') + personName(d.addedBy) : '')) + '</small></span>' +
            '<button class="fam-btn small ghost" type="button" data-al="undelete" data-id="' + esc(d.id) + '" data-ver="' + esc(d.ver) + '">' + esc(T('Restaurar', 'Restore')) + '</button></li>';
        }).join('') + '</ul></details>';
      },
      click: function (el) {
        var a = el.getAttribute('data-al');
        if (a === 'covers') {
          if (X.busy) return true;
          X.busy = true; X.msg = null; host.render();
          api('POST', BASE + '/refresh-covers').then(function (d) {
            X.busy = false;
            X.msg = { text: d.queued ? T('Buscando ' + plural(d.queued, 'portada', 'portadas') + '…', 'Fetching ' + plural(d.queued, 'cover', 'covers') + '…') : T('No falta ninguna portada.', 'No cover is missing.') };
            host.render();
            if (host.onPending) host.onPending(d.pending || []);
          }, function (e) { X.busy = false; X.msg = { err: 1, text: words(T).errText(e) }; host.render(); });
          return true;
        }
        if (a === 'undelete') {
          api('POST', BASE + '/albums/' + encodeURIComponent(el.getAttribute('data-id')) + '/restore', { ver: el.getAttribute('data-ver') }).then(function (d) {
            X.deleted = null; X.msg = null;
            host.onRestored(d.album, T('Restaurado.', 'Restored.'));
          }, function (e) { X.msg = { err: 1, text: words(T).errText(e) }; host.render(); });
          return true;
        }
        return false;
      },
      toggle: function (t) {
        if (!t.open || t.getAttribute('data-almore') !== 'admin' || X.deleted) return false;
        api('GET', BASE + '/deleted').then(function (d) { X.deleted = d.deleted || []; host.render(); }, function () { X.deleted = []; host.render(); });
        return true;
      },
      reset: function () { X.deleted = null; X.msg = null; }
    };
  }

  window.AlbumesForm = { create: create, admin: admin, words: words, coverHtml: coverHtml, seenAttr: seenAttr, personName: personName, shortName: shortName, api: api };
})();
