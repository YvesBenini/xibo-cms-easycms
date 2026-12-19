/*
 * The meeting room and event boards: what a screen shows from a venue's
 * rooms and bookings (rooms.js), drawn at the design's own size.
 *
 * One drawing for both sides, so the preview is the screen:
 *   - Studio's previews import it (previews.js);
 *   - the player runs it inside the DataSet widget template
 *     easycms_studio_rooms (xibo/templates/easycms-studio-rooms.xml),
 *     which xibo/templates/build-rooms.mjs builds from this file.
 * So this file is plain ES5 (players' web views can be old), with no
 * imports, and its only export is the last line (the build drops it).
 *
 * Three looks, each a door sign (one room) or a lobby board (every room, or
 * one floor):
 *   text     a clean list, or a door sign in big type
 *   logo     each booking with its client's logo
 *   feature  a large photo, video or playlist with now, next and later
 *            beside it (the 2026 HR event agenda's layout)
 *
 * The rows are the venue's DataSet rows: Kind 'room' (Room, Floor, Position,
 * Parts) or 'event' (Room, Starts, Ends, Title, Screen, Host, Logo, Image,
 * Hidden), times as local wall clock "2026-10-20 09:00".
 */

var ROOMS_LABELS = {
  en: { day: 'Today', now: 'Now', next: 'Up next', later: 'Later today', today: "Today's events", tomorrow: 'Tomorrow', free: 'Available', until: 'until', restOfDay: 'for the rest of the day', booked: 'Booked', startsIn: 'Starts in', starts: 'Starts at', ends: 'Ends', left: 'remaining', floor: 'Floor', none: 'No events today', noneMore: 'No more events today', welcome: 'Welcome', time: 'Time', event: 'Event', where: 'Where', happening: 'Happening now', from: 'From', allDay: 'All day', min: 'min', h: 'h', d: 'd' },
  fr: { day: 'Aujourd\'hui', now: 'En cours', next: 'Ensuite', later: "Plus tard aujourd'hui", today: 'Événements du jour', tomorrow: 'Demain', free: 'Disponible', until: "jusqu'à", restOfDay: 'pour le reste de la journée', booked: 'Réservé', startsIn: 'Commence dans', starts: 'Commence à', ends: 'Fin', left: 'restantes', floor: 'Étage', none: "Aucun événement aujourd'hui", noneMore: "Plus d'événement aujourd'hui", welcome: 'Bienvenue', time: 'Heure', event: 'Événement', where: 'Salle', happening: 'En ce moment', from: 'Depuis', allDay: 'Toute la journée', min: 'min', h: 'h', d: 'j' },
  de: { day: 'Heute', now: 'Jetzt', next: 'Als Nächstes', later: 'Später heute', today: 'Heutige Veranstaltungen', tomorrow: 'Morgen', free: 'Frei', until: 'bis', restOfDay: 'für den Rest des Tages', booked: 'Belegt', startsIn: 'Beginnt in', starts: 'Beginnt um', ends: 'Ende', left: 'verbleibend', floor: 'Etage', none: 'Heute keine Veranstaltungen', noneMore: 'Heute keine weiteren Veranstaltungen', welcome: 'Willkommen', time: 'Zeit', event: 'Veranstaltung', where: 'Raum', happening: 'Jetzt im Gange', from: 'Seit', allDay: 'Ganztägig', min: 'Min.', h: 'Std.', d: 'Tg.' },
  es: { day: 'Hoy', now: 'Ahora', next: 'A continuación', later: 'Más tarde hoy', today: 'Eventos de hoy', tomorrow: 'Mañana', free: 'Libre', until: 'hasta las', restOfDay: 'el resto del día', booked: 'Reservada', startsIn: 'Empieza en', starts: 'Empieza a las', ends: 'Termina', left: 'restantes', floor: 'Planta', none: 'Hoy no hay eventos', noneMore: 'No hay más eventos hoy', welcome: 'Bienvenidos', time: 'Hora', event: 'Evento', where: 'Sala', happening: 'Ahora mismo', from: 'Desde', allDay: 'Todo el día', min: 'min', h: 'h', d: 'd' },
  nl: { day: 'Vandaag', now: 'Nu', next: 'Hierna', later: 'Later vandaag', today: 'Evenementen vandaag', tomorrow: 'Morgen', free: 'Vrij', until: 'tot', restOfDay: 'de rest van de dag', booked: 'Bezet', startsIn: 'Begint over', starts: 'Begint om', ends: 'Einde', left: 'resterend', floor: 'Verdieping', none: 'Vandaag geen evenementen', noneMore: 'Vandaag geen evenementen meer', welcome: 'Welkom', time: 'Tijd', event: 'Evenement', where: 'Zaal', happening: 'Nu bezig', from: 'Sinds', allDay: 'Hele dag', min: 'min', h: 'u', d: 'd' },
  it: { day: 'Oggi', now: 'Ora', next: 'A seguire', later: 'Più tardi oggi', today: 'Eventi di oggi', tomorrow: 'Domani', free: 'Libera', until: 'fino alle', restOfDay: 'per il resto della giornata', booked: 'Occupata', startsIn: 'Inizia tra', starts: 'Inizia alle', ends: 'Fine', left: 'rimanenti', floor: 'Piano', none: 'Nessun evento oggi', noneMore: 'Nessun altro evento oggi', welcome: 'Benvenuti', time: 'Ora', event: 'Evento', where: 'Sala', happening: 'In corso', from: 'Dalle', allDay: 'Tutto il giorno', min: 'min', h: 'h', d: 'g' },
  pl: { day: 'Dzisiaj', now: 'Teraz', next: 'Następnie', later: 'Później dzisiaj', today: 'Dzisiejsze wydarzenia', tomorrow: 'Jutro', free: 'Wolna', until: 'do', restOfDay: 'do końca dnia', booked: 'Zajęta', startsIn: 'Początek za', starts: 'Początek o', ends: 'Koniec', left: 'pozostało', floor: 'Piętro', none: 'Dziś brak wydarzeń', noneMore: 'Dziś nie ma już wydarzeń', welcome: 'Witamy', time: 'Godzina', event: 'Wydarzenie', where: 'Sala', happening: 'Teraz trwa', from: 'Od', allDay: 'Cały dzień', min: 'min', h: 'godz.', d: 'd.' }
};

// What an Outlook or Google calendar shows for a room booked "busy only": no title worth showing.
var ROOMS_BUSY = /^(busy|occupied|booked|reserved|tentative|private|private appointment|occupé|occupée|réservé|privé|gebucht|beschäftigt|belegt|privat|ocupado|reservado|privado|bezet|privé|occupato|prenotato|privato|zajęty|zajęte|prywatne)$/i;

// A booking that is showing, or about to start this soon, counts as "now" on a door sign.
var ROOMS_SOON_MIN = 30;

/* ------------------------------------------------------------------ */
/* Data                                                                */
/* ------------------------------------------------------------------ */

/**
 * The venue's wall clock, as a Date whose local fields are the venue's time (like the
 * bookings' times): a player set to another time zone still shows what is on now.
 * Without a zone, or on a web view that cannot convert, the device's own clock.
 */
function roomsClock(tz) {
  var f = null;
  try {
    if (tz) {
      f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour12: false, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
      if (!f.formatToParts) f = null;
      else f.formatToParts(new Date());
    }
  } catch (e) {
    f = null;
  }
  if (!f) return function () { return new Date(); };
  return function () {
    var d = new Date(), parts = f.formatToParts(d), p = {};
    for (var i = 0; i < parts.length; i++) p[parts[i].type] = Number(parts[i].value);
    if (!p.year || isNaN(p.hour)) return d;
    return new Date(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second, d.getMilliseconds());
  };
}

/* ------------------------------------------------------------------ */
/* Bookings                                                            */
/* ------------------------------------------------------------------ */

function roomsTime(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})/.exec(String(s || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : null;
}

function roomsTrim(s) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').replace(/^\s+|\s+$/g, '');
}

/**
 * { rooms: [{ name, floor, position, parts }], events: [{ room, floor, start, end, title, host, logo, image }] }
 * media(value) turns a Logo or Image cell into a URL (the player gets URLs; Studio has media ids).
 */
function roomsRead(rows, media) {
  var rooms = [], events = [], byName = {}, i;
  rows = rows || [];
  for (i = 0; i < rows.length; i++) {
    var r = rows[i] || {};
    if (String(r.Kind) !== 'room' || !roomsTrim(r.Room)) continue;
    var room = { name: roomsTrim(r.Room), floor: roomsTrim(r.Floor), position: Number(r.Position) || 0, parts: [] };
    var parts = String(r.Parts || '').split(/\s*[,+&]\s*/);
    for (var p = 0; p < parts.length; p++) if (roomsTrim(parts[p])) room.parts.push(roomsTrim(parts[p]));
    rooms.push(room);
    byName[room.name.toLowerCase()] = room;
  }
  rooms.sort(function (a, b) { return a.position - b.position; });
  for (i = 0; i < rows.length; i++) {
    var e = rows[i] || {};
    if (String(e.Kind) !== 'event' || String(e.Hidden) === '1') continue;
    var start = roomsTime(e.Starts), end = roomsTime(e.Ends);
    if (!start) continue;
    if (!end || end <= start) end = new Date(start.getTime() + 60 * 60000);
    var name = roomsTrim(e.Room), of = byName[name.toLowerCase()];
    var title = roomsTrim(e.Screen) || roomsTrim(e.Title);
    if (ROOMS_BUSY.test(title)) title = '';
    events.push({
      room: of ? of.name : name,
      floor: of ? of.floor : '',
      position: of ? of.position : 999,
      start: start,
      end: end,
      title: title,
      host: roomsTrim(e.Host),
      logo: e.Logo ? media(e.Logo) : '',
      image: e.Image ? media(e.Image) : ''
    });
  }
  events.sort(function (a, b) { return a.start - b.start || a.position - b.position; });
  return { rooms: rooms, events: events, byName: byName };
}

/** "all", "floor:Level 1" or "room:Vistula" */
function roomsScope(text) {
  var s = String(text || 'all'), i = s.indexOf(':');
  if (i < 0) return { kind: 'all', value: '' };
  var kind = s.slice(0, i), value = roomsTrim(s.slice(i + 1));
  return kind === 'room' || kind === 'floor' ? { kind: kind, value: value } : { kind: 'all', value: '' };
}

/** The bookings a screen shows: one room's (and the combined rooms it belongs to), one floor's, or all. */
function roomsInScope(data, scope) {
  if (scope.kind === 'all') return data.events.slice();
  var want = scope.value.toLowerCase(), out = [], i;
  for (i = 0; i < data.events.length; i++) {
    var e = data.events[i], room = data.byName[e.room.toLowerCase()];
    if (scope.kind === 'floor') {
      if (String(e.floor).toLowerCase() === want) out.push(e);
      continue;
    }
    // A door sign of Ballroom A shows a booking of the whole Ballroom (A + B), and the other way round.
    var hit = e.room.toLowerCase() === want;
    if (!hit && room) for (var p = 0; p < room.parts.length; p++) if (room.parts[p].toLowerCase() === want) hit = true;
    var self = data.byName[want];
    if (!hit && self) for (var q = 0; q < self.parts.length; q++) if (self.parts[q].toLowerCase() === e.room.toLowerCase()) hit = true;
    if (hit) out.push(e);
  }
  return out;
}

function roomsDay(d) {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

/** The same booking in several rooms (a plenary with its overflow room) is one line on a lobby board. */
function roomsGroup(events) {
  var out = [], seen = {};
  for (var i = 0; i < events.length; i++) {
    var e = events[i], key = [e.title, e.host, +e.start, +e.end].join('|');
    if (e.title && seen[key]) {
      if (seen[key].rooms.indexOf(e.room) < 0) seen[key].rooms.push(e.room);
      if (e.floor && seen[key].floors.indexOf(e.floor) < 0) seen[key].floors.push(e.floor);
      continue;
    }
    var g = { room: e.room, floor: e.floor, rooms: [e.room], floors: e.floor ? [e.floor] : [], start: e.start, end: e.end, title: e.title, host: e.host, logo: e.logo, image: e.image };
    if (e.title) seen[key] = g;
    out.push(g);
  }
  return out;
}

/** Arrows set for this screen: "Vistula | left" or "Floor 2 | up", one per line. */
function roomsArrows(text) {
  var out = {}, lines = String(text || '').split(/\r?\n/);
  for (var i = 0; i < lines.length; i++) {
    var bar = lines[i].lastIndexOf('|');
    if (bar < 0) continue;
    var key = roomsTrim(lines[i].slice(0, bar)).toLowerCase(), dir = roomsTrim(lines[i].slice(bar + 1)).toLowerCase();
    if (key && dir) out[key] = dir;
  }
  return out;
}

var ROOMS_ANGLES = { right: 0, left: 180, ahead: -90, straight: -90, up: -90, forward: -90, down: 90, back: 90, behind: 90, 'up right': -45, 'ahead right': -45, 'up left': -135, 'ahead left': -135, 'down right': 45, 'down left': 135 };

/* ------------------------------------------------------------------ */
/* Drawing                                                             */
/* ------------------------------------------------------------------ */

var ROOMS_CSS = [
  '.rb{position:relative;overflow:hidden;background:var(--rb-bg);color:var(--rb-fg);font-family:var(--rb-body);-webkit-font-smoothing:antialiased;font-variant-numeric:lining-nums;line-height:1.2;text-align:left}',
  '.rb *{box-sizing:border-box;margin:0;padding:0}',
  '.rb img{display:block}',
  '.rb-glow{position:absolute;border-radius:50%;pointer-events:none}',
  '.rb-bgphoto{position:absolute;left:0;top:0;right:0;bottom:0;background-size:cover;background-position:center}',
  '.rb-kick{font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:var(--rb-accent);font-size:calc(var(--u)*.62);line-height:1.1;white-space:nowrap}',
  '.rb-disp{font-family:var(--rb-display);font-weight:700;letter-spacing:-.005em}',
  '.rb-tab{font-variant-numeric:tabular-nums}',
  '.rb-dim{opacity:.72}',
  '.rb-ell{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rb-head{position:absolute;display:flex;align-items:center;gap:calc(var(--u)*1.1)}',
  '.rb-logo{flex:none;max-width:22%;object-fit:contain;object-position:left center}',
  '.rb-titles{flex:1;min-width:0}',
  '.rb-title{font-size:calc(var(--u)*2.3);line-height:1.05;margin-top:calc(var(--u)*.35)}',
  '.rb-clock{flex:none;text-align:right}',
  '.rb-clock b{display:block;font-weight:300;font-size:calc(var(--u)*2.7);line-height:.95;letter-spacing:-.02em}',
  '.rb-clock span{display:block;margin-top:calc(var(--u)*.3);font-size:calc(var(--u)*.68);opacity:.75;white-space:nowrap}',
  '.rb-rule{position:absolute;height:1px;background:var(--rb-line)}',
  '.rb-pages{position:absolute}',
  '.rb-page{position:absolute;left:0;top:0;right:0;bottom:0;opacity:0;transition:opacity .7s ease}',
  '.rb-page.on{opacity:1}',
  '.rb-dots{position:absolute;display:flex;gap:calc(var(--u)*.35);justify-content:center}',
  '.rb-dots i{width:calc(var(--u)*.38);height:calc(var(--u)*.38);border-radius:50%;background:var(--rb-fg);opacity:.25}',
  '.rb-dots i.on{opacity:1;background:var(--rb-accent)}',
  '.rb-pill{display:inline-flex;align-items:center;gap:.45em;padding:.38em .8em .34em;border-radius:999px;background:var(--rb-accent);color:var(--rb-on-accent);font-weight:800;letter-spacing:.14em;text-transform:uppercase;font-size:calc(var(--u)*.5);line-height:1;white-space:nowrap}',
  '.rb-pill.is-free{background:var(--rb-free);color:#fff}',
  '.rb-pill.is-ghost{background:var(--rb-soft);color:var(--rb-fg)}',
  '.rb-pulse{width:.7em;height:.7em;border-radius:50%;background:currentColor;animation:rbPulse 1.8s infinite}',
  '@keyframes rbPulse{0%{opacity:1}50%{opacity:.35}100%{opacity:1}}',
  '.rb-arrow{display:block;color:var(--rb-accent)}',
  '.rb-arrow svg{display:block;width:100%;height:100%}',
  '.rb-bar{height:calc(var(--u)*.3);border-radius:999px;background:var(--rb-soft);overflow:hidden}',
  '.rb-bar i{display:block;height:100%;width:0;border-radius:inherit;background:var(--rb-accent);transition:width 1s linear}',
  '.rb-prog{display:flex;justify-content:space-between;gap:1em;margin-top:calc(var(--u)*.45);font-size:calc(var(--u)*.72);opacity:.85}',
  '.rb-prog b{font-weight:800}',
  /* text: lobby list */
  '.rb-cols,.rb-row{display:grid;align-items:center;column-gap:calc(var(--u)*1.1)}',
  '.rb-cols{font-size:calc(var(--u)*.55);font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:var(--rb-accent);padding:0 calc(var(--u)*.7) calc(var(--u)*.4)}',
  '.rb-row{position:relative;padding:0 calc(var(--u)*.7);border-top:1px solid var(--rb-line)}',
  '.rb-row.is-now{background:var(--rb-soft)}',
  '.rb-row.is-now:before{content:"";position:absolute;left:0;top:0;bottom:0;width:calc(var(--u)*.22);background:var(--rb-accent)}',
  '.rb-time b{display:block;font-weight:800;font-size:calc(var(--row)*.3);line-height:1}',
  '.rb-time span{display:block;margin-top:calc(var(--row)*.06);font-size:calc(var(--row)*.19);opacity:.7}',
  '.rb-time .rb-pill{margin-top:calc(var(--row)*.07);font-size:calc(var(--row)*.13)}',
  '.rb-what{min-width:0}',
  '.rb-ev{font-size:calc(var(--row)*.34);line-height:1.08}',
  '.rb-host{margin-top:calc(var(--row)*.05);font-size:calc(var(--row)*.2);opacity:.72}',
  '.rb-where{min-width:0;text-align:right}',
  '.rb-room{font-weight:800;font-size:calc(var(--row)*.25);line-height:1.1}',
  '.rb-floor{margin-top:calc(var(--row)*.05);font-size:calc(var(--row)*.18);opacity:.72}',
  '.rb-row .rb-arrow{width:calc(var(--row)*.5);height:calc(var(--row)*.5);justify-self:end}',
  '.rb-msg{position:absolute;display:flex;flex-direction:column;justify-content:center;align-items:flex-start}',
  '.rb-msg .rb-disp{font-size:calc(var(--u)*3.2);line-height:1.05;margin-top:calc(var(--u)*.6)}',
  '.rb-msg p{margin-top:calc(var(--u)*.6);font-size:calc(var(--u)*1);opacity:.75}',
  /* door signs */
  '.rb-room-name{font-size:calc(var(--u)*2.5);line-height:1.02}',
  '.rb-status{display:flex;flex-direction:column;justify-content:center;min-width:0}',
  '.rb-big{font-size:calc(var(--u)*4.2);line-height:1.03;margin-top:calc(var(--u)*.7);overflow:hidden}',
  '.rb-big.is-free{color:var(--rb-free-text)}',
  '.rb-sub{margin-top:calc(var(--u)*.55);font-size:calc(var(--u)*1.3);opacity:.8}',
  '.rb-when{margin-top:calc(var(--u)*.55);font-size:calc(var(--u)*1.15);font-weight:700}',
  '.rb-side{position:absolute;display:flex;flex-direction:column;gap:calc(var(--u)*.8);overflow:hidden}',
  '.rb-card{border-radius:calc(var(--u)*.7);background:var(--rb-soft);padding:calc(var(--u)*.9) calc(var(--u)*1)}',
  '.rb-card-head{display:flex;justify-content:space-between;align-items:baseline;gap:1em}',
  '.rb-card-in{font-weight:800;font-size:calc(var(--u)*.7);white-space:nowrap}',
  '.rb-card .rb-disp{font-size:calc(var(--u)*1.55);line-height:1.08;margin-top:calc(var(--u)*.45);overflow:hidden}',
  '.rb-card .rb-host{font-size:calc(var(--u)*.8);margin-top:calc(var(--u)*.3)}',
  '.rb-list{display:flex;flex-direction:column}',
  '.rb-li{display:grid;grid-template-columns:auto 1fr;column-gap:calc(var(--u)*.8);align-items:baseline;padding:calc(var(--u)*.55) 0;border-top:1px solid var(--rb-line)}',
  '.rb-li b{font-weight:800;font-size:calc(var(--u)*.85)}',
  '.rb-li span{font-size:calc(var(--u)*.85);min-width:0}',
  '.rb-li small{grid-column:2;font-size:calc(var(--u)*.62);opacity:.7}',
  '.rb-li.is-past{opacity:.42}',
  '.rb-li.is-now{position:relative}',
  '.rb-li.is-now b{color:var(--rb-accent)}',
  '.rb-li.is-now:before{content:"";position:absolute;left:calc(var(--u)*-.9);top:calc(var(--u)*.6);width:calc(var(--u)*.4);height:calc(var(--u)*.4);border-radius:50%;background:var(--rb-accent)}',
  /* logo cards */
  '.rb-grid{position:absolute;left:0;top:0;right:0;bottom:0;display:grid;gap:calc(var(--u)*.9)}',
  '.rb-lc{position:relative;display:flex;flex-direction:column;min-width:0;min-height:0;border-radius:calc(var(--u)*.7);background:var(--rb-soft);overflow:hidden}',
  '.rb-lc.is-now{box-shadow:inset 0 0 0 calc(var(--u)*.14) var(--rb-accent)}',
  '.rb-lc.is-row{flex-direction:row}',
  '.rb-plate{position:relative;flex:none;display:flex;align-items:center;justify-content:center;background:#fff;overflow:hidden}',
  '.rb-plate img{max-width:78%;max-height:72%;object-fit:contain}',
  '.rb-plate.is-photo img{position:absolute;left:0;top:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:cover}',
  '.rb-mono{display:flex;align-items:center;justify-content:center;width:var(--mono);height:var(--mono);border-radius:50%;background:var(--rb-accent);color:var(--rb-on-accent);font-family:var(--rb-display);font-weight:800;font-size:calc(var(--mono)*.4);letter-spacing:.02em;line-height:1}',
  '.rb-mono.is-icon{background:transparent;color:var(--rb-accent);box-shadow:inset 0 0 0 2px var(--rb-line2)}',
  '.rb-mono svg{width:46%;height:46%}',
  '.rb-plate .rb-pill{position:absolute;left:calc(var(--u)*.6);top:calc(var(--u)*.6)}',
  '.rb-lc-body{flex:1;min-height:0;min-width:0;display:flex;flex-direction:column;padding:calc(var(--card)*.07) calc(var(--card)*.08)}',
  // The card's lines keep their height (a squeezed title is cut in half); the card is sized to hold them.
  '.rb-lc-body>*{flex:none}',
  '.rb-lc-time{font-weight:800;color:var(--rb-accent);font-size:calc(var(--card)*.075)}',
  '.rb-lc-title{margin-top:calc(var(--card)*.03);font-size:calc(var(--card)*.105);line-height:1.08;overflow:hidden}',
  '.rb-lc-host{margin-top:calc(var(--card)*.025);font-size:calc(var(--card)*.065);opacity:.72}',
  '.rb-lc-where{margin-top:auto;padding-top:calc(var(--card)*.03);display:flex;align-items:center;gap:calc(var(--card)*.04);font-weight:800;font-size:calc(var(--card)*.07)}',
  '.rb-lc-at{min-width:0;flex:1;line-height:1.15}',
  '.rb-lc-at small{display:block;font-weight:400;opacity:.72;font-size:.82em}',
  '.rb-lc-where .rb-arrow{flex:none;width:calc(var(--card)*.1);height:calc(var(--card)*.1);margin-left:auto}',
  '.rb-door-plate{position:absolute;border-radius:calc(var(--u)*1);box-shadow:0 calc(var(--u)*.6) calc(var(--u)*1.6) rgba(0,0,0,.25)}',
  /* feature (large picture) */
  '.rb-media{position:absolute;background:#000;overflow:visible}',
  '.rb-media-in{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;background:var(--rb-bg2)}',
  '.rb-media-in img.rb-cover{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;animation:rbDrift 40s ease-in-out infinite alternate}',
  '@keyframes rbDrift{from{transform:scale(1.02)}to{transform:scale(1.1) translateX(-1%)}}',
  '.rb-media-in .rb-mid{position:absolute;left:0;top:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(var(--u)*1);text-align:center;padding:calc(var(--u)*2)}',
  '.rb-media-in .rb-mid img{max-width:46%;max-height:46%;object-fit:contain}',
  '.rb-media-in .rb-mid .rb-disp{font-size:calc(var(--u)*3);line-height:1.05}',
  '.rb-play{width:calc(var(--u)*3.4);height:calc(var(--u)*3.4);border-radius:50%;background:var(--rb-accent);color:var(--rb-on-accent);display:flex;align-items:center;justify-content:center}',
  '.rb-play svg{width:46%;height:46%;margin-left:6%}',
  '.rb-frame{position:absolute;left:calc(var(--u)*-.45);top:calc(var(--u)*-.45);right:calc(var(--u)*-.45);bottom:calc(var(--u)*-.45);border:1.5px solid var(--rb-line2);pointer-events:none}',
  '.rb-frame:before,.rb-frame:after{content:"";position:absolute;width:calc(var(--u)*1.25);height:calc(var(--u)*1.25);border:calc(var(--u)*.11) solid var(--rb-accent)}',
  '.rb-frame:before{left:-2px;top:-2px;border-right:0;border-bottom:0}',
  '.rb-frame:after{right:-2px;bottom:-2px;border-left:0;border-top:0}',
  '.rb-fclock{display:flex;align-items:flex-end;justify-content:space-between;gap:1em;padding:0 .15em calc(var(--u)*.8);border-bottom:1px solid var(--rb-line2)}',
  '.rb-fclock b{font-weight:200;font-size:calc(var(--u)*3.4);line-height:.9;letter-spacing:-.02em}',
  '.rb-fclock span{text-align:right;font-size:calc(var(--u)*.7);line-height:1.45;opacity:.75;white-space:nowrap}',
  '.rb-fclock span em{display:block;font-style:normal;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:var(--rb-accent);font-size:calc(var(--u)*.58);opacity:1}',
  '.rb-cards{position:relative;flex:1;min-height:0;margin-top:calc(var(--u)*.95)}',
  '.rb-layer{position:absolute;left:0;top:0;right:0;bottom:0;display:flex;flex-direction:column;gap:calc(var(--u)*.8);transition:opacity .9s ease}',
  '.rb-layer.out{opacity:0}',
  '.rb-now{position:relative;flex:none;border-radius:calc(var(--u)*.8);overflow:hidden;background:var(--rb-bg2);box-shadow:0 calc(var(--u)*.9) calc(var(--u)*2.2) rgba(0,0,0,.35),inset 0 0 0 1px var(--rb-line2)}',
  '.rb-now-img{position:relative;height:calc(var(--u)*8.5);overflow:hidden;background:var(--rb-bg2)}',
  '.rb-now-img img.rb-cover{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;animation:rbDrift 40s ease-in-out infinite alternate}',
  '.rb-now-img:after{content:"";position:absolute;left:0;top:0;right:0;bottom:0;background:linear-gradient(180deg,transparent 35%,var(--rb-bg2))}',
  '.rb-now-img.is-plate{background:#fff}',
  '.rb-now-img.is-plate:after{display:none}',
  '.rb-now-img.is-plate img{position:absolute;left:12%;top:14%;width:76%;height:72%;object-fit:contain}',
  '.rb-badge{position:absolute;left:calc(var(--u)*.9);top:calc(var(--u)*.8);z-index:2}',
  '.rb-now-body{position:relative;z-index:2;padding:calc(var(--u)*.9) calc(var(--u)*1) calc(var(--u)*1)}',
  '.rb-now-img+.rb-now-body{margin-top:calc(var(--u)*-1.6)}',
  '.rb-now-img.is-plate+.rb-now-body{margin-top:0}',
  '.rb-now-title{font-size:calc(var(--u)*1.85);line-height:1.04;margin-top:calc(var(--u)*.4);max-height:calc(var(--u)*5.9);overflow:hidden}',
  '.rb-now-sub{margin-top:calc(var(--u)*.35);font-size:calc(var(--u)*.78);opacity:.75}',
  '.rb-now .rb-bar{margin-top:calc(var(--u)*.9)}',
  '.rb-brand{display:flex;align-items:center;gap:calc(var(--u)*.7);padding-top:calc(var(--u)*.8);border-top:1px solid var(--rb-line2)}',
  '.rb-brand img{height:calc(var(--u)*2);max-width:40%;width:auto;object-fit:contain}',
  '.rb-brand b{font-family:var(--rb-display);font-weight:700;font-size:calc(var(--u)*1);line-height:1.05}',
  '.rb-brand small{display:block;margin-top:calc(var(--u)*.2);font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:var(--rb-accent);font-size:calc(var(--u)*.48)}',
  '.rb-tl{position:absolute;display:flex;flex-direction:column}',
  '.rb-tl-head{display:flex;align-items:baseline;gap:calc(var(--u)*.8)}',
  '.rb-tl-head span{font-size:calc(var(--u)*.68);opacity:.55}',
  '.rb-tl-body{position:relative;flex:1;margin-top:calc(var(--u)*.8);transition:opacity .9s ease}',
  '.rb-tl-line{position:absolute;left:0;right:0;top:calc(var(--u)*.33);height:2px;background:linear-gradient(90deg,var(--rb-accent),transparent)}',
  '.rb-tl-items{position:relative;display:flex}',
  '.rb-tl-it{position:relative;flex:1;min-width:0;padding:calc(var(--u)*1.15) calc(var(--u)*.9) 0 0}',
  '.rb-tl-it:before{content:"";position:absolute;left:0;top:calc(var(--u)*.07);width:calc(var(--u)*.45);height:calc(var(--u)*.45);border-radius:50%;background:var(--rb-bg);border:calc(var(--u)*.09) solid var(--rb-accent)}',
  '.rb-tl-it b{display:block;font-weight:700;font-size:calc(var(--u)*.95);color:var(--rb-accent)}',
  '.rb-tl-it span{display:block;margin-top:calc(var(--u)*.3);font-size:calc(var(--u)*.74);line-height:1.25;max-height:2.5em;overflow:hidden}',
  '.rb-tl-it small{display:block;margin-top:calc(var(--u)*.2);font-size:calc(var(--u)*.6);opacity:.6}',
  '.rb-tl-it.is-past{opacity:.45}',
  '.rb-tl-it.is-now:before{background:var(--rb-accent)}'
].join('\n');

function roomsHex(hex, alpha) {
  var h = String(hex || '#000000').replace('#', '');
  if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  var n = parseInt(h, 16);
  if (isNaN(n)) n = 0;
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + alpha + ')';
}

function roomsLight(hex) {
  var h = String(hex || '').replace('#', '');
  if (h.length === 3) h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
  var n = parseInt(h, 16);
  if (isNaN(n)) return false;
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6;
}

function roomsMix(a, b, t) {
  var pa = String(a).replace('#', ''), pb = String(b).replace('#', '');
  var na = parseInt(pa, 16), nb = parseInt(pb, 16), out = '#';
  for (var s = 16; s >= 0; s -= 8) {
    var v = Math.round(((na >> s) & 255) * (1 - t) + ((nb >> s) & 255) * t);
    out += (v < 16 ? '0' : '') + v.toString(16);
  }
  return out;
}

/**
 * Where the large picture sits in the "feature" look, at the design size:
 * the builder puts a video or playlist region exactly there.
 */
function roomsMediaBox(W, H) {
  if (H > W) return { left: 0, top: 0, width: W, height: Math.round((W * 9) / 16) };
  var u = Math.min(W, H) / 40, m = Math.round(u * 1.65);
  var w = Math.round((W - 2 * m) * 0.705), h = Math.round((w * 9) / 16);
  if (h > H * 0.72) { h = Math.round(H * 0.72); w = Math.round((h * 16) / 9); }
  return { left: m, top: m, width: w, height: h };
}

/**
 * Draws a board into `root` and keeps it current. cfg:
 *   W, H            design size in px
 *   variant         'text' | 'logo' | 'feature'
 *   scope           'all' | 'floor:<floor>' | 'room:<room>'
 *   rows            the venue's DataSet rows
 *   media(v)        a Logo or Image cell → URL
 *   title, logo     heading and the venue's own logo (URL)
 *   photo           the large picture (URL), feature look; a video region may cover it instead
 *   arrows          "room or floor | direction" lines for this screen
 *   lang            en fr de es nl it pl
 *   bg, fg, accent  colours
 *   display, body   font families
 *   scale           text size, 1 = as designed (0.6 to 1.5)
 *   background      a photo behind it all (URL), tinted with the background colour by `overlay` %
 *   tz              the venue's time zone: "now" is its wall clock (else the device's)
 *   clock           '12' for 2:30 PM, else 24-hour 14:30 (the account's setting in Studio)
 *   now()           the time (previews may pin it)
 *   still           true: drawn once, nothing ticks or turns (Studio's previews)
 *   mediaLabel      the large picture plays a video or playlist: what to say in its place (previews)
 * Returns { stop() }.
 */
function roomsBoard(root, cfg) {
  var W = cfg.W || 1920, H = cfg.H || 1080, tall = H > W;
  var u = (Math.min(W, H) / 40) * (tall ? 1.18 : 1) * Math.min(1.5, Math.max(0.6, Number(cfg.scale) || 1));
  var L = ROOMS_LABELS[cfg.lang] || ROOMS_LABELS.en;
  var lang = ROOMS_LABELS[cfg.lang] ? cfg.lang : 'en';
  var variant = cfg.variant === 'logo' || cfg.variant === 'feature' ? cfg.variant : 'text';
  var scope = roomsScope(cfg.scope);
  var door = scope.kind === 'room';
  var media = cfg.media || function (v) { return v; };
  var data = roomsRead(cfg.rows, media);
  // "room:" with no name (a template not set up yet): the venue's first room.
  if (door && !scope.value && data.rooms[0]) scope.value = data.rooms[0].name;
  var mine = roomsInScope(data, scope);
  // A door sign of a room since renamed or deleted: never "Available" for a room that is not there.
  var lost = door && data.rooms.length > 0 && !data.byName[scope.value.toLowerCase()];
  var arrows = roomsArrows(cfg.arrows);
  var now = cfg.now || roomsClock(cfg.tz);
  var timers = [];
  var bg = cfg.bg || '#0E1B33', fg = cfg.fg || '#FFFFFF', accent = cfg.accent || '#C9A45C';
  var light = roomsLight(bg);

  /* ---------- root ---------- */
  root.innerHTML = '';
  root.className = 'rb rb-v-' + variant + (tall ? ' is-tall' : '') + (door ? ' is-door' : '');
  var st = root.style;
  st.width = W + 'px';
  st.height = H + 'px';
  st.setProperty('--u', u + 'px');
  st.setProperty('--rb-bg', bg);
  st.setProperty('--rb-bg2', roomsMix(bg, light ? '#000000' : '#FFFFFF', light ? 0.04 : 0.07));
  st.setProperty('--rb-fg', fg);
  st.setProperty('--rb-accent', accent);
  st.setProperty('--rb-on-accent', roomsLight(accent) ? '#14110F' : '#FFFFFF');
  st.setProperty('--rb-soft', roomsHex(fg, light ? 0.06 : 0.08));
  st.setProperty('--rb-line', roomsHex(fg, light ? 0.14 : 0.13));
  st.setProperty('--rb-line2', roomsHex(accent, 0.45));
  st.setProperty('--rb-free', '#2E9E6A');
  st.setProperty('--rb-free-text', light ? '#1F7A50' : '#7FE0B0');
  st.setProperty('--rb-display', cfg.display || 'Georgia, serif');
  st.setProperty('--rb-body', cfg.body || '"Helvetica Neue", Arial, sans-serif');
  // The styles, once per page. Through the CSSOM where the browser has it: Studio's content
  // security policy refuses <style> elements made by scripts. Players (older web views, no
  // such policy) get a <style>.
  if (!window.roomsStyled) {
    window.roomsStyled = true;
    var sheet = null;
    try {
      if (typeof CSSStyleSheet === 'function' && 'adoptedStyleSheets' in document) {
        sheet = new CSSStyleSheet();
        sheet.replaceSync(ROOMS_CSS);
        document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sheet]);
      }
    } catch (e) {
      sheet = null;
    }
    if (!sheet) {
      var css = document.createElement('style');
      css.appendChild(document.createTextNode(ROOMS_CSS));
      (document.head || document.documentElement).appendChild(css);
    }
  }
  if (cfg.background) {
    var bgPhoto = h('div', 'rb-bgphoto');
    bgPhoto.style.backgroundImage = 'url("' + cfg.background + '")';
    var tint = h('div', 'rb-bgphoto');
    tint.style.background = bg;
    tint.style.opacity = String(Math.min(95, Math.max(0, isNaN(Number(cfg.overlay)) ? 70 : Number(cfg.overlay))) / 100);
    root.appendChild(bgPhoto);
    root.appendChild(tint);
  } else if (!light) {
    root.appendChild(glow(W * 0.5, -H * 0.35, W * 0.7, H, roomsHex(accent, 0.14)));
    root.appendChild(glow(-W * 0.15, H * 0.5, W * 0.6, H * 0.85, roomsHex(roomsMix(bg, '#FFFFFF', 0.12), 0.9)));
  }

  /* ---------- helpers ---------- */
  function h(tag, cls, kids) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (kids !== undefined && kids !== null) {
      if (Object.prototype.toString.call(kids) !== '[object Array]') kids = [kids];
      for (var i = 0; i < kids.length; i++) {
        var k = kids[i];
        if (k === null || k === undefined || k === false || k === '') continue;
        n.appendChild(typeof k === 'object' ? k : document.createTextNode(String(k)));
      }
    }
    return n;
  }
  function box(n, x, y, w, hh) {
    n.style.left = x + 'px';
    n.style.top = y + 'px';
    if (w !== null) n.style.width = w + 'px';
    if (hh !== null) n.style.height = hh + 'px';
    return n;
  }
  function glow(x, y, w, hh, colour) {
    var g = box(h('div', 'rb-glow'), x, y, w, hh);
    g.style.background = 'radial-gradient(closest-side, ' + colour + ', rgba(0,0,0,0))';
    return g;
  }
  function img(src, cls) {
    var i = document.createElement('img');
    i.alt = '';
    if (cls) i.className = cls;
    i.src = src;
    return i;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(d) {
    if (String(cfg.clock) !== '12') return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    return (d.getHours() % 12 || 12) + ':' + pad2(d.getMinutes()) + ' ' + (d.getHours() < 12 ? 'AM' : 'PM');
  }
  function dateLong(d) {
    try { return d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }); } catch (e) { return d.toDateString(); }
  }
  function weekday(d) {
    try { return d.toLocaleDateString(lang, { weekday: 'long' }); } catch (e) { return ''; }
  }
  function dayMonth(d) {
    try { return d.toLocaleDateString(lang, { day: 'numeric', month: 'long' }); } catch (e) { return d.toDateString(); }
  }
  function floorLabel(f) {
    f = roomsTrim(f);
    return f && /^-?\d+$/.test(f) ? L.floor + ' ' + f : f;
  }
  function inMin(m) {
    m = Math.max(0, Math.round(m));
    // A congress over several days: days and hours, not "31 h 40".
    if (m >= 1440) return Math.floor(m / 1440) + ' ' + L.d + (Math.floor((m % 1440) / 60) ? ' ' + Math.floor((m % 1440) / 60) + ' ' + L.h : '');
    return m <= 90 ? m + ' ' + L.min : Math.floor(m / 60) + ' ' + L.h + ' ' + pad2(m % 60);
  }
  // The end of a booking: its time, with its day when that is not today ("Sat 18:00").
  function endOf(e, day) {
    if (roomsDay(e.end) === day || (!e.end.getHours() && !e.end.getMinutes() && roomsDay(new Date(e.end - 1)) === day)) return hhmm(e.end);
    var wd = '';
    try { wd = e.end.toLocaleDateString(lang, { weekday: 'short' }); } catch (x) { wd = ''; }
    return (wd ? wd + ' ' : '') + hhmm(e.end);
  }
  function title(e) { return e.title || L.booked; }
  function hostLine(e) { return e.host || ''; }
  // "09:00 – 12:00", or with an arrow when the booking runs over midnight or over several days.
  function range(e, day) {
    // A booking on a later day (tomorrow's list) reads on its own day.
    if (roomsDay(e.start) > day) day = roomsDay(e.start);
    // Midnight to midnight: a whole day (an all-day calendar entry).
    if (!e.start.getHours() && !e.start.getMinutes() && !e.end.getHours() && !e.end.getMinutes()) return L.allDay;
    var a = roomsDay(e.start) === day ? hhmm(e.start) : '', b = roomsDay(e.end) === day || (e.end.getHours() === 0 && e.end.getMinutes() === 0 && roomsDay(new Date(e.end - 1)) === day) ? hhmm(e.end) : '';
    if (!a && !b) return L.allDay;
    if (!a) return '→ ' + b;
    if (!b) return a + ' →';
    return a + ' – ' + b;
  }
  function roomsOf(e) { return e.rooms ? e.rooms.join(' · ') : e.room; }
  function floorOf(e) {
    var fs = e.floors || (e.floor ? [e.floor] : []), out = [];
    for (var i = 0; i < fs.length; i++) out.push(floorLabel(fs[i]));
    return out.join(' · ');
  }
  function arrowOf(e) {
    var dir = arrows[String(e.room).toLowerCase()] || (e.floor ? arrows[String(e.floor).toLowerCase()] : '');
    if (!dir || ROOMS_ANGLES[dir] === undefined) return null;
    var a = h('span', 'rb-arrow');
    a.innerHTML = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 24h30M26 11l13 13-13 13"/></svg>';
    // Through the CSSOM, not a style="" attribute (Studio's policy drops those).
    a.firstChild.style.transform = 'rotate(' + ROOMS_ANGLES[dir] + 'deg)';
    return a;
  }
  function plate(e, cls) {
    var p = h('div', 'rb-plate' + (cls ? ' ' + cls : ''));
    if (e.logo) p.appendChild(img(e.logo));
    else if (e.image) { p.className += ' is-photo'; p.appendChild(img(e.image)); }
    else {
      // No logo: the client's initials, or a calendar when there is no client (a title's initials read like a brand).
      var words = String(e.host || '').replace(/[^A-Za-zÀ-ÿ0-9 ]/g, ' ').split(/\s+/), ini = '';
      for (var i = 0; i < words.length && ini.length < 2; i++) if (words[i]) ini += words[i].charAt(0).toUpperCase();
      var m = h('div', ini ? 'rb-mono' : 'rb-mono is-icon', ini || null);
      if (!ini) m.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>';
      p.appendChild(m);
      p.style.background = 'var(--rb-bg2)';
    }
    return p;
  }
  // Long titles shrink until they fit their box (never below data-min px).
  function fit(scopeEl) {
    var els = scopeEl.querySelectorAll('.rb-fit');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], size = parseFloat(window.getComputedStyle(el).fontSize), min = +el.getAttribute('data-min') || u * 0.8, g = 0;
      // One line (rb-ell): as wide as its box; several lines: as tall as its box.
      var oneLine = /\brb-ell\b/.test(el.className);
      // (Measured against its max-height: a display face's descenders poke out of a tight line box.)
      var over = function () {
        if (oneLine) return el.scrollWidth > el.clientWidth + 2;
        var cap = parseFloat(window.getComputedStyle(el).maxHeight);
        return el.scrollHeight > (isNaN(cap) ? el.clientHeight : cap) + size * 0.2;
      };
      while (over() && size > min && g++ < 40) {
        size *= 0.93;
        el.style.fontSize = size + 'px';
      }
    }
  }
  function fitMin(el, min) {
    el.setAttribute('data-min', String(min));
    return el;
  }
  function fitMax(el, lines, min) {
    el.className += ' rb-fit';
    el.setAttribute('data-min', String(min));
    el.style.maxHeight = lines + 'em';
    el.style.lineHeight = '1.06';
    return el;
  }

  /* ---------- what is on ---------- */
  function state() {
    var t = now(), day = roomsDay(t), tomorrow = roomsDay(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1));
    var all = [], todays = [], later = [], current = [], tmr = [];
    for (var i = 0; i < mine.length; i++) {
      var e = mine[i];
      var onToday = roomsDay(e.start) <= day && (roomsDay(e.end) > day || (roomsDay(e.end) === day && e.end > new Date(t.getFullYear(), t.getMonth(), t.getDate())));
      if (roomsDay(e.start) === tomorrow || (roomsDay(e.start) < tomorrow && roomsDay(e.end) >= tomorrow && !onToday)) tmr.push(e);
      if (onToday) all.push(e);
      if (!onToday || e.end <= t) continue;
      todays.push(e);
      if (e.start <= t) current.push(e);
      else later.push(e);
    }
    var cur = current[0] || null, next = later[0] || null;
    var soon = !cur && next && (next.start - t) / 60000 <= ROOMS_SOON_MIN ? next : null;
    var key = [day, current.length, todays.length, current.map(function (x) { return +x.start + x.room; }).join(','), next ? +next.start + next.room : '-', soon ? 's' : ''].join('|');
    return { t: t, day: day, all: all, todays: todays, current: current, later: later, cur: cur, next: next, soon: soon, tomorrow: tmr, key: key };
  }

  /* ---------- shared pieces ---------- */
  function header(x, y, w, hh, heading, kicker) {
    var head = box(h('div', 'rb-head'), x, y, w, hh);
    if (cfg.logo) {
      var l = img(cfg.logo, 'rb-logo');
      l.style.height = hh * 0.86 + 'px';
      head.appendChild(l);
    }
    var t = h('div', 'rb-titles', [h('div', 'rb-kick', kicker), h('div', 'rb-title rb-disp rb-ell', heading)]);
    head.appendChild(t);
    head.appendChild(h('div', 'rb-clock rb-tab', h('b', 'rb-js-time', '--:--')));
    return head;
  }
  function pages(host, list, perPage, draw) {
    var count = Math.max(1, Math.ceil(list.length / perPage)), els = [];
    for (var p = 0; p < count; p++) {
      var pg = h('div', 'rb-page' + (p === 0 ? ' on' : ''));
      draw(pg, list.slice(p * perPage, (p + 1) * perPage));
      host.appendChild(pg);
      els.push(pg);
    }
    return els;
  }
  function rotate(els, dots, seconds) {
    if (els.length < 2) return;
    for (var i = 0; i < els.length; i++) dots.appendChild(h('i', i === 0 ? 'on' : ''));
    if (cfg.still) return;
    var at = 0;
    timers.push(setInterval(function () {
      els[at].className = 'rb-page';
      dots.children[at].className = '';
      at = (at + 1) % els.length;
      els[at].className = 'rb-page on';
      dots.children[at].className = 'on';
    }, seconds * 1000));
  }
  function message(x, y, w, hh, kick, big, line) {
    return box(h('div', 'rb-msg', [h('div', 'rb-kick', kick), h('div', 'rb-disp', big), line ? h('p', '', line) : null]), x, y, w, hh);
  }

  /* ---------- lobby: text ---------- */
  function lobbyText(s, layer) {
    var m = u * 1.9, headH = u * 3.6;
    layer.appendChild(header(m, m, W - 2 * m, headH, cfg.title || L.today, dateLong(s.t)));
    var top = m + headH + u * 1.2, footH = u * 1.2, bodyH = H - top - m - footH;
    var list = roomsGroup(s.todays), heading = null;
    if (!list.length && s.tomorrow.length) { list = roomsGroup(s.tomorrow); heading = L.tomorrow; }
    if (!list.length) {
      layer.appendChild(message(m, top, W - 2 * m, bodyH, dateLong(s.t), s.all.length ? L.noneMore : L.none, ''));
      return;
    }
    var hasArrow = false;
    for (var i = 0; i < list.length; i++) if (arrowOf(list[i])) hasArrow = true;
    var cols = tall ? null : '22% minmax(0,1fr) 24%' + (hasArrow ? ' ' + u * 2.2 + 'px' : '');
    var colsH = u * 1.4;
    if (!tall) {
      var c = box(h('div', 'rb-cols', [h('span', '', heading || L.time), h('span', '', L.event), h('span', '', L.where), hasArrow ? h('span', '', '') : null]), m, top, W - 2 * m, colsH);
      c.style.position = 'absolute';
      c.style.gridTemplateColumns = cols;
      c.lastChild && hasArrow && (c.children[2].style.textAlign = 'right');
      if (!hasArrow) c.children[2].style.textAlign = 'right';
      layer.appendChild(c);
    }
    var avail = bodyH - (tall ? 0 : colsH), minRow = u * (tall ? 4.6 : 3.3), maxRow = u * (tall ? 6.4 : 5.2);
    var per = Math.max(1, Math.floor(avail / minRow));
    var rowH = Math.max(minRow, Math.min(maxRow, avail / Math.min(per, list.length)));
    var host = box(h('div', 'rb-pages'), m, top + (tall ? 0 : colsH), W - 2 * m, avail);
    host.style.setProperty('--row', rowH + 'px');
    var els = pages(host, list, per, function (pg, items) {
      for (var k = 0; k < items.length; k++) {
        var e = items[k], live = e.start <= s.t;
        var r = h('div', 'rb-row' + (live ? ' is-now' : ''));
        r.style.height = rowH + 'px';
        var endsLater = roomsDay(e.end) !== roomsDay(e.start) && !(e.end.getHours() === 0 && e.end.getMinutes() === 0);
        var time = h('div', 'rb-time rb-tab', [h('b', '', live ? L.now : hhmm(e.start)), h('span', '', (live ? L.until + ' ' : '– ') + (endsLater ? hhmm(e.end) + ' +1' : hhmm(e.end)))]);
        if (live) time.firstChild.style.color = 'var(--rb-accent)';
        var ev = h('div', 'rb-ev rb-disp rb-ell rb-fit', title(e));
        // Shrinks a little, then ends in "…": never smaller than the client line under it.
        ev.setAttribute('data-min', String(rowH * 0.27));
        var what = h('div', 'rb-what', [ev, hostLine(e) ? h('div', 'rb-host rb-ell', hostLine(e)) : null]);
        var where = h('div', 'rb-where', [h('div', 'rb-room rb-ell', roomsOf(e)), floorOf(e) ? h('div', 'rb-floor rb-ell', floorOf(e)) : null]);
        if (tall) {
          r.style.gridTemplateColumns = 'minmax(0,23%) minmax(0,1fr)' + (hasArrow ? ' ' + rowH * 0.5 + 'px' : '');
          r.style.gridTemplateRows = 'auto auto';
          what.style.gridColumn = '2';
          where.style.gridColumn = '2';
          where.style.textAlign = 'left';
          time.style.gridRow = '1 / span 2';
          r.appendChild(time);
          r.appendChild(what);
          var ar = arrowOf(e);
          if (ar) { ar.style.gridRow = '1 / span 2'; ar.style.gridColumn = '3'; r.appendChild(ar); }
          r.appendChild(where);
          where.style.marginTop = rowH * 0.04 + 'px';
          where.firstChild.style.display = 'inline';
          if (where.children[1]) { where.children[1].style.display = 'inline'; where.children[1].style.marginLeft = '.6em'; }
        } else {
          r.style.gridTemplateColumns = cols;
          r.appendChild(time);
          r.appendChild(what);
          r.appendChild(where);
          if (hasArrow) r.appendChild(arrowOf(e) || h('span', '', ''));
        }
        pg.appendChild(r);
      }
    });
    var dots = box(h('div', 'rb-dots'), m, H - m - footH * 0.6, W - 2 * m, null);
    layer.appendChild(host);
    layer.appendChild(dots);
    rotate(els, dots, 10);
  }

  /* ---------- lobby: logo cards ---------- */
  function lobbyLogo(s, layer) {
    var m = u * 1.9, headH = u * 3.6;
    var list = roomsGroup(s.todays), later = false;
    if (!list.length && s.tomorrow.length) { list = roomsGroup(s.tomorrow); later = true; }
    layer.appendChild(header(m, m, W - 2 * m, headH, cfg.title || L.today, later ? L.tomorrow + ' · ' + dateLong(list[0].start) : dateLong(s.t)));
    var top = m + headH + u * 1.3, footH = u * 1.2, bodyH = H - top - m - footH;
    if (!list.length) {
      layer.appendChild(message(m, top, W - 2 * m, bodyH, dateLong(s.t), s.all.length ? L.noneMore : L.none, ''));
      return;
    }
    var n = list.length, cols, rows;
    if (tall) { cols = n <= 3 ? 1 : 2; rows = n <= 3 ? Math.max(n, 2) : 3; }
    else if (n <= 3) { cols = Math.max(n, 2); rows = 1; }
    else { cols = 3; rows = 2; }
    var per = cols * rows;
    var gap = u * 0.9, cw = (W - 2 * m - (cols - 1) * gap) / cols, ch = (bodyH - (rows - 1) * gap) / rows;
    var horizontal = cw / ch > 1.9;
    var host = box(h('div', 'rb-pages'), m, top, W - 2 * m, bodyH);
    var cardPx = Math.min(cw * (horizontal ? 0.62 : 1), ch * (horizontal ? 1.25 : 0.85)) * (tall ? 0.8 : 1);
    host.style.setProperty('--card', cardPx + 'px');
    var els = pages(host, list, per, function (pg, items) {
      var grid = h('div', 'rb-grid');
      grid.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0,1fr))';
      grid.style.gridTemplateRows = 'repeat(' + rows + ', minmax(0,1fr))';
      for (var k = 0; k < items.length; k++) {
        var e = items[k], live = e.start <= s.t;
        var card = h('div', 'rb-lc' + (live ? ' is-now' : '') + (horizontal ? ' is-row' : ''));
        var pl = plate(e);
        if (horizontal) pl.style.width = '40%';
        else pl.style.height = tall ? '36%' : '44%';
        pl.style.setProperty('--mono', (horizontal ? Math.min(cw * 0.4, ch) : ch * 0.44) * 0.62 + 'px');
        if (live) pl.appendChild(h('span', 'rb-pill', [h('i', 'rb-pulse'), L.now]));
        card.appendChild(pl);
        var where = h('div', 'rb-lc-where', [h('div', 'rb-lc-at', [h('div', 'rb-ell', roomsOf(e)), floorOf(e) ? h('small', 'rb-ell', floorOf(e)) : null]), arrowOf(e)]);
        card.appendChild(h('div', 'rb-lc-body', [
          h('div', 'rb-lc-time rb-tab', range(e, s.day)),
          fitMin(h('div', 'rb-lc-title rb-disp rb-ell rb-fit', title(e)), cardPx * 0.08),
          hostLine(e) ? h('div', 'rb-lc-host rb-ell', hostLine(e)) : null,
          where
        ]));
        grid.appendChild(card);
      }
      pg.appendChild(grid);
    });
    var dots = box(h('div', 'rb-dots'), m, H - m - footH * 0.6, W - 2 * m, null);
    layer.appendChild(host);
    layer.appendChild(dots);
    rotate(els, dots, 12);
  }

  /* ---------- door signs: text and logo ---------- */
  function doorParts(s) {
    var main = s.cur || s.soon, upcoming = s.later.slice(main === s.soon && s.soon ? 1 : 0);
    var pill, big, sub, when, live = Boolean(s.cur);
    if (lost) return { main: null, live: false, pill: null, big: '', sub: '', when: '', upcoming: [] };
    if (s.cur) {
      pill = h('span', 'rb-pill', [h('i', 'rb-pulse'), L.now]);
      big = title(s.cur);
      sub = hostLine(s.cur);
      when = range(s.cur, s.day);
    } else if (s.soon) {
      pill = h('span', 'rb-pill is-ghost', L.starts + ' ' + hhmm(s.soon.start));
      big = title(s.soon);
      sub = hostLine(s.soon);
      when = range(s.soon, s.day);
    } else {
      pill = null;
      big = L.free;
      sub = s.next ? L.until + ' ' + hhmm(s.next.start) : L.restOfDay;
      when = '';
    }
    return { main: main, live: live, pill: pill, big: big, sub: sub, when: when, upcoming: upcoming };
  }
  function nextCard(s, d) {
    var e = d.upcoming[0];
    if (!e && s.tomorrow.length) {
      var t = s.tomorrow[0];
      return h('div', 'rb-card', [h('div', 'rb-card-head', [h('span', 'rb-kick', L.tomorrow + ' · ' + hhmm(t.start))]), fitMax(h('div', 'rb-disp', title(t)), 2.2, u * 0.8), hostLine(t) ? h('div', 'rb-host rb-ell', hostLine(t)) : null]);
    }
    if (!e) return null;
    return h('div', 'rb-card', [
      h('div', 'rb-card-head', [h('span', 'rb-kick', L.next + ' · ' + hhmm(e.start)), h('span', 'rb-card-in rb-tab rb-js-in', '')]),
      fitMax(h('div', 'rb-disp', title(e)), 2.2, u * 0.8),
      hostLine(e) ? h('div', 'rb-host rb-ell', hostLine(e)) : null
    ]);
  }
  function laterList(s, d, max) {
    var rest = d.upcoming.slice(1, 1 + max);
    if (!rest.length) return null;
    var list = h('div', 'rb-list', h('div', 'rb-kick', L.later));
    list.firstChild.style.marginBottom = u * 0.45 + 'px';
    for (var i = 0; i < rest.length; i++) list.appendChild(h('div', 'rb-li rb-tab', [h('b', '', hhmm(rest[i].start)), h('span', 'rb-ell', title(rest[i])), hostLine(rest[i]) ? h('small', 'rb-ell', hostLine(rest[i])) : null]));
    return list;
  }
  // The room's whole day: what is over is dimmed, what is on is marked.
  function dayList(s, max, label) {
    var list = h('div', 'rb-list'), items = s.all.slice(0, max);
    if (!items.length) return null;
    list.appendChild(h('div', 'rb-kick', label || L.today));
    list.firstChild.style.marginBottom = u * 0.45 + 'px';
    for (var i = 0; i < items.length; i++) {
      var e = items[i], cls = e.end <= s.t ? ' is-past' : e.start <= s.t ? ' is-now' : '';
      list.appendChild(h('div', 'rb-li rb-tab' + cls, [h('b', '', range(e, s.day)), h('span', 'rb-ell', title(e)), hostLine(e) ? h('small', 'rb-ell', hostLine(e)) : null]));
    }
    return list;
  }
  function progress(s, d) {
    if (!d.live) return null;
    return h('div', '', [h('div', 'rb-bar', h('i', 'rb-js-bar')), h('div', 'rb-prog rb-tab', [h('span', 'rb-js-left', ''), h('span', '', [L.ends + ' ', h('b', '', endOf(d.main, s.day))])])]);
  }
  function roomHead(x, y, w, hh) {
    var room = data.byName[scope.value.toLowerCase()];
    var floor = room ? floorLabel(room.floor) : '';
    var head = box(h('div', 'rb-head'), x, y, w, hh);
    if (cfg.logo) {
      var l = img(cfg.logo, 'rb-logo');
      l.style.height = hh * 0.8 + 'px';
      head.appendChild(l);
    }
    head.appendChild(h('div', 'rb-titles', [floor ? h('div', 'rb-kick', floor) : null, fitMax(h('div', 'rb-room-name rb-disp', room ? room.name : scope.value), 1.1, u * 1.2)]));
    head.appendChild(h('div', 'rb-clock rb-tab', [h('b', 'rb-js-time', '--:--'), tall ? null : h('span', 'rb-js-date', '')]));
    return head;
  }
  function doorText(s, layer) {
    var m = u * 1.9, headH = u * 3.4, d = doorParts(s);
    layer.appendChild(roomHead(m, m, W - 2 * m, headH));
    var top = m + headH + u * 1.2;
    layer.appendChild(box(h('div', 'rb-rule'), m, top - u * 0.6, W - 2 * m, null));
    var bodyH = H - top - m;
    var mainW = tall ? W - 2 * m : (W - 2 * m) * 0.6, mainH = tall ? bodyH * 0.44 : bodyH;
    var main = box(h('div', 'rb-status'), m, top, mainW, mainH);
    main.style.position = 'absolute';
    if (d.pill) main.appendChild(h('div', '', d.pill));
    main.appendChild(fitMax(h('div', 'rb-big rb-disp' + (d.main ? '' : ' is-free'), d.big), 3.15, u * 1.6));
    if (d.sub) main.appendChild(h('div', 'rb-sub rb-ell', d.sub));
    if (d.when) main.appendChild(h('div', 'rb-when rb-tab', d.when));
    var pr = progress(s, d);
    if (pr) { pr.style.marginTop = u * 1 + 'px'; pr.style.maxWidth = mainW * 0.9 + 'px'; main.appendChild(pr); }
    layer.appendChild(main);
    var sx = tall ? m : m + mainW + u * 2, sy = tall ? top + mainH + u * 0.8 : top, sw = tall ? W - 2 * m : W - m - sx, sh = tall ? bodyH - mainH - u * 0.8 : bodyH;
    var side = box(h('div', 'rb-side'), sx, sy, sw, sh);
    var nc = nextCard(s, d);
    if (nc) side.appendChild(nc);
    var dl = dayList(s, tall ? 6 : 6, L.day);
    if (dl && s.all.length > 1) side.appendChild(dl);
    layer.appendChild(side);
  }
  function doorLogo(s, layer) {
    var m = u * 1.9, headH = u * 3.4, d = doorParts(s);
    layer.appendChild(roomHead(m, m, W - 2 * m, headH));
    var top = m + headH + u * 1.3, bodyH = H - top - m;
    var e = d.main;
    var pw = tall ? W - 2 * m : (W - 2 * m) * 0.42, ph = tall ? Math.min(bodyH * 0.36, pw * 0.62) : bodyH;
    if (e) {
      var pl = box(plate(e, 'rb-door-plate'), m, top, pw, ph);
      pl.style.setProperty('--mono', Math.min(pw, ph) * 0.55 + 'px');
      pl.style.position = 'absolute';
      pl.style.borderRadius = u + 'px';
      layer.appendChild(pl);
    }
    var tx = tall || !e ? m : m + pw + u * 2.2, ty = tall && e ? top + ph + u * 1.2 : top;
    var tw = W - m - tx, th = tall ? H - m - ty : bodyH;
    var main = box(h('div', 'rb-status'), tx, ty, tw, th * (tall ? 0.55 : 0.72));
    main.style.position = 'absolute';
    main.style.justifyContent = tall ? 'flex-start' : 'center';
    if (e && e.host) main.appendChild(h('div', 'rb-kick', L.welcome));
    if (e && e.host) {
      var welcome = fitMax(h('div', 'rb-big rb-disp', e.host), 2.1, u * 1.4);
      welcome.style.fontSize = u * 3.4 + 'px';
      welcome.style.marginTop = u * 0.3 + 'px';
      main.appendChild(welcome);
      main.appendChild(h('div', 'rb-sub', title(e)));
    } else {
      if (d.pill) main.appendChild(h('div', '', d.pill));
      main.appendChild(fitMax(h('div', 'rb-big rb-disp' + (e ? '' : ' is-free'), d.big), 2.2, u * 1.4));
      if (d.sub) main.appendChild(h('div', 'rb-sub', d.sub));
    }
    if (e) {
      var w = h('div', 'rb-when rb-tab', [e && e.host ? d.pill : null, e && e.host ? ' ' : null, d.when]);
      w.style.display = 'flex';
      w.style.alignItems = 'center';
      w.style.gap = u * 0.6 + 'px';
      main.appendChild(w);
    }
    var pr = progress(s, d);
    if (pr) { pr.style.marginTop = u * 0.9 + 'px'; main.appendChild(pr); }
    layer.appendChild(main);
    var nc = nextCard(s, d) || (tall && s.all.length > 1 ? h('div', '') : null);
    if (nc) {
      var ny = tall ? ty + th * 0.6 : top + th * 0.74;
      var nb = box(h('div', 'rb-side'), tx, ny, tw, (tall ? H - m : top + bodyH) - ny);
      nb.appendChild(nc);
      if (tall) { var ll = dayList(s, 5, L.day); if (ll && s.all.length > 1) nb.appendChild(ll); }
      layer.appendChild(nb);
      // Portrait: the next booking and the day follow the text, so the day's list has room.
      if (tall) settle.push(function () {
        var last = main.lastChild;
        if (!last) return;
        var y = Math.min(ny, main.offsetTop + last.offsetTop + last.offsetHeight + u * 1.6);
        nb.style.top = y + 'px';
        nb.style.height = H - m - y + 'px';
      });
    }
  }

  /* ---------- feature: the large picture with now, next and later ---------- */
  var featureNow = 0;
  function feature(s, layer) {
    var mb = roomsMediaBox(W, H), m = tall ? u * 1.9 : mb.left;
    var media = box(h('div', 'rb-media'), mb.left, mb.top, mb.width, mb.height);
    var inner = h('div', 'rb-media-in');
    var show = s.cur || s.soon || s.next, large = '';
    if (cfg.mediaLabel) {
      var play = h('div', 'rb-mid', [h('div', 'rb-play'), h('div', 'rb-kick', cfg.mediaLabel)]);
      play.firstChild.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
      inner.appendChild(play);
      inner.style.background = '#0b0b10';
    } else if (cfg.photo) inner.appendChild(img(large = cfg.photo, 'rb-cover'));
    else if (show && show.image) inner.appendChild(img(large = show.image, 'rb-cover'));
    else {
      var mid = h('div', 'rb-mid');
      if (show && show.logo) { var lg = img(show.logo); lg.style.background = '#fff'; lg.style.padding = u * 1.2 + 'px'; lg.style.borderRadius = u * 0.8 + 'px'; mid.appendChild(lg); }
      else if (cfg.logo) mid.appendChild(img(cfg.logo));
      mid.appendChild(h('div', 'rb-kick', door ? floorLabel((data.byName[scope.value.toLowerCase()] || {}).floor) : dateLong(s.t)));
      mid.appendChild(fitMax(h('div', 'rb-disp', door ? scope.value : cfg.title || L.today), 2.2, u * 1.2));
      inner.appendChild(mid);
      inner.style.background = 'radial-gradient(closest-side at 50% 45%, ' + roomsHex(accent, 0.22) + ', rgba(0,0,0,0)), var(--rb-bg2)';
    }
    media.appendChild(inner);
    if (!tall) media.appendChild(h('div', 'rb-frame'));
    layer.appendChild(media);

    // The column beside (or under) the picture.
    var gap = u * 2.1;
    var sx = tall ? m : mb.left + mb.width + gap, sy = tall ? mb.top + mb.height + u * 1.4 : mb.top, sw = tall ? W - 2 * m : W - sx - mb.left, sh = tall ? H - sy - m : H - 2 * mb.top;
    var side = box(h('div', 'rb-side'), sx, sy, sw, sh);
    side.style.gap = '0';
    var meta = door ? [h('em', '', floorLabel((data.byName[scope.value.toLowerCase()] || {}).floor)), weekday(s.t) + ' ' + dayMonth(s.t)] : [h('em', '', weekday(s.t)), dayMonth(s.t)];
    side.appendChild(h('div', 'rb-fclock', [h('b', 'rb-js-time rb-tab', '--:--'), h('span', '', meta)]));
    var cards = h('div', 'rb-cards');
    side.appendChild(cards);
    side.appendChild(h('div', 'rb-brand', [cfg.logo ? img(cfg.logo) : null, h('div', '', [h('b', '', door ? scope.value : cfg.title || L.today), door && cfg.title ? h('small', '', cfg.title) : null])]));
    layer.appendChild(side);

    var nowList = s.current.length ? s.current : s.soon ? [s.soon] : [];
    var rest = door ? s.all.slice(0, tall ? 4 : 5) : s.later.filter(function (x) { return nowList.indexOf(x) < 0; }).slice(tall ? 0 : 1, tall ? 3 : 5);
    if (door && rest.length < 2) rest = [];
    if (tall && rest.length) {
      var l2 = h('div', 'rb-list');
      l2.appendChild(h('div', 'rb-kick', door ? L.day : L.next));
      l2.firstChild.style.margin = u * 0.9 + 'px 0 ' + u * 0.4 + 'px';
      for (var i = 0; i < rest.length; i++) l2.appendChild(h('div', 'rb-li rb-tab' + (rest[i].end <= s.t ? ' is-past' : rest[i].start <= s.t ? ' is-now' : ''), [h('b', '', hhmm(rest[i].start)), h('span', 'rb-ell', title(rest[i])), h('small', 'rb-ell', door ? hostLine(rest[i]) : roomsOf(rest[i]))]));
      l2.style.flex = 'none';
      side.insertBefore(l2, side.lastChild);
    }
    var drawCards = function () {
      var l = h('div', 'rb-layer');
      var e = nowList[featureNow % Math.max(1, nowList.length)];
      if (e) {
        var photo = e.image && e.image !== large ? e.image : '', hasPic = photo || e.logo;
        var card = h('div', 'rb-now');
        if (hasPic) {
          var pic = h('div', 'rb-now-img' + (photo ? '' : ' is-plate'));
          pic.appendChild(img(photo || e.logo, photo ? 'rb-cover' : ''));
          card.appendChild(pic);
        }
        var live = e.start <= s.t;
        var badge = h('span', live ? 'rb-pill' : 'rb-pill is-ghost', live ? [h('i', 'rb-pulse'), L.happening] : [L.starts + ' ' + hhmm(e.start)]);
        if (hasPic) { badge.className += ' rb-badge'; badge.style.position = 'absolute'; card.appendChild(badge); }
        var body = h('div', 'rb-now-body', [
          hasPic ? null : badge,
          !door ? h('div', 'rb-kick', [roomsOf(e), floorOf(e) ? ' · ' + floorOf(e) : '']) : null,
          fitMax(h('div', 'rb-now-title rb-disp', title(e)), 3.15, u * 1),
          hostLine(e) ? h('div', 'rb-now-sub rb-ell', hostLine(e)) : null,
          live ? h('div', 'rb-bar', h('i', 'rb-js-bar')) : null,
          live ? h('div', 'rb-prog rb-tab', [h('span', 'rb-js-left', ''), h('span', '', [L.ends + ' ', h('b', '', endOf(e, s.day))])]) : h('div', 'rb-prog rb-tab', [h('span', 'rb-js-in', ''), h('span', '', range(e, s.day))])
        ]);
        if (!door && body.children[1] && body.children[1].className === 'rb-kick') body.children[1].style.marginTop = hasPic ? '0' : u * 0.6 + 'px';
        card.appendChild(body);
        l.appendChild(card);
        l.setAttribute('data-event', +e.start + e.room);
      } else {
        var free = h('div', 'rb-now');
        var big = s.next ? L.until + ' ' + hhmm(s.next.start) : L.restOfDay;
        // A door sign is free until its next booking; a lobby says what comes next, or that the day is over.
        var freeTitle = lost ? '' : door ? big.charAt(0).toUpperCase() + big.slice(1) : s.next ? L.next + ' · ' + hhmm(s.next.start) : s.all.length ? L.noneMore : L.none;
        free.appendChild(h('div', 'rb-now-body', [!lost && (door || s.next) ? h('span', 'rb-pill is-free', L.free) : null, fitMax(h('div', 'rb-now-title rb-disp', freeTitle), 3.1, u)]));
        if (!lost) l.appendChild(free);
      }
      var upNext = tall && rest.length ? null : s.cur ? s.later[0] : s.soon ? s.later[1] : s.later[0];
      if (upNext && !(e && upNext === e)) {
        l.appendChild(h('div', 'rb-card', [
          h('div', 'rb-card-head', [h('span', 'rb-kick', L.next + ' · ' + hhmm(upNext.start)), h('span', 'rb-card-in rb-tab', '')]),
          fitMax(h('div', 'rb-disp', title(upNext)), 2.2, u * 0.8),
          h('div', 'rb-host rb-ell', [hostLine(upNext), !door ? (hostLine(upNext) ? ' · ' : '') + roomsOf(upNext) : ''])
        ]));
        l.lastChild.setAttribute('data-next', String(+upNext.start));
      } else if (!upNext && !(tall && rest.length) && s.tomorrow.length) {
        var tm = s.tomorrow[0];
        l.appendChild(h('div', 'rb-card', [h('div', 'rb-card-head', h('span', 'rb-kick', L.tomorrow + ' · ' + hhmm(tm.start))), fitMax(h('div', 'rb-disp', title(tm)), 2.2, u * 0.8), h('div', 'rb-host rb-ell', [hostLine(tm), !door ? (hostLine(tm) ? ' · ' : '') + tm.room : ''])]));
      }
      return l;
    };
    var first = drawCards();
    cards.appendChild(first);
    fit(first);
    fitCards(first, cards);
    if (nowList.length > 1 && !cfg.still) {
      timers.push(setInterval(function () {
        featureNow++;
        var old = cards.firstChild, next = drawCards();
        next.className += ' out';
        cards.appendChild(next);
        fit(next);
        fitCards(next, cards);
        old.className += ' out';
        setTimeout(function () { next.className = 'rb-layer'; }, 30);
        setTimeout(function () { if (old.parentNode) old.parentNode.removeChild(old); }, 950);
        tick();
      }, 9000));
    }

    // Later today: a timeline under the picture (on a portrait screen, the list above).
    if (tall || !rest.length) return;
    var ty = mb.top + mb.height + u * 1.8;
    var tl = box(h('div', 'rb-tl'), mb.left, ty, mb.width, H - ty - mb.top);
    tl.appendChild(h('div', 'rb-tl-head', [h('div', 'rb-kick', door ? L.day : L.later), h('span', '', dateLong(s.t))]));
    var items = h('div', 'rb-tl-items');
    for (var j = 0; j < rest.length; j++) {
      items.appendChild(h('div', 'rb-tl-it' + (rest[j].end <= s.t ? ' is-past' : rest[j].start <= s.t ? ' is-now' : ''), [h('b', 'rb-tab', door ? range(rest[j], s.day) : hhmm(rest[j].start)), h('span', '', title(rest[j])), h('small', 'rb-ell', door ? hostLine(rest[j]) : roomsOf(rest[j]))]));
    }
    var line = h('div', 'rb-tl-body', [h('div', 'rb-tl-line'), items]);
    tl.appendChild(line);
    layer.appendChild(tl);
  }
  // When the cards are taller than the column: shrink the picture strip, then drop the second card.
  function fitCards(layer, hostEl) {
    var pic = layer.querySelector('.rb-now-img'), hh = u * 8.5, g = 0;
    var over = function () { var last = layer.lastChild; return last && last.getBoundingClientRect().bottom > hostEl.getBoundingClientRect().bottom + 1; };
    while (pic && over() && hh > u * 4 && g++ < 30) { hh -= u * 0.4; pic.style.height = hh + 'px'; }
    if (over() && layer.children.length > 1) layer.removeChild(layer.lastChild);
  }

  /* ---------- the loop ---------- */
  var current = null, lastKey = null, settle = [];
  function draw(s) {
    settle = [];
    var layer = h('div', 'rb-layer');
    layer.style.position = 'absolute';
    if (variant === 'feature') feature(s, layer);
    else if (door) (variant === 'logo' ? doorLogo : doorText)(s, layer);
    else (variant === 'logo' ? lobbyLogo : lobbyText)(s, layer);
    if (current) root.removeChild(current);
    root.appendChild(layer);
    current = layer;
    polish(layer);
  }
  // Once the board is on the page (and again when its fonts are in): long titles shrink, columns settle, lists trim.
  function polish(layer) {
    // Not on the page yet (a preview being built): nothing to measure.
    if (!layer.offsetHeight) return;
    fit(layer);
    for (var a = 0; a < settle.length; a++) settle[a]();
    trim(layer);
  }
  // A list in a side column shows the lines that fit whole, never one cut in half.
  function trim(scopeEl) {
    var sides = scopeEl.querySelectorAll('.rb-side');
    for (var i = 0; i < sides.length; i++) {
      var side = sides[i], lis = side.querySelectorAll('.rb-li');
      for (var j = lis.length - 1; j >= 0; j--) {
        var li = lis[j];
        if (li.offsetTop + li.offsetHeight <= side.clientHeight + 1) break;
        var list = li.parentNode;
        list.removeChild(li);
        if (!list.querySelector('.rb-li')) list.parentNode.removeChild(list);
      }
    }
  }
  function tick() {
    var s = state();
    if (s.key !== lastKey) {
      // A new state: redraw (page and card timers belong to the old drawing).
      for (var i = 1; i < timers.length; i++) clearInterval(timers[i]);
      timers.length = Math.min(timers.length, 1);
      featureNow = 0;
      lastKey = s.key;
      draw(s);
    }
    var t = s.t, q = function (sel) { return root.querySelectorAll(sel); }, i2;
    var times = q('.rb-js-time'), dates = q('.rb-js-date');
    for (i2 = 0; i2 < times.length; i2++) times[i2].textContent = hhmm(t);
    for (i2 = 0; i2 < dates.length; i2++) dates[i2].textContent = dateLong(t);
    var e = s.cur;
    if (variant === 'feature' && current) {
      var shown = current.querySelector('.rb-layer:not(.out)') || current.querySelector('.rb-layer');
      var id = shown && shown.getAttribute('data-event');
      for (var k = 0; k < s.current.length; k++) if (String(+s.current[k].start + s.current[k].room) === id) e = s.current[k];
    }
    if (e) {
      var bars = q('.rb-js-bar'), lefts = q('.rb-js-left');
      var pct = Math.max(0, Math.min(100, ((t - e.start) / (e.end - e.start)) * 100));
      for (i2 = 0; i2 < bars.length; i2++) bars[i2].style.width = pct.toFixed(2) + '%';
      for (i2 = 0; i2 < lefts.length; i2++) {
        // Nodes, not markup (plain ES5: players' web views can be old).
        var b = document.createElement('b');
        b.textContent = inMin((e.end - t) / 60000);
        while (lefts[i2].firstChild) lefts[i2].removeChild(lefts[i2].firstChild);
        lefts[i2].appendChild(b);
        lefts[i2].appendChild(document.createTextNode(' ' + L.left));
      }
    }
    var ins = q('.rb-js-in'), nx = s.soon || s.next;
    var target = door ? (s.cur ? s.later[0] : s.soon ? s.soon : s.next) : nx;
    for (i2 = 0; i2 < ins.length; i2++) ins[i2].textContent = target && target.start > t ? L.startsIn + ' ' + inMin((target.start - t) / 60000) : '';
  }
  // The clock ticks every second; the drawing changes only when what is on changes.
  if (!cfg.still) timers.unshift(setInterval(tick, 1000));
  else timers.unshift(0);
  tick();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (current) polish(current); });
  return {
    stop: function () {
      for (var i = 0; i < timers.length; i++) clearInterval(timers[i]);
      timers.length = 0;
    },
    refresh: tick
  };
}

export { roomsBoard, roomsMediaBox, roomsRead, roomsScope, roomsInScope, ROOMS_LABELS };
