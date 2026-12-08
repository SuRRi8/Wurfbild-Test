/* Handball Scoring App 1.5.1-test */
(function(){
'use strict';

/* ================= helpers ================= */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const PCT = ' %';
const APP_VERSION = '1.5.1-test';
// Inside claude.ai the viewer provides cloud storage; as a stand-alone web app everything stays on the device.
const IN_CLAUDE = !!(window.claude && typeof window.claude.use === 'function');
const LOCAL_STATE = IN_CLAUDE ? 'local' : 'device';

const ZONES = {
  LA:{s:'LA', name:'Linksaußen'}, RL:{s:'RL', name:'Rückraum links'}, RM:{s:'RM', name:'Rückraum Mitte'},
  RR:{s:'RR', name:'Rückraum rechts'}, RA:{s:'RA', name:'Rechtsaußen'},
  DL:{s:'DL', name:'Durchbruch links'}, DM:{s:'DM', name:'Durchbruch Mitte'}, DR:{s:'DR', name:'Durchbruch rechts'},
  KM:{s:'KM', name:'Kreis'},
  '7M':{s:'7m', name:'7-Meter'}
};
const AREAS = ['LA','RL','RM','RR','RA','DL','DM','DR'];        // Zonen mit Fläche auf dem Feld
const ZORDER = ['LA','RL','DL','RM','DM','DR','RR','RA','KM','7M'];
const OZN = ['drüber links','drüber Mitte','drüber rechts','links vorbei','rechts vorbei'];   // Zonen außerhalb des Tores (Sicht vom Feld)
const RES = {S:'Gehalten', G:'Tor', M:'Vorbei'};
const COLN = ['ganz links','links','halblinks','halbrechts','rechts','ganz rechts'];
const ROWN = ['oben','Mitte','unten'];
const NCELL = 18;
const cellName = i => ROWN[Math.floor(i / 6)] + ' ' + COLN[i % 6];

/* ================= court geometry (decimetres; origin = goal centre on goal line, y into the court) ================= */
const W = 100, H = 144, POST = 15, WING = 58, BACK = 20, NEAR = 80;
function dD(x, y){ const ax = Math.abs(x); return ax <= POST ? Math.abs(y) : Math.hypot(ax - POST, y); }
function dir(phi){ const r = phi * Math.PI / 180; return [Math.sin(r), Math.cos(r)]; }
function pointAt(phi, r){ const [dx, dy] = dir(phi); let lo = 0, hi = 400; for (let i = 0; i < 40; i++){ const m = (lo + hi) / 2; if (dD(dx*m, dy*m) < r) lo = m; else hi = m; } return [dx*lo, dy*lo]; }
function borderAt(phi){ const [dx, dy] = dir(phi); const t = Math.min(dx === 0 ? Infinity : W / Math.abs(dx), dy <= 0 ? Infinity : H / dy); return [dx*t, dy*t]; }
function dCurve(r, a, b){ const n = Math.max(2, Math.ceil(Math.abs(b - a) / 2)); const out = []; for (let i = 0; i <= n; i++) out.push(pointAt(a + (b - a) * i / n, r)); return out; }
function zoneOf(x, y){
  const phi = Math.atan2(x, Math.max(y, 0.01)) * 180 / Math.PI;
  if (Math.abs(phi) >= WING) return x < 0 ? 'LA' : 'RA';
  const side = phi < -BACK ? 0 : phi > BACK ? 2 : 1;
  if (dD(x, y) < NEAR) return ['DL','DM','DR'][side];   // 6–8 m: Durchbruch (Kreis wird per Knopf markiert)
  return ['RL','RM','RR'][side];                        // from 8 m: Rückraum
}
const f1 = n => (Math.round(n * 10) / 10).toString();
const polyD = pts => 'M' + pts.map(p => f1(p[0]) + ',' + f1(p[1])).join('L') + 'Z';
const lineD = pts => 'M' + pts.map(p => f1(p[0]) + ',' + f1(p[1])).join('L');
const ZPOLY = {
  LA: polyD([[0,0], borderAt(-WING), [-W,0]]),
  RA: polyD([[0,0], borderAt(WING), [W,0]]),
  DL: polyD([[0,0], ...dCurve(NEAR, -WING, -BACK)]),
  DM: polyD([[0,0], ...dCurve(NEAR, -BACK, BACK)]),
  DR: polyD([[0,0], ...dCurve(NEAR, BACK, WING)]),
  RL: polyD([pointAt(-WING,NEAR), borderAt(-WING), [-W,H], borderAt(-BACK), ...dCurve(NEAR, -BACK, -WING)]),
  RM: polyD([pointAt(-BACK,NEAR), borderAt(-BACK), borderAt(BACK), ...dCurve(NEAR, BACK, -BACK)]),
  RR: polyD([pointAt(WING,NEAR), borderAt(WING), [W,H], borderAt(BACK), ...dCurve(NEAR, BACK, WING)])
};
const ZBOUND = [
  lineD([pointAt(-WING,60), borderAt(-WING)]), lineD([pointAt(WING,60), borderAt(WING)]),
  lineD([pointAt(-BACK,60), borderAt(-BACK)]), lineD([pointAt(BACK,60), borderAt(BACK)]),
  lineD(dCurve(NEAR, -WING, WING))
].map(d => `<path class="c-zb" d="${d}"/>`).join('');
const pDL = pointAt(-40, 44), pDR = pointAt(40, 44);
const ZLABEL = {LA:[-89,10], RA:[89,10], RL:[-66,100], RM:[0,114], RR:[66,100], DM:[0,30], DL:[Math.round(pDL[0]), Math.round(pDL[1])], DR:[Math.round(pDR[0]), Math.round(pDR[1])]};

const COURT_BASE = `
<defs><pattern id="netp" width="2.4" height="2.4" patternUnits="userSpaceOnUse"><path class="c-netl" d="M0,0L2.4,2.4M2.4,0L0,2.4"/></pattern></defs>
<rect class="c-run" x="-106" y="-18" width="212" height="162" rx="3"/>
<rect class="c-floor" x="-100" y="0" width="200" height="144"/>
<path class="c-area" d="M-75,0A60,60 0 0 0 -15,60L15,60A60,60 0 0 0 75,0Z"/>`;
const COURT_LINES = `
<path class="c-line" d="M-100,0L100,0M-100,0L-100,144M100,0L100,144"/>
<path class="c-line" d="M-75,0A60,60 0 0 0 -15,60L15,60A60,60 0 0 0 75,0"/>
<path class="c-line c-dash" d="M-100,29.58A90,90 0 0 0 -15,90L15,90A90,90 0 0 0 100,29.58"/>
<path class="c-line" d="M-5,70L5,70"/>
<path class="c-line" d="M-1,40L1,40"/>
<rect class="c-net" x="-15" y="-10" width="30" height="10"/>
<path class="c-goalb" d="M-15,0L15,0"/><path class="c-goals" d="M-15,0L15,0"/>
<rect class="c-post" x="-16" y="-1" width="2" height="2"/><rect class="c-post" x="14" y="-1" width="2" height="2"/>`;

/* ================= stats helpers ================= */
// n = Würfe aufs Tor (gehalten + Tor); "vorbei" wird extra gezählt und geht nicht in die Quote ein
function agg(list){ let s = 0, g = 0, m = 0; for (const x of list){ if (x.r === 'S') s++; else if (x.r === 'G') g++; else m++; } const n = s + g; return {n, s, g, m, all: n + m, p: n ? Math.round(100 * s / n) : null}; }
const pctTxt = a => a.p == null ? '–' : a.p + PCT;
function groupBy(list, fn){ const m = new Map(); for (const x of list){ const k = fn(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); } return m; }
function zoneStats(list){ const o = {}; for (const z of ZORDER) o[z] = agg(list.filter(s => s.z === z)); return o; }
function heatClass(a){ if (!a.n) return ''; return a.p >= 40 ? 'h-good' : a.p >= 25 ? 'h-mid' : 'h-bad'; }
function topCell(list){ const c = [...groupBy(list.filter(s => s.gz != null && s.r !== 'M'), s => s.gz)].sort((a, b) => b[1].length - a[1].length)[0]; return c ? {name:cellName(c[0]), n:c[1].length} : null; }
const normOpp = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
// a shot is incomplete when the shooter or the goal / outside zone is missing
const noNr = s => s.n == null;
const noZone = s => s.r === 'M' ? s.oz == null : s.gz == null;
const byTime = (a, b) => (a.gd || '').localeCompare(b.gd || '') || a.t - b.t;

/* ================= state ================= */
const K = {settings:'hbsa-test:v1:settings', games:'hbsa-test:v1:games', current:'hbsa-test:v1:current', tomb:'hbsa-test:v1:tomb', backup:'hbsa-test:v1:lastBackup'};
const LS = (() => { try { const k = '__hbsa'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return localStorage; } catch (e) { return null; } })();
function lsGet(k, d){ try { const v = LS && LS.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function lsSet(k, v){ try { if (!LS) return false; LS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }

const DEFAULT_SETTINGS = {keepers:[{id:'k1', name:'', nr:1}, {id:'k2', name:'', nr:12}], alerts:{on:true, gk:6, pl:3}, updated:0};
const S = {
  settings: null, games: {}, currentId: null,
  view: 'capture', sel: {}, lastId: null, addOpen: false, edit: null, pzAvail: [], restoreMsg: '',
  f: {h:'all', k:'all'}, sv: 'all', pn: null, pz: null, scope: 'game',
  sheet: false, confirmDel: null, csv: null,
  sync: 'boot', remoteDone: false, formTouched: false,
  w3: {side: null, view: 'schraeg', rot: {}}, pref3d: true, undo: [], pic: null, picBusy: false
};
const SYNC_TEXT = {
  device:'Auf diesem Gerät gespeichert',
  boot:'Speicher wird verbunden …', saved:'Gespeichert (Cloud + dieses Gerät)', saving:'Speichert …',
  offline:'Offline – lokal gesichert, wird nachgeholt', local:'Nur auf diesem Gerät gespeichert',
  error:'Cloud-Speichern abgelehnt – lokal gesichert', none:'Nicht gespeichert – Speicher nicht verfügbar'
};

function normSettings(s){
  if (!s || !Array.isArray(s.keepers)) return null;
  const keepers = s.keepers.filter(k => k && k.id).map(k => ({id:String(k.id), name:String(k.name || '').slice(0, 24), nr: Number.isInteger(+k.nr) ? +k.nr : 0}));
  if (!keepers.length) return null;
  return {keepers, alerts: normAlerts(s.alerts), updated: +s.updated || 0};
}
function normGame(g){
  if (!g || typeof g !== 'object' || !g.id) return null;
  const v2 = g.v >= 2;   // Version 1 hatte ein 3x3-Torraster: diese Torzonen werden verworfen
  const shots = Array.isArray(g.shots) ? g.shots.filter(s => s && s.id && RES[s.r] && s.z).map(s => {
    const x = +s.x || 0, y = +s.y || 0;
    const z = s.z === '7M' || s.z === 'KM' ? s.z : zoneOf(x, y);
    const gz = v2 && Number.isInteger(s.gz) && s.gz >= 0 && s.gz < NCELL && s.r !== 'M' ? s.gz : null;
    return {id:String(s.id), t:+s.t || 0, h: s.h === 2 ? 2 : 1, k: s.k == null ? null : String(s.k), x, y, z,
      n: Number.isInteger(s.n) ? s.n : null, gz, oz: s.r === 'M' && Number.isInteger(s.oz) && s.oz >= 0 && s.oz < OZN.length ? s.oz : null, r: s.r, gs: !!s.gs, ev: !!s.ev, sh: !!s.sh,
      ...(typeof s.clip === 'string' && s.clip ? {clip: s.clip.slice(0, 200)} : {})};
  }) : [];
  return {
    v:3, id:String(g.id), opp:String(g.opp || 'Gegner').slice(0, 40), date:String(g.date || ''),
    roster: [...new Set([...(Array.isArray(g.roster) ? g.roster : []), ...Object.keys(normPlayers(g.players))].map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 99))].sort((a,b)=>a-b),
    players: normPlayers(g.players),
    xs: Array.isArray(g.xs) ? g.xs.filter(x => typeof x === 'string').slice(-500) : [],
    cx: Array.isArray(g.cx) ? [...new Set(g.cx.filter(x => typeof x === 'string' && x).map(x => x.slice(0, 200)))].slice(-300) : [],
    half: g.half === 2 ? 2 : 1, keeperId: g.keeperId == null ? null : String(g.keeperId),
    shots, created: +g.created || 0, updated: +g.updated || 0, example: !!g.example
  };
}
const cur = () => S.currentId ? S.games[S.currentId] || null : null;
const sortedGames = () => Object.values(S.games).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
function ensureCurrent(){
  if (!cur()){ const l = sortedGames(); S.currentId = l.length ? l[0].id : null; }
  const g = cur();
  if (g && !S.settings.keepers.some(k => k.id === g.keeperId)) g.keeperId = S.settings.keepers[0] ? S.settings.keepers[0].id : null;
}
function keeper(id){ return S.settings.keepers.find(k => k.id === id) || null; }
function kShort(k){ return k.name ? `#${k.nr} ${k.name}` : `TW #${k.nr}`; }
function kLabel(id){ if (id == null) return 'ohne Zuordnung'; const k = keeper(id); return k ? kShort(k) : 'gelöschte TW'; }
function todayISO(){ const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function deDate(iso, short){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return ''; return short ? `${m[3]}.${m[2]}.` : `${m[3]}.${m[2]}.${m[1]}`; }
function parseNums(str){ return [...new Set(String(str || '').split(/[^0-9]+/).filter(Boolean).map(Number).filter(n => n >= 0 && n <= 99))].sort((a, b) => a - b); }

/* ================= persistence: local first, cloud (artifact db) when available ================= */
let db = null, DL = null, merged = false;
const pending = new Map(); let flushTimer = null, flushing = false, failCount = 0;
let tomb = new Set(lsGet(K.tomb, []));

function persistLocal(){ const ok = lsSet(K.games, S.games); lsSet(K.current, S.currentId); return ok; }
function saveGame(g){ g.updated = Date.now(); persistLocal(); queueRemote('games/' + g.id, () => S.games[g.id] ? clone(S.games[g.id]) : null); }
function saveSettings(){ S.settings.updated = Date.now(); lsSet(K.settings, S.settings); queueRemote('config/team', () => clone(S.settings)); }
function setSync(st){ S.sync = st; const d = document.getElementById('sdot'); if (d){ d.className = 'sdot ' + st; d.title = SYNC_TEXT[st]; } const t = document.getElementById('synctext'); if (t) t.textContent = SYNC_TEXT[st]; const d2 = document.getElementById('sdot2'); if (d2) d2.className = 'sdot ' + st; }
function queueRemote(path, getBody){
  pending.set(path, getBody);
  if (!db){ if (ghOn()){ ghState(navigator.onLine ? 'gh-wait' : 'gh-off'); ghSoon(); } else if (S.remoteDone) setSync(LS ? LOCAL_STATE : 'none'); return; }
  setSync('saving'); scheduleFlush(700);
}
function scheduleFlush(ms){ clearTimeout(flushTimer); flushTimer = setTimeout(flush, ms); }
async function flush(){
  if (!db || !merged || flushing) return;
  flushing = true; let failed = false, fatal = null;
  try {
    for (const [path, getBody] of Array.from(pending)){
      pending.delete(path);
      const body = getBody();
      try {
        if (body === null){ await db.doc(path).delete(); const id = path.split('/')[1]; if (tomb.delete(id)) lsSet(K.tomb, [...tomb]); }
        else await db.doc(path).set(body);
      } catch (e){
        const c = e && e.code;
        if (c === 'invalid_argument' || c === 'transform_error' || c === 'quota_exceeded') fatal = 'error';
        else if (c === 'revoked' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed'){ db = null; fatal = LS ? LOCAL_STATE : 'none'; }
        else { if (!pending.has(path)) pending.set(path, getBody); failed = true; }
      }
      if (!db) break;
    }
  } finally { flushing = false; }
  if (fatal){ setSync(fatal); return; }
  if (failed){ failCount++; setSync('offline'); scheduleFlush(Math.min(30000, 4000 * failCount)); return; }
  failCount = 0;
  if (pending.size) scheduleFlush(250); else setSync('saved');
}
async function mergeRemote(){
  const snap = await db.collection('games').get();
  const remote = {};
  for (const d of snap.docs){ if (d.exists){ const g = normGame(clone(d.data())); if (g) remote[d.id] = g; } }
  for (const id of tomb){ if (remote[id]) delete remote[id]; pending.set('games/' + id, () => null); }
  for (const id in remote){ const l = S.games[id]; if (!l || remote[id].updated > l.updated) S.games[id] = remote[id]; }
  for (const id in S.games){ if (!remote[id] || S.games[id].updated > remote[id].updated) pending.set('games/' + id, () => S.games[id] ? clone(S.games[id]) : null); }
  const c = await db.doc('config/team').get();
  const rc = c.exists ? normSettings(clone(c.data())) : null;
  if (rc && rc.updated > S.settings.updated) S.settings = rc;
  else if (S.settings.updated && (!rc || S.settings.updated > rc.updated)) pending.set('config/team', () => clone(S.settings));
  persistLocal(); lsSet(K.settings, S.settings);
  merged = true;
}
async function initRemote(){
  let ns = null;
  try { ns = (window.claude && typeof window.claude.use === 'function') ? await window.claude.use('db') : null; } catch (e){ ns = null; }
  if (!ns){ S.remoteDone = true; setSync(ghOn() ? (navigator.onLine ? 'gh-wait' : 'gh-off') : LS ? LOCAL_STATE : 'none'); afterLoad(); ghSoon(600); return; }
  db = ns;
  let attempt = 0;
  const tryMerge = async () => {
    try {
      await mergeRemote();
      if (pending.size){ setSync('saving'); scheduleFlush(200); } else setSync('saved');
      S.remoteDone = true; afterLoad();
    } catch (e){
      const c = e && e.code;
      if (c === 'revoked' || c === 'not_granted' || c === 'capability_disabled' || c === 'capability_removed'){ db = null; S.remoteDone = true; setSync(LS ? LOCAL_STATE : 'none'); afterLoad(); return; }
      setSync('offline'); if (!S.remoteDone){ S.remoteDone = true; afterLoad(); }
      attempt++; setTimeout(tryMerge, Math.min(60000, 6000 * attempt));
    }
  };
  tryMerge();
}
function afterLoad(){
  if (!cur() && S.formTouched){
    // the coach already started filling in a new game: don't swap the screen under their fingers
    renderBar(); const p = main.querySelector('.empty .fine'); if (p) p.textContent = ''; return;
  }
  ensureCurrent();
  render();
}

/* ================= rendering ================= */
const bar = $('#bar'), main = $('#main'), sheet = $('#sheet'), toastEl = $('#toast');

function render(){ renderBar(); renderMain(); if (S.sheet) renderSheet(); renderAlerts(); }

function renderBar(){
  const g = cur();
  if (!g){
    bar.innerHTML = `<button class="game-btn" data-act="sheet"><span class="sdot ${S.sync}" id="sdot" title="${esc(SYNC_TEXT[S.sync])}"></span><b>Spiele &amp; Team</b><span class="chev" aria-hidden="true">▾</span></button>`;
    return;
  }
  const A = agg(g.shots);
  const ks = S.settings.keepers;
  bar.innerHTML = `
    <button class="game-btn" data-act="sheet" aria-label="Spiele und Team öffnen">
      <span class="sdot ${S.sync}" id="sdot" title="${esc(SYNC_TEXT[S.sync])}"></span>
      <span class="vs">vs.</span><b>${esc(g.opp)}</b>${g.example ? '<span class="pill">Beispiel</span>' : ''}<span class="chev" aria-hidden="true">▾</span>
    </button>
    <div class="seg" role="group" aria-label="Halbzeit">${[1,2].map(h => `<button class="${g.half === h ? 'on' : ''}" data-act="half" data-h="${h}" aria-pressed="${g.half === h}">${h}. HZ</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Torhüterin im Tor">${ks.map(k => { const a = agg(g.shots.filter(s => s.k === k.id)); const on = g.keeperId === k.id; const st = S.settings.alerts.on ? streakK(g, k.id) : 0, hot = st >= S.settings.alerts.gk; return `<button class="${on ? 'on' : ''}${hot ? ' hot' : ''}" data-act="keeper" data-k="${esc(k.id)}" aria-pressed="${on}"${hot ? ` title="${st} Tore in Folge ohne Parade"` : ''}><span class="kn">${esc(kShort(k))}</span><small>${a.s}/${a.n}</small>${hot ? `<b class="bdg">${st}</b>` : ''}</button>`; }).join('')}</div>
    <div class="score" aria-label="Paraden ${A.s} von ${A.n} Würfen aufs Tor"><span class="lbl">Paraden</span><b>${A.s}</b><span class="of">/ ${A.n}</span><span class="pct">${pctTxt(A)}</span></div>
    <div class="seg" role="tablist" aria-label="Ansicht">
      <button class="${S.view === 'capture' ? 'on' : ''}" data-act="view" data-v="capture" role="tab" aria-selected="${S.view === 'capture'}">Erfassen</button>
      <button class="${S.view === 'stats' ? 'on' : ''}" data-act="view" data-v="stats" role="tab" aria-selected="${S.view === 'stats'}">Auswertung</button>
      <button class="${S.view === 'review' ? 'on' : ''}" data-act="view" data-v="review" role="tab" aria-selected="${S.view === 'review'}">Nachbereitung</button>
    </div>`;
}

let viewKey = '';
function renderMain(){
  const g = cur();
  const key = S.view + '|' + S.sv + '|' + S.currentId + '|' + S.pn;
  const keep = key === viewKey ? [...main.querySelectorAll('[data-scroll]')].map(n => [n.dataset.scroll, n.scrollTop]) : [];
  viewKey = key;
  if (!g) renderEmpty();
  else if (S.view === 'stats'){ renderStats(g); revealPick(); } else if (S.view === 'review') renderReview(g); else renderCapture(g);
  drawFigs(main);
  for (const [k, t] of keep){ const n = main.querySelector(`[data-scroll="${k}"]`); if (n) n.scrollTop = t; }
}

function renderEmpty(){
  main.innerHTML = `<div class="empty"><div class="empty-in">
    <h1>Würfe aufs Tor erfassen</h1>
    <p>Lege ein Spiel an. Danach tippst du bei jedem Wurf die Position aufs Feld, wählst optional die Werferin und speicherst mit <b>Gehalten</b> oder <b>Tor</b>. Fehlwürfe tippst du direkt in die Zonen neben und über dem Tor.</p>
    ${newGameCard('e')}
    <p class="fine">${S.remoteDone ? '' : 'Gespeicherte Spiele werden geladen …'}</p>
    <p class="fine">Spiele aus einer Sicherung übernehmen? <button class="linkbtn" data-act="restore">Sicherung laden</button></p>
  </div></div>`;
}

/* o: {id, shots, mode:'cap'|'heat'|'player', zs, half, sel, lastId, focusN, pz} */
/* ================= 3D goal for wing shots =================
   Metres. X = across (left / right as seen from the court), Y = up, Z = from the goal line into the court.
   Plain SVG with a small perspective camera: follows the app's colours and stays tappable. */
const WINGZ = ['LA', 'RA'];
const isWing = z => z === 'LA' || z === 'RA';
const REL_H = 1.9;                                   // ball release height
const DEG = Math.PI / 180;
// zones outside the goal (as OZN): x0, x1, y0, y1
const OZ3 = [[-1.95,-0.65,2.12,2.6],[-0.65,0.65,2.12,2.6],[0.65,1.95,2.12,2.6],[-1.95,-1.62,0,2.08],[1.62,1.95,0,2.08]];
const V3 = {
  sub:(a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]],
  dot:(a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2],
  cross:(a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]],
  norm:a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
};
function camLook(eye, target, fov){
  const fw = V3.norm(V3.sub(target, eye)), rt = V3.norm(V3.cross(fw, [0, 1, 0])), up = V3.cross(rt, fw), f = 1 / Math.tan(fov * DEG / 2);
  return {eye, f, p(q){ const d = V3.sub(q, eye), z = V3.dot(d, fw); return [f * V3.dot(d, rt) / z, -f * V3.dot(d, up) / z, z]; }};
}
function camOrbit(th, ph, R, fov, c){   // around c (default: middle of the goal)
  c = c || [0, 1, 0];
  return camLook([c[0] + R * Math.sin(th * DEG) * Math.cos(ph * DEG), c[1] + R * Math.sin(ph * DEG), c[2] + R * Math.cos(th * DEG) * Math.cos(ph * DEG)], c, fov);
}
const azim = (x, z) => Math.atan2(x, z) / DEG;      // 0 = straight in front of the goal
// capture: the goal turns with the throwing angle, 1:1 near the middle and softly limited towards the wings,
// so even from Außen the 18 zones stay wide enough to tap (a smaller box turns less)
const capTurn = (th, w, h) => { const M = Math.min(w < 300 ? 36 : 44, Math.max(30, 30 + (h - 180) * 0.12)); return M * Math.tanh(th / M); };
// visible goal angle from a throwing point on the floor (degrees): between the lines to both posts
function shotAngle(x, z){ const ax = -1.5 - x, bx = 1.5 - x; return Math.acos(Math.max(-1, Math.min(1, (ax * bx + z * z) / (Math.hypot(ax, z) * Math.hypot(bx, z))))) / DEG; }
// near ("kurze") corner = the half of the goal on the shooter's side
const nearCol = (c, side) => side === 'LA' ? c <= 2 : c >= 3;
function jit(id){ let h = 2166136261; for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); h >>>= 0; return [(h % 1000) / 500 - 1, ((h >>> 12) % 1000) / 500 - 1]; }
function target3(s){
  const j = jit(s.id);
  if (s.r !== 'M' && s.gz != null){ const c = s.gz % 6, r = Math.floor(s.gz / 6); return [-1.25 + c * 0.5 + j[0] * 0.12, 2 - (r + 0.5) * 2 / 3 + j[1] * 0.16, 0]; }
  if (s.r === 'M' && s.oz != null){ const z = OZ3[s.oz]; return [(z[0] + z[1]) / 2 + j[0] * (s.oz < 3 ? 0.35 : 0.04), (z[2] + z[3]) / 2 + j[1] * (s.oz < 3 ? 0.1 : 0.55), 0]; }
  return null;
}
function arc3(a, b, n, lift){   // ball path: straight line in plan, slight lift in the middle
  const pts = [], L = lift == null ? 0.35 : lift;
  for (let i = 0; i <= n; i++){ const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + L * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
  return pts;
}
function dLine(r){            // 6 m / 9 m line: quarter circles around the posts + straight part
  const pts = [];
  for (let a = 0; a <= 90; a += 5){ const x = -1.5 - r * Math.cos(a * DEG); if (x >= -10) pts.push([x, 0, r * Math.sin(a * DEG)]); }
  for (let a = 90; a >= 0; a -= 5){ const x = 1.5 + r * Math.cos(a * DEG); if (x <= 10) pts.push([x, 0, r * Math.sin(a * DEG)]); }
  return pts;
}

// o: {w, h, view:'werf'|'schraeg'|'tw'|'cap', side, shots, rel:[x,z] (capture), selGz, hist, th, ph}
function scene3d(o){
  const W = o.w, H = o.h, cap = o.view === 'cap', free = cap && !o.rel;   // free: capture without a throwing position yet
  const rels = o.shots.map(s => [s.x / 10, s.y / 10]);
  const rp = o.rel || (free ? [0, 9] : rels.length ? [rels.reduce((a, r) => a + r[0], 0) / rels.length, rels.reduce((a, r) => a + r[1], 0) / rels.length] : [o.side === 'RA' ? 8.4 : -8.4, 2.6]);
  const thS = azim(rp[0], rp[1]), dist = Math.hypot(rp[0], rp[1]);
  // near ("kurze") side: wing cards say it, in capture it follows the throwing point (none from the middle)
  const side = cap ? (free || Math.abs(thS) < 12 ? null : rp[0] < 0 ? 'LA' : 'RA') : (o.side === undefined ? 'LA' : o.side);
  // camera presets; all of them orbit around the goal, so a sideways drag turns any of them
  let orbit, fitRel = false, ctr = null;
  if (cap) orbit = [free ? 0 : capTurn(thS, W, H), 11, 7, 36];
  else if (o.view === 'werf'){ const R = dist + 3; orbit = [thS, Math.asin(Math.min(0.9, 3 / R)) / DEG, R, 30]; }   // behind and above the shooter: her paths rise from the bottom into the goal
  else if (o.view === 'oben'){
    // Rückraum: high above the middle between goal and throwing points, so both show at a similar size
    if (Math.abs(thS) < 50 && dist > 7){ orbit = [thS * 0.3, 48, 12 + dist, 28]; ctr = [rp[0] * 0.4, 0.6, rp[1] * 0.4]; }
    else orbit = [thS * 0.3, 58, 12, 38];
    fitRel = true;
  }
  else { const t = thS * 0.6; orbit = [Math.sign(t || 1) * Math.max(24, Math.abs(t)), 18, Math.max(7.5, dist * 0.85), 36]; }   // from the middle still turned, so the flight paths show depth
  if (o.th != null){ orbit[0] = o.th; orbit[1] = o.ph; }
  const cam = camOrbit(orbit[0], orbit[1], orbit[2], orbit[3], ctr);
  o.orbit = orbit;

  // fit what matters into the box
  const fit = [[-1.95, 0, 0], [1.95, 0, 0], [-1.95, 2.6, 0], [1.95, 2.6, 0]];
  if (o.view !== 'cap') fit.push([-1.5, 0, -1], [1.5, 0, -1], [-1.5, 2, -0.8], [1.5, 2, -0.8]);   // capture: the goal mouth fills the box
  if (fitRel) for (const r of rels.concat([rp])) fit.push([r[0], 0, r[1]]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const q of fit){ const p = cam.p(q); if (p[2] < 0.3) continue; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const pad = o.view === 'cap' ? 10 : o.view === 'schraeg' ? Math.max(26, W * 0.09) : 24;
  const padT = o.chip ? Math.max(pad, 50) : pad;   // analysis cards: the angle chip sits on top, keep the goal below it
  const sc = Math.min((W - 2 * pad) / Math.max(1e-6, x1 - x0), (H - padT - pad) / Math.max(1e-6, y1 - y0));
  const ox = W / 2 - sc * (x0 + x1) / 2, oy = (padT + H - pad) / 2 - sc * (y0 + y1) / 2 + (o.view === 'cap' ? 4 : 0);
  const P = q => { const p = cam.p(q); return p[2] < 0.25 ? null : [ox + sc * p[0], oy + sc * p[1], p[2]]; };
  const pxw = (q, m) => { const p = cam.p(q); return p[2] < 0.25 ? 0 : sc * cam.f * m / p[2]; };   // metres → pixels at that depth
  const fx = n => n.toFixed(1);
  const pts = ps => ps.map(p => fx(p[0]) + ',' + fx(p[1])).join(' ');
  const out = [];
  const polyline = (ps3, cls) => {   // clipped at the camera
    let d = '', open = false;
    for (const q of ps3){ const p = P(q); if (!p){ open = false; continue; } d += (open ? 'L' : 'M') + fx(p[0]) + ',' + fx(p[1]); open = true; }
    return d ? `<path class="${cls}" d="${d}"/>` : '';
  };
  const poly = (ps3, attrs) => { const ps = ps3.map(P); if (ps.some(p => !p)) return null; return {d: ps.reduce((a, p) => a + p[2], 0) / ps.length, s: `<polygon points="${pts(ps)}" ${attrs}/>`, c: ps.reduce((a, p) => [a[0] + p[0] / ps.length, a[1] + p[1] / ps.length], [0, 0]), area: Math.abs(ps.reduce((a, p, i) => { const q = ps[(i + 1) % ps.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2}; };

  // floor: goal area, lines
  out.push(`<rect class="g3-floor" width="${W}" height="${H}"/>`);
  const D6 = dLine(6), dArea = poly([[-7.5, 0, 0], ...D6, [7.5, 0, 0]], 'class="g3-area"');
  if (dArea) out.push(dArea.s);
  out.push(polyline(D6, 'g3-line'), polyline(dLine(9), 'g3-line g3-dash'), polyline([[-10, 0, 0], [10, 0, 0]], 'g3-line'),
    polyline([[-10, 0, 0], [-10, 0, 16]], 'g3-line'), polyline([[10, 0, 0], [10, 0, 16]], 'g3-line'), polyline([[-0.5, 0, 7], [0.5, 0, 7]], 'g3-line'));

  // angle wedge from the (average) throwing point to both posts
  if (o.view === 'oben' || o.view === 'schraeg'){
    const wd = poly([[rp[0], 0.01, rp[1]], [-1.5, 0.01, 0], [1.5, 0.01, 0]], 'class="g3-wedge np"');
    if (wd) out.push(wd.s);
    for (const s of o.shots){ const p = P([s.x / 10, 0, s.y / 10]); if (p) out.push(`<circle class="g3-foot ${s.r} np" cx="${fx(p[0])}" cy="${fx(p[1])}" r="${fx(Math.max(2.5, Math.min(6, pxw([s.x / 10, 0, s.y / 10], 0.16))))}"/>`); }
  }

  // faces: net + zones, painted back to front
  const faces = [];
  const netA = 'class="g3-net np"';
  [[[-1.5, 0, -1], [1.5, 0, -1], [1.5, 2, -0.8], [-1.5, 2, -0.8]], [[-1.5, 0, 0], [-1.5, 0, -1], [-1.5, 2, -0.8], [-1.5, 2, 0]],
   [[1.5, 0, 0], [1.5, 0, -1], [1.5, 2, -0.8], [1.5, 2, 0]], [[-1.5, 2, 0], [1.5, 2, 0], [1.5, 2, -0.8], [-1.5, 2, -0.8]]].forEach(q => { const f = poly(q, netA); if (f) faces.push(f); });
  const cells = Array.from({length: NCELL}, (_, i) => agg(o.shots.filter(s => s.gz === i)));
  const maxG = Math.max(1, ...cells.map(c => c.g));
  for (let i = 0; i < NCELL; i++){
    const c = i % 6, r = Math.floor(i / 6), xa = -1.5 + c * 0.5, ya = 2 - r * 2 / 3;
    const q = [[xa, ya, 0], [xa + 0.5, ya, 0], [xa + 0.5, ya - 2 / 3, 0], [xa, ya - 2 / 3, 0]];
    let attrs;
    if (o.view === 'cap') attrs = `class="g3-z tap${o.selGz === i ? ' on' : ''}" data-act="cell" data-c="${i}" role="button" aria-label="${cellName(i)}"`;
    else { const a = cells[i]; attrs = `class="g3-z${a.g ? ' heat' : ''}"${a.g ? ` style="fill-opacity:${(0.18 + 0.55 * a.g / maxG).toFixed(2)}"` : ''}`; }
    const f = poly(q, attrs); if (f){ f.cell = i; faces.push(f); }
  }
  OZ3.forEach((z, i) => {
    const attrs = o.view === 'cap' ? `class="g3-oz tap" data-act="miss" data-o="${i}" role="button" aria-label="Vorbei: ${OZN[i]} – speichert sofort"` : 'class="g3-oz np"';
    const f = poly([[z[0], z[3], 0.001], [z[1], z[3], 0.001], [z[1], z[2], 0.001], [z[0], z[2], 0.001]], attrs); if (f){ f.oz = i; faces.push(f); }
  });
  faces.sort((a, b) => b.d - a.d);
  const tapF = f => f.cell != null || f.oz != null;
  // capture: the camera is always in front of the goal line, so the net lies behind the zones. The zones get their own
  // layer in a fixed order: turning the goal only moves them, and a tap during the turn still lands.
  for (const f of faces) if (!cap || !tapF(f)) out.push(f.s);
  // net mesh lines on the back
  for (let x = -1.25; x < 1.5; x += 0.25) out.push(polyline([[x, 0, -1], [x, 2, -0.8]], 'g3-netl np'));
  for (let y = 0.25; y < 2; y += 0.25) out.push(polyline([[-1.5, y, -1 + y * 0.1], [1.5, y, -1 + y * 0.1]], 'g3-netl np'));
  const iFront = out.length, tapKey = f => f.cell != null ? f.cell : 20 + f.oz;
  const taps = cap ? faces.filter(tapF).sort((a, b) => tapKey(a) - tapKey(b)).map(f => f.s).join('') : '';
  if (cap) for (const f of faces){   // say what the outside zones are
    if (f.oz == null || f.area < 260) continue;
    out.push(f.oz < 3 ? `<text class="g3-ozl np" x="${fx(f.c[0])}" y="${fx(f.c[1] + 4)}">drüber</text>`
      : `<text class="g3-ozl np" transform="translate(${fx(f.c[0] + 4)},${fx(f.c[1])}) rotate(-90)">vorbei</text>`);
  }

  // counts in the zones (analysis), only where the zone is big enough to read
  if (o.view !== 'cap') for (const f of faces){
    if (f.cell == null) continue;
    const a = cells[f.cell]; if (!a.n || f.area < 340) continue;
    const fs = Math.max(11, Math.min(22, Math.sqrt(f.area) * 0.42));
    out.push(`<text class="g3-num np" x="${fx(f.c[0])}" y="${fx(f.c[1] + fs * 0.35)}" style="font-size:${fx(fs)}px">${a.g || ''}${a.s ? `<tspan class="g3-sv" dx="2" style="font-size:${fx(fs * 0.62)}px">✓${a.s}</tspan>` : ''}</text>`);
  }
  for (const f of faces) if (f.oz != null && o.view !== 'cap'){
    const m = o.shots.filter(s => s.r === 'M' && s.oz === f.oz).length;
    if (m && f.area > 120) out.push(`<text class="g3-num m np" x="${fx(f.c[0])}" y="${fx(f.c[1] + 5)}" style="font-size:14px">${m}</text>`);
  }

  // goal frame: striped posts and crossbar, thickness in perspective
  const frame = (a, b, n) => {
    for (let i = 0; i < n; i++){
      const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, a[2]], q = [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n, a[2]];
      const A = P(p), B = P(q); if (!A || !B) continue;
      const wpx = Math.max(1.5, (pxw(p, 0.08) + pxw(q, 0.08)) / 2);
      out.push(`<line class="g3-post ${i % 2 ? 'b' : 'a'} np" x1="${fx(A[0])}" y1="${fx(A[1])}" x2="${fx(B[0])}" y2="${fx(B[1])}" style="stroke-width:${fx(wpx)}px"/>`);
    }
  };
  out.push(polyline([[-1.5, 0, 0], [-1.5, 0, -1], [1.5, 0, -1], [1.5, 0, 0]], 'g3-netl strong np'));
  frame([-1.54, 0, 0], [-1.54, 2.04, 0], 10); frame([1.54, 0, 0], [1.54, 2.04, 0], 10); frame([-1.58, 2.04, 0], [1.58, 2.04, 0], 15);

  // ball paths ("Wurftrail"): faint at the hand, full colour where the ball ended
  const trail = (ps3, cls) => {
    const ps = ps3.map(P), n = ps.length - 1; let h = '';
    for (let i = 0; i < n; i += 2){
      const a = ps[i], m = ps[i + 1], b = ps[Math.min(n, i + 2)]; if (!a || !m || !b) continue;
      h += `<path class="${cls}" d="M${fx(a[0])},${fx(a[1])}L${fx(m[0])},${fx(m[1])}L${fx(b[0])},${fx(b[1])}" style="stroke-opacity:${(0.25 + 0.7 * Math.min(n, i + 2) / n).toFixed(2)}"/>`;
    }
    return h;
  };
  const mark = (s, cls) => {
    const t = target3(s); if (!t) return;
    // seen from behind the shooter a flatter path reads better
    const path = arc3([s.x / 10, REL_H, s.y / 10], t, 24, o.view === 'werf' ? 0.1 : null);
    if (cap){ if (!free) out.push(polyline(path, `g3-tr ${s.r}${cls || ''} np`)); }
    else out.push(trail(path, `g3-tr ${s.r} np`));
    const p = P(t); if (!p) return;
    const r = Math.max(3.2, Math.min(7, pxw(t, 0.11)));
    if (cls === ' sel') out.push(`<circle class="g3-sel np" cx="${fx(p[0])}" cy="${fx(p[1])}" r="${fx(r + 1)}"/>`);
    else if (s.r === 'S') out.push(`<circle class="g3-s np" cx="${fx(p[0])}" cy="${fx(p[1])}" r="${fx(r)}"/>`);
    else if (s.r === 'M') out.push(`<circle class="g3-m np" cx="${fx(p[0])}" cy="${fx(p[1])}" r="${fx(r)}"/>`);
    else { const k = r * 0.9, d = `M${fx(p[0] - k)},${fx(p[1] - k)}L${fx(p[0] + k)},${fx(p[1] + k)}M${fx(p[0] + k)},${fx(p[1] - k)}L${fx(p[0] - k)},${fx(p[1] + k)}`; out.push(`<path class="g3-gu np" d="${d}"/><path class="g3-go np" d="${d}"/>`); }
  };
  if (o.view === 'cap'){
    for (const s of (o.hist || [])){ const t = target3(s); const p = t && P(t); if (p) out.push(`<circle class="g3-h ${s.r} np" cx="${fx(p[0])}" cy="${fx(p[1])}" r="4"/>`); }
    if (o.selGz != null) mark({id: 'sel', x: rp[0] * 10, y: rp[1] * 10, gz: o.selGz, r: 'S'}, ' sel');
    else if (!free) out.push(polyline(arc3([rp[0], REL_H, rp[1]], [0, 1, 0], 24), 'g3-tr aim np'));
  } else for (const s of o.shots) mark(s);

  // which corner is which
  const nearX = side === 'LA' ? -1.5 : 1.5;
  const lab = (q, t, anchor) => {
    const p = P(q); if (!p) return;
    const tw = t.length * 6.8; let x = p[0];
    if (anchor === 'start') x = Math.max(6, Math.min(W - 6 - tw, x)); else x = Math.min(W - 6, Math.max(6 + tw, x));
    out.push(`<text class="g3-lab np" x="${fx(x)}" y="${fx(Math.max(16, Math.min(H - 8, p[1] + 4)))}" text-anchor="${anchor}">${t}</text>`);
  };
  const pn = P([nearX, 0, 0]), pf = P([-nearX, 0, 0]);
  if (side && pn && pf){
    const nearLeft = pn[0] < pf[0];
    lab([nearX, -0.02, 0.35], 'kurze Ecke', nearLeft ? 'end' : 'start');
    lab([-nearX, -0.02, 0.35], 'lange Ecke', nearLeft ? 'start' : 'end');
  }
  const VN = {werf: 'aus Sicht der Werferin', schraeg: 'schräg von der Seite', oben: 'von oben', cap: 'gedreht wie von der Wurfposition'};
  const body = cap ? `<g class="g3-back">${out.slice(0, iFront).join('')}</g><g class="g3-taps">${taps}</g><g class="g3-front">${out.slice(iFront).join('')}</g>` : out.join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Tor in 3D ${VN[o.view] || ''}">${body}</svg>`;
}

/* figures are drawn after layout, at their real pixel size */
const FIGS = new Map();
let figRO = null;
function figHTML(id, opts, cls){
  FIGS.set(id, opts);
  const fig = `<div class="fig3d ${cls || ''}" id="${id}"${cls === 'ana' ? ' data-drag="1"' : ''}></div>`;
  return cls === 'cap' ? `<div class="fig3d-box">${fig}</div>` : fig;
}
let capTh = 0;                                                  // last drawn turn of the capture goal
const calm = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function drawFig(el, force){
  const o = FIGS.get(el.id); if (!o) return;
  const w = Math.round(el.clientWidth), h = Math.round(el.clientHeight); if (!w || !h) return;
  if (el.dataset.sz === w + 'x' + h && !force) return;          // the observer's first call: nothing changed, keep the drawn zones
  el.dataset.sz = w + 'x' + h;
  if (o.view === 'cap') return turnCap(el, o, w, h);
  try { el.innerHTML = scene3d(Object.assign(o, {w, h})); } catch (e){ el.textContent = ''; }
}
function turnCap(el, o, w, h){
  const to = o.rel ? capTurn(azim(o.rel[0], o.rel[1]), w, h) : 0, from = capTh, tok = el.turn = {};
  capTh = to;
  const draw = th => { o.th = th; o.ph = 11; el.dataset.turn = th.toFixed(2); try { capFrame(el, scene3d(Object.assign(o, {w, h}))); } catch (e){ el.textContent = ''; } };
  if (Math.abs(to - from) < 1 || calm() || !window.requestAnimationFrame){ draw(to); return; }
  const t0 = performance.now(), D = 120 + 3 * Math.min(60, Math.abs(to - from));   // 0.15–0.3 s
  draw(from);
  const step = now => {
    if (el.turn !== tok || !el.isConnected) return;
    const k = Math.min(1, (now - t0) / D), e = 1 - Math.pow(1 - k, 3);
    draw(k < 1 ? from + (to - from) * e : to);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// next picture of the turning goal: back and front layers are swapped, the tappable zones stay and only move
function capFrame(el, html){
  const svg = el.firstElementChild, t = document.createElement('div');
  t.innerHTML = html;
  const n = t.firstElementChild, live = svg && svg.querySelector('.g3-taps');
  const lp = live ? live.children : [], np = n.querySelector('.g3-taps').children;
  if (!live || lp.length !== np.length || [...np].some((q, i) => lp[i].getAttribute('aria-label') !== q.getAttribute('aria-label'))){ el.textContent = ''; el.appendChild(n); return; }
  for (const a of ['viewBox', 'width', 'height']) svg.setAttribute(a, n.getAttribute(a));
  svg.replaceChild(n.querySelector('.g3-back'), svg.querySelector('.g3-back'));
  svg.replaceChild(n.querySelector('.g3-front'), svg.querySelector('.g3-front'));
  [...np].forEach((q, i) => { lp[i].setAttribute('points', q.getAttribute('points')); lp[i].setAttribute('class', q.getAttribute('class')); });
}
function drawFigs(root){
  if (figRO) figRO.disconnect();
  if (!figRO && 'ResizeObserver' in window) figRO = new ResizeObserver(es => { for (const e of es) drawFig(e.target); });
  for (const el of root.querySelectorAll('.fig3d')){ drawFig(el); if (figRO) figRO.observe(el); }
}
const Z3 = ['LA', 'RL', 'RM', 'RR', 'RA'];                       // analysis in 3D: Außen and Rückraum
const has3d = z => Z3.includes(z);
const sideOf = z => z === 'LA' || z === 'RL' ? 'LA' : z === 'RA' || z === 'RR' ? 'RA' : null;   // shooter's side = near corner; none from the middle
// goal columns in the table: near / far corner; from the middle left / centre / right (as seen from the court)
const colsOf = z => { const sd = sideOf(z); return sd ? [['Kurze Ecke', c => nearCol(c, sd)], ['Lange Ecke', c => !nearCol(c, sd)]] : [['Links', c => c <= 1], ['Mitte', c => c === 2 || c === 3], ['Rechts', c => c >= 4]]; };
function pick3d(list){   // the chosen position, else the one with most throws
  const zs = Z3.filter(z => list.some(s => s.z === z)); if (!zs.length) return null;
  if (zs.includes(S.w3.side)) return S.w3.side;
  const n = z => list.filter(s => s.z === z).length;
  return zs.reduce((a, z) => n(z) > n(a) ? z : a);
}
function cornerStats(ws, cols){
  const rows = [0, 1, 2].map(r => cols.map(([, f]) => agg(ws.filter(s => s.gz != null && Math.floor(s.gz / 6) === r && f(s.gz % 6)))));
  const tot = cols.map(([, f]) => agg(ws.filter(s => s.gz != null && f(s.gz % 6))));
  return {rows, tot};
}
function card3d(list, idBase, title, extra){
  const zs = Z3.filter(z => list.some(s => s.z === z));
  if (!zs.length) return '';
  const z = pick3d(list), side = sideOf(z), cols = colsOf(z);
  const ws = list.filter(s => s.z === z), A = agg(ws), st = cornerStats(ws, cols);
  const ang = ws.reduce((a, s) => a + shotAngle(s.x / 10, s.y / 10), 0) / Math.max(1, ws.length);
  const noZ = ws.filter(s => s.r !== 'M' && s.gz == null).length;
  const rk = idBase + ':' + z + ':' + S.w3.view, rot = S.w3.rot[rk];
  const cell = a => a.n ? `<b>${a.g}</b><span>/${a.n}</span>` : '<span class="muted">–</span>';
  const segB = (act, opts, cur) => `<div class="seg" role="group">${opts.map(([v, l, t]) => `<button class="${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}"${t ? ` title="${t}" aria-label="${t}"` : ''}>${l}</button>`).join('')}</div>`;
  const nOf = q => list.filter(s => s.z === q).length;
  return `<div class="card" id="${idBase}">
    <div class="hrow"><h3>${title}</h3><span class="ph-acts">${zs.length > 1 ? segB('w3side', zs.map(q => [q, `${ZONES[q].s} ${nOf(q)}`, `${ZONES[q].name}: ${nOf(q)} Würfe`]), z) : `<span class="legend">${ZONES[z].name} · ${ws.length} Würfe</span>`}${extra || ''}</span></div>
    <div class="w3-views">${segB('w3view', [['werf', 'Sicht Werferin'], ['schraeg', 'Schräg'], ['oben', 'Von oben']], S.w3.view)}${rot ? `<button class="linkbtn" data-act="w3reset" data-k="${rk}">Ansicht zurücksetzen</button>` : ''}</div>
    <div class="fig3d-wrap">${figHTML(idBase + '-fig', {view: S.w3.view, side, shots: ws, th: rot ? rot[0] : null, ph: rot ? rot[1] : null, rk, chip: true}, 'ana')}<span class="w3-ang">${zs.length > 1 ? ZONES[z].name + ' · ' : ''}${ws.length > 1 ? 'Ø ' : ''}sichtbarer Torwinkel <b>${Math.round(ang)}°</b> · frontal aus 9 m: 19°</span></div>
    <div class="w3-grid${cols.length === 3 ? ' c3' : ''}" role="table" aria-label="Tore je ${side ? 'Ecke' : 'Torbereich'}">
      <span></span>${cols.map(([l]) => `<span class="h">${l}</span>`).join('')}
      ${['oben', 'Mitte', 'unten'].map((r, i) => `<span class="h r">${r}</span>${st.rows[i].map(a => `<span class="c">${cell(a)}</span>`).join('')}`).join('')}
      <span class="h r">Quote</span>${st.tot.map(a => `<span class="c q">${pctTxt(a)}</span>`).join('')}
    </div>
    <p class="fine">Tore / Würfe aufs Tor je ${side ? 'Ecke' : 'Torbereich'}, aus Sicht der Werferin · ${A.s}/${A.n} gehalten${A.m ? ` · ${A.m} vorbei` : ''}${noZ ? ` · ${noZ} ohne Torzone` : ''} · Grafik seitlich ziehen zum Drehen</p>
  </div>`;
}
// drag sideways on an analysis figure to turn around the goal
let drag3 = null;
document.addEventListener('pointerdown', e => {
  const el = e.target.closest && e.target.closest('.fig3d[data-drag]'); if (!el) return;
  const o = FIGS.get(el.id); if (!o || !o.orbit) return;
  drag3 = {el, x: e.clientX, y: e.clientY, th: o.orbit[0], ph: o.orbit[1], moved: false};
});
document.addEventListener('pointermove', e => {
  if (!drag3) return;
  const dx = e.clientX - drag3.x, dy = e.clientY - drag3.y;
  if (!drag3.moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
  drag3.moved = true;
  const o = FIGS.get(drag3.el.id); if (!o) return;
  o.th = Math.max(-110, Math.min(110, drag3.th + dx * 0.35)); o.ph = Math.max(3, Math.min(70, drag3.ph - dy * 0.25));
  S.w3.rot[o.rk] = [o.th, o.ph];
  drawFig(drag3.el, true);
});
const endDrag3 = () => { if (drag3 && drag3.moved){ const b = drag3.el.closest('.card'); const r = b && b.querySelector('.w3-views'); if (r && !r.querySelector('[data-act="w3reset"]')) r.insertAdjacentHTML('beforeend', `<button class="linkbtn" data-act="w3reset" data-k="${FIGS.get(drag3.el.id).rk}">Ansicht zurücksetzen</button>`); } drag3 = null; };
document.addEventListener('pointerup', endDrag3);
document.addEventListener('pointercancel', endDrag3);

/* ================= single-step undo =================
   Every input (position, situation, shooter, goal zone) and every saved shot is one step. */
const hasSel = () => Object.keys(S.sel).some(k => S.sel[k] != null && S.sel[k] !== false);
function snap(){ S.undo.push({t: 'sel', sel: clone(S.sel)}); if (S.undo.length > 300) S.undo.shift(); }
function selFromShot(s){
  const o = {n: s.n, gz: s.gz, gs: !!s.gs, ev: !!s.ev, sh: !!s.sh};
  if (s.z === '7M') o.p7 = true; else { o.x = s.x; o.y = s.y; if (s.z === 'KM') o.kr = true; }
  return o;
}
function stepsTo(full){        // the states before each input, in the usual tapping order
  const groups = [['x', 'y', 'p7'], ['kr', 'gs', 'ev', 'sh'], ['n'], ['gz']];
  const out = []; let now = {};
  for (const ks of groups){
    const next = Object.assign({}, now); let changed = false;
    for (const k of ks) if (full[k] != null && full[k] !== false){ next[k] = full[k]; changed = true; }
    if (changed){ out.push(clone(now)); now = next; }
  }
  return out;
}
const UNDO_TXT = [['gz', 'Torzone'], ['n', 'Werferin'], ['x', 'Wurfposition'], ['p7', '7-Meter'], ['kr', 'Kreis'], ['gs', 'Gegenstoß'], ['ev', '1vs1'], ['sh', 'Schlag-Hüftwurf']];
const vOf = v => v == null || v === false ? null : v;
function undoStep(){
  const g = cur(); if (!g) return;
  while (S.undo.length){
    const u = S.undo.pop();
    if (u.t === 'sel'){
      const was = S.sel; S.sel = u.sel; S.addOpen = false;
      const what = UNDO_TXT.find(([k]) => vOf(was[k]) !== vOf(u.sel[k]));
      renderMain(); toast(`Rückgängig: ${what ? what[1] : 'Auswahl'}`); return;
    }
    const gg = S.games[u.gid], i = gg ? gg.shots.findIndex(x => x.id === u.id) : -1;
    if (i < 0) continue;                       // shot was deleted or the game changed meanwhile
    gg.shots.splice(i, 1); (gg.xs = gg.xs || []).push(u.id); if (S.lastId === u.id) S.lastId = null;
    saveGame(gg); S.sel = u.sel; render();
    toast('Wurf wieder offen: ändern oder neu speichern'); return;
  }
  if (hasSel()){ S.sel = {}; renderMain(); toast('Auswahl gelöscht'); return; }
  const s = g.shots.pop(); if (!s) return;     // nothing recorded (app reopened): reopen the last saved shot
  if (S.lastId === s.id) S.lastId = null;
  saveGame(g);
  const full = selFromShot(s);
  S.undo.push(...stepsTo(full).map(sel => ({t: 'sel', sel}))); S.sel = full; render();
  toast('Wurf wieder offen: ändern oder neu speichern');
}

/* ================= data for exports: what the analysis currently shows ================= */
function statsData(){
  const g = cur();
  const sameOpp = Object.values(S.games).filter(x => normOpp(x.opp) === normOpp(g.opp));
  const scope = sameOpp.length > 1 ? S.scope : 'game';
  const games = scope === 'opp' ? sameOpp : [g];
  const base = [];
  for (const x of games) for (const s of x.shots) base.push(Object.assign({gd: x.date, gid: x.id}, s));
  const sh = base.filter(s => (S.f.h === 'all' || s.h === +S.f.h) && (S.f.k === 'all' || s.k === S.f.k));
  return {g, games, scope, sh};
}
function filterText(){ return (S.f.h === 'all' ? 'beide Halbzeiten' : S.f.h + '. Halbzeit') + ' · ' + (S.f.k === 'all' ? 'alle Torhüterinnen' : kLabel(S.f.k)); }
function fileSlug(t){ return String(t || 'spiel').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'spiel'; }
function gamesDate(games){ const ds = [...new Set(games.map(x => x.date).filter(Boolean))].sort(); return ds.length > 1 ? `${deDate(ds[0])} – ${deDate(ds[ds.length - 1])}` : deDate(ds[0] || ''); }

/* ================= picture export (PNG, for the photo library) ================= */
const TOKENS = ['--bg', '--surface', '--surface-2', '--line', '--ink', '--ink-2', '--ink-3', '--floor', '--floor-area', '--chalk', '--heat-floor', '--accent', '--accent-ink', '--accent-soft', '--save', '--goal', '--on-solid', '--post-a', '--post-b', '--net', '--grid', '--f-display', '--f-ui'];
function tokens(){ const cs = getComputedStyle(document.documentElement), t = {}; for (const k of TOKENS) t[k] = cs.getPropertyValue(k).trim(); return t; }
let svgCssCache = null;
function svgCss(tk){
  if (svgCssCache == null){
    const keep = /\.(c-|zone|m7|dot-|dim|kr-ring|zl|court|g3-|wedge|pulse|selmark)/, out = [];
    for (const sheetEl of document.styleSheets){ let rules; try { rules = sheetEl.cssRules; } catch (e){ continue; }
      for (const r of rules) if (r.selectorText && keep.test(r.selectorText)) out.push(r.cssText); }
    svgCssCache = out.join('\n');
  }
  return 'svg{' + TOKENS.map(k => `${k}:${tk[k]}`).join(';') + '}\n' + svgCssCache;
}
// an app drawing as a stand-alone SVG file: namespace, size, resolved colours
function standaloneSVG(svg, w, h, tk){
  return svg.replace(/^<svg([^>]*)>/, (m, a) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"${a.replace(/\s(width|height)="[^"]*"/g, '')}><style><![CDATA[${svgCss(tk)}]]></style>`);
}
// the goal picture (front view) as SVG, colours written in
function goalSVG(list, W, H, tk){
  const sw = 44, th = 56, gp = 6, nz = list.some(noZone);
  const fx0 = sw + gp, fx1 = W - sw - gp, fy0 = th + gp, fy1 = H - (nz ? 40 : 10), pt = 13;
  const ix0 = fx0 + pt, ix1 = fx1 - pt, iy0 = fy0 + pt, iy1 = fy1, cw = (ix1 - ix0) / 6, ch = (iy1 - iy0) / 3;
  const cells = Array.from({length: NCELL}, (_, i) => agg(list.filter(s => s.gz === i))), maxG = Math.max(1, ...cells.map(c => c.g));
  const fd = esc(tk['--f-display']), fu = esc(tk['--f-ui']);
  const o = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<rect x="${ix0}" y="${iy0}" width="${ix1 - ix0}" height="${iy1 - iy0}" fill="${tk['--surface-2']}"/>`];
  for (let x = ix0 + 10; x < ix1; x += 10) o.push(`<line x1="${x}" y1="${iy0}" x2="${x}" y2="${iy1}" stroke="${tk['--grid']}" stroke-opacity=".35" stroke-width=".6"/>`);
  for (let y = iy0 + 10; y < iy1; y += 10) o.push(`<line x1="${ix0}" y1="${y}" x2="${ix1}" y2="${y}" stroke="${tk['--grid']}" stroke-opacity=".35" stroke-width=".6"/>`);
  cells.forEach((a, i) => {
    const c = i % 6, r = Math.floor(i / 6), x = ix0 + c * cw, y = iy0 + r * ch;
    if (a.g) o.push(`<rect x="${x}" y="${y}" width="${cw}" height="${ch}" fill="${tk['--goal']}" fill-opacity="${(0.16 + 0.52 * a.g / maxG).toFixed(2)}"/>`);
    if (a.g) o.push(`<text x="${x + cw / 2}" y="${y + ch / 2 + (a.s ? 4 : 11)}" text-anchor="middle" font-family="${fd}" font-weight="700" font-size="32" fill="${tk['--ink']}">${a.g}</text>`);
    if (a.s) o.push(`<text x="${x + cw / 2}" y="${y + ch / 2 + (a.g ? 26 : 8)}" text-anchor="middle" font-family="${fu}" font-weight="700" font-size="${a.g ? 15 : 22}" fill="${tk['--save']}">✓${a.s}</text>`);
  });
  for (let c = 1; c < 6; c++) o.push(`<line x1="${ix0 + c * cw}" y1="${iy0}" x2="${ix0 + c * cw}" y2="${iy1}" stroke="${tk['--grid']}" stroke-width="${c % 2 ? 1 : 1.4}"${c % 2 ? ' stroke-dasharray="5 4"' : ''}/>`);
  for (let r = 1; r < 3; r++) o.push(`<line x1="${ix0}" y1="${iy0 + r * ch}" x2="${ix1}" y2="${iy0 + r * ch}" stroke="${tk['--grid']}" stroke-width="1.4"/>`);
  const stripes = (x, y, w, h, n, vertical) => { for (let i = 0; i < n; i++) o.push(vertical ? `<rect x="${x}" y="${y + i * h / n}" width="${w}" height="${h / n + .5}" fill="${i % 2 ? tk['--post-b'] : tk['--post-a']}"/>` : `<rect x="${x + i * w / n}" y="${y}" width="${w / n + .5}" height="${h}" fill="${i % 2 ? tk['--post-b'] : tk['--post-a']}"/>`); };
  stripes(fx0, fy0, pt, fy1 - fy0, 10, true); stripes(fx1 - pt, fy0, pt, fy1 - fy0, 10, true); stripes(fx0, fy0, fx1 - fx0, pt, 15, false);
  o.push(`<line x1="4" y1="${fy1}" x2="${W - 4}" y2="${fy1}" stroke="${tk['--ink-3']}" stroke-width="2"/>`);
  const oz = [[4, 4, (W - 8) / 3 - 3, th - 4], [4 + (W - 8) / 3, 4, (W - 8) / 3 - 3, th - 4], [4 + 2 * (W - 8) / 3, 4, (W - 8) / 3 - 3, th - 4], [4, fy0, sw - 4, fy1 - fy0], [W - sw, fy0, sw - 4, fy1 - fy0]];
  oz.forEach((r, i) => {
    const m = list.filter(s => s.r === 'M' && s.oz === i).length;
    o.push(`<rect x="${r[0]}" y="${r[1]}" width="${r[2]}" height="${r[3]}" rx="6" fill="none" stroke="${tk['--grid']}" stroke-dasharray="5 4"/>`);
    const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2, rot = !m && i >= 3 ? ` transform="rotate(-90 ${cx} ${cy})"` : '';
    o.push(`<text x="${cx}" y="${cy + (m ? 9 : 4)}"${rot} text-anchor="middle" font-family="${m ? fd : fu}" font-weight="700" font-size="${m ? 24 : 11}" letter-spacing="1" fill="${m ? tk['--ink-2'] : tk['--ink-3']}">${m || (i < 3 ? 'DRÜBER' : 'VORBEI')}</text>`);
  });
  if (nz){
    const g = list.filter(s => s.r === 'G' && s.gz == null).length, sv = list.filter(s => s.r === 'S' && s.gz == null).length, m = list.filter(s => s.r === 'M' && s.oz == null).length;
    o.push(`<text x="${W / 2}" y="${H - 12}" text-anchor="middle" font-family="${fu}" font-size="15" fill="${tk['--ink-2']}">Ohne Torzone: ${[g ? g + (g === 1 ? ' Tor' : ' Tore') : '', sv ? sv + ' gehalten' : '', m ? m + ' vorbei' : ''].filter(Boolean).join(' · ')}</text>`);
  }
  o.push('</svg>');
  return o.join('');
}
function svgImage(svg){
  return new Promise((ok, fail) => { const img = new Image(); img.onload = () => ok(img); img.onerror = () => fail(new Error('svg')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
}
function rrect(x, X, Y, w, h, r){ x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
async function makePicture(){
  const {g, games, sh} = statsData(), tk = tokens();
  const player = S.sv === 'player' && S.pn != null;
  const her = player ? sh.filter(s => s.n === S.pn) : sh;
  const sel = player && S.pz ? her.filter(s => s.z === S.pz) : her;
  const A = agg(sel);
  const side = pick3d(sel);   // position shown in 3D (Außen or Rückraum)
  const W = 1600, H = 1000, SC = 2;
  const cv = document.createElement('canvas'); cv.width = W * SC; cv.height = H * SC;
  const x = cv.getContext('2d'); x.scale(SC, SC);
  try { await document.fonts.ready; } catch (e){}
  x.fillStyle = tk['--bg']; x.fillRect(0, 0, W, H);
  // header
  x.fillStyle = tk['--ink']; x.font = `700 46px ${tk['--f-display']}`;
  x.fillText(player ? `${pFull(g, S.pn, Object.values(S.games).filter(o => normOpp(o.opp) === normOpp(g.opp)))} · vs. ${g.opp}` : `Wurfbild · vs. ${g.opp}`, 48, 80);
  x.fillStyle = tk['--ink-2']; x.font = `500 20px ${tk['--f-ui']}`;
  x.fillText(`${gamesDate(games)}${games.length > 1 ? ` · ${games.length} Spiele` : ''} · ${filterText()}${player && S.pz ? ' · von ' + ZONES[S.pz].name : ''}`, 48, 114);
  const kp = [['Aufs Tor', A.n], ['Paraden', A.s], ['Gegentore', A.g], ['Quote', pctTxt(A)]];
  kp.forEach(([l, v], i) => {
    const X = 900 + i * 165;
    x.fillStyle = i === 3 ? tk['--save'] : tk['--ink']; x.font = `700 48px ${tk['--f-display']}`; x.fillText(String(v), X, 80);
    x.fillStyle = tk['--ink-3']; x.font = `700 14px ${tk['--f-ui']}`; x.fillText(l.toUpperCase(), X, 106);
  });
  // cards
  const card = (X, Y, w, h) => { x.fillStyle = tk['--surface']; rrect(x, X, Y, w, h, 16); x.fill(); x.strokeStyle = tk['--line']; x.lineWidth = 1; x.stroke(); };
  card(36, 140, 840, 812);
  const court = courtSVG(player ? {id: 'pic-court', shots: her, mode: 'player', zs: zoneStats(her), pz: S.pz} : {id: 'pic-court', shots: sh, mode: 'heat', zs: zoneStats(sh)});
  x.drawImage(await svgImage(standaloneSVG(court, 812, 620, tk)), 50, 156, 812, 620);
  x.fillStyle = tk['--ink-2']; x.font = `500 15px ${tk['--f-ui']}`;
  x.fillText('● gehalten    ✕ Tor    ◌ vorbei    ◯ Kreis', 56, 800);
  x.fillText('Zonenfarbe = Paradenquote: grün ab 40 %, gelb 25–39 %, rot unter 25 %', 56, 822);
  // compact table: each position with goals / shots on target and save rate
  const posList = ZORDER.filter(z => sel.some(s => s.z === z));
  if (posList.length){
    const X0 = 56, lw = 150, cwp = Math.min(90, (812 - lw) / posList.length);
    x.fillStyle = tk['--surface-2']; rrect(x, X0 - 8, 840, lw + cwp * posList.length + 16, 100, 10); x.fill();
    x.font = `700 13px ${tk['--f-ui']}`; x.fillStyle = tk['--ink-3'];
    x.fillText('POSITION', X0, 866); x.fillText('TORE / AUFS TOR', X0, 896); x.fillText('PARADENQUOTE', X0, 926);
    posList.forEach((z, i) => {
      const a = agg(sel.filter(s => s.z === z)), cx = X0 + lw + i * cwp + cwp / 2;
      x.textAlign = 'center';
      x.fillStyle = tk['--ink']; x.font = `700 17px ${tk['--f-display']}`; x.fillText(ZONES[z].s, cx, 867);
      x.font = `600 17px ${tk['--f-ui']}`; x.fillText(`${a.g}/${a.n}`, cx, 897);
      x.fillStyle = a.p == null ? tk['--ink-3'] : a.p >= 40 ? tk['--save'] : a.p >= 25 ? tk['--ink-2'] : tk['--goal'];
      x.font = `700 17px ${tk['--f-ui']}`; x.fillText(a.p == null ? '–' : a.p + ' %', cx, 927);
      x.textAlign = 'start';
    });
  }
  // goal picture
  card(900, 140, 664, side ? 462 : 812);
  x.fillStyle = tk['--ink-2']; x.font = `700 14px ${tk['--f-ui']}`; x.fillText('WURFBILD TOR · SICHT VOM FELD', 922, 172);
  const gh = side ? 404 : 560;
  x.drawImage(await svgImage(goalSVG(sel, 620, gh, tk)), 922, 186, 620, gh);
  // wing shots in 3D
  if (side){
    const ws = sel.filter(s => s.z === side);
    card(900, 618, 664, 334);
    x.fillStyle = tk['--ink-2']; x.font = `700 14px ${tk['--f-ui']}`;
    const ang = Math.round(ws.reduce((a, s) => a + shotAngle(s.x / 10, s.y / 10), 0) / Math.max(1, ws.length));
    x.fillText(`${ZONES[side].name.toUpperCase()} IN 3D · Ø SICHTBARER TORWINKEL ${ang}°`, 922, 648);
    const o3 = {w: 620, h: 278, view: 'schraeg', side: sideOf(side), shots: ws};
    const s3 = scene3d(o3);
    x.save(); rrect(x, 922, 662, 620, 278, 10); x.clip();
    x.drawImage(await svgImage(standaloneSVG(s3, 620, 278, tk)), 922, 662, 620, 278); x.restore();
  }
  x.fillStyle = tk['--ink-3']; x.font = `500 14px ${tk['--f-ui']}`;
  x.fillText(`Handball Scoring App · erstellt ${deDate(todayISO())}`, 48, 984);
  const blob = await new Promise((ok, fail) => { try { cv.toBlob(b => b ? ok(b) : fail(new Error('blob')), 'image/png'); } catch (e){ fail(e); } });
  return {blob, url: cv.toDataURL('image/png'), name: `wurfbild-${player ? 'nr' + S.pn + '-' : ''}${fileSlug(g.opp)}-${g.date || todayISO()}.png`};
}
async function doPicture(){
  if (S.picBusy) return;
  S.picBusy = true; toast('Bild wird erstellt …');
  try { S.pic = await makePicture(); S.sheet = true; S.edit = null; sheet.dataset.mode = ''; renderSheet(); sheet.hidden = false; }
  catch (e){ toast('Das Bild konnte hier nicht erstellt werden'); }
  S.picBusy = false;
}
function picHTML(){
  const p = S.pic;
  return `<div class="scrim" data-act="closesheet"></div>
  <aside class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div class="sheet-head"><div><h2 id="sheet-title">Bild der Auswertung</h2><div class="sub">${esc(p.name)}</div></div>
      <div class="ed-row"><button class="btn ghost" data-act="closesheet">Schließen</button><button class="btn primary" data-act="picsave">Bild speichern</button></div></div>
    <div class="sheet-body">
      <img class="pic" src="${p.url}" alt="Auswertung als Bild: Feld, Wurfbild und Kennzahlen">
      <p class="fine">In die Fotos: Bild lange antippen und „Zu Fotos hinzufügen“ wählen. „Bild speichern“ öffnet in der Claude-App das Teilen-Menü mit „Bild sichern“; im Browser landet die PNG-Datei bei den Downloads.</p>
    </div>
  </aside>`;
}

/* ================= Excel export: shot statistics per position ================= */
// minimal .xlsx writer: stored zip, inline strings, a few cell styles
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b){ let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zipStore(files){
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5);
  for (const f of files){
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cSize = central.reduce((a, p) => a + p.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cSize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], {type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const xe = v => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colName = i => { let s = ''; i++; while (i){ const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
// cell: string | number | null | {v, s} with s = 'b' bold, 'p' percent, 'bp' bold percent, 't' title, 'h' header
function sheetXML(sh){
  const st = {b: 1, p: 2, t: 3, h: 4, bp: 5};
  const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => {
    if (c == null || c === '') return '';
    const cell = typeof c === 'object' ? c : {v: c}, ref = colName(ci) + (ri + 1), s = cell.s ? ` s="${st[cell.s]}"` : '';
    return typeof cell.v === 'number' ? `<c r="${ref}"${s}><v>${cell.v}</v></c>` : `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xe(cell.v)}</t></is></c>`;
  }).join('')}</row>`).join('');
  const cols = sh.widths ? `<cols>${sh.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : '';
  const pane = sh.freeze ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : '';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${pane}${cols}<sheetData>${rows}</sheetData></worksheet>`;
}
function xlsxBlob(sheets){
  const files = [
    {name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`},
    {name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
    {name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`},
    {name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`},
    {name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EDF0"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="9" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`}
  ];
  sheets.forEach((s, i) => files.push({name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXML(s)}));
  return zipStore(files);
}
function positionWorkbook(){
  const {g, games, sh} = statsData();
  const head = [{v: 'Wurfstatistik pro Position', s: 't'}];
  const sub = [`vs. ${g.opp} · ${gamesDate(games)}${games.length > 1 ? ` · ${games.length} Spiele` : ''} · ${filterText()}`];
  const q = a => a.n ? {v: Math.round(1000 * a.s / a.n) / 1000, s: 'p'} : '';
  const H = (cols) => cols.map(v => ({v, s: 'h'}));
  // sheet 1: per position
  const cols1 = ['Position', 'Würfe', 'Aufs Tor', 'Tore', 'Gehalten', 'Vorbei', 'Paradenquote', 'Tore oben', 'Tore Mitte', 'Tore unten', 'Tore links', 'Tore Mitte', 'Tore rechts', 'Tore kurze Ecke', 'Tore lange Ecke', 'Gegenstoß', '1vs1', 'Schlag-Hüftwurf', 'Ohne Torzone'];
  const rowFor = (label, l, side, bold) => {
    const a = agg(l), goals = l.filter(s => s.r === 'G' && s.gz != null);
    const byRow = r => goals.filter(s => Math.floor(s.gz / 6) === r).length, byCol = cs => goals.filter(s => cs.includes(s.gz % 6)).length;
    const B = v => bold ? {v, s: 'b'} : v;
    return [B(label), B(a.all), B(a.n), B(a.g), B(a.s), B(a.m), a.n ? {v: Math.round(1000 * a.s / a.n) / 1000, s: bold ? 'bp' : 'p'} : '',
      byRow(0), byRow(1), byRow(2), byCol([0, 1]), byCol([2, 3]), byCol([4, 5]),
      side ? goals.filter(s => nearCol(s.gz % 6, side)).length : '', side ? goals.filter(s => !nearCol(s.gz % 6, side)).length : '',
      l.filter(s => s.gs).length, l.filter(s => s.ev).length, l.filter(s => s.sh).length, l.filter(noZone).length];
  };
  const r1 = [head, sub, [], H(cols1)];
  for (const z of ZORDER){ const l = sh.filter(s => s.z === z); if (l.length) r1.push(rowFor(ZONES[z].name, l, sideOf(z))); }
  r1.push(rowFor('Gesamt', sh, null, true));
  r1.push([], ['Paradenquote = gehalten ÷ Würfe aufs Tor. Links / rechts aus Sicht des Feldes. Kurze Ecke = Pfosten auf der Seite der Werferin.']);
  // sheet 2: per shooter and position
  const cols2 = ['Werferin', 'Name', 'Position', 'Würfe', 'Aufs Tor', 'Tore', 'Gehalten', 'Vorbei', 'Paradenquote'];
  const r2 = [[{v: 'Werferinnen je Position', s: 't'}], sub, [], H(cols2)];
  const nrs = [...new Set(sh.map(s => s.n))].sort((a, b) => (a == null) - (b == null) || a - b);
  for (const n of nrs) for (const z of ZORDER){
    const l = sh.filter(s => s.n === n && s.z === z); if (!l.length) continue;
    const a = agg(l); r2.push([n == null ? 'ohne Nr.' : '#' + n, pFullName(plOf(g, n, games)), ZONES[z].name, a.all, a.n, a.g, a.s, a.m, q(a)]);
  }
  // sheet 3: goals per zone and position
  const r3 = [[{v: 'Tore je Torzone und Position', s: 't'}], sub, [], H(['Position', ...Array.from({length: NCELL}, (_, i) => cellName(i))])];
  for (const z of ZORDER){ const l = sh.filter(s => s.z === z && s.r === 'G'); if (sh.some(s => s.z === z)) r3.push([ZONES[z].name, ...Array.from({length: NCELL}, (_, i) => l.filter(s => s.gz === i).length)]); }
  // sheet 4: every shot
  const cols4 = ['Datum', 'Gegner', 'Halbzeit', 'Torhüterin', 'Werferin', 'Name', 'Position', 'Gegenstoß', '1vs1', 'Schlag-Hüftwurf', 'Torzone', 'Ergebnis'];
  const r4 = [[{v: 'Alle Würfe', s: 't'}], sub, [], H(cols4)];
  for (const s of sh.slice().sort(byTime)) r4.push([deDate(s.gd), games.find(x => x.id === s.gid).opp, s.h + '. HZ', s.k == null ? '' : kLabel(s.k), s.n == null ? '' : s.n, pFullName(plOf(games.find(x => x.id === s.gid), s.n)), ZONES[s.z].name,
    s.gs ? 'ja' : '', s.ev ? 'ja' : '', s.sh ? 'ja' : '', s.gz != null ? cellName(s.gz) : s.oz != null ? OZN[s.oz] : '', RES[s.r]]);
  return {name: `wurfstatistik-${fileSlug(g.opp)}-${g.date || todayISO()}.xlsx`, blob: xlsxBlob([
    {name: 'Positionen', rows: r1, widths: [22, 8, 9, 7, 9, 8, 13, 10, 10, 10, 10, 10, 11, 15, 15, 11, 7, 15, 13], freeze: 4},
    {name: 'Werferinnen je Position', rows: r2, widths: [11, 20, 22, 8, 9, 7, 9, 8, 13], freeze: 4},
    {name: 'Torzonen', rows: r3, widths: [22, ...Array(NCELL).fill(13)], freeze: 4},
    {name: 'Alle Würfe', rows: r4, widths: [11, 20, 9, 16, 9, 20, 20, 10, 7, 15, 22, 10], freeze: 4}])};
}
async function doExcel(){
  const {sh} = statsData();
  if (!sh.length){ toast('Keine Würfe in dieser Auswahl'); return; }
  const wb = positionWorkbook();
  const res = await saveFile(wb.name, wb.blob, wb.blob.type);
  if (res === 'saved') toast('Excel-Datei gespeichert');
  else if (res === 'fallback') toast('Speichern ist hier nicht möglich');
}


function courtSVG(o){
  const heat = o.mode === 'heat' || o.mode === 'player';
  const parts = [`<svg id="${o.id}" class="court${heat ? ' heat' : ''}" viewBox="-106 -18 212 162" preserveAspectRatio="xMidYMid meet" aria-label="${o.mode === 'cap' ? 'Spielfeld: Wurfposition antippen' : o.mode === 'edit' ? 'Abwurfposition: antippen zum Ändern' : o.mode === 'player' ? 'Abwurfpositionen: Zone antippen zum Filtern' : o.mode === 'review' ? 'Abwurfposition des Wurfs' : 'Spielfeld mit Würfen'}">`, COURT_BASE];
  const maxN = Math.max(1, ...AREAS.map(z => o.zs[z].n));
  for (const z of AREAS){
    let cls = 'zone', style = '';
    if (!heat){ if (o.selz === z) cls += ' sel'; }
    else { const a = o.zs[z]; const hc = heatClass(a); if (hc){ cls += ' ' + hc; style = ` style="fill-opacity:${(0.32 + 0.45 * a.n / maxN).toFixed(2)}"`; } }
    parts.push(`<path class="${cls}" d="${ZPOLY[z]}"${style}/>`);
  }
  parts.push(COURT_LINES, ZBOUND);
  const wp = o.mode === 'review' && o.cur ? (o.cur.z === '7M' ? [0, 70] : [o.cur.x, o.cur.y]) : o.mode !== 'cap' || !o.sel ? null : o.selz === '7M' ? [0, 70] : o.sel.x != null ? [o.sel.x, o.sel.y] : null;
  if (wp){   // visible goal angle from the throwing point; the number sits just in front of the goal, clear of the zone labels
    const ang = Math.round(shotAngle(wp[0] / 10, wp[1] / 10)), t = Math.min(0.6, 15 / Math.max(1, Math.hypot(wp[0], wp[1])));
    parts.push(`<polygon class="wedge" points="${f1(wp[0])},${f1(wp[1])} -15,0 15,0"/>`);
    parts.push(`<g class="zl" transform="translate(${f1(wp[0] * t)},${f1(wp[1] * t + 3)})"><text class="ang">${ang}°</text></g>`);
  }
  if (o.pz && ZPOLY[o.pz]) parts.push(`<path class="zone-pick" d="${ZPOLY[o.pz]}"/>`);
  parts.push(`<circle class="m7 ${o.selz === '7M' || o.pz === '7M' || (o.cur && o.cur.z === '7M') ? 'sel' : ''}" cx="0" cy="70" r="6"/>`);
  for (const s of o.shots){
    if (s.z === '7M') continue;
    let dim = '';
    if (o.mode === 'cap'){ if (o.focusN != null) dim = s.n === o.focusN ? '' : ' dim2'; else if (s.h !== o.half) dim = ' dim'; }
    if (o.mode === 'player' && o.pz && s.z !== o.pz) dim = ' dim';
    if (o.mode === 'review') dim = o.cur && s.id === o.cur.id ? '' : ' dim';
    const last = (o.lastId === s.id ? `<circle class="pulse" cx="${s.x}" cy="${s.y}" r="5.2"/>` : '') + (s.z === 'KM' ? `<circle class="kr-ring" cx="${s.x}" cy="${s.y}" r="4.3"/>` : '');
    if (s.r === 'S') parts.push(`<g class="${dim}">${last}<circle class="dot-s" cx="${s.x}" cy="${s.y}" r="2.7"/></g>`);
    else if (s.r === 'M') parts.push(`<g class="${dim}">${last}<circle class="dot-m" cx="${s.x}" cy="${s.y}" r="2.5"/></g>`);
    else { const d = `M${s.x-2.2},${s.y-2.2}L${s.x+2.2},${s.y+2.2}M${s.x+2.2},${s.y-2.2}L${s.x-2.2},${s.y+2.2}`; parts.push(`<g class="dot-g${dim}">${last}<path class="u" d="${d}"/><path class="o" d="${d}"/></g>`); }
  }
  for (const z of AREAS){
    if (o.mode === 'edit' || o.mode === 'review') break;
    const [x, y] = ZLABEL[z], a = o.zs[z];
    if (o.mode === 'player' && !a.all) continue;
    if (o.mode === 'cap') parts.push(`<g class="zl" transform="translate(${x},${y})"><text class="a" y="-1">${ZONES[z].s}</text><text class="b" y="6">${a.s}/${a.n}</text></g>`);
    else parts.push(`<g class="zl" transform="translate(${x},${y})"><text class="a" y="-2">${ZONES[z].s}</text><text class="b" y="5">${a.s}/${a.n}</text><text class="c" y="11">${a.n ? a.p + ' %' : (a.m ? a.m + ' vorbei' : '')}</text></g>`);
  }
  const a7 = o.zs['7M'], ak = o.zs.KM;
  if (o.mode !== 'edit' && o.mode !== 'review' && (o.mode !== 'player' || a7.all)) parts.push(`<g class="zl left" transform="translate(7,77)"><text class="b">7m ${a7.s}/${a7.n}${heat && a7.n ? ' · ' + a7.p + ' %' : ''}</text></g>`);
  if (o.mode !== 'edit' && o.mode !== 'review' && (o.mode !== 'player' || ak.all)) parts.push(`<g class="zl right" transform="translate(-7,77)"><text class="b">${heat && ak.n ? ak.p + ' % · ' : ''}Kreis ${ak.s}/${ak.n}</text></g>`);
  if ((o.mode === 'cap' || o.mode === 'edit') && o.sel && o.sel.x != null && o.selz !== '7M'){
    parts.push(`<g class="selmark" transform="translate(${f1(o.sel.x)},${f1(o.sel.y)})"><circle class="ring" r="5.5"/><circle class="core" r="2"/></g>`);
  }
  if (o.mode === 'review' && o.cur && o.cur.z !== '7M') parts.push(`<g class="selmark" transform="translate(${f1(o.cur.x)},${f1(o.cur.y)})"><circle class="ring" r="5.5"/><circle class="core" r="2"/></g>`);
  parts.push('</svg>');
  return parts.join('');
}

function goalFrame(cellsInner, cls){ return `<div class="goal ${cls || ''}"><div class="bt"></div><div class="post l"></div><div class="post r"></div><div class="cells">${cellsInner}</div></div>`; }
// outer: 5 elements for the zones outside the goal (3 above, left, right)
function goalBox(cellsInner, outer, cls){ return `<div class="gbox ${cls || ''}"><div class="oz-top">${outer[0]}${outer[1]}${outer[2]}</div>${outer[3]}${goalFrame(cellsInner, cls)}${outer[4]}</div>`; }
const ozPos = i => i < 3 ? '' : i === 3 ? ' l' : ' r';
const ozLabel = i => i < 3 ? 'drüber' : 'vorbei';
function noZoneHTML(list, fixTarget){
  const g = list.filter(s => s.r === 'G' && s.gz == null).length, sv = list.filter(s => s.r === 'S' && s.gz == null).length, m = list.filter(s => s.r === 'M' && s.oz == null).length;
  if (!g && !sv && !m) return '';
  return `<div class="nozone"><span class="t">Ohne Torzone</span>${g ? `<span class="g"><b>${g}</b>${g === 1 ? 'Tor' : 'Tore'}</span>` : ''}${sv ? `<span class="s"><b>${sv}</b>gehalten</span>` : ''}${m ? `<span class="m"><b>${m}</b>vorbei</span>` : ''}${fixTarget ? `<button class="linkbtn" data-act="goto" data-t="${fixTarget}">Nachtragen ›</button>` : ''}</div>`;
}
function goalHeat(list, fixTarget){
  const cells = Array.from({length:NCELL}, (_, i) => agg(list.filter(s => s.gz === i)));
  const maxG = Math.max(1, ...cells.map(c => c.g));
  const outer = OZN.map((nm, i) => { const m = list.filter(s => s.r === 'M' && s.oz === i).length; return `<div class="oz${ozPos(i)}" title="${nm}: ${m}">${m ? `<b>${m}</b>` : `<span>${ozLabel(i)}</span>`}</div>`; });
  return goalBox(cells.map((c, i) => `<div class="hcell" title="${cellName(i)}: ${c.g} Tore, ${c.s} gehalten"><span class="heat" style="opacity:${c.g ? (0.14 + 0.52 * c.g / maxG).toFixed(2) : 0}"></span><b>${c.g || ''}</b><small>${c.s ? '✓' + c.s : ''}</small></div>`).join(''), outer, 'big') + noZoneHTML(list, fixTarget);
}

function renderCapture(g){
  main.innerHTML = `<div class="cap">
    <section class="court-col">
      <div class="court-box">${courtSVG({id:'court', shots:g.shots, mode:'cap', half:g.half, zs:zoneStats(g.shots), sel:S.sel, selz:selZone(), lastId:S.lastId, focusN:S.sel.n})}
        <div class="hint" id="hint" hidden>Erst die Wurfposition aufs Feld tippen</div></div>
      <div class="court-foot">${sitsHTML()}<div class="recent" id="recent">${recentHTML(g)}</div></div>
    </section>
    <section class="panel" aria-label="Wurf erfassen" data-scroll="p">${panelHTML(g)}</section>
  </div>`;
  if (S.addOpen){ const i = $('#addnum-in'); if (i) i.focus(); }
}

function sitsHTML(){
  return `<div class="sits" role="group" aria-label="Situation">
      <button class="sit${S.sel.p7 ? ' on' : ''}" data-act="p7" aria-pressed="${!!S.sel.p7}">7-Meter</button>
      <button class="sit${S.sel.gs ? ' on' : ''}" data-act="gs" aria-pressed="${!!S.sel.gs}">Gegenstoß</button>
      <button class="sit${S.sel.kr ? ' on' : ''}" data-act="kr" aria-pressed="${!!S.sel.kr}">Kreis</button>
      <button class="sit${S.sel.ev ? ' on' : ''}" data-act="ev" aria-pressed="${!!S.sel.ev}">1vs1</button>
      <button class="sit${S.sel.sh ? ' on' : ''}" data-act="sh" aria-pressed="${!!S.sel.sh}">Schlag-Hüftwurf</button>
    </div>`;
}
function chipLabel(s){ return `<span class="rd ${s.r}"></span><b>${ZONES[s.z].s}</b>${s.n != null ? '#' + s.n : ''}${s.gs ? ' <small>GS</small>' : ''}${s.ev ? ' <small>1vs1</small>' : ''}${s.sh ? ' <small>Hüft</small>' : ''}<small>${s.h}. HZ</small>`; }
function recentHTML(g){
  const last = g.shots.slice(-14).reverse();
  let h = `<button class="undo" data-act="undo" ${S.undo.length || hasSel() || g.shots.length ? '' : 'disabled'} title="Macht den letzten Schritt rückgängig">↶ Rückgängig</button>`;
  if (!last.length) return h + `<span class="muted">Noch keine Würfe: Position antippen, dann Gehalten oder Tor. Fehlwurf: Zone neben dem Tor antippen.</span>`;
  for (const s of last) h += `<button class="chip${S.lastId === s.id ? ' last' : ''}" data-act="editshot" data-gid="${esc(g.id)}" data-id="${esc(s.id)}" aria-label="Wurf bearbeiten">${chipLabel(s)}</button>`;
  return h;
}

function panelHTML(g){
  const ps = {}; for (const [n, l] of groupBy(g.shots.filter(s => s.n != null), s => s.n)) ps[n] = agg(l);
  const AL = S.settings.alerts;
  const nums = g.roster.map(n => { const a = ps[n]; const on = S.sel.n === n; const st = AL.on ? streakN(g, n) : 0, nm = pFull(g, n);
    return `<button class="num${on ? ' on' : ''}" data-act="num" data-n="${n}" aria-pressed="${on}" title="${esc(nm)}" aria-label="${esc(nm)}"><b>${n}</b><small>${a ? a.s + '/' + a.n : '–'}</small>${st >= AL.pl ? `<b class="bdg" title="${st} Tore ohne Parade">${st}</b>` : ''}</button>`; }).join('')
;
  const addForm = S.addOpen ? `<form class="addnum" data-form="addnum"><input id="addnum-in" name="nr" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="Nr." autocomplete="off" aria-label="Neue Rückennummer"><button class="btn primary" type="submit">Hinzufügen</button><button class="btn ghost" type="button" data-act="addnum">Abbrechen</button></form>` : '';
  // with a shooter selected, each goal cell shows her earlier goals (red) and saves (green)
  const hist = S.sel.n != null ? g.shots.filter(s => s.n === S.sel.n) : null;
  const cells = Array.from({length:NCELL}, (_, i) => {
    let ph = '';
    if (hist){ const a = agg(hist.filter(s => s.gz === i)); if (a.n) ph = `<span class="ph">${a.g ? `<i class="hg">${a.g}</i>` : ''}${a.s ? `<i class="hs">${a.s}</i>` : ''}</span>`; }
    const on = S.sel.gz === i;
    return `<button class="cell${on ? ' on' : ''}" data-act="cell" data-c="${i}" aria-label="${cellName(i)}" aria-pressed="${on}">${ph}</button>`;
  }).join('');
  const outer = OZN.map((nm, i) => { const m = hist ? hist.filter(s => s.r === 'M' && s.oz === i).length : 0; return `<button class="oz${ozPos(i)}" data-act="miss" data-o="${i}" aria-label="Vorbei: ${nm} – speichert sofort"><span>${ozLabel(i)}</span>${m ? `<i class="oh">${m}</i>` : ''}</button>`; });
  const zone = selZone();
  const g3 = !!S.pref3d;
  const rel3 = zone === '7M' ? [0, 7] : zone ? [S.sel.x / 10, S.sel.y / 10] : null;
  const bits = [];
  if (S.sel.n != null) bits.push(pShort(g, S.sel.n));
  if (S.sel.gz != null) bits.push(cellName(S.sel.gz));
  if (S.sel.gs) bits.push('Gegenstoß');
  if (S.sel.ev) bits.push('1vs1');
  if (S.sel.sh) bits.push('Schlag-Hüftwurf');
  const any = zone || S.sel.x != null || S.sel.kr || bits.length;
  const A = agg(g.shots);
  const dis = zone ? 'false' : 'true';
  return `
    <div>
      <div class="phead"><span class="t">Werferin</span><span class="ph-acts">${S.sel.n != null ? `<button class="linkbtn" data-act="wurfbild" data-n="${S.sel.n}">Wurfbild ›</button>` : '<span class="legend">Paraden / Würfe</span>'}<button class="linkbtn" data-act="roster">Kader</button><button class="linkbtn" data-act="addnum" aria-label="Rückennummer hinzufügen" aria-expanded="${S.addOpen}">+ Nr.</button></span></div>
      ${g.roster.length ? `<div class="nums">${nums}</div>` : '<p class="muted" style="margin:0">Noch keine Rückennummern: mit „+ Nr.“ hinzufügen.</p>'}${addForm}
    </div>
    <div${g3 ? ' class="g3cap"' : ''}>
      <div class="phead"><span class="t">Torzone</span><span class="ph-acts"><span class="legend">${g3 && rel3 ? `${ZONES[zone].s} · Torwinkel <b>${Math.round(shotAngle(rel3[0], rel3[1]))}°</b>` : hist ? `bisher #${S.sel.n}: <b style="color:var(--goal)">Tore</b> · <b style="color:var(--save)">gehalten</b>` : `außen = vorbei (${A.m}), speichert sofort`}</span><button class="linkbtn" data-act="t3d" aria-pressed="${g3}" aria-label="${g3 ? 'Tor flach anzeigen' : 'Tor in 3D anzeigen'}">${g3 ? 'Flach' : '3D'}</button></span></div>
      ${g3 ? figHTML('cap3d', {view: 'cap', shots: [], rel: rel3, selGz: S.sel.gz, hist: hist ? (zone ? hist.filter(s => s.z === zone) : hist) : []}, 'cap') : goalBox(cells, outer)}
    </div>
    <div class="summary" aria-live="polite">${zone ? `<b>${ZONES[zone].name}</b>` : `<span class="empty">${S.sel.kr ? 'Kreis: Wurfposition aufs Feld tippen' : 'Wurfposition aufs Feld tippen'}</span>`}${bits.map(b => `<span class="sep">·</span><span>${esc(b)}</span>`).join('')}<span class="end">${any ? `<button class="x" data-act="clearsel" aria-label="Auswahl löschen">✕</button>` : ''}</span></div>
    <div class="outcomes">
      <button class="out save" data-act="commit" data-r="S" aria-disabled="${dis}"><span>Gehalten</span><small>${A.s} Paraden</small></button>
      <button class="out goal" data-act="commit" data-r="G" aria-disabled="${dis}"><span>Tor</span><small>${A.g} Gegentore</small></button>
    </div>`;
}

/* ---------- analysis ---------- */
function renderStats(g){
  const sameOpp = Object.values(S.games).filter(x => normOpp(x.opp) === normOpp(g.opp));
  const scope = sameOpp.length > 1 ? S.scope : 'game';
  const games = scope === 'opp' ? sameOpp : [g];
  const base = [];
  for (const x of games) for (const s of x.shots) base.push(Object.assign({gd:x.date, gid:x.id}, s));
  const sh = base.filter(s => (S.f.h === 'all' || s.h === +S.f.h) && (S.f.k === 'all' || s.k === S.f.k));
  const kIds = [...new Set([...S.settings.keepers.map(k => k.id), ...base.map(s => s.k)])];
  const kOpts = [['all', 'Alle TW'], ...kIds.map(id => [id, id == null ? 'ohne Zuordnung' : kLabel(id)])];
  const seg = (label, act, opts, curV) => `<div class="seg" role="group" aria-label="${label}">${opts.map(([v, l]) => `<button class="${curV === v ? 'on' : ''}" data-act="${act}" data-v="${esc(v == null ? '' : v)}" aria-pressed="${curV === v}">${esc(l)}</button>`).join('')}</div>`;
  const filters = `<div class="filters">
      <div class="seg mode" role="tablist" aria-label="Auswertungsart">
        <button class="${S.sv === 'all' ? 'on' : ''}" data-act="sv" data-v="all" role="tab" aria-selected="${S.sv === 'all'}">Gesamtübersicht</button>
        <button class="${S.sv === 'player' ? 'on' : ''}" data-act="sv" data-v="player" role="tab" aria-selected="${S.sv === 'player'}">Pro Spielerin</button>
      </div>
      ${seg('Halbzeit filtern', 'fh', [['all','Beide HZ'],['1','1. HZ'],['2','2. HZ']], S.f.h)}
      ${seg('Torhüterin filtern', 'fk', kOpts, S.f.k)}
      ${sameOpp.length > 1 ? seg('Spiele', 'scope', [['game','Dieses Spiel'],['opp',`Alle ${sameOpp.length} vs. ${g.opp}`]], scope) : ''}
      <span class="tb-acts"><button class="btn" data-act="pic" ${base.length ? '' : 'disabled'}>Als Bild</button><button class="btn" data-act="xlsx" ${base.length ? '' : 'disabled'}>Excel</button></span>
    </div>`;
  if (S.sv === 'player') renderPlayer(g, sh, filters, scope, games.length);
  else renderOverview(g, sh, filters, scope, games.length);
}

const qCell = a => `<span class="q"><i style="--w:${a.p || 0}%"></i>${pctTxt(a)}</span>`;
function shotRow(s, showDate, withNr){
  const tags = [];
  if (withNr && noNr(s)) tags.push('ohne Nr.');
  if (noZone(s)) tags.push(s.r === 'M' ? 'ohne Zone' : 'ohne Torzone');
  return `<li><button class="srow" data-act="editshot" data-gid="${esc(s.gid)}" data-id="${esc(s.id)}"><span class="rd ${s.r}"></span><span class="z">${ZONES[s.z].s}</span>${withNr && s.n != null ? `<b>${esc(pShort(S.games[s.gid], s.n))}</b>` : ''}<span>${RES[s.r]}${s.gz != null ? ' · ' + cellName(s.gz) : ''}${s.oz != null ? ' · ' + OZN[s.oz] : ''}${s.gs ? ' · Gegenstoß' : ''}${s.ev ? ' · 1vs1' : ''}${s.sh ? ' · Schlag-Hüftwurf' : ''}</span>${tags.map(t => `<span class="tag">${t}</span>`).join('')}<span class="meta">${showDate ? deDate(s.gd, true) + ' · ' : ''}${s.h}. HZ · ${esc(s.k == null ? 'ohne TW' : kLabel(s.k))}</span><span class="ed">Bearbeiten ›</span></button></li>`;
}
const legendRow = tip => `<div class="legend-row"><span><i class="lg-s"></i>gehalten</span><span><i class="lg-g"></i>Tor</span><span><i class="lg-m"></i>vorbei</span><span><i class="lg-k"></i>Kreis</span><span>Paradenquote: <i class="sw good"></i>ab 40 % <i class="sw mid"></i>25–39 % <i class="sw bad"></i>unter 25 %</span>${tip ? `<span class="tip">${tip}</span>` : ''}</div>`;

function renderOverview(g, sh, filters, scope, nGames){
  const A = agg(sh), zs = zoneStats(sh);
  const showDate = scope === 'opp' && nGames > 1;
  const inc = sh.filter(s => noNr(s) || noZone(s)).sort(byTime);

  const byN = [...groupBy(sh, s => s.n == null ? '?' : String(s.n))].map(([n, l]) => {
    const a = agg(l); const zc = [...groupBy(l, s => s.z)].sort((x, y) => y[1].length - x[1].length)[0];
    return {n, a, top: zc ? ZONES[zc[0]].s + (l.length > 1 ? ` (${zc[1].length})` : '') : ''};
  }).sort((x, y) => y.a.all - x.a.all || y.a.g - x.a.g);
  const shooters = byN.length ? `<div class="tbl"><table><thead><tr><th>Nr.</th><th>Aufs Tor</th><th>Tore</th><th>Paraden</th><th>Quote</th><th>Vorbei</th><th>Meist von</th><th></th></tr></thead><tbody>${byN.map(r => r.n === '?'
      ? `<tr class="tap" data-act="goto" data-t="o-inc" tabindex="0"><td><span class="muted">ohne Nr.</span></td><td>${r.a.n}</td><td>${r.a.g}</td><td>${r.a.s}</td><td>${qCell(r.a)}</td><td>${r.a.m || ''}</td><td>${r.top}</td><td><span class="go">Nachtragen ›</span></td></tr>`
      : `<tr class="tap" data-act="toplayer" data-n="${r.n}" tabindex="0"><td class="nr">#${r.n}</td><td>${r.a.n}</td><td>${r.a.g}</td><td>${r.a.s}</td><td>${qCell(r.a)}</td><td>${r.a.m || ''}</td><td>${r.top}</td><td><span class="go">Wurfbild ›</span></td></tr>`).join('')}</tbody></table></div>`
    : '<p class="muted">Keine Würfe in dieser Auswahl.</p>';

  const zoneRows = ZORDER.filter(z => zs[z].all).map(z => `<tr><td>${ZONES[z].name}</td><td>${zs[z].n}</td><td>${zs[z].g}</td><td>${zs[z].s}</td><td>${qCell(zs[z])}</td><td>${zs[z].m || ''}</td></tr>`).join('');
  const zoneTbl = zoneRows ? `<div class="tbl"><table><thead><tr><th>Position</th><th>Aufs Tor</th><th>Tore</th><th>Paraden</th><th>Quote</th><th>Vorbei</th></tr></thead><tbody>${zoneRows}</tbody></table></div>` : '<p class="muted">Keine Würfe in dieser Auswahl.</p>';

  const kRows = [...groupBy(sh.filter(s => true), s => s.k)].map(([id, l]) => ({id, a:agg(l), a7:agg(l.filter(s => s.z === '7M'))})).sort((x, y) => y.a.n - x.a.n);
  const keepersTbl = kRows.length ? `<div class="tbl"><table><thead><tr><th>Torhüterin</th><th>Aufs Tor</th><th>Paraden</th><th>Quote</th><th>7m</th></tr></thead><tbody>${kRows.map(r => `<tr><td>${esc(r.id == null ? 'ohne Zuordnung' : kLabel(r.id))}</td><td>${r.a.n}</td><td>${r.a.s}</td><td>${qCell(r.a)}</td><td>${r.a7.n ? r.a7.s + '/' + r.a7.n : '–'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Noch keine Würfe.</p>';

  const sPos = agg(sh.filter(s => s.z !== '7M' && !s.gs)), sGs = agg(sh.filter(s => s.gs)), s7 = agg(sh.filter(s => s.z === '7M'));
  const sitTbl = `<div class="tbl"><table><thead><tr><th>Situation</th><th>Aufs Tor</th><th>Paraden</th><th>Quote</th><th>Vorbei</th></tr></thead><tbody>
    <tr><td>Positionsangriff</td><td>${sPos.n}</td><td>${sPos.s}</td><td>${qCell(sPos)}</td><td>${sPos.m || ''}</td></tr>
    <tr><td>Gegenstoß</td><td>${sGs.n}</td><td>${sGs.s}</td><td>${qCell(sGs)}</td><td>${sGs.m || ''}</td></tr>
    <tr><td>7-Meter</td><td>${s7.n}</td><td>${s7.s}</td><td>${qCell(s7)}</td><td>${s7.m || ''}</td></tr>
    ${[['Kreis', sh.filter(s => s.z === 'KM')], ['1vs1', sh.filter(s => s.ev)], ['Schlag-Hüftwurf', sh.filter(s => s.sh)]].map(([l, x]) => { const a = agg(x); return `<tr><td>${l}</td><td>${a.n}</td><td>${a.s}</td><td>${qCell(a)}</td><td>${a.m || ''}</td></tr>`; }).join('')}</tbody></table></div>`;

  const h1 = agg(sh.filter(s => s.h === 1)), h2 = agg(sh.filter(s => s.h === 2));

  main.innerHTML = `<div class="stats">
    ${filters}
    <section class="st-left">
      <div class="court-box">${courtSVG({id:'court-stats', shots:sh, mode:'heat', zs})}</div>
      ${legendRow('')}
    </section>
    <section class="st-right" data-scroll="r">
      <div class="card">
        <div class="kpis">
          <div class="kpi"><b>${A.n}</b><span>Aufs Tor</span></div>
          <div class="kpi"><b>${A.s}</b><span>Paraden</span></div>
          <div class="kpi"><b>${A.g}</b><span>Gegentore</span></div>
          <div class="kpi q"><b>${pctTxt(A)}</b><span>Quote</span></div>
        </div>
        <div class="halves"><span>Vorbei <b>${A.m}</b></span>${S.f.h === 'all' ? `<span>1. HZ <b>${h1.s}/${h1.n}</b> · ${pctTxt(h1)}</span><span>2. HZ <b>${h2.s}/${h2.n}</b> · ${pctTxt(h2)}</span>` : ''}</div>
      </div>
      <div class="card"><h3>Wurfbild Tor · alle Werferinnen</h3><div class="goalwrap">${goalHeat(sh, inc.length ? 'o-inc' : '')}</div>
        <p class="fine">Große Zahl = Tore, ✓ = gehalten, außen = vorbei</p></div>
      ${card3d(sh, 'o-w3', 'Außen &amp; Rückraum in 3D')}
      <div class="card"><h3>Werferinnen</h3>${shooters}</div>
      <div class="card"><h3>Nach Abwurfposition</h3>${zoneTbl}</div>
      <div class="card"><h3>Torhüterinnen</h3>${keepersTbl}</div>
      <div class="card"><h3>Situationen</h3>${sitTbl}</div>
      ${inc.length ? `<div class="card" id="o-inc"><h3>Unvollständige Würfe · ${inc.length}</h3><p class="fine" style="margin:0 0 6px">Antippen, um Werferin oder Torzone nachzutragen.</p><ul class="slist">${inc.map(s => shotRow(s, showDate, true)).join('')}</ul></div>` : ''}
      <div class="card"><h3>Export</h3>
        <div class="ex-row"><button class="btn" data-act="xlsx" ${sh.length ? '' : 'disabled'}>Excel: Wurfstatistik pro Position</button><button class="btn" data-act="pic" ${sh.length ? '' : 'disabled'}>Grafik als Bild</button><button class="btn" data-act="export" ${g.shots.length ? '' : 'disabled'}>CSV</button></div>
        <p class="fine">Excel und Bild folgen den Filtern oben (Halbzeit, Torhüterin, Spiele). CSV: alle Würfe dieses Spiels.</p>
        ${S.csv ? `<textarea class="csvbox" id="csvbox" readonly aria-label="CSV-Daten">${esc(S.csv)}</textarea><p class="fine">Text antippen, „Alles auswählen“ und kopieren.</p>` : ''}
      </div>
    </section>
  </div>`;
}

function renderPlayer(g, sh, filters, scope, nGames){
  const pgs = [...new Set(sh.map(s => s.gid))].map(id => S.games[id]).filter(Boolean);
  const nums = [...groupBy(sh.filter(s => s.n != null), s => s.n)].map(([n, l]) => ({n, c:l.length})).sort((a, b) => a.n - b.n);
  if (S.pn != null && !nums.some(x => x.n === S.pn)){ nums.push({n:S.pn, c:0}); nums.sort((a, b) => a.n - b.n); }   // keep the chosen player, even without shots in this selection
  if (S.pn == null){
    const best = nums.slice().sort((a, b) => b.c - a.c)[0];
    S.pn = best ? best.n : null; S.pz = null;
  }
  const picker = nums.length
    ? `<div class="ppick" role="group" aria-label="Spielerin wählen">${nums.map(x => { const ln = pLast(g, x.n, pgs); return `<button class="pchip${x.n === S.pn ? ' on' : ''}" data-act="pick" data-n="${x.n}" aria-pressed="${x.n === S.pn}" title="${esc(pFull(g, x.n, pgs))}"><b>${x.n}</b>${ln ? `<small class="pcn">${esc(ln)}</small>` : ''}<small>${x.c} W.</small></button>`; }).join('')}</div>`
    : '';
  if (S.pn == null){
    main.innerHTML = `<div class="stats">${filters}<section class="st-left">${picker}</section><section class="st-right" data-scroll="r"><div class="card"><h3>Pro Spielerin</h3><p class="muted">In dieser Auswahl gibt es noch keine Würfe mit Rückennummer. Wähle beim Erfassen die Nummer der Werferin aus, dann erscheint hier ihr Wurfbild.</p></div></section></div>`;
    return;
  }
  const her = sh.filter(s => s.n === S.pn);
  if (S.pz && !her.some(s => s.z === S.pz)) S.pz = null;
  const herZ = S.pz ? her.filter(s => s.z === S.pz) : her;
  const A = agg(her), Az = agg(herZ), zs = zoneStats(her);
  S.pzAvail = ZORDER.filter(z => zs[z].all);

  const posRows = ZORDER.filter(z => zs[z].all).map(z => {
    const a = zs[z], tc = topCell(her.filter(s => s.z === z));
    return `<tr class="tap${S.pz === z ? ' on' : ''}" data-act="pz" data-z="${z}" tabindex="0"><td>${ZONES[z].name}</td><td>${a.n}</td><td>${a.g}</td><td>${qCell(a)}</td><td>${a.m || ''}</td><td class="wrap">${tc ? `${tc.name} <span class="go">${tc.n}×</span>` : '–'}</td></tr>`;
  }).join('');
  const shots = herZ.slice().sort(byTime);
  const showDate = scope === 'opp' && nGames > 1;
  const list = shots.length ? `<ul class="slist">${shots.map(s => shotRow(s, showDate, false)).join('')}</ul>` : '<p class="muted">Keine Würfe in dieser Auswahl.</p>';
  const ctx = S.pz ? `von ${ZONES[S.pz].name}` : 'alle Abwurfpositionen';

  main.innerHTML = `<div class="stats">
    ${filters}
    <section class="st-left">
      ${picker}
      <div class="court-box">${courtSVG({id:'court-player', shots:her, mode:'player', zs, pz:S.pz})}</div>
      ${legendRow('Zone antippen = Wurfbild nur von dort')}
    </section>
    <section class="st-right" data-scroll="r">
      <div class="card"><div class="plh"><div class="pid"><div class="pnr">#${S.pn}</div>${plOf(g, S.pn, pgs) ? `<div class="pnm">${esc(pFullName(plOf(g, S.pn, pgs)))}</div>` : ''}</div>
        <div class="kpis">
          <div class="kpi"><b>${A.n}</b><span>Aufs Tor</span></div>
          <div class="kpi"><b>${A.g}</b><span>Tore</span></div>
          <div class="kpi"><b>${A.s}</b><span>Paraden</span></div>
          <div class="kpi q"><b>${pctTxt(A)}</b><span>Quote</span></div>
        </div></div>
        <div class="halves"><span>Vorbei <b>${A.m}</b></span><span>Gegenstoß <b>${agg(her.filter(s => s.gs)).all}</b></span><span>7m <b>${zs['7M'].s}/${zs['7M'].n}</b></span>${showDate ? `<span>aus ${nGames} Spielen</span>` : ''}</div>
      </div>
      ${has3d(S.pz) ? card3d(herZ, 'p-goal', `Wurfbild 3D · ${ctx}`, '<button class="btn sm" data-act="pz" data-z="">Alle Positionen</button>') : `<div class="card" id="p-goal"><div class="hrow"><h3>Wurfbild Tor · ${ctx}</h3>${S.pz ? `<button class="btn sm" data-act="pz" data-z="">Alle Positionen</button>` : ''}</div>
        <div class="goalwrap">${goalHeat(herZ, 'p-list')}</div>
        <p class="fine">Große Zahl = Tore, ✓ = gehalten, außen = vorbei · ${Az.n} aufs Tor${Az.m ? ', ' + Az.m + ' vorbei' : ''}</p></div>
      ${card3d(her, 'p-w3', 'Außen &amp; Rückraum in 3D')}`}
      <div class="card"><h3>Abwurfpositionen</h3>
        ${posRows ? `<div class="tbl"><table><thead><tr><th>Position</th><th>Aufs Tor</th><th>Tore</th><th>Quote</th><th>Vorbei</th><th>Häufigste Ecke</th></tr></thead><tbody>${posRows}</tbody></table></div>
        <p class="fine">Zeile antippen, um das Wurfbild nach Position zu filtern.</p>` : '<p class="muted">Keine Würfe in dieser Auswahl.</p>'}</div>
      <div class="card" id="p-list"><h3>Alle Würfe · ${ctx} · ${herZ.length}</h3>${list}</div>
    </section>
  </div>`;
}

function revealPick(){ const pk = main.querySelector('.ppick'), pc = pk && pk.querySelector('.pchip.on'); if (pc && (pc.offsetLeft < pk.scrollLeft || pc.offsetLeft + pc.offsetWidth > pk.scrollLeft + pk.clientWidth)) pk.scrollLeft = pc.offsetLeft - 8; }
function newGameCard(p){
  return `<section class="card"><h3>Neues Spiel</h3>
    <form class="form" data-form="newgame">
      <label>Gegner<input id="${p}-opp" name="opp" required maxlength="40" placeholder="Name des Gegners" autocomplete="off"></label>
      <label>Datum<input id="${p}-date" name="date" type="date" value="${todayISO()}"></label>
      <label class="wide">Rückennummern Gegner <span class="h">mit Leerzeichen getrennt, im Spiel mit + ergänzbar</span><input id="${p}-roster" name="roster" inputmode="numeric" placeholder="2 5 7 9 11 14 18 21" autocomplete="off"></label>
      <div class="act"><button class="btn primary" type="submit">Spiel anlegen</button></div>
    </form></section>`;
}

function renderSheet(){
  if (S.edit && !shotRef(S.edit.gid, S.edit.id)){ closeSheet(); return; }
  const mode = S.pic ? 'pic' : S.edit ? 'edit:' + S.edit.id : S.roster ? 'roster' : S.rvMap ? 'rvmap' : 'games';
  const prev = sheet.querySelector('.sheet-body'), st = prev && sheet.dataset.mode === mode ? prev.scrollTop : 0;
  sheet.dataset.mode = mode;
  sheet.innerHTML = S.pic ? picHTML() : S.edit ? editorHTML() : S.roster ? rosterSheetHTML() : S.rvMap ? rvMapHTML() : gamesSheetHTML();
  const nb = sheet.querySelector('.sheet-body'); if (nb) nb.scrollTop = st;
}
function shotRef(gid, id){ const g = S.games[gid]; if (!g) return null; const s = g.shots.find(x => x.id === id); return s ? {g, s} : null; }
function editorHTML(){
  const e = S.edit, {g} = shotRef(e.gid, e.id), d = e.d;
  const roster = [...new Set([...g.roster, ...(d.n != null ? [d.n] : [])])].sort((a, b) => a - b);
  const nums = `<button class="num${d.n == null ? ' on' : ''}" data-act="ed" data-f="n" data-v="" aria-pressed="${d.n == null}"><small class="o">ohne</small></button>`
    + roster.map(n => `<button class="num${d.n === n ? ' on' : ''}" data-act="ed" data-f="n" data-v="${n}" aria-pressed="${d.n === n}"><b>${n}</b></button>`).join('');
  const isM = d.r === 'M';
  const cells = Array.from({length:NCELL}, (_, i) => `<button class="cell${d.gz === i ? ' on' : ''}" data-act="ed" data-f="gz" data-v="${i}" aria-label="${cellName(i)}" aria-pressed="${d.gz === i}"${isM ? ' disabled' : ''}></button>`).join('');
  const outer = OZN.map((nm, i) => `<button class="oz${ozPos(i)}${d.oz === i ? ' on' : ''}" data-act="ed" data-f="oz" data-v="${i}" aria-label="Vorbei: ${nm}" aria-pressed="${d.oz === i}"><span>${ozLabel(i)}</span></button>`);
  const kOpts = S.settings.keepers.map(k => [k.id, kShort(k)]);
  if (!kOpts.some(([id]) => id === d.k)) kOpts.push([d.k == null ? '' : d.k, kLabel(d.k)]);
  const segE = (f, opts, curV) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button class="${curV === v ? 'on' : ''}" data-act="ed" data-f="${f}" data-v="${esc(v)}" aria-pressed="${curV === v}">${esc(l)}</button>`).join('')}</div>`;
  const court = courtSVG({id:'court-edit', shots:[], mode:'edit', zs:zoneStats([]), sel:{x:d.x, y:d.y}, selz: d.z === 'KM' ? zoneOf(d.x, d.y) : d.z});
  return `<div class="scrim" data-act="closesheet"></div>
  <aside class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div class="sheet-head"><div><h2 id="sheet-title">Wurf bearbeiten</h2><div class="sub">vs. ${esc(g.opp)} · ${deDate(g.date)}</div></div>
      <div class="ed-row"><button class="btn ghost" data-act="closesheet">Abbrechen</button><button class="btn primary" data-act="edsave">Speichern</button></div></div>
    <div class="sheet-body">
      <div class="ed-sec"><span class="lab">Ergebnis</span><div class="res3">${['S','G','M'].map(x => `<button class="${x}${d.r === x ? ' on' : ''}" data-act="ed" data-f="r" data-v="${x}" aria-pressed="${d.r === x}">${RES[x]}</button>`).join('')}</div></div>
      <div class="ed-sec"><span class="lab">Werferin</span><div class="nums">${nums}</div></div>
      <div class="ed-sec"><span class="lab">${isM ? 'Vorbei: wohin?' : 'Torzone'}</span>${goalBox(cells, outer)}</div>
      <div class="ed-sec"><span class="lab">Abwurfposition · ${ZONES[d.z].name}</span><div class="ed-court">${court}</div></div>
      <div class="sits">
        <button class="sit${d.z === '7M' ? ' on' : ''}" data-act="ed" data-f="p7" aria-pressed="${d.z === '7M'}">7-Meter</button>
        <button class="sit${d.gs ? ' on' : ''}" data-act="ed" data-f="gs" aria-pressed="${d.gs}">Gegenstoß</button>
        <button class="sit${d.z === 'KM' ? ' on' : ''}" data-act="ed" data-f="kr" aria-pressed="${d.z === 'KM'}">Kreis</button>
        <button class="sit${d.ev ? ' on' : ''}" data-act="ed" data-f="ev" aria-pressed="${!!d.ev}">1vs1</button>
        <button class="sit${d.sh ? ' on' : ''}" data-act="ed" data-f="sh" aria-pressed="${!!d.sh}">Schlag-Hüftwurf</button>
      </div>
      <div class="ed-row">${segE('h', [['1','1. HZ'],['2','2. HZ']], String(d.h))}${segE('k', kOpts, d.k == null ? '' : d.k)}</div>
      <div class="ed-row"><button class="btn danger" data-act="eddel">${e.del ? 'Wirklich löschen?' : 'Wurf löschen'}</button></div>
    </div>
  </aside>`;
}
function gamesSheetHTML(){
  const g = cur();
  const list = sortedGames();
  return `<div class="scrim" data-act="closesheet"></div>
  <aside class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div class="sheet-head"><h2 id="sheet-title">Spiele &amp; Team</h2><button class="btn" data-act="closesheet">Fertig</button></div>
    <div class="sheet-body">
      ${newGameCard('s')}
      ${g ? `<section class="card"><h3>Aktuelles Spiel</h3>
        <form class="form" data-form="editgame">
          <label>Gegner<input id="eg-opp" name="opp" maxlength="40" value="${esc(g.opp)}" autocomplete="off"></label>
          <label>Datum<input id="eg-date" name="date" type="date" value="${esc(g.date)}"></label>
          <div class="wide kad-line"><span>Kader: ${g.roster.length} Spielerinnen${g.roster.length ? `, ${g.roster.filter(n => (g.players || {})[n]).length} mit Namen` : ''}</span><button class="btn" type="button" data-act="roster">Kader bearbeiten</button></div>
          <div class="act"><button class="btn" type="submit">Übernehmen</button></div>
        </form>
        <p class="fine">Gleicher Gegnername in mehreren Spielen: In der Auswertung lassen sich alle Spiele gegen diesen Gegner zusammen ansehen.</p></section>` : ''}
      <section class="card"><h3>Gespeicherte Spiele</h3>
        ${list.length ? `<ul class="glist">${list.map(x => { const a = agg(x.shots); return `<li class="${x.id === S.currentId ? 'cur' : ''}">
          <button class="gopen" data-act="open" data-id="${x.id}"><span class="gd">${deDate(x.date, true)}</span><b>vs. ${esc(x.opp)}</b>${x.example ? '<span class="pill">Beispiel</span>' : ''}<span class="gq">${a.s}/${a.n} · ${pctTxt(a)}</span></button>
          <button class="btn ghost danger" data-act="del" data-id="${x.id}">${S.confirmDel === x.id ? 'Wirklich löschen?' : 'Löschen'}</button></li>`; }).join('')}</ul>` : `<p class="muted">${S.remoteDone ? 'Noch keine Spiele.' : 'Wird geladen …'}</p>`}
      </section>
      <section class="card"><h3>Torhüterinnen (eigenes Team)</h3>
        ${S.settings.keepers.map(k => `<div class="krow"><input id="k-nr-${esc(k.id)}" data-kf="nr" data-id="${esc(k.id)}" inputmode="numeric" maxlength="2" value="${k.nr}" aria-label="Rückennummer"><input id="k-name-${esc(k.id)}" data-kf="name" data-id="${esc(k.id)}" maxlength="24" value="${esc(k.name)}" placeholder="Name (optional)" aria-label="Name"><button class="btn ghost" data-act="kdel" data-id="${esc(k.id)}" ${S.settings.keepers.length < 2 ? 'disabled' : ''}>Entfernen</button></div>`).join('')}
        <button class="btn" data-act="kadd">+ Torhüterin</button>
        <p class="fine">Gilt für alle Spiele. Änderungen werden sofort gespeichert.</p>
      </section>
      ${alertsCardHTML()}
      ${ghCardHTML()}
      <section class="card"><h3>Datensicherung</h3>
        <p class="fine" style="margin:0 0 10px">${backupHint()}</p>
        <div class="ed-row"><button class="btn" data-act="backup">Sicherung speichern</button><button class="btn" data-act="restore">Sicherung laden</button></div>
        ${S.restoreMsg ? `<p class="fine" role="status">${esc(S.restoreMsg)}</p>` : ''}
      </section>
      <div class="syncline"><span class="sdot ${S.sync}" id="sdot2"></span><span id="synctext">${SYNC_TEXT[S.sync]}</span><span class="ver">Version ${APP_VERSION}</span></div>
    </div>
  </aside>`;
}

/* ================= actions ================= */
let toastT = null;
function toast(html){ toastEl.innerHTML = html; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, 1600); }
function showHint(){ const h = $('#hint'); if (!h) return; h.hidden = false; h.classList.remove('shake'); void h.offsetWidth; h.classList.add('shake'); clearTimeout(showHint.t); showHint.t = setTimeout(() => { h.hidden = true; }, 1500); }
function openSheet(){ S.sheet = true; S.edit = null; S.pic = null; S.roster = false; S.rvMap = false; S.confirmDel = null; S.restoreMsg = ''; sheet.dataset.mode = ''; renderSheet(); sheet.hidden = false; const b = sheet.querySelector('.sheet-head .btn'); if (b) b.focus(); }
function closeSheet(){ S.sheet = false; S.edit = null; S.pic = null; S.roster = false; S.rvMap = false; S.confirmDel = null; sheet.dataset.mode = ''; sheet.hidden = true; sheet.innerHTML = ''; }
function openEditor(gid, id){
  const r = shotRef(gid, id); if (!r) return;
  S.edit = {gid, id, d: clone(r.s), del: false}; S.sheet = true; sheet.dataset.mode = '';
  renderSheet(); sheet.hidden = false;
}
function editField(f, v){
  const e = S.edit; if (!e) return;
  const d = e.d;
  if (f === 'r'){ d.r = RES[v] ? v : d.r; if (d.r === 'M') d.gz = null; else d.oz = null; }
  else if (f === 'n') d.n = v === '' ? null : +v;
  else if (f === 'gz'){ if (d.r === 'M') return; const i = +v; d.gz = d.gz === i ? null : i; }
  else if (f === 'oz'){ const i = +v; d.r = 'M'; d.gz = null; d.oz = d.oz === i ? null : i; }
  else if (f === 'p7'){ if (d.z === '7M') d.z = zoneOf(d.x, d.y); else { d.z = '7M'; d.x = 0; d.y = 70; d.gs = false; d.ev = false; } }
  else if (f === 'ev'){ d.ev = !d.ev; if (d.ev && d.z === '7M') d.z = zoneOf(d.x, d.y); }
  else if (f === 'sh') d.sh = !d.sh;
  else if (f === 'kr') d.z = d.z === 'KM' ? zoneOf(d.x, d.y) : 'KM';
  else if (f === 'gs'){ d.gs = !d.gs; if (d.gs && d.z === '7M') d.z = zoneOf(d.x, d.y); }
  else if (f === 'h') d.h = v === '2' ? 2 : 1;
  else if (f === 'k') d.k = v === '' ? null : v;
  e.del = false;
  renderSheet();
}
function tapEditCourt(svg, ev){
  const r = svgXY(svg, ev); if (!r || !S.edit) return;
  const d = S.edit.d; d.x = r[0]; d.y = r[1];
  if (d.z !== 'KM') d.z = zoneOf(d.x, d.y);
  S.edit.del = false;
  renderSheet();
}
function saveEdit(){
  const e = S.edit, r = e && shotRef(e.gid, e.id); if (!r){ closeSheet(); return; }
  const d = clone(e.d);
  if (d.r === 'M') d.gz = null; else d.oz = null;
  if (d.z === '7M'){ d.x = 0; d.y = 70; d.gs = false; }
  delete d.gd; delete d.gid;
  r.g.shots[r.g.shots.indexOf(r.s)] = d;
  saveGame(r.g); closeSheet(); render();
  toast('Wurf gespeichert');
}
function deleteEdit(){
  const e = S.edit, r = e && shotRef(e.gid, e.id); if (!r){ closeSheet(); return; }
  if (!e.del){ e.del = true; renderSheet(); return; }
  r.g.shots = r.g.shots.filter(x => x.id !== e.id); (r.g.xs = r.g.xs || []).push(e.id);
  if (S.lastId === e.id) S.lastId = null;
  saveGame(r.g); closeSheet(); render();
  toast('Wurf gelöscht');
}

function svgXY(svg, e){
  const m = svg.getScreenCTM(); if (!m) return null;
  const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const p = pt.matrixTransform(m.inverse());
  return [Math.max(-W, Math.min(W, Math.round(p.x))), Math.max(1, Math.min(H, Math.round(p.y))), p];
}
function tapCourt(svg, e){
  const g = cur(); if (!g) return;
  const r = svgXY(svg, e); if (!r) return;
  const [x, y] = r;
  snap();
  S.sel = Object.assign({}, S.sel, {x, y, p7: false});
  keepAwake();
  renderMain();
}
function tapPlayerCourt(svg, e){
  const r = svgXY(svg, e); if (!r) return;
  const p = r[2];
  const avail = S.pzAvail || [];
  let z = zoneOf(r[0], r[1]);
  if (p.y > 68 && p.y < 80 && p.x > 3 && p.x < 34 && avail.includes('7M')) z = '7M';          // 7m-Beschriftung
  else if (p.y > 68 && p.y < 80 && p.x < -3 && p.x > -36 && avail.includes('KM')) z = 'KM';   // Kreis-Beschriftung
  else if (Math.hypot(p.x, p.y - 70) < 5 && avail.includes('7M')) z = '7M';
  if (!avail.includes(z)) z = null;          // tap where she never threw from: show all positions again
  if (S.pz === z) z = null;
  if (S.pz === z) return;
  S.pz = z;
  renderMain();
}

function selZone(){
  if (S.sel.p7) return '7M';
  if (S.sel.x == null) return null;
  return S.sel.kr ? 'KM' : zoneOf(S.sel.x, S.sel.y);
}
function commit(r, oz){
  const g = cur(); if (!g) return;
  const z = selZone();
  if (!z){ showHint(); return; }
  const s = {id:uid('s'), t:Date.now(), h:g.half, k:g.keeperId, x: z === '7M' ? 0 : S.sel.x, y: z === '7M' ? 70 : S.sel.y, z,
    n:S.sel.n == null ? null : S.sel.n, gz: r === 'M' || S.sel.gz == null ? null : S.sel.gz,
    oz: r === 'M' && Number.isInteger(oz) ? oz : null, r, gs:!!S.sel.gs, ev:!!S.sel.ev, sh:!!S.sel.sh};
  S.undo.push({t: 'shot', gid: g.id, id: s.id, sel: clone(S.sel)});
  g.shots.push(s); saveGame(g);
  S.lastId = s.id; S.sel = {}; S.addOpen = false;
  render();
  toast(`<span class="rd ${r}"></span>${RES[r]}${s.oz != null ? ' (' + OZN[s.oz] + ')' : ''} · ${ZONES[s.z].name}${s.n != null ? ' · ' + esc(pShort(g, s.n)) : ''}${r !== 'M' && s.gz == null ? ' · ohne Torzone' : ''}`);
  checkAlerts(g, s);
}

function deleteGame(id){
  delete S.games[id]; tomb.add(id); lsSet(K.tomb, [...tomb]);
  if (S.currentId === id) S.currentId = null;
  ensureCurrent(); persistLocal();
  queueRemote('games/' + id, () => null);
}

// returns 'saved' | 'declined' | 'fallback'
async function saveFile(filename, text, mime){
  if (DL){
    try { await DL.save({filename, data: text}); return 'saved'; }
    catch (e){ if (e && e.code === 'declined') return 'declined'; }
  }
  if (IN_CLAUDE) return 'fallback';                       // the claude.ai frame blocks other ways to save
  const blob = text instanceof Blob ? text : new Blob([text], {type: mime});
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare){   // iPad: share sheet → "In Dateien sichern"
    try {
      const file = new File([blob], filename, {type: mime});
      if (navigator.canShare({files:[file]})){ await navigator.share({files:[file], title: filename}); return 'saved'; }
    } catch (e){ if (e && e.name === 'AbortError') return 'declined'; }
  }
  try {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return 'saved';
  } catch (e){ return 'fallback'; }
}

function backupHint(){
  const last = lsGet(K.backup, 0);
  const when = last ? `Letzte Sicherung: ${deDate(new Date(last).toISOString().slice(0, 10))}.` : 'Noch keine Sicherung gespeichert.';
  return IN_CLAUDE ? `Speichert alle Spiele und Torhüterinnen als Datei, zum Beispiel für die Web-App. ${when}`
                   : ghOn() ? `Die Spiele werden über GitHub abgeglichen. Eine Sicherungsdatei ist zusätzlich möglich. ${when}`
                   : `Die Spiele liegen nur auf diesem Gerät. Nach jedem Spiel eine Sicherung speichern. ${when}`;
}
async function doBackup(){
  const data = {app:'handball-scoring', format:1, version:APP_VERSION, exported:new Date().toISOString(), settings:S.settings, games:sortedGames()};
  const text = JSON.stringify(data, null, 1);
  const res = await saveFile(`handball-sicherung-${todayISO()}.json`, text, 'application/json');
  if (res === 'saved'){ lsSet(K.backup, Date.now()); S.restoreMsg = ''; if (S.sheet) renderSheet(); toast('Sicherung gespeichert'); }
  else if (res === 'fallback'){ S.restoreMsg = 'Speichern ist hier nicht möglich.'; if (S.sheet) renderSheet(); }
}
function importBackup(obj){
  if (!obj || obj.app !== 'handball-scoring' || !Array.isArray(obj.games)) throw new Error('format');
  let added = 0, updated = 0, same = 0;
  for (const raw of obj.games){
    const g = normGame(raw); if (!g) continue;
    const have = S.games[g.id];
    if (tomb.delete(g.id)) lsSet(K.tomb, [...tomb]);
    if (have && have.updated >= g.updated){ same++; continue; }
    S.games[g.id] = g; if (have) updated++; else added++;
    queueRemote('games/' + g.id, () => S.games[g.id] ? clone(S.games[g.id]) : null);
  }
  const st = normSettings(obj.settings);
  if (st){
    const newer = st.updated > S.settings.updated, map = new Map(S.settings.keepers.map(k => [k.id, k]));
    let changed = false;
    for (const k of st.keepers) if (!map.has(k.id) || (newer && JSON.stringify(map.get(k.id)) !== JSON.stringify(k))){ map.set(k.id, k); changed = true; }
    if (newer && JSON.stringify(st.alerts) !== JSON.stringify(S.settings.alerts)) changed = true;
    if (changed){ S.settings = {keepers:[...map.values()], alerts: normAlerts(newer ? st.alerts : S.settings.alerts), updated: Math.max(st.updated, S.settings.updated, 1)}; lsSet(K.settings, S.settings); queueRemote('config/team', () => clone(S.settings)); }
  }
  persistLocal();
  if (!cur()) ensureCurrent();
  return {added, updated, same};
}
async function readBackupFile(file){
  try {
    const r = importBackup(JSON.parse(await file.text()));
    S.restoreMsg = `Sicherung geladen: ${r.added} ${r.added === 1 ? 'neues Spiel' : 'neue Spiele'}, ${r.updated} aktualisiert, ${r.same} schon vorhanden.`;
    toast(r.added + r.updated ? 'Sicherung geladen' : 'Keine neuen Spiele in der Sicherung');
  } catch (e){
    S.restoreMsg = 'Diese Datei ist keine Sicherung der Handball Scoring App.';
    toast('Datei nicht erkannt');
  }
  render();
}

async function doExport(){
  const g = cur(); if (!g || !g.shots.length) return;
  const rows = [['Datum','Gegner','Halbzeit','Torhüterin','Werferin','Name','Abwurfposition','Situation','1vs1','Schlag-Hüftwurf','Torzone','Ergebnis','x (m)','y (m)','Uhrzeit']];
  const m = v => (v / 10).toFixed(1).replace('.', ',');
  for (const s of g.shots){
    const t = new Date(s.t);
    rows.push([deDate(g.date), g.opp, s.h + '. HZ', s.k == null ? '' : kLabel(s.k), s.n == null ? '' : s.n, pFullName(plOf(g, s.n)), ZONES[s.z].name,
      s.z === '7M' ? '7-Meter' : s.gs ? 'Gegenstoß' : 'Positionsangriff', s.ev ? 'ja' : '', s.sh ? 'ja' : '', s.gz != null ? cellName(s.gz) : s.oz != null ? OZN[s.oz] : '', RES[s.r],
      m(s.x), m(s.y), s.t ? String(t.getHours()).padStart(2, '0') + ':' + String(t.getMinutes()).padStart(2, '0') : '']);
  }
  const text = rows.map(r => r.map(c => { const v = String(c); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';')).join('\r\n');
  const slug = (g.opp || 'spiel').toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'spiel';
  const fname = `wuerfe-${slug}-${g.date || todayISO()}.csv`;
  const fallback = () => { S.csv = text; renderMain(); const b = $('#csvbox'); if (b){ b.focus(); b.select(); } };
  const res = await saveFile(fname, '\ufeff' + text, 'text/csv');
  if (res === 'saved'){ toast('CSV exportiert'); return; }
  if (res === 'declined') return;
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(() => toast('CSV in die Zwischenablage kopiert')).catch(fallback);
  } else fallback();
}

function openPlayer(n){ S.view = 'stats'; S.sv = 'player'; S.pn = n; S.pz = null; S.csv = null; viewKey = ''; render(); }

document.addEventListener('click', e => {
  const t = e.target;
  const svg = t.closest && t.closest('svg#court');
  if (svg){ tapCourt(svg, e); return; }
  const svgP = t.closest && t.closest('svg#court-player');
  if (svgP){ tapPlayerCourt(svgP, e); return; }
  const svgE = t.closest && t.closest('svg#court-edit');
  if (svgE){ tapEditCourt(svgE, e); return; }
  const el = t.closest && t.closest('[data-act]');
  if (!el || el.disabled) return;
  const g = cur(), a = el.dataset.act;
  keepAwake();
  if (a.startsWith('alert') && alertAction(a, el)) return;
  if (a.startsWith('rv') && rvAction(a, el)) return;
  switch (a){
    case 'ghsync': ghSync(true); break;
    case 'ghoff': ghDisconnect(); break;
    case 'roster': S.sheet = true; S.edit = null; S.pic = null; S.rvMap = false; S.roster = true; S.confirmDel = null; sheet.dataset.mode = ''; renderSheet(); sheet.hidden = false; { const i = $('#padd-nr'); if (i && !g.roster.length) i.focus(); } break;
    case 'pdel': if (g){ const n = +el.dataset.n; if (!g.shots.some(s => s.n === n)){ g.roster = g.roster.filter(x => x !== n); if (g.players) delete g.players[n]; if (S.sel.n === n) S.sel.n = null; saveGame(g); renderSheet(); renderMain(); } } break;
    case 'pcopy': if (g){ const src = S.games[el.dataset.id]; if (src){ let c = 0; for (const k in src.players){ if (!(g.players || {})[k]){ setPlayer(g, +k, src.players[k].ln, src.players[k].fn, true); c++; } } saveGame(g); renderSheet(); renderMain(); toast(`${c} Namen übernommen`); } } break;
    case 'sheet': openSheet(); break;
    case 'closesheet': closeSheet(); break;
    case 'half': if (g){ g.half = +el.dataset.h; saveGame(g); render(); } break;
    case 'keeper': if (g){ g.keeperId = el.dataset.k; saveGame(g); render(); } break;
    case 'view': S.view = el.dataset.v; S.csv = null; render(); break;
    case 'num': { snap(); const n = +el.dataset.n; S.sel.n = S.sel.n === n ? null : n; renderMain(); break; }
    case 'addnum': S.addOpen = !S.addOpen; renderMain(); break;
    case 'cell': { snap(); const c = +el.dataset.c; S.sel.gz = S.sel.gz === c ? null : c; renderMain(); break; }
    case 'p7': snap(); if (S.sel.p7) S.sel.p7 = false; else { S.sel.p7 = true; S.sel.x = S.sel.y = null; S.sel.gs = false; S.sel.kr = false; S.sel.ev = false; } renderMain(); break;
    case 'gs': snap(); S.sel.p7 = false; S.sel.gs = !S.sel.gs; renderMain(); break;
    case 'kr': snap(); S.sel.p7 = false; S.sel.kr = !S.sel.kr; renderMain(); break;
    case 'ev': snap(); S.sel.p7 = false; S.sel.ev = !S.sel.ev; renderMain(); break;
    case 'sh': snap(); S.sel.sh = !S.sel.sh; renderMain(); break;
    case 'miss': commit('M', +el.dataset.o); break;
    case 'clearsel': snap(); S.sel = {}; renderMain(); break;
    case 'commit': commit(el.dataset.r); break;
    case 'wurfbild': openPlayer(+el.dataset.n); break;
    case 'undo': undoStep(); break;
    case 'pic': doPicture(); break;
    case 'picsave': if (S.pic) saveFile(S.pic.name, S.pic.blob, 'image/png').then(r => { if (r === 'saved') toast('Bild gespeichert'); else if (r === 'fallback') toast('Hier bitte das Bild lange antippen und sichern'); }); break;
    case 'xlsx': doExcel(); break;
    case 'editshot': openEditor(el.dataset.gid, el.dataset.id); break;
    case 'ed': editField(el.dataset.f, el.dataset.v); break;
    case 'edsave': saveEdit(); break;
    case 'eddel': deleteEdit(); break;
    case 'goto': { const n = document.getElementById(el.dataset.t); if (n) n.scrollIntoView({block:'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); break; }
    case 'sv': S.sv = el.dataset.v; S.pz = null; renderMain(); break;
    case 'fh': S.f.h = el.dataset.v; renderMain(); break;
    case 'fk': S.f.k = el.dataset.v === '' ? null : el.dataset.v; renderMain(); break;
    case 'scope': S.scope = el.dataset.v; renderMain(); break;
    case 'toplayer': openPlayer(+el.dataset.n); break;
    case 'pick': S.pn = +el.dataset.n; S.pz = null; renderMain(); break;
    case 'pz': S.pz = !el.dataset.z || S.pz === el.dataset.z ? null : el.dataset.z; renderMain();
      if (el.tagName === 'TR'){ const c = document.getElementById('p-goal'); if (c) c.scrollIntoView({block:'nearest'}); } break;
    case 'export': doExport(); break;
    case 'w3side': S.w3.side = el.dataset.v; renderMain(); break;
    case 'w3view': S.w3.view = el.dataset.v; renderMain(); break;
    case 'w3reset': delete S.w3.rot[el.dataset.k]; renderMain(); break;
    case 't3d': S.pref3d = !S.pref3d; lsSet('hbsa-test:v1:pref3d', S.pref3d); renderMain(); break;
    case 'backup': doBackup(); break;
    case 'restore': { const i = document.getElementById('restore-file'); if (i){ i.value = ''; i.click(); } break; }
    case 'open': S.currentId = el.dataset.id; S.sel = {}; S.undo = []; S.lastId = null; S.f = {h:'all', k:'all'}; S.scope = 'game'; S.pn = null; S.pz = null; S.csv = null; ensureCurrent(); persistLocal(); closeSheet(); render(); break;
    case 'del': if (S.confirmDel === el.dataset.id){ deleteGame(el.dataset.id); S.confirmDel = null; render(); } else { S.confirmDel = el.dataset.id; renderSheet(); } break;
    case 'kadd': S.settings.keepers.push({id:uid('k'), name:'', nr:Math.min(99, Math.max(0, ...S.settings.keepers.map(k => k.nr)) + 1)}); saveSettings(); render(); break;
    case 'kdel': if (S.settings.keepers.length > 1){ S.settings.keepers = S.settings.keepers.filter(k => k.id !== el.dataset.id); saveSettings(); ensureCurrent(); render(); } break;
  }
});

document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  const t = f.dataset.form, g = cur();
  if (rosterSubmit(t, f)) return;
  if (t === 'ghconnect'){ ghConnect(f.elements.repo.value, f.elements.token.value); return; }
  if (t === 'newgame'){
    const opp = f.elements.opp.value.trim(); if (!opp){ f.elements.opp.focus(); return; }
    const id = uid('g');
    const ng = {v:3, id, opp:opp.slice(0, 40), date:f.elements.date.value || todayISO(), roster:parseNums(f.elements.roster.value), half:1,
      keeperId:S.settings.keepers[0] ? S.settings.keepers[0].id : null, shots:[], created:Date.now(), updated:Date.now(), example:false, players:{}, xs:[]};
    S.games[id] = ng; S.currentId = id; S.sel = {}; S.undo = []; S.lastId = null; S.view = 'capture'; S.f = {h:'all', k:'all'}; S.scope = 'game'; S.pn = null; S.pz = null;
    saveGame(ng); closeSheet(); render();
    toast(`Spiel gegen ${esc(ng.opp)} angelegt`);
  } else if (t === 'addnum' && g){
    const n = parseInt(f.elements.nr.value, 10);
    if (Number.isInteger(n) && n >= 0 && n <= 99){ if (!g.roster.includes(n)){ g.roster.push(n); g.roster.sort((a, b) => a - b); saveGame(g); } snap(); S.sel.n = n; }
    S.addOpen = false; renderMain();
  } else if (t === 'editgame' && g){
    g.opp = (f.elements.opp.value.trim() || g.opp).slice(0, 40);
    g.date = f.elements.date.value || g.date;
    if (f.elements.roster) g.roster = parseNums(f.elements.roster.value);
    if (S.sel.n != null && !g.roster.includes(S.sel.n)) S.sel.n = null;
    saveGame(g); render(); toast('Spiel aktualisiert');
  }
});

document.addEventListener('input', e => { if (e.target.closest && e.target.closest('form[data-form="newgame"]')) S.formTouched = true; });
document.addEventListener('change', e => {
  const el = e.target;
  if (el.id === 'restore-file'){ if (el.files && el.files[0]) readBackupFile(el.files[0]); return; }
  if (rosterChange(el) || alertsChange(el) || rvChange(el)) return;
  if (!el.dataset || !el.dataset.kf) return;
  const k = S.settings.keepers.find(x => x.id === el.dataset.id); if (!k) return;
  if (el.dataset.kf === 'nr'){ const v = parseInt(el.value, 10); if (Number.isInteger(v) && v >= 0 && v <= 99) k.nr = v; else el.value = k.nr; }
  else k.name = el.value.trim().slice(0, 24);
  saveSettings(); renderBar(); if (S.view === 'stats') renderMain();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.sheet) closeSheet();
  rvKey(e);
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('tr.tap')){ e.preventDefault(); e.target.click(); }
});

/* keep the iPad awake during the match */
let wakeLock = null;
async function keepAwake(){
  try { if (!wakeLock && 'wakeLock' in navigator && document.visibilityState === 'visible'){ wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e){ wakeLock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); else if (pending.size && db && merged) flush(); });

/* ================= Kader der Gegnerinnen + Hinweise bei Torserien ================= */
// g.players = {"8": {ln: "Meier", fn: "Anna"}}  (per game; numbers stay in g.roster)
function normPlayers(o){
  const r = {};
  if (o && typeof o === 'object') for (const k in o){
    const n = +k, p = o[k] || {}, ln = String(p.ln || '').trim().slice(0, 30), fn = String(p.fn || '').trim().slice(0, 30);
    if (Number.isInteger(n) && n >= 0 && n <= 99 && (ln || fn)) r[n] = {ln, fn};
  }
  return r;
}
function normAlerts(a){
  a = a || {};
  const n = (v, d, lo, hi) => { v = parseInt(v, 10); return Number.isInteger(v) && v >= lo && v <= hi ? v : d; };
  return {on: a.on !== false, gk: n(a.gk, 6, 2, 20), pl: n(a.pl, 3, 2, 10)};
}
// names: from the game itself, else from another game in the selection (same opponent)
function plOf(g, n, games){
  if (n == null) return null;
  if (g && g.players && g.players[n]) return g.players[n];
  for (const x of games || []) if (x.players && x.players[n]) return x.players[n];
  return null;
}
const pLast = (g, n, games) => { const p = plOf(g, n, games); return p ? p.ln || p.fn : ''; };
const pFullName = p => p ? [p.fn, p.ln].filter(Boolean).join(' ') : '';
const pShort = (g, n, games) => n == null ? 'ohne Nr.' : `#${n}${pLast(g, n, games) ? ' ' + pLast(g, n, games) : ''}`;
const pFull = (g, n, games) => n == null ? 'ohne Nr.' : `#${n}${plOf(g, n, games) ? ' ' + pFullName(plOf(g, n, games)) : ''}`;

// one line of a pasted list: "8 Meier Anna", "8 Meier, Anna", "8<Tab>Meier<Tab>Anna" (last name first)
function parsePlayerLine(line){
  const m = String(line).trim().match(/^#?(\d{1,2})[\s.:)\-–]*(.*)$/); if (!m) return null;
  const n = +m[1], rest = m[2].trim();
  let ln = '', fn = '';
  if (rest.includes('\t')){ const p = rest.split('\t').map(x => x.trim()).filter(Boolean); ln = p[0] || ''; fn = p.slice(1).join(' '); }
  else if (rest.includes(',')){ const i = rest.indexOf(','); ln = rest.slice(0, i).trim(); fn = rest.slice(i + 1).trim(); }
  else { const p = rest.split(/\s+/).filter(Boolean); ln = p[0] || ''; fn = p.slice(1).join(' '); }
  return n <= 99 ? {n, ln: ln.slice(0, 30), fn: fn.slice(0, 30)} : null;
}
function setPlayer(g, n, ln, fn, keep){
  if (!g.players) g.players = {};
  if (!g.roster.includes(n)){ g.roster.push(n); g.roster.sort((a, b) => a - b); }
  const old = g.players[n] || {ln: '', fn: ''};
  const p = {ln: ln || (keep ? old.ln : ''), fn: fn || (keep ? old.fn : '')};
  if (p.ln || p.fn) g.players[n] = p; else delete g.players[n];
}
function rosterSheetHTML(){
  const g = cur(); if (!g) return '';
  if (!g.players) g.players = {};
  const cnt = {}; for (const s of g.shots) if (s.n != null) cnt[s.n] = (cnt[s.n] || 0) + 1;
  const nums = [...new Set([...g.roster, ...Object.keys(cnt).map(Number)])].sort((a, b) => a - b);
  const named = nums.filter(n => g.players[n]).length;
  const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]/g, '');
  const prev = sortedGames().filter(x => x.id !== g.id && key(x.opp) === key(g.opp) && Object.keys(x.players || {}).length);
  const rows = nums.map(n => { const p = g.players[n] || {ln: '', fn: ''}, c = cnt[n] || 0; return `<tr>
      <td class="kn">${n}</td>
      <td><input id="pl-ln-${n}" data-pf="ln" data-n="${n}" value="${esc(p.ln)}" maxlength="30" autocomplete="off" placeholder="Nachname" aria-label="Nachname #${n}"></td>
      <td><input id="pl-fn-${n}" data-pf="fn" data-n="${n}" value="${esc(p.fn)}" maxlength="30" autocomplete="off" placeholder="Vorname" aria-label="Vorname #${n}"></td>
      <td class="kc">${c ? c + ' W.' : '–'}</td>
      <td><button class="btn ghost" data-act="pdel" data-n="${n}" ${c ? 'disabled title="Hat schon Würfe in diesem Spiel"' : ''} aria-label="#${n} entfernen">Entfernen</button></td></tr>`; }).join('');
  return `<div class="scrim" data-act="closesheet"></div>
  <aside class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div class="sheet-head"><div><h2 id="sheet-title">Kader ${esc(g.opp)}</h2><div class="sub">${nums.length} Spielerinnen${nums.length ? `, ${named} mit Namen` : ''} · wird mit dem Spiel gespeichert</div></div><button class="btn primary" data-act="closesheet">Fertig</button></div>
    <div class="sheet-body">
      <section class="card"><h3>Spielerinnen</h3>
        ${nums.length ? `<table class="ktbl"><thead><tr><th>Nr.</th><th>Nachname</th><th>Vorname</th><th>Würfe</th><th></th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">Noch keine Spielerinnen. Unten einzeln eintragen oder eine Liste einfügen.</p>'}
        <form class="kadd" data-form="padd">
          <input id="padd-nr" name="nr" inputmode="numeric" pattern="[0-9]*" maxlength="2" placeholder="Nr." autocomplete="off" aria-label="Rückennummer">
          <input id="padd-ln" name="ln" maxlength="30" placeholder="Nachname" autocomplete="off" aria-label="Nachname">
          <input id="padd-fn" name="fn" maxlength="30" placeholder="Vorname" autocomplete="off" aria-label="Vorname">
          <button class="btn primary" type="submit">Hinzufügen</button>
        </form>
        <p class="fine">Namen werden beim Verlassen des Feldes gespeichert. Eine Nummer mit Würfen lässt sich nicht entfernen.</p>
      </section>
      <section class="card"><h3>Liste einfügen</h3>
        <form data-form="ppaste">
          <textarea id="ppaste-txt" name="txt" rows="5" placeholder="8 Meier Anna&#10;11 Fischer, Laura&#10;23 Richter Lea" aria-label="Kaderliste"></textarea>
          <div class="ed-row" style="margin-top:8px"><button class="btn" type="submit">Übernehmen</button></div>
        </form>
        <p class="fine">Eine Zeile pro Spielerin: Nummer, Nachname, Vorname – zum Beispiel aus dem Spielbericht kopiert. Bestehende Nummern bekommen die neuen Namen.</p>
      </section>
      ${prev.length ? `<section class="card"><h3>Aus früherem Spiel übernehmen</h3>${prev.slice(0, 3).map(x => `<div class="kprev"><span>vs. ${esc(x.opp)} · ${deDate(x.date, true)} · ${Object.keys(x.players).length} Namen</span><button class="btn" data-act="pcopy" data-id="${esc(x.id)}">Übernehmen</button></div>`).join('')}<p class="fine">Ergänzt fehlende Nummern und Namen, schon eingetragene Namen bleiben.</p></section>` : ''}
    </div>
  </aside>`;
}
function rosterChange(el){
  if (el.dataset.pf == null) return false;
  const g = cur(); if (!g) return true;
  if (!g.players) g.players = {};
  const n = +el.dataset.n, p = Object.assign({ln: '', fn: ''}, g.players[n]);
  p[el.dataset.pf] = el.value.trim().slice(0, 30); el.value = p[el.dataset.pf];
  if (p.ln || p.fn) g.players[n] = p; else delete g.players[n];
  saveGame(g); renderMain(); renderBar();
  return true;
}
function rosterSubmit(t, f){
  const g = cur(); if (!g) return false;
  if (t === 'padd'){
    const n = parseInt(f.elements.nr.value, 10);
    if (!Number.isInteger(n) || n < 0 || n > 99){ toast('Rückennummer 0–99 eintragen'); f.elements.nr.focus(); return true; }
    setPlayer(g, n, f.elements.ln.value.trim().slice(0, 30), f.elements.fn.value.trim().slice(0, 30), true);
    saveGame(g); renderSheet(); renderMain(); renderBar();
    const i = $('#padd-nr'); if (i) i.focus();
    toast(`${esc(pFull(g, n))} im Kader`);
    return true;
  }
  if (t === 'ppaste'){
    const list = String(f.elements.txt.value || '').split(/\r?\n/).map(parsePlayerLine).filter(Boolean);
    if (!list.length){ toast('Keine Zeile mit Rückennummer erkannt'); return true; }
    for (const p of list) setPlayer(g, p.n, p.ln, p.fn, true);
    saveGame(g); renderSheet(); renderMain(); renderBar();
    toast(`${list.length} ${list.length === 1 ? 'Spielerin' : 'Spielerinnen'} übernommen`);
    return true;
  }
  return false;
}

/* ---------- Hinweise: Tore in Folge ohne Parade ---------- */
// Counted since the last save; a shot wide ("vorbei") neither counts nor ends the run.
S.alerts = [];
function runOf(list){ let c = 0; for (let i = list.length - 1; i >= 0; i--){ const x = list[i]; if (x.r === 'S') break; if (x.r === 'G') c++; } return c; }
const streakK = (g, k) => k == null ? 0 : runOf(g.shots.filter(x => x.k === k).sort((a, b) => a.t - b.t));
const streakN = (g, n) => n == null ? 0 : runOf(g.shots.filter(x => x.n === n).sort((a, b) => a.t - b.t));
function checkAlerts(g, s){
  const A = S.settings.alerts; if (!A || !A.on || s.r !== 'G') return;
  if (s.k != null && streakK(g, s.k) === A.gk){
    const last = g.shots.filter(x => x.k === s.k && x.r === 'S').sort((a, b) => a.t - b.t).pop();
    const other = S.settings.keepers.find(k => k.id !== s.k);
    pushAlert({kind: 'gk', sid: s.id, gid: g.id, big: A.gk, title: `Tore in Folge gegen ${kLabel(s.k)}`,
      text: last ? `Letzte Parade: ${last.h}. HZ, ${hhmm(last.t)}` : `Noch keine Parade in diesem Spiel`,
      keeper: other && g.keeperId === s.k ? other.id : null});
  }
  if (s.n != null && streakN(g, s.n) === A.pl){
    const goals = g.shots.filter(x => x.n === s.n && x.r === 'G').sort((a, b) => a.t - b.t).slice(-A.pl);
    pushAlert({kind: 'pl', sid: s.id, gid: g.id, big: A.pl, n: s.n, title: `Tore von ${pFull(g, s.n)} ohne Parade`,
      text: [...goals.reduce((m, x) => { const t = `${ZONES[x.z].s} ${x.gz != null ? cellName(x.gz) : 'ohne Torzone'}`; m.set(t, (m.get(t) || 0) + 1); return m; }, new Map())].map(([t, c]) => c > 1 ? `${t} ${c}×` : t).join(' · ')});
  }
}
const hhmm = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ' Uhr'; };
function pushAlert(a){
  a.id = uid('a'); S.alerts.push(a); S.alerts = S.alerts.slice(-2); renderAlerts();   // at most two at a time
  setTimeout(() => dismissAlert(a.id), 30000);
}
function dismissAlert(id){ const n = S.alerts.length; S.alerts = S.alerts.filter(a => a.id !== id); if (S.alerts.length !== n) renderAlerts(); }
function renderAlerts(){
  const box = $('#alerts'); if (!box) return;
  S.alerts = S.alerts.filter(a => { const g = S.games[a.gid]; return g && g.shots.some(x => x.id === a.sid && x.r === 'G'); });   // undone or changed: gone
  box.innerHTML = S.alerts.map(a => `<div class="alert ${a.kind}" role="alert">
      <b class="ai">${a.big}</b>
      <div class="at"><h4>${esc(a.title)}</h4><p>${esc(a.text)}</p></div>
      <div class="aa">${a.keeper ? `<button class="btn" data-act="alertkeeper" data-id="${a.id}" data-k="${esc(a.keeper)}">Wechsel zu ${esc(kLabel(a.keeper))}</button>` : ''}${a.kind === 'pl' ? `<button class="btn" data-act="alertplayer" data-id="${a.id}" data-n="${a.n}">Wurfbild</button>` : ''}<button class="btn ok" data-act="alertok" data-id="${a.id}">OK</button></div>
    </div>`).join('');
}
function alertAction(a, el){
  const g = cur();
  if (a === 'alertok'){ dismissAlert(el.dataset.id); return true; }
  if (a === 'alertkeeper'){ dismissAlert(el.dataset.id); if (g){ g.keeperId = el.dataset.k; saveGame(g); render(); toast(`Jetzt im Tor: ${esc(kLabel(el.dataset.k))}`); } return true; }
  if (a === 'alertplayer'){ dismissAlert(el.dataset.id); openPlayer(+el.dataset.n); return true; }
  return false;
}
function alertsCardHTML(){
  const A = S.settings.alerts;
  return `<section class="card"><h3>Hinweise im Spiel</h3>
    <label class="tgl"><input type="checkbox" data-af="on"${A.on ? ' checked' : ''}> Hinweise bei Torserien anzeigen</label>
    <div class="arow"><span>Torhüterin: beim</span><input id="af-gk" data-af="gk" type="number" inputmode="numeric" min="2" max="20" value="${A.gk}" aria-label="Tore in Folge gegen eine Torhüterin"><span>. Tor in Folge ohne Parade</span></div>
    <div class="arow"><span>Werferin: beim</span><input id="af-pl" data-af="pl" type="number" inputmode="numeric" min="2" max="10" value="${A.pl}" aria-label="Tore einer Werferin"><span>. Tor ohne Parade</span></div>
    <p class="fine">Gezählt wird seit der letzten Parade, Würfe vorbei unterbrechen die Serie nicht. Solange die Serie läuft, zeigt ein roter Punkt an der Torhüterin oder der Nummer die Zahl der Tore.</p>
  </section>`;
}
function alertsChange(el){
  if (el.dataset.af == null) return false;
  const A = S.settings.alerts;
  if (el.dataset.af === 'on') A.on = el.checked;
  else { const lim = el.dataset.af === 'gk' ? [2, 20] : [2, 10], v = parseInt(el.value, 10); if (Number.isInteger(v) && v >= lim[0] && v <= lim[1]) A[el.dataset.af] = v; el.value = A[el.dataset.af]; }
  saveSettings(); renderBar(); renderMain();
  return true;
}

/* ================= Nachbereitung: a video clip for every shot ================= */
// Clips are named after the shooter and her shot count, e.g. "Meier_3.mp4" = 3rd shot of the player called Meier.
// Names come from the Kader (g.players); names missing there are tied to a number once and then added to the Kader.
// A clip can also be set by hand (shot.clip = file name).
// The video files stay on the computer: they are only read from the chosen folder, nothing is stored or uploaded.
const RV_SAMPLE = null;                                           // draft only: bundled sample clips
const VEXT = /\.(mp4|m4v|mov|webm)$/i;
const STOPW = new Set(['wurf', 'wurfnr', 'shot', 'clip', 'nr', 'nummer', 'no', 'video', 'szene']);
const nkey = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
const RVP = Object.assign({rate: 1, end: 'stop'}, lsGet('hbsa-test:v1:rv', {}));
S.rv = {files: new Map(), urls: new Map(), folder: '', gid: null, auto: new Set(), cur: null, play: false, reveal: false,
  f: {n: 'all', k: 'all', z: 'all', r: 'all', clip: false}, rate: [0.25, 0.5, 1].includes(RVP.rate) ? RVP.rate : 1, end: ['stop', 'loop', 'next'].includes(RVP.end) ? RVP.end : 'stop', M: null};
const rvSave = () => lsSet('hbsa-test:v1:rv', {rate: S.rv.rate, end: S.rv.end});
const PLAY = '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1 0l9 5-9 5z"/></svg>';

function parseClip(file){
  const base = file.replace(/\.[^.]+$/, '');
  const toks = base.replace(/(\p{L})(\d)/gu, '$1 $2').replace(/(\d)(\p{L})/gu, '$1 $2').split(/[^\p{L}\d]+/u).filter(Boolean);
  const isN = t => /^\d+$/.test(t), word = t => !isN(t) && !STOPW.has(nkey(t));
  const words = toks.filter(word), nums = toks.filter(isN);
  if (!words.length || !nums.length) return {file, ok: false, why: 'Name oder Wurfnummer fehlt im Dateinamen'};
  const idx = +nums[nums.length - 1], wi = toks.findIndex(word);
  const before = wi > 0 && isN(toks[wi - 1]) ? +toks[wi - 1] : null;    // "8_Meier_3": jersey number in front of the name
  const nr = nums.length === 2 && before != null && before <= 99 ? before : null;
  const name = words.map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  return {file, ok: idx > 0, why: idx > 0 ? '' : 'Wurfnummer 0 im Dateinamen', name, key: nkey(words.join('')), idx, nr};
}
function playerKeys(g){   // name keys from the Kader -> jersey number (last name alone only when it is unique)
  const m = new Map(), ln = new Map();
  for (const k in g.players){
    const p = g.players[k], n = +k;
    if (p.ln){ const lk = nkey(p.ln); ln.set(lk, ln.has(lk) ? null : n); }
    if (p.ln && p.fn){ m.set(nkey(p.fn + p.ln), n); m.set(nkey(p.ln + p.fn), n); }
    else if (p.fn) m.set(nkey(p.fn), n);
  }
  for (const [k, n] of ln) if (n != null && !m.has(k)) m.set(k, n);
  return m;
}
function byNr(g){
  const m = new Map();
  for (const s of [...g.shots].sort((a, b) => a.t - b.t)) if (s.n != null){ if (!m.has(s.n)) m.set(s.n, []); m.get(s.n).push(s); }
  return m;
}
function rvMatch(g){
  const R = {link: new Map(), loose: [], noClip: [], names: [], pi: new Map(), ignored: []};
  const nrs = byNr(g);
  for (const [n, l] of nrs) l.forEach((s, i) => R.pi.set(s.id, {i: i + 1, of: l.length}));
  if (S.rv.gid !== g.id || !S.rv.files.size){ R.noClip = g.shots.slice(); return R; }
  const nameNr = playerKeys(g);
  const taken = new Set();
  // set by hand (kept with the game): a file, or "-" = this shot has no clip
  for (const s of g.shots) if (s.clip && s.clip !== '-'){ const f = S.rv.files.get(s.clip.toLowerCase()); if (f && !taken.has(f.name)){ R.link.set(s.id, {f, manual: true}); taken.add(f.name); } }
  const ign = new Set((g.cx || []).map(n => n.toLowerCase()));
  const parsed = [...S.rv.files.values()].sort((a, b) => a.name.localeCompare(b.name, 'de', {numeric: true})).map(f => Object.assign(parseClip(f.name), {f}));
  const skipped = new Map();                               // ignored clips per name: later numbers move down
  for (const c of parsed) if (c.ok && ign.has(c.f.name.toLowerCase())){ if (!skipped.has(c.key)) skipped.set(c.key, []); skipped.get(c.key).push(c.idx); }
  for (const c of parsed){
    if (ign.has(c.f.name.toLowerCase())){ R.ignored.push(c); continue; }
    if (taken.has(c.f.name)) continue;
    if (!c.ok){ R.loose.push({c, why: c.why}); continue; }
    const nr = c.nr != null ? c.nr : nameNr.get(c.key);
    if (nr == null){ R.loose.push({c, why: `„${c.name}“ ist noch keiner Rückennummer zugeordnet`}); continue; }
    const l = (nrs.get(nr) || []).filter(s => s.clip !== '-');            // shots marked "kein Clip" are not counted
    const k = c.idx - (skipped.get(c.key) || []).filter(i => i < c.idx).length, s = l[k - 1];
    if (!s){ R.loose.push({c, why: l.length ? `#${nr} hat nur ${l.length} Würfe mit Clip` : `#${nr} hat keine Würfe in diesem Spiel`}); continue; }
    if (R.link.has(s.id) || s.clip){ R.loose.push({c, why: `Wurf ${(R.pi.get(s.id) || {}).i || k} von #${nr} hat schon einen Clip`}); continue; }
    R.link.set(s.id, {f: c.f, manual: false}); taken.add(c.f.name);
  }
  R.noClip = [...g.shots].sort((a, b) => a.t - b.t).filter(s => !R.link.has(s.id));
  const nm = new Map();
  for (const c of parsed){
    if (!c.ok || ign.has(c.f.name.toLowerCase())) continue;
    const e = nm.get(c.key) || {key: c.key, name: c.name, clips: 0, nr: c.nr != null ? c.nr : nameNr.has(c.key) ? nameNr.get(c.key) : null, fromFile: c.nr != null, kader: c.nr == null && nameNr.has(c.key)};
    e.clips++; nm.set(c.key, e);
  }
  R.names = [...nm.values()].map(e => Object.assign(e, {shots: e.nr != null ? (nrs.get(e.nr) || []).filter(s => s.clip !== '-').length : 0}));
  return R;
}
// names without a jersey number: take the one free number whose shot count equals the clip count
function rvAutoNames(g){
  const M = rvMatch(g), nrs = byNr(g), mapped = new Set(Object.keys(g.players).filter(k => g.players[k].ln).map(Number));
  const open = M.names.filter(e => e.nr == null);
  let free = [...nrs.keys()].filter(n => !mapped.has(n)), changed = false;
  for (const e of open){
    const cand = free.filter(n => nrs.get(n).length === e.clips);
    if (cand.length === 1 && !open.some(o => o !== e && o.clips === e.clips)){ setPlayer(g, cand[0], e.name, '', true); S.rv.auto.add(e.key); free = free.filter(n => n !== cand[0]); changed = true; }
  }
  if (changed) saveGame(g);
}
const FSA = typeof window.showDirectoryPicker === 'function';
const FDB = 'hbsa-test:v1:folders';
function fdb(){ return new Promise((res, rej) => { if (!window.indexedDB) return rej(new Error('no indexedDB')); const q = indexedDB.open(FDB, 1); q.onupgradeneeded = () => q.result.createObjectStore('h'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function fdbGet(k){ try { const db = await fdb(); return await new Promise((res, rej) => { const q = db.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => rej(q.error); }); } catch (e){ return null; } }
async function fdbSet(k, v){ try { const db = await fdb(); await new Promise((res, rej) => { const t = db.transaction('h', 'readwrite'), st = t.objectStore('h'); if (v == null) st.delete(k); else st.put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); return true; } catch (e){ return false; } }
async function readDir(dir, depth){
  const out = [];
  for await (const h of dir.values()){
    if (h.kind === 'file'){ if (VEXT.test(h.name)) out.push(await h.getFile()); }
    else if (h.kind === 'directory' && depth < 2) out.push(...await readDir(h, depth + 1));
  }
  return out;
}
async function openHandle(h, ask){   // ask: the user clicked, so the browser may show its permission question
  const g = cur(); if (!g) return false;
  try {
    let p = h.queryPermission ? await h.queryPermission({mode: 'read'}) : 'granted';
    if (p !== 'granted' && ask && h.requestPermission) p = await h.requestPermission({mode: 'read'});
    if (p !== 'granted'){ S.rv.saved = h; renderMain(); return false; }
    const files = await readDir(h, 0);
    if (cur() !== g) return false;
    S.rv.saved = h; rvSetFiles(files, h.name);
    await fdbSet(g.id, h);
    return true;
  } catch (e){
    S.rv.saved = null; fdbSet(g.id, null); renderMain();
    toast('Ordner nicht mehr gefunden – bitte neu wählen');
    return false;
  }
}
async function pickDir(){
  let h;
  try { h = await window.showDirectoryPicker({id: 'wurfbild-clips', mode: 'read'}); }
  catch (e){ if (e && e.name === 'AbortError') return; const i = $('#rv-dir'); if (i){ i.value = ''; i.click(); } return; }   // not allowed here: plain folder choice
  await openHandle(h, true);
}
function rvCheckSaved(g){   // once per game: a folder chosen earlier opens by itself, or with one click
  if (!FSA || S.rv.checked === g.id) return;
  S.rv.checked = g.id; S.rv.saved = null;
  fdbGet(g.id).then(h => {
    if (!h || cur() !== g || (S.rv.gid === g.id && S.rv.files.size)) return;
    S.rv.saved = h;
    (h.queryPermission ? h.queryPermission({mode: 'read'}) : Promise.resolve('prompt')).then(p => { if (p === 'granted') openHandle(h, false); else renderMain(); }, () => renderMain());
  });
}
function rvSetFiles(list, label){
  const v = $('#rv-vid'); if (v){ v.pause(); v.removeAttribute('src'); v.dataset.src = ''; v.load(); }   // let go of the old file before it is released
  for (const u of S.rv.urls.values()) URL.revokeObjectURL(u);
  S.rv.urls.clear(); S.rv.files = new Map(); S.rv.auto = new Set();
  for (const f of list) if (VEXT.test(f.name)) S.rv.files.set(f.name.toLowerCase(), f.url ? {name: f.name, url: f.url} : {name: f.name, file: f});
  const g = cur(); S.rv.gid = g ? g.id : null; S.rv.folder = label || '';
  if (!S.rv.files.size){ toast('Keine Videodateien gefunden (mp4, mov, m4v, webm)'); renderMain(); return; }
  if (g) rvAutoNames(g);
  S.rv.play = false; renderMain();
  const M = S.rv.M; toast(`${S.rv.files.size} Clips geladen · ${M ? M.link.size : 0} Würfen zugeordnet`);
}
function clipURL(f){
  if (f.url) return f.url;
  let u = S.rv.urls.get(f.name);
  if (!u){ u = URL.createObjectURL(f.file); S.rv.urls.set(f.name, u); }
  return u;
}
async function filesFromDrop(dt){
  const entries = dt.items ? [...dt.items].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean) : [];
  if (!entries.length) return {files: [...(dt.files || [])], label: ''};
  const out = []; let label = '';
  const readAll = dir => new Promise(res => { const r = dir.createReader(), acc = []; const step = () => r.readEntries(es => { if (!es.length) return res(acc); acc.push(...es); step(); }, () => res(acc)); step(); });
  const walk = async (e, d) => {
    if (e.isFile) await new Promise(r => e.file(f => { out.push(f); r(); }, () => r()));
    else if (e.isDirectory && d < 3){ if (!label) label = e.name; for (const c of await readAll(e)) await walk(c, d + 1); }
  };
  for (const e of entries) await walk(e, 0);
  return {files: out, label};
}

const who = (g, s) => pShort(g, s.n);
const where = s => s.gz != null ? cellName(s.gz) : s.oz != null ? OZN[s.oz] : 'ohne Torzone';
const clock = t => { if (!t) return ''; const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0') + ' Uhr'; };
function rvList(g, M){
  const f = S.rv.f;
  return [...g.shots].sort((a, b) => a.t - b.t).filter(s => (f.n === 'all' || String(s.n) === f.n) && (f.k === 'all' || s.k === f.k)
    && (f.z === 'all' || s.z === f.z) && (f.r === 'all' || s.r === f.r) && (!f.clip || M.link.has(s.id)));
}
function reviewSkeleton(g){
  return `<div class="rev" data-gid="${esc(g.id)}">
    <section class="rv-side">
      <div class="card rv-clips" id="rv-clips"></div>
      <div class="card rv-list"><div id="rv-filt"></div><div class="rv-rows" id="rv-rows" data-scroll="rv" role="listbox" aria-label="Würfe"></div></div>
    </section>
    <section class="rv-main card">
      <div class="rv-head" id="rv-head"></div>
      <div class="rv-vbox"><video id="rv-vid" controls playsinline preload="auto"></video><div class="rv-empty" id="rv-vmsg" hidden></div></div>
      <div class="rv-ctrl" id="rv-ctrl"></div>
    </section>
    <section class="rv-info" id="rv-info"></section>
    <input type="file" id="rv-dir" webkitdirectory multiple hidden>
    <input type="file" id="rv-files" accept="video/*,.mp4,.m4v,.mov,.webm" multiple hidden>
  </div>`;
}
function renderReview(g){
  let root = main.querySelector('.rev');
  if (!root || root.dataset.gid !== g.id){
    main.innerHTML = reviewSkeleton(g);
    const v = $('#rv-vid');
    v.addEventListener('ended', () => { if (S.rv.end === 'next') rvStep(1, true); });
    v.addEventListener('loadedmetadata', () => { v.playbackRate = S.rv.rate; });
    v.addEventListener('error', () => { if (!v.getAttribute('src')) return; const m = $('#rv-vmsg'); m.dataset.err = v.dataset.src; m.hidden = false; m.innerHTML = '<b>Clip lässt sich nicht abspielen</b><span>Das Videoformat wird von diesem Browser nicht unterstützt. Am sichersten: Clips als MP4 (H.264) exportieren.</span>'; });
  }
  if (S.rv.gid && S.rv.gid !== g.id){ S.rv.files = new Map(); S.rv.gid = null; }
  rvCheckSaved(g);
  const M = rvMatch(g); S.rv.M = M;
  const list = rvList(g, M);
  if (!list.some(s => s.id === S.rv.cur)) S.rv.cur = list.length ? list[0].id : null;
  const s = g.shots.find(x => x.id === S.rv.cur) || null;
  $('#rv-clips').innerHTML = rvClipsHTML(g, M);
  $('#rv-filt').innerHTML = rvFiltHTML(g, M, list);
  $('#rv-rows').innerHTML = rvRowsHTML(g, M, list);
  $('#rv-head').innerHTML = s ? rvHeadHTML(g, M, s) : '<div class="rv-t"><h2>Nachbereitung</h2><span class="rv-sub">Kein Wurf in dieser Auswahl</span></div>';
  $('#rv-ctrl').innerHTML = rvCtrlHTML(list, s);
  $('#rv-info').innerHTML = s ? rvInfoHTML(g, s) : '';
  rvVideo(M, s);
  if (S.rv.reveal){ S.rv.reveal = false; const r = main.querySelector('.rv-row.on'); if (r) r.scrollIntoView({block: 'nearest'}); }
}
const keepNote = () => FSA ? 'Chrome und Edge merken sich den Ordner für dieses Spiel.' : 'In diesem Browser wählst du den Ordner nach jedem Neustart neu. Chrome oder Edge merken ihn sich.';
function rvClipsHTML(g, M){
  const n = S.rv.gid === g.id ? S.rv.files.size : 0;
  if (!n && S.rv.saved) return `<div class="hrow"><h3>Clips</h3></div>
    <p class="muted">Ordner „${esc(S.rv.saved.name)}“ ist für dieses Spiel gemerkt.</p>
    <div class="rv-btns"><button class="btn primary" data-act="rvreopen">Ordner öffnen</button><button class="btn ghost" data-act="rvdir">Anderer Ordner</button></div>
    <p class="fine">Der Browser fragt einmal nach der Erlaubnis, den Ordner zu lesen. Deine Korrekturen sind mit dem Spiel gespeichert.</p>`;
  if (!n) return `<div class="hrow"><h3>Clips</h3></div>
    <p class="muted">Ordner mit den Clips dieses Spiels wählen. Die Videos bleiben auf deinem Rechner, nichts wird hochgeladen.</p>
    <div class="rv-btns"><button class="btn primary" data-act="rvdir">Ordner wählen</button><button class="btn ghost" data-act="rvfiles">Dateien wählen</button></div>
    ${RV_SAMPLE ? '<button class="btn wide" data-act="rvdemo">Beispiel-Clips laden</button>' : ''}
    <p class="fine">Oder den Ordner hierher ziehen. „Meier_3.mp4“ heißt: 3. Wurf der Spielerin Meier. ${keepNote()}</p>`;
  const tot = g.shots.length, k = M.link.size, warn = [];
  if (M.loose.length) warn.push(`${M.loose.length} ${M.loose.length === 1 ? 'Clip' : 'Clips'} ohne Wurf`);
  const au = M.names.filter(e => S.rv.auto.has(e.key)).length;
  if (au) warn.push(`${au} ${au === 1 ? 'Name' : 'Namen'} automatisch zugeordnet`);
  if (M.names.some(e => e.nr == null)) warn.push('Namen ohne Rückennummer');
  return `<div class="hrow"><h3>Clips</h3><button class="linkbtn" data-act="rvdir">Anderer Ordner</button></div>
    <div class="rv-folder"><b>${esc(S.rv.folder || 'Ausgewählte Dateien')}</b><span>${n} Clips</span></div>
    <div class="rv-meter" role="img" aria-label="${k} von ${tot} Würfen mit Clip"><span style="width:${tot ? Math.round(100 * k / tot) : 0}%"></span></div>
    <p class="rv-stat"><b>${k}</b> von ${tot} Würfen mit Clip${M.noClip.length ? ` · ${M.noClip.length} ohne` : ''}</p>
    ${warn.length ? `<p class="rv-warn">${warn.join(' · ')}</p>` : ''}
    <button class="btn ${warn.length || M.noClip.length ? 'primary' : 'ghost'} wide" data-act="rvmap">Zuordnung prüfen</button>
    <p class="fine" style="margin:8px 0 0">${S.rv.saved && S.rv.saved.name === S.rv.folder ? 'Ordner für dieses Spiel gemerkt. ' : ''}Korrekturen werden mit dem Spiel gespeichert.</p>`;
}
function rvFiltHTML(g, M, list){
  const f = S.rv.f, nrs = byNr(g);
  const opt = (v, l, c) => `<option value="${esc(v)}"${String(c) === String(v) ? ' selected' : ''}>${esc(l)}</option>`;
  const ks = S.settings.keepers.filter(k => g.shots.some(s => s.k === k.id));
  return `<div class="rv-fr">
      <label>Werferin<select data-rvf="n">${opt('all', 'Alle', f.n)}${[...nrs.keys()].sort((a, b) => a - b).map(n => opt(n, `${pShort(g, n)} (${nrs.get(n).length})`, f.n)).join('')}</select></label>
      <label>Torfrau<select data-rvf="k">${opt('all', 'Alle', f.k)}${ks.map(k => opt(k.id, kShort(k), f.k)).join('')}</select></label>
      <label>Position<select data-rvf="z">${opt('all', 'Alle', f.z)}${ZORDER.filter(z => g.shots.some(s => s.z === z)).map(z => opt(z, ZONES[z].name, f.z)).join('')}</select></label>
    </div>
    <div class="seg rv-rseg" role="group" aria-label="Ergebnis">${[['all', 'Alle'], ['G', 'Tore'], ['S', 'Gehalten'], ['M', 'Vorbei']].map(([v, l]) => `<button class="${f.r === v ? 'on' : ''}" data-act="rvr" data-v="${v}" aria-pressed="${f.r === v}">${l}</button>`).join('')}</div>
    <div class="rv-cnt"><span>${list.length} ${list.length === 1 ? 'Wurf' : 'Würfe'}</span>${S.rv.files.size ? `<label><input type="checkbox" data-rvf="clip"${f.clip ? ' checked' : ''}> nur mit Clip</label>` : ''}</div>`;
}
function rvRowsHTML(g, M, list){
  if (!list.length) return '<p class="muted" style="padding:8px">Keine Würfe für diese Filter.</p>';
  const all = [...g.shots].sort((a, b) => a.t - b.t), no = new Map(all.map((s, i) => [s.id, i + 1]));
  let h = 0;
  return list.map(s => {
    const sep = s.h !== h ? (h = s.h, `<div class="rv-sep">${s.h}. Halbzeit</div>`) : '';
    const l = M.link.get(s.id), pi = M.pi.get(s.id), on = s.id === S.rv.cur;
    return `${sep}<button class="rv-row${on ? ' on' : ''}" data-act="rvsel" data-id="${esc(s.id)}" role="option" aria-selected="${on}">
      <span class="rv-no">${no.get(s.id)}</span><span class="rd ${s.r}" title="${RES[s.r]}"></span>
      <span class="rv-who"><b>${esc(who(g, s))}</b><small>${pi ? `Wurf ${pi.i}/${pi.of} · ` : ''}${ZONES[s.z].s} · ${esc(where(s))}</small></span>
      ${l ? `<span class="rv-c ok" title="Clip: ${esc(l.f.name)}">${PLAY}</span>` : S.rv.files.size ? '<span class="rv-c">kein Clip</span>' : ''}</button>`;
  }).join('');
}
function rvHeadHTML(g, M, s){
  const pi = M.pi.get(s.id), l = M.link.get(s.id);
  const meta = [where(s), s.h + '. Halbzeit', 'Torfrau ' + kLabel(s.k), s.gs && 'Gegenstoß', s.ev && '1vs1', s.sh && 'Schlag-Hüftwurf', clock(s.t)].filter(Boolean);
  return `<div class="rv-t"><h2>${esc(pFull(g, s.n))}</h2><span class="rv-sub">${pi ? `Wurf ${pi.i} von ${pi.of} · ` : ''}${ZONES[s.z].name}</span></div>
    <span class="rv-res ${s.r}">${RES[s.r]}</span>
    <div class="rv-meta">${meta.map(t => `<span>${esc(t)}</span>`).join('')}</div>
    ${rvClipCtl(g, M, s)}`;
}
function rvClipCtl(g, M, s){
  if (!S.rv.files.size || S.rv.gid !== g.id) return '';
  const l = M.link.get(s.id), cur = s.clip || '', owner = new Map();
  for (const [sid, x] of M.link) owner.set(x.f.name, sid);
  const label = sid => { const o = g.shots.find(x => x.id === sid), pi = M.pi.get(sid); return o ? `${pShort(g, o.n)}${pi ? ' Wurf ' + pi.i : ''}` : ''; };
  const files = [...S.rv.files.values()].map(f => f.name).sort((a, b) => a.localeCompare(b, 'de', {numeric: true}));
  const opt = (v, t) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`;
  return `<div class="rv-clipsel"><label for="rvc-sel">Clip</label><select id="rvc-sel" data-rvc="${esc(s.id)}">
      ${opt('', l && !l.manual ? 'Automatisch: ' + l.f.name : 'Automatisch (keiner gefunden)')}
      ${opt('-', 'Kein Clip – beim Zählen überspringen')}
      ${files.map(n => { const o = owner.get(n); return opt(n, n + (o && o !== s.id ? ' · jetzt bei ' + label(o) : '')); }).join('')}
    </select>${cur ? `<span class="rv-hand">${cur === '-' ? 'ohne Clip, von Hand' : 'von Hand gewählt'}</span>` : ''}</div>`;
}
function rvCtrlHTML(list, s){
  const i = s ? list.findIndex(x => x.id === s.id) : -1;
  return `<div class="rv-nav"><button class="btn ghost" data-act="rvstep" data-d="-1"${i > 0 ? '' : ' disabled'}>‹ Vorheriger</button><button class="btn ghost" data-act="rvreplay">Von vorn</button><button class="btn primary" data-act="rvstep" data-d="1"${i >= 0 && i < list.length - 1 ? '' : ' disabled'}>Nächster ›</button></div>
    <div class="seg" role="group" aria-label="Tempo">${[[0.25, '¼×'], [0.5, '½×'], [1, '1×']].map(([v, l]) => `<button class="${S.rv.rate === v ? 'on' : ''}" data-act="rvrate" data-v="${v}" aria-pressed="${S.rv.rate === v}">${l}</button>`).join('')}</div>
    <div class="seg" role="group" aria-label="Am Clip-Ende">${[['stop', 'Stopp'], ['loop', 'Schleife'], ['next', 'Weiter']].map(([v, l]) => `<button class="${S.rv.end === v ? 'on' : ''}" data-act="rvend" data-v="${v}" aria-pressed="${S.rv.end === v}">${l}</button>`).join('')}</div>
    <p class="rv-keys">Tasten: <kbd>↑</kbd> <kbd>↓</kbd> Wurf · <kbd>Leertaste</kbd> Start/Pause · <kbd>←</kbd> <kbd>→</kbd> 2 s · <kbd>,</kbd> <kbd>.</kbd> Einzelbild · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> Tempo · <kbd>R</kbd> von vorn</p>`;
}
function rvInfoHTML(g, s){
  const her = s.n != null ? g.shots.filter(x => x.n === s.n) : [s];
  const goal = s.gz != null || s.oz != null ? figHTML('rv-goal', {view: 'werf', side: sideOf(s.z), shots: [s]}, 'rvg') : '<p class="muted">Für diesen Wurf ist keine Torzone erfasst.</p>';
  return `<div class="card rv-fig"><h3>Abwurfposition</h3><div class="court-box">${courtSVG({id: 'court-rev', shots: her, mode: 'review', zs: zoneStats([]), cur: s})}</div>
      <p class="fine">${her.length > 1 ? `Blass: ihre ${her.length - 1} anderen Würfe` : ZONES[s.z].name}</p></div>
    <div class="card rv-fig"><h3>Aus Sicht der Werferin</h3>${goal}<p class="fine">${esc(where(s))} · ${RES[s.r]}</p></div>`;
}
function rvVideo(M, s){
  const v = $('#rv-vid'), msg = $('#rv-vmsg'); if (!v) return;
  const l = s && M.link.get(s.id), url = l ? clipURL(l.f) : '';
  if (v.dataset.src !== url){
    v.dataset.src = url;
    if (url){ v.src = url; v.load(); } else { v.pause(); v.removeAttribute('src'); v.load(); }
  }
  v.hidden = !url; v.loop = S.rv.end === 'loop'; v.defaultPlaybackRate = S.rv.rate; v.playbackRate = S.rv.rate;
  if (url){ if (msg.dataset.err !== url){ msg.hidden = true; delete msg.dataset.err; } }
  else {
    msg.hidden = false;
    msg.innerHTML = !S.rv.files.size && S.rv.saved
      ? `<b>Ordner „${esc(S.rv.saved.name)}“</b><span>Für dieses Spiel gemerkt. Ein Klick, dann sind alle Clips wieder da – mit deinen Korrekturen.</span><div class="rv-btns"><button class="btn" data-act="rvreopen">Ordner öffnen</button></div>`
      : !S.rv.files.size
      ? `<b>Clips verknüpfen</b><span>Wähle den Ordner mit den Clips dieses Spiels. Die Zuordnung zu den Würfen passiert automatisch über die Dateinamen.</span><div class="rv-btns"><button class="btn" data-act="rvdir">Ordner wählen</button>${RV_SAMPLE ? '<button class="btn ghost" data-act="rvdemo">Beispiel-Clips laden</button>' : ''}</div>`
      : s && s.clip === '-' ? `<b>Ohne Clip</b><span>Für diesen Wurf hast du „Kein Clip“ gewählt. Ändern kannst du das oben bei „Clip“.</span>`
      : s ? `<b>Kein Clip für diesen Wurf</b><span>Im Ordner gibt es keine Datei, die zu ${esc(who(cur(), s))} passt. Wähle oben bei „Clip“ die richtige Datei.</span><button class="btn" data-act="rvmap">Zuordnung prüfen</button>` : '';
  }
  if (url && S.rv.play){ S.rv.play = false; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
}
function rvStep(d, auto){
  const g = cur(); if (!g) return;
  const M = S.rv.M || rvMatch(g), list = rvList(g, M);
  let i = list.findIndex(s => s.id === S.rv.cur);
  for (let j = i + d; j >= 0 && j < list.length; j += d){ if (!auto || M.link.has(list[j].id)){ i = j; break; } if (auto && j === list.length - 1) return; }
  if (!list[i] || list[i].id === S.rv.cur) return;
  S.rv.cur = list[i].id; S.rv.play = true; S.rv.reveal = true; renderMain();
}
function rvMapHTML(){
  const g = cur(); if (!g) return '';
  const M = rvMatch(g), nrs = byNr(g), all = [...g.shots].sort((a, b) => a.t - b.t);
  const opt = (v, l, c) => `<option value="${esc(v)}"${String(c) === String(v) ? ' selected' : ''}>${esc(l)}</option>`;
  const nums = [...nrs.keys()].sort((a, b) => a - b);
  const rows = M.names.map(e => {
    const st = e.nr == null ? '<span class="rv-bad">offen</span>' : e.clips === e.shots ? `<span class="rv-ok">passt</span>${S.rv.auto.has(e.key) ? '<span class="rv-auto">automatisch · bitte prüfen</span>' : ''}`
      : `<span class="rv-bad">${e.clips} ${e.clips === 1 ? 'Clip' : 'Clips'}, ${e.shots} ${e.shots === 1 ? 'Wurf' : 'Würfe'}</span>${S.rv.auto.has(e.key) ? '<span class="rv-auto">automatisch</span>' : ''}`;
    const sel = e.fromFile ? `#${e.nr} <span class="muted">(aus dem Dateinamen)</span>`
      : e.kader ? `${esc(pFull(g, e.nr))} <span class="muted">(Kader)</span>`
      : `<select data-rvn="${esc(e.key)}" data-name="${esc(e.name)}" aria-label="Rückennummer für ${esc(e.name)}">${opt('', '– Nummer wählen –', e.nr == null ? '' : e.nr)}${nums.map(n => opt(n, `#${n} · ${nrs.get(n).length} ${nrs.get(n).length === 1 ? 'Wurf' : 'Würfe'}${g.players[n] && g.players[n].ln ? ' · im Kader ' + g.players[n].ln : ''}`, e.nr == null ? '' : e.nr)).join('')}</select>`;
    return `<tr><td><b>${esc(e.name)}</b></td><td class="rv-n">${e.clips}</td><td>${sel}</td><td>${st}</td></tr>`;
  }).join('');
  const shotOpt = all.map(s => { const pi = M.pi.get(s.id), l = M.link.get(s.id); return opt(s.id, `${who(g, s)}${pi ? ' · Wurf ' + pi.i : ''} · ${ZONES[s.z].s} · ${RES[s.r]}${l ? ' (hat Clip)' : ''}`, ''); }).join('');
  const manual = g.shots.filter(s => s.clip).sort((a, b) => a.t - b.t);
  return `<div class="scrim" data-act="closesheet"></div>
  <aside class="sheet wide" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <div class="sheet-head"><div><h2 id="sheet-title">Zuordnung prüfen</h2><div class="sub">${esc(S.rv.folder || 'Clips')} · ${M.link.size} von ${g.shots.length} Würfen mit Clip</div></div><button class="btn primary" data-act="closesheet">Fertig</button></div>
    <div class="sheet-body">
      <section class="card"><h3>Namen aus den Dateinamen</h3>
        <p class="fine" style="margin:0 0 8px">„Meier_3.mp4“ ist der 3. Wurf von Meier, gezählt in der Reihenfolge der Erfassung. Die Namen kommen aus dem Kader. Fehlt ein Name dort, wählst du hier die Nummer – der Name wird dann in den Kader übernommen. <button class="linkbtn" data-act="roster">Kader bearbeiten</button></p>
        ${M.names.length ? `<table class="rv-tbl"><thead><tr><th>Name</th><th class="rv-n">Clips</th><th>Rückennummer</th><th>Stand</th></tr></thead><tbody>${rows}</tbody></table>` : '<p class="muted">In den Dateinamen wurde kein Name mit Wurfnummer erkannt.</p>'}
      </section>
      ${M.loose.length ? `<section class="card"><h3>Clips ohne Wurf (${M.loose.length})</h3><ul class="rv-loose">${M.loose.map(({c, why}) => `<li><div><b>${esc(c.f.name)}</b><small>${esc(why)}</small></div><select data-rva="${esc(c.f.name)}" aria-label="Wurf für ${esc(c.f.name)} wählen"><option value="">Wurf von Hand zuordnen …</option><option value="__ign">Gehört zu keinem Wurf – ignorieren</option>${shotOpt}</select></li>`).join('')}</ul></section>` : ''}
      ${M.ignored.length ? `<section class="card"><h3>Ignorierte Clips (${M.ignored.length})</h3><ul class="rv-noclip">${M.ignored.map(c => `<li><span>${esc(c.f.name)}</span><button class="linkbtn" data-act="rvunign" data-f="${esc(c.f.name)}">wieder berücksichtigen</button></li>`).join('')}</ul><p class="fine">Spätere Clips derselben Spielerin rücken dafür eine Nummer nach vorn.</p></section>` : ''}
      ${M.noClip.length ? `<section class="card"><h3>Würfe ohne Clip (${M.noClip.length})</h3><ul class="rv-noclip">${M.noClip.map(s => { const pi = M.pi.get(s.id); return `<li><span class="rd ${s.r}"></span>${esc(who(g, s))}${pi ? ` · Wurf ${pi.i} von ${pi.of}` : ''} · ${ZONES[s.z].name} · ${RES[s.r]}</li>`; }).join('')}</ul></section>` : ''}
      ${manual.length ? `<section class="card"><h3>Von Hand korrigiert (${manual.length})</h3><ul class="rv-noclip">${manual.map(s => { const pi = M.pi.get(s.id); return `<li><span class="rd ${s.r}"></span><span>${esc(who(g, s))}${pi ? ` · Wurf ${pi.i}` : ''}: <b>${s.clip === '-' ? 'kein Clip' : esc(s.clip)}</b></span><button class="linkbtn" data-act="rvunset" data-id="${esc(s.id)}">auf automatisch</button></li>`; }).join('')}</ul>
        <p class="fine">Diese Korrekturen sind mit dem Spiel gespeichert und gelten auch nach einem Neustart.</p><button class="btn ghost" data-act="rvclr">Alle auf automatisch zurücksetzen</button></section>` : ''}
    </div>
  </aside>`;
}
function rvChange(el){
  const g = cur(); if (!g) return false;
  if (el.dataset.rvf){ const k = el.dataset.rvf; S.rv.f[k] = k === 'clip' ? el.checked : el.value; renderMain(); return true; }
  if (el.dataset.rvn != null){
    const key = el.dataset.rvn, name = el.dataset.name;
    if (el.value !== '') setPlayer(g, +el.value, name, '', true);
    S.rv.auto.delete(key); saveGame(g); renderSheet(); renderMain(); return true;
  }
  if (el.dataset.rvc != null){   // clip of the shot in the head
    const s = g.shots.find(x => x.id === el.dataset.rvc); if (!s) return true;
    const v = el.value;
    if (!v) delete s.clip;
    else { if (v !== '-') for (const x of g.shots) if (x !== s && x.clip && x.clip.toLowerCase() === v.toLowerCase()) delete x.clip; s.clip = v; }
    if (v && v !== '-' && g.cx) g.cx = g.cx.filter(n => n.toLowerCase() !== v.toLowerCase());
    saveGame(g); renderMain(); toast(!v ? 'Clip wieder automatisch' : v === '-' ? 'Ohne Clip – gespeichert' : 'Clip gespeichert'); return true;
  }
  if (el.dataset.rva != null && el.value === '__ign'){
    g.cx = [...new Set([...(g.cx || []), el.dataset.rva])]; saveGame(g); renderSheet(); renderMain(); toast('Clip wird ignoriert'); return true;
  }
  if (el.dataset.rva != null){
    const s = g.shots.find(x => x.id === el.value); if (!s) return true;
    for (const x of g.shots) if (x.clip && x.clip.toLowerCase() === el.dataset.rva.toLowerCase()) delete x.clip;
    s.clip = el.dataset.rva; saveGame(g); renderSheet(); renderMain(); toast('Clip zugeordnet'); return true;
  }
  if (el.id === 'rv-dir' || el.id === 'rv-files'){
    const fl = [...(el.files || [])]; if (!fl.length) return true;
    const rel = fl[0].webkitRelativePath || ''; rvSetFiles(fl, rel ? rel.split('/')[0] : fl.length + ' ausgewählte Dateien'); el.value = ''; return true;
  }
  return false;
}
function rvAction(a, el){
  const g = cur();
  switch (a){
    case 'rvdir': if (FSA) pickDir(); else { const i = $('#rv-dir'); if (i){ i.value = ''; i.click(); } } return true;
    case 'rvreopen': if (S.rv.saved) openHandle(S.rv.saved, true); return true;
    case 'rvfiles': { const i = $('#rv-files'); if (i){ i.value = ''; i.click(); } return true; }
    case 'rvdemo': if (RV_SAMPLE) rvSetFiles(RV_SAMPLE.map(n => ({name: n, url: 'clips/' + encodeURIComponent(n)})), 'Beispiel-Clips HC Musterstadt'); return true;
    case 'rvsel': S.rv.cur = el.dataset.id; S.rv.play = true; renderMain(); return true;
    case 'rvstep': rvStep(+el.dataset.d); return true;
    case 'rvreplay': { const v = $('#rv-vid'); if (v && v.getAttribute('src')){ v.currentTime = 0; const p = v.play(); if (p && p.catch) p.catch(() => {}); } return true; }
    case 'rvrate': S.rv.rate = +el.dataset.v; rvSave(); renderMain(); return true;
    case 'rvend': S.rv.end = el.dataset.v; rvSave(); renderMain(); return true;
    case 'rvr': S.rv.f.r = el.dataset.v; renderMain(); return true;
    case 'rvmap': S.sheet = true; S.edit = null; S.pic = null; S.roster = false; S.rvMap = true; sheet.dataset.mode = ''; renderSheet(); sheet.hidden = false; return true;
    case 'rvclr': if (g){ for (const s of g.shots) delete s.clip; saveGame(g); renderSheet(); renderMain(); } return true;
    case 'rvunset': if (g){ const s = g.shots.find(x => x.id === el.dataset.id); if (s){ delete s.clip; saveGame(g); renderSheet(); renderMain(); } } return true;
    case 'rvunign': if (g){ g.cx = (g.cx || []).filter(n => n !== el.dataset.f); saveGame(g); renderSheet(); renderMain(); } return true;
  }
  return false;
}
function rvKey(e){
  if (S.view !== 'review' || S.sheet || !cur()) return;
  const t = e.target, v = $('#rv-vid');
  if (t.closest && t.closest('input,select,textarea')) return;
  const onVideo = t === v, has = v && v.getAttribute('src');
  const k = e.key;
  if (k === 'ArrowDown' || k === 'ArrowUp'){ e.preventDefault(); rvStep(k === 'ArrowDown' ? 1 : -1); }
  else if (k === ' ' && has && !onVideo){ e.preventDefault(); if (v.paused){ const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }
  else if ((k === 'ArrowLeft' || k === 'ArrowRight') && has && !onVideo){ e.preventDefault(); v.currentTime = Math.max(0, v.currentTime + (k === 'ArrowRight' ? 2 : -2)); }
  else if ((k === ',' || k === '.') && has){ e.preventDefault(); v.pause(); v.currentTime = Math.max(0, v.currentTime + (k === '.' ? 1 : -1) / 25); }
  else if ((k === 'r' || k === 'R') && has && !e.metaKey && !e.ctrlKey){ v.currentTime = 0; const p = v.play(); if (p && p.catch) p.catch(() => {}); }
  else if (['1', '2', '3'].includes(k) && !e.metaKey && !e.ctrlKey){ S.rv.rate = [0.25, 0.5, 1][+k - 1]; rvSave(); renderMain(); }
}
document.addEventListener('dragover', e => { if (S.view === 'review' && !S.sheet && e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files')){ e.preventDefault(); const r = main.querySelector('.rev'); if (r) r.classList.add('rv-drop'); } });
document.addEventListener('dragleave', e => { if (e.target === document.documentElement || !e.relatedTarget){ const r = main.querySelector('.rev'); if (r) r.classList.remove('rv-drop'); } });
document.addEventListener('drop', e => {
  const r = main.querySelector('.rev'); if (r) r.classList.remove('rv-drop');
  if (S.view !== 'review' || S.sheet || !e.dataTransfer) return;
  e.preventDefault();
  const it = [...(e.dataTransfer.items || [])].find(i => i.kind === 'file');
  const hp = FSA && it && it.getAsFileSystemHandle ? it.getAsFileSystemHandle().catch(() => null) : Promise.resolve(null);
  const fp = filesFromDrop(e.dataTransfer);                 // both read the drop right away, while it is still there
  hp.then(h => { if (h && h.kind === 'directory') openHandle(h, true); else fp.then(({files, label}) => { if (files.length) rvSetFiles(files, label || files.length + ' Dateien'); }); });
});

/* ================= Synchronisierung über GitHub (privates Daten-Repository) ================= */
// Every game is one JSON file (games/<id>.json), plus team.json (Torhüterinnen, Hinweise) and deleted.json.
// The access key stays on this device only and is sent to api.github.com only. Two versions of a game are merged:
// shots of both (deleted ones stay deleted), names of both, everything else from the newer version.
const GH_BASE = 'test/';                                         // test build: 'test/'
const GH_DEFAULT_REPO = 'SuRRi8/Wurfbild-Daten';
const GHK = {cfg: 'hbsa-test:v1:gh', st: 'hbsa-test:v1:ghstate'};
const ghFresh = () => ({sha: {}, pushed: {}, dd: {}, last: 0, err: ''});
let GH = Object.assign({repo: GH_DEFAULT_REPO, token: ''}, lsGet(GHK.cfg, {}));
let GHS = Object.assign(ghFresh(), lsGet(GHK.st, {}));
let ghBusy = false, ghAgain = false, ghTimer = null;
const ghOn = () => !IN_CLAUDE && !!(GH.token && GH.repo);
const ghKeep = () => lsSet(GHK.st, GHS);
Object.assign(SYNC_TEXT, {'gh-ok': 'Mit GitHub abgeglichen', 'gh-run': 'Gleicht mit GitHub ab …', 'gh-wait': 'Änderungen warten auf den Abgleich',
  'gh-off': 'Offline – Abgleich folgt, sobald Internet da ist', 'gh-err': 'Abgleich gestoppt – siehe Spiele & Team'});
const b64e = s => { const b = new TextEncoder().encode(s); let bin = ''; for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(bin); };
const b64d = s => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\s/g, '')), c => c.charCodeAt(0)));
function GhError(status, msg){ const e = new Error(msg || ''); e.status = status; return e; }
async function ghReq(method, path, body){
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${GH.repo}${path}`, {method, cache: 'no-store',
      headers: Object.assign({Authorization: 'Bearer ' + GH.token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}, body ? {'Content-Type': 'application/json'} : {}),
      body: body ? JSON.stringify(body) : undefined});
  } catch (e){ throw GhError(0); }
  if (r.status === 404 && method === 'GET') return null;
  if (!r.ok){ let m = ''; try { m = (await r.json()).message || ''; } catch (e){} throw GhError(r.status, m); }
  return r.status === 204 ? {} : r.json();
}
const ghPath = p => '/contents/' + (GH_BASE + p).split('/').map(encodeURIComponent).join('/');
async function ghGet(p){ const r = await ghReq('GET', ghPath(p)); if (!r || Array.isArray(r)) return null; let data = null; try { data = JSON.parse(b64d(r.content || '')); } catch (e){} return {sha: r.sha, data}; }
async function ghPut(p, data, sha, msg){
  const r = await ghReq('PUT', ghPath(p), Object.assign({message: msg, content: b64e(JSON.stringify(data, null, 1) + '\n')}, sha ? {sha} : {}));
  return r && r.content ? r.content.sha : null;
}
function ghErrText(e){
  if (e.status === 0) return 'Keine Internetverbindung – der Abgleich wird nachgeholt.';
  if (e.status === 401) return 'Zugangsschlüssel ungültig oder abgelaufen. Bitte „Trennen“ und einen neuen Schlüssel eintragen.';
  if (e.status === 403 && /rate limit/i.test(e.message)) return 'GitHub-Limit erreicht – der Abgleich wird später wiederholt.';
  if (e.status === 403) return 'Kein Schreibzugriff: Der Schlüssel braucht „Contents: Read and write“ für dieses Repository.';
  if (e.status === 404) return 'Repository nicht gefunden. Name prüfen und ob der Schlüssel Zugriff darauf hat.';
  if (e.status === -1) return e.message;
  return `GitHub meldet einen Fehler (${e.status}${e.message ? ': ' + e.message : ''}).`;
}
// two versions of one game: shots of both (without deleted ones), names of both, everything else from the newer one
function mergeGame(a, b){
  const [n, o] = a.updated >= b.updated ? [a, b] : [b, a];
  const xs = [...new Set([...(o.xs || []), ...(n.xs || [])])].slice(-500), gone = new Set(xs), byId = new Map();
  for (const s of o.shots) if (!gone.has(s.id)) byId.set(s.id, s);
  for (const s of n.shots) if (!gone.has(s.id)){ const old = byId.get(s.id); byId.set(s.id, old && old.clip && !s.clip ? Object.assign({}, s, {clip: old.clip}) : s); }   // a clip chosen on one device is kept
  const m = clone(n);
  m.shots = [...byId.values()].sort((x, y) => x.t - y.t);
  m.xs = xs; m.roster = [...new Set([...o.roster, ...n.roster])].sort((x, y) => x - y);
  m.cx = [...new Set([...(o.cx || []), ...(n.cx || [])])];
  m.players = Object.assign({}, o.players || {}, n.players || {});
  return normGame(m);
}
const canon = g => { const c = normGame(g); c.updated = 0; c.shots = c.shots.slice().sort((x, y) => x.t - y.t || (x.id < y.id ? -1 : 1)); c.xs = c.xs.slice().sort(); return JSON.stringify(c); };
// local l and remote r of the same game -> what to keep here; 'push' when GitHub lacks something
function reconcile(l, r){
  const m = mergeGame(l, r), cm = canon(m);
  if (cm === canon(r)) return {g: r.updated >= l.updated || cm !== canon(l) ? r : l, push: false};
  if (cm === canon(l)) return {g: l, push: true};
  m.updated = Date.now(); return {g: m, push: true};
}
function ghState(st){ setSync(st); const el = document.getElementById('ghstat'); if (el) el.innerHTML = ghStatHTML(); }
function ghSoon(ms){ if (!ghOn()) return; clearTimeout(ghTimer); ghTimer = setTimeout(() => ghSync(false), ms == null ? 3000 : ms); }
async function ghSync(manual){
  if (!ghOn()) return;
  if (ghBusy){ ghAgain = true; return; }
  if (!navigator.onLine){ ghState('gh-off'); if (manual) toast('Offline – der Abgleich folgt, sobald Internet da ist'); return; }
  ghBusy = true; ghState('gh-run');
  let changed = false;
  const took = id => { const g = S.games[id]; return g && !g.example; };
  try {
    // 1) deleted games: shared list, a game edited after its deletion comes back
    const df = await ghGet('deleted.json');
    const dels = df && df.data && typeof df.data === 'object' ? df.data : {};
    let delDirty = false;
    if (!GHS.dd) GHS.dd = {};
    for (const id of tomb) if (!dels[id] && !GHS.dd[id]){ dels[id] = Date.now(); GHS.dd[id] = 1; delDirty = true; }   // each deletion is passed on once
    for (const id in dels){
      const g = S.games[id];
      if (g && g.updated > dels[id]){ delete dels[id]; delDirty = true; }
      else if (g){ delete S.games[id]; tomb.add(id); changed = true; }
    }
    // 2) games on GitHub: fetch what changed since the last look
    const list = await ghReq('GET', ghPath('games'));
    const remote = new Map((Array.isArray(list) ? list : []).filter(f => f.type === 'file' && /\.json$/.test(f.name)).map(f => [f.name.slice(0, -5), f.sha]));
    for (const [id, sha] of remote){
      if (dels[id]){ await ghReq('DELETE', ghPath(`games/${id}.json`), {message: 'Spiel gelöscht', sha}); delete GHS.sha[id]; delete GHS.pushed[id]; remote.delete(id); continue; }
      if (GHS.sha[id] === sha && S.games[id]) continue;
      const f = await ghGet(`games/${id}.json`); const rg = f && normGame(f.data);
      if (!rg) continue;
      GHS.sha[id] = f.sha;
      const l = S.games[id];
      if (!l){ S.games[id] = rg; GHS.pushed[id] = rg.updated; tomb.delete(id); changed = true; continue; }
      const k = reconcile(l, rg);
      if (k.g !== l){ S.games[id] = k.g; changed = true; }
      if (k.push) delete GHS.pushed[id]; else GHS.pushed[id] = k.g.updated;
    }
    // 3) games changed here: upload
    for (const id of Object.keys(S.games)){
      if (!took(id)) continue;
      const g = S.games[id], upd = g.updated, snap = clone(g);
      if (GHS.pushed[id] === upd && remote.has(id)) continue;
      const p = `games/${id}.json`, msg = `vs. ${g.opp} · ${deDate(g.date)}`;
      try { GHS.sha[id] = await ghPut(p, snap, remote.has(id) ? GHS.sha[id] || remote.get(id) : undefined, msg); }
      catch (e){
        if (e.status !== 409 && e.status !== 422) throw e;
        const f = await ghGet(p), rg = f && normGame(f.data);     // changed elsewhere in the meantime: put both together
        const k = rg ? reconcile(S.games[id] || snap, rg) : {g: snap, push: true};
        if (k.g !== S.games[id]){ S.games[id] = k.g; changed = true; }
        if (!k.push){ GHS.sha[id] = f.sha; GHS.pushed[id] = k.g.updated; remote.set(id, f.sha); continue; }
        GHS.sha[id] = await ghPut(p, clone(k.g), f ? f.sha : undefined, msg);
        GHS.pushed[id] = k.g.updated; remote.set(id, GHS.sha[id]); continue;
      }
      GHS.pushed[id] = upd; remote.set(id, GHS.sha[id]);
    }
    if (delDirty) await ghPut('deleted.json', dels, df ? df.sha : undefined, 'Gelöschte Spiele');
    // 4) team: Torhüterinnen and hint settings
    const tf = await ghGet('team.json'), rt = tf && tf.data && normSettings(tf.data);
    if (rt && rt.updated > S.settings.updated){ S.settings = rt; lsSet(K.settings, S.settings); changed = true; }
    else if (S.settings.updated && (!rt || S.settings.updated > rt.updated)) await ghPut('team.json', clone(S.settings), tf ? tf.sha : undefined, 'Team');
    GHS.last = Date.now(); GHS.err = '';
    ghKeep(); ghState('gh-ok');
    if (manual) toast('Mit GitHub abgeglichen');
  } catch (e){
    GHS.err = ghErrText(e); ghKeep(); ghState(e.status === 0 ? 'gh-off' : 'gh-err');
    if (manual) toast(esc(GHS.err));
  } finally {
    if (changed){ lsSet(K.tomb, [...tomb]); ensureCurrent(); persistLocal(); render(); }
    ghBusy = false;
    if (ghAgain){ ghAgain = false; ghSoon(1500); }
  }
}
async function ghConnect(repo, token){
  repo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/\/+$/, '');
  token = String(token || '').trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)){ toast('Repository als „Konto/Name“ angeben'); return; }
  if (!token){ toast('Zugangsschlüssel einfügen'); return; }
  const old = GH; GH = {repo, token};
  try {
    const r = await ghReq('GET', '');
    if (!r) throw GhError(404);
    if (!r.private) throw GhError(-1, 'Dieses Repository ist öffentlich. Für die Spieldaten bitte ein privates Repository verwenden.');
  } catch (e){ GH = old; GHS.err = ghErrText(e); ghKeep(); renderSheet(); return; }
  lsSet(GHK.cfg, GH); GHS = ghFresh(); ghKeep();
  renderSheet(); toast('Verbunden mit ' + esc(repo));
  ghSync(true);
}
function ghDisconnect(){
  GH = {repo: GH.repo, token: ''}; lsSet(GHK.cfg, GH); GHS = ghFresh(); ghKeep();
  setSync(LOCAL_STATE); renderSheet(); toast('Abgleich getrennt – die Spiele bleiben auf diesem Gerät');
}
function ghStatHTML(){
  const st = S.sync && S.sync.startsWith('gh-') ? S.sync : 'gh-wait';
  const d = GHS.last ? new Date(GHS.last) : null;
  const when = d ? (d.toDateString() === new Date().toDateString() ? hhmm(GHS.last) : d.toLocaleDateString('de-DE') + ', ' + hhmm(GHS.last)) : '';
  return `<span class="sdot ${st}"></span><span><b>${esc(SYNC_TEXT[st])}</b>${when ? `<small>Letzter Abgleich ${esc(when)}</small>` : ''}${GHS.err && st === 'gh-err' ? `<small class="err">${esc(GHS.err)}</small>` : ''}</span>`;
}
function ghCardHTML(){
  if (IN_CLAUDE) return '';
  const url = 'https://github.com/settings/personal-access-tokens/new?name=' + encodeURIComponent('Wurfbild Sync') + '&description=' + encodeURIComponent('Handball Scoring App: Spiele zwischen iPad und Laptop abgleichen') + '&expires_in=366&contents=write';
  if (!ghOn()) return `<section class="card" id="ghcard"><h3>Abgleich über GitHub</h3>
      <p class="fine" style="margin:0 0 8px">Gleicht die Spiele automatisch zwischen iPad und Laptop ab, sobald Internet da ist. Die Spiele liegen dann zusätzlich als Dateien in deinem privaten Repository. Clips werden nicht übertragen.</p>
      <form class="ghform" data-form="ghconnect">
        <label>Repository<input id="gh-repo" name="repo" value="${esc(GH.repo || GH_DEFAULT_REPO)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Konto/Repository"></label>
        <label>Zugangsschlüssel<input id="gh-token" name="token" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
        <button class="btn primary" type="submit">Verbinden</button>
      </form>
      ${GHS.err ? `<p class="ghmsg">${esc(GHS.err)}</p>` : ''}
      <p class="fine">Noch kein Schlüssel? <a href="${url}" target="_blank" rel="noopener">Schlüssel bei GitHub erstellen</a> und dort unter „Repository access“ nur das Daten-Repository wählen. Der Schlüssel bleibt nur auf diesem Gerät.</p>
    </section>`;
  return `<section class="card" id="ghcard"><h3>Abgleich über GitHub</h3>
      <div class="ghstat" id="ghstat">${ghStatHTML()}</div>
      <div class="ed-row"><button class="btn" data-act="ghsync">Jetzt abgleichen</button><button class="btn ghost" data-act="ghoff">Trennen</button></div>
      <p class="fine">${esc(GH.repo)}${GH_BASE ? ` · Ordner ${esc(GH_BASE)}` : ''}. Abgleich beim Öffnen der App, nach jeder Änderung und sobald wieder Internet da ist. „Trennen“ löscht nur den Schlüssel auf diesem Gerät, die Spiele bleiben.</p>
    </section>`;
}
addEventListener('online', () => ghSoon(500));
addEventListener('offline', () => { if (ghOn()) ghState('gh-off'); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ghSoon(400); });
setInterval(() => { if (ghOn() && document.visibilityState === 'visible' && navigator.onLine && !ghBusy) ghSync(false); }, 90000);

/* ================= boot ================= */
S.settings = normSettings(lsGet(K.settings, null)) || clone(DEFAULT_SETTINGS);
const lg = lsGet(K.games, {});
if (lg && typeof lg === 'object') for (const id in lg){ const g = normGame(lg[id]); if (g) S.games[g.id] = g; }
S.pref3d = lsGet('hbsa-test:v1:pref3d', true) !== false;
S.currentId = lsGet(K.current, null);
ensureCurrent();
render();
initRemote();
if (!IN_CLAUDE && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
(async () => { try { DL = (window.claude && typeof window.claude.use === 'function') ? await window.claude.use('downloads') : null; } catch (e){ DL = null; } })();
})();
