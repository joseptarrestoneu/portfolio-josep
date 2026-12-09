/* Volta a Nadal · frontend. Les dades viuen a MongoDB, darrere de l'API (carpeta backend); aquesta pàgina només les mostra. */
(function () {
'use strict';

const $ = id => document.getElementById(id);
const cfg = window.ADVENT_CONFIG || {};
const MONTHS = ['gener','febrer','març','abril','maig','juny','juliol','agost','setembre','octubre','novembre','desembre'];
const MSHORT = ['gen','febr','març','abr','maig','juny','jul','ag','set','oct','nov','des'];
const LEVELS = [[2000,'Campió de la volta'],[1200,'Escalador'],[500,'Gregari'],[0,'Ciclista de cafè']];
const ALIAS_RE = /^[A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 ._-]{1,18}[A-Za-zÀ-ÿ0-9]$/;

const API = String(cfg.API_URL || '').replace(/\/$/, '');
const googleClientId = cfg.GOOGLE_CLIENT_ID || '';
let gReady = false;
const gQueue = [];

let CONTENT = [];
const CUR_LOCKED = 'Respon la pregunta d’aquesta etapa i descobriràs la curiositat que la completa.';
const S = { raw: 0, today: 0, start: '2026-12-01', session: null, profile: null, progress: {}, answers: {}, scans: [], lb: { rows: [], me: null }, lbE: { rows: [], me: null }, lbP: { rows: [], me: null } };
// Regles dels QR. Són les de l'API (/api/ports); aquests valors només es fan servir si l'API no respon.
let RULES = { tierPoints: { suau: 10, mitja: 20, dur: 30 }, stairsPoints: 5, stepsPerClimb: 109, dayCap: 100, gapMinutes: 1 };
let current = null, lastFocus = null, toastTimer = null, refreshing = false, again = false;

/* ---------- utilitats ---------- */
function mk(tag, cls, txt) { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function dateOf(d) { const p = S.start.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2] + d - 1); }
function deMonth(m) { return /^[aeiou]/.test(MONTHS[m]) ? "d'" + MONTHS[m] : 'de ' + MONTHS[m]; }
function longDate(d) { const x = dateOf(d); return x.getDate() + ' ' + deMonth(x.getMonth()); }
function shortDate(d) { const x = dateOf(d); return x.getDate() + ' ' + MSHORT[x.getMonth()]; }
function levelFor(p) { for (const l of LEVELS) if (p >= l[0]) return l[1]; return LEVELS[LEVELS.length - 1][1]; }
function unlocked(d) { return d <= S.today; }
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200);
}
const ERRORS = {
  not_authenticated: 'Cal entrar amb Google.',
  no_profile: "Primer acaba l'alta amb el teu àlies.",
  locked: "Aquesta etapa encara no està oberta.",
  already_answered: 'Ja havies respost aquesta pregunta.',
  alias_taken: 'Aquest àlies ja està agafat. Prova’n un altre.',
  alias_invalid: 'L’àlies ha de tenir de 3 a 20 caràcters: lletres, números, espai, punt, guió o guió baix.',
  profile_exists: 'Ja tens un perfil creat.',
  bad_choice: 'Resposta no vàlida.',
  invalid_credential: 'Google no ha confirmat el teu accés. Torna-ho a provar.',
  email_invalid: 'Escriu una adreça de correu vàlida.',
  consent_required: 'Cal acceptar la newsletter i la política de privacitat.',
  weekly_disabled: 'La newsletter setmanal encara no està activa.',
  mail_failed: 'No hem pogut enviar el correu de confirmació. Prova-ho d’aquí a un moment.',
  bad_code: 'Aquest codi no té un format vàlid: són 6 lletres i números.',
  unknown_code: 'Aquest codi no existeix. Revisa que l’hagis escrit bé.',
  code_disabled: 'Aquest punt està desactivat temporalment (per neu o gel). Tria’n un altre.',
  too_soon: 'Massa aviat: cal esperar uns minuts entre dos escanejos.',
  forbidden: 'Petició no permesa.'
};
function errText(e) {
  const m = (e && e.message) || '';
  if (ERRORS[m]) return ERRORS[m];
  return 'No hem pogut connectar. Torna-ho a provar d’aquí a un moment.';
}
const ROUTES = {
  get_today:       () => ['GET', '/api/today'],
  get_state:       () => ['GET', '/api/state'],
  get_leaderboard: a => ['GET', '/api/leaderboard?limit=' + a.p_limit + (a.p_kind ? '&kind=' + a.p_kind : '')],
  create_profile:  a => ['POST', '/api/profile', { alias: a.p_alias, newsletter: a.p_newsletter, weekly: a.p_weekly }],
  join_weekly:     () => ['POST', '/api/weekly', { on: true }],
  subscribe:       a => ['POST', '/api/subscribe', { email: a.p_email, consent: a.p_consent, website: a.p_website }],
  scan:            a => ['POST', '/api/scan', { code: a.p_code, day: a.p_day }],
  get_question:    a => ['GET', '/api/question/' + a.p_day],
  answer_question: a => ['POST', '/api/answer', { day: a.p_day, choice: a.p_choice }],
  open_day:        a => ['POST', '/api/open', { day: a.p_day }],
  set_challenge:   a => ['POST', '/api/challenge', { day: a.p_day, done: a.p_done }]
};
async function call(name, args) {
  const r = ROUTES[name](args || {});
  let res;
  try {
    res = await fetch(API + r[1], { method: r[0], credentials: 'include', headers: r[2] ? { 'Content-Type': 'application/json' } : {}, body: r[2] ? JSON.stringify(r[2]) : undefined });
  } catch (e) { throw new Error('network'); }
  let data = null;
  try { data = await res.json(); } catch (e) { /* sense cos */ }
  if (!res.ok) { const err = new Error((data && data.error) || 'server'); err.data = data; throw err; }
  return data;
}
function localDays() {
  const p = S.start.split('-').map(Number);
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((t0 - new Date(p[0], p[1] - 1, p[2])) / 864e5) + 1;
}

/* ---------- càrrega d'estat ---------- */
async function refresh() {
  if (refreshing) { again = true; return; }
  refreshing = true;
  try {
    try { const t = await call('get_today'); S.raw = t.raw; S.today = t.day; S.start = t.start; }
    catch (e) { S.raw = localDays(); S.today = Math.min(24, Math.max(0, S.raw)); }
    // El servidor només dona el contingut dels dies oberts: si s'ha obert un dia nou, el tornem a demanar.
    if (CONTENT.some(x => x.day <= S.today && x.name === undefined)) await loadStages(true);
    S.session = false; S.profile = null; S.progress = {}; S.answers = {}; S.scans = []; S.preview = false;
    try {
      const st = await call('get_state');
      S.session = true;
      S.profile = (st && st.profile) || null;
      S.scans = (st && st.scans) || [];
      S.preview = !!(st && st.preview);
      ((st && st.progress) || []).forEach(p => { S.progress[p.day] = p; });
      ((st && st.answers) || []).forEach(a => { S.answers[a.day] = a; });
    } catch (e) { if (e.message !== 'not_authenticated') toast(errText(e)); }
    try { await loadBoards(); } catch (e) { /* es manté l'anterior */ }
    renderAll();
    if (S.session && !S.profile) showOnboarding();
  } finally {
    refreshing = false;
    if (again) { again = false; refresh(); }
  }
}

/* ---------- accés (Google Identity Services) ---------- */
const phone = window.matchMedia ? window.matchMedia('(max-width: 560px)') : { matches: false, addEventListener() {} };
function gbutton(el) {
  const big = el.classList.contains('ab-g');
  const opts = big && phone.matches
    ? { type: 'icon', theme: 'outline', size: 'large', shape: 'rectangular' }            // mòbil: només el logo de Google
    : { theme: big ? 'filled_blue' : 'outline', size: big ? 'large' : 'medium', text: big ? 'continue_with' : 'signin_with', locale: 'ca', shape: 'rectangular' };
  if (gReady) window.google.accounts.id.renderButton(el, opts);
  else gQueue.push(el);
}
phone.addEventListener('change', () => { if (S.session === false) renderAuth(); });
async function onCredential(resp) {
  try {
    const r = await fetch(API + '/api/auth/google', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ credential: resp.credential }) });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || 'server'); }
    await refresh();
    if (current) { updateDoneBtn(); loadQuiz(current); updateScanCount(); }
    await resumePending();
  } catch (e) { toast(errText(e)); }
}
function startGoogle() {
  const go = () => {
    window.google.accounts.id.initialize({ client_id: googleClientId, callback: onCredential, auto_select: false, ux_mode: 'popup' });
    gReady = true; gQueue.splice(0).forEach(gbutton);
  };
  if (window.google && window.google.accounts) { go(); return; }
  const sc = document.createElement('script');
  sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = go;
  document.head.appendChild(sc);
}
async function logout() {
  try { await fetch(API + '/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch (e) { /* ok */ }
  if (gReady) window.google.accounts.id.disableAutoSelect();
  await refresh();
}
function focusLogin() { closePanel(); window.scrollTo({ top: 0, behavior: 'smooth' }); const b = $('authbar').querySelector('[role=button],button'); if (b) b.focus(); }

function renderAuth() {
  const bar = $('authbar'); bar.innerHTML = '';
  if (!googleClientId || !API) {
    bar.appendChild(mk('span', '', 'Falta configurar la pàgina (fitxer config.js: API_URL i GOOGLE_CLIENT_ID).'));
    return;
  }
  if (!S.session) {
    const t = mk('p', 'ab-t'); t.append(mk('span', 'l-long', 'Entra amb Google per jugar i sortir a la classificació.'), mk('span', 'l-short', 'Entra'));
    bar.appendChild(t);
    const slot = mk('div', 'ab-g'); bar.appendChild(slot); gbutton(slot);
    return;
  }
  const me = mk('div', 'me');
  if (S.profile) {
    const hi = mk('span'); hi.append('Hola, ', mk('b', '', S.profile.alias));
    me.appendChild(hi);
    if (S.preview) me.appendChild(mk('span', 'chip', 'Mode prova: veus tots els dies oberts'));
  } else {
    me.appendChild(mk('span', '', 'Has entrat, però falta triar l’àlies.'));
    const f = mk('button', 'btn pri sm', 'Acaba l’alta'); f.type = 'button'; f.addEventListener('click', showOnboarding);
    me.appendChild(f);
  }
  bar.appendChild(me);
  const out = mk('button', 'btn sm', 'Surt'); out.type = 'button'; out.addEventListener('click', logout);
  bar.appendChild(out);
}

/* ---------- alta ---------- */
function showOnboarding() {
  $('ob-err').hidden = true;
  $('ob').classList.add('on'); $('ob').setAttribute('aria-hidden', 'false');
  $('ob-alias').focus();
}
function hideOnboarding() { $('ob').classList.remove('on'); $('ob').setAttribute('aria-hidden', 'true'); }
$('ob-cancel').addEventListener('click', () => { pend.clear(); hideOnboarding(); });
$('ob-form').addEventListener('submit', async e => {
  e.preventDefault();
  const err = $('ob-err'), alias = $('ob-alias').value.trim();
  const fail = m => { err.textContent = m; err.hidden = false; };
  if (!ALIAS_RE.test(alias)) return fail(ERRORS.alias_invalid);
  if (!$('ob-terms').checked) return fail('Cal acceptar la política de privacitat i les bases per continuar.');
  $('ob-go').disabled = true;
  try {
    await call('create_profile', { p_alias: alias, p_newsletter: $('ob-news').checked, p_weekly: $('ob-weekly').checked });
    hideOnboarding(); toast('Perfil creat. Som-hi!');
    await refresh();
    if (current) { loadQuiz(current); updateScanCount(); }
    await resumePending();
  } catch (ex) { fail(errText(ex)); }
  $('ob-go').disabled = false;
});

/* ---------- newsletter setmanal (sense compte) ---------- */
// Es fa servir en dos formularis: el del bloc «Participa» (prefix wk) i el del peu (prefix wf).
function bindWeekly(p) {
  $(p + '-form').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $(p + '-msg'), email = $(p + '-email').value.trim();
    const say = (t, cls) => { msg.textContent = t; msg.className = 'wk-msg ' + (cls || ''); };
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return say('Escriu una adreça de correu vàlida.', 'err');
    if (!$(p + '-consent').checked) return say('Cal acceptar la newsletter i la política de privacitat.', 'err');
    $(p + '-go').disabled = true; say('Enviant…');
    try {
      await call('subscribe', { p_email: email, p_consent: true, p_website: $(p + '-hp').value });
      say('Gairebé! T’hem enviat un correu: obre’l i confirma la subscripció.', 'ok');
      $(p + '-form').reset();
    } catch (ex) { say(errText(ex), 'err'); }
    $(p + '-go').disabled = false;
  });
}
bindWeekly('wf');

/* ---------- pintat ---------- */
function bestRun() { let b = 0, r = 0; for (let d = 1; d <= 24; d++) { if (S.progress[d] && S.progress[d].done) { r++; if (r > b) b = r; } else r = 0; } return b; }
function scanPoints() { return S.scans.reduce((s, x) => s + x.points, 0); }
function points() { let p = scanPoints(); Object.keys(S.answers).forEach(k => { p += S.answers[k].points; }); return p; }

function renderStatus() {
  let t;
  if (S.raw < 1) t = 'La primera etapa s’obre el ' + longDate(1) + '.';
  else if (S.raw <= 24 && CONTENT.length) t = 'Avui toca l’etapa ' + S.raw + ': ' + CONTENT[S.raw - 1].name + '.';
  else t = 'La volta ha acabat, però pots repassar les 24 etapes quan vulgui.';
  $('status').textContent = t;
  renderCountdown();
}

/* ---------- compte enrere ---------- */
// Les etapes s'obren a les 00:00 hora de Madrid, vegi qui vegi el rellotge.
function madridMidnightMs(y, m, d) {
  const dtf = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const wall = t => { const o = {}; dtf.formatToParts(new Date(t)).forEach(p => { o[p.type] = p.value; }); return Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute, +o.second); };
  const want = Date.UTC(y, m - 1, d);
  let g = want - (wall(want) - want);
  g -= wall(g) - want;
  return g;
}
// Moment en què s'obre la propera etapa (null si ja no n'hi ha cap més).
function nextOpenMs() {
  if (S.raw >= 24) return null;
  const dt = dateOf(Math.max(1, S.raw + 1));
  return madridMidnightMs(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
}
let cdSyncAt = 0;
function renderCountdown() {
  const box = $('countdown'), t = nextOpenMs();
  if (t === null) { box.hidden = true; return; }
  const left = t - Date.now();
  if (left <= 0) {
    box.hidden = true;
    if (Date.now() - cdSyncAt > 30000) { cdSyncAt = Date.now(); refresh(); }
    return;
  }
  const secs = Math.floor(left / 1000), two = n => String(n).padStart(2, '0');
  $('cd-d').textContent = Math.floor(secs / 86400);
  $('cd-h').textContent = two(Math.floor((secs % 86400) / 3600));
  $('cd-m').textContent = two(Math.floor((secs % 3600) / 60));
  $('cd-s').textContent = two(secs % 60);
  $('cd-n').textContent = S.raw < 1 ? 1 : S.raw + 1;
  box.hidden = false;
}
setInterval(renderCountdown, 1000);
function renderStats() {
  let o = 0, f = 0;
  Object.keys(S.progress).forEach(k => { o++; if (S.progress[k].done) f++; });
  $('s-open').textContent = o; $('s-done').textContent = f; $('s-run').textContent = bestRun();
  const p = points();
  $('s-pts').textContent = p; $('s-lvl').textContent = S.session ? levelFor(p) : 'punts';
}
function renderBars() {
  const bars = $('bars'), ticks = $('ticks'); bars.innerHTML = ''; ticks.innerHTML = '';
  CONTENT.forEach(x => {
    const d = x.day, pr = S.progress[d];
    const b = mk('div', 'bar' + (pr && pr.done ? ' done' : (pr ? ' open' : '')) + (d === S.raw ? ' today' : ''));
    b.style.height = (x.difficulty * 18 + 4) + '%';
    bars.appendChild(b);
    ticks.appendChild(mk('span', '', (d === 1 || d % 4 === 0) ? String(d) : ''));
  });
}
function renderGrid() {
  const grid = $('grid'); grid.innerHTML = '';
  CONTENT.forEach(x => {
    const d = x.day, un = unlocked(d), pr = S.progress[d], ans = un ? S.answers[d] : null;
    const done = !!(pr && pr.done);
    const b = mk('button', 'bib' + (un ? '' : ' locked') + (done ? ' done' : '') + (d === S.raw ? ' today' : ''));
    b.type = 'button'; b.id = 'bib-' + d;
    b.setAttribute('aria-label', 'Etapa ' + d + ', ' + longDate(d) + (un ? ': ' + x.name + (done ? ', repte fet' : '') + (ans ? (ans.points > 0 ? ', pregunta encertada' : ', pregunta fallada') : '') : ', encara tancada'));
    for (let i = 0; i < 4; i++) b.appendChild(mk('i', 'pin'));
    const top = mk('span', 'top'); top.appendChild(mk('span', 'date', shortDate(d)));
    if (ans) { const qm = mk('span', 'qm ' + (ans.points > 0 ? 'ok' : 'bad')); qm.setAttribute('aria-hidden', 'true'); qm.appendChild(mk('span', '', ans.points > 0 ? '✓' : '✕')); top.appendChild(qm); }
    b.append(top, mk('span', 'num', String(d).padStart(2, '0')));
    const foot = mk('span', 'foot');
    if (!un) foot.textContent = '🔒 Tancada'; else foot.textContent = (done ? '✓ ' : '') + x.name;
    b.appendChild(foot);
    b.addEventListener('click', () => openDay(d));
    grid.appendChild(b);
  });
}
let rankTab = 'general';
const RANK_TABS = [['general', 'General'], ['escales', 'Escales'], ['ports', 'Ports']];
async function loadBoards() {
  const [g, e, p] = await Promise.allSettled([call('get_leaderboard', { p_limit: 50 }), call('get_leaderboard', { p_limit: 50, p_kind: 'escales' }), call('get_leaderboard', { p_limit: 50, p_kind: 'ports' })]);
  if (g.status === 'fulfilled') S.lb = g.value;
  if (e.status === 'fulfilled') S.lbE = e.value;
  if (p.status === 'fulfilled') S.lbP = p.value;
}
const BOARD = {
  general: { head: ['#', 'Jugador', 'Punts', 'Encerts'], cells: r => [r.rank, r.alias, r.points, r.correct + '/' + r.answered], empty: 'Encara no hi ha cap punt. Obre una etapa i respon la pregunta!',
    note: 'Cada pregunta val 100 punts si l’encertes a la primera, i els QR dels ports i de les escales (els dies marcats) n’afegeixen més, fins a 100 al dia. Si hi ha empat, passa davant qui ha arribat abans.' },
  escales: { head: ['#', 'Jugador', 'Pujades', 'Escales'], cells: r => [r.rank, r.alias, r.climbs, r.steps], empty: 'Encara ningú ha escanejat les escales de Torelló.',
    note: 'Classificació pròpia, independent de la general: cada pujada a les escales de les Serrasses de Torelló són ' + RULES.stepsPerClimb + ' escales, qualsevol dia. Si hi ha empat, passa davant qui hi ha arribat abans.' },
  ports: { head: ['#', 'Jugador', 'Ports', 'Punts'], cells: r => [r.rank, r.alias, r.ports, r.points], empty: 'Encara ningú ha escanejat cap port.',
    note: 'Classificació pròpia, independent de la general: compten els ports diferents que has pujat, qualsevol dia (repetir un port no suma). En cas d’empat, decideixen els punts dels ports i, després, qui hi ha arribat abans.' }
};
function renderRank() {
  const tabs = $('rk-tabs'); tabs.innerHTML = '';
  RANK_TABS.forEach(([k, label]) => {
    const b = mk('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', String(k === rankTab));
    b.addEventListener('click', () => { rankTab = k; renderRank(); });
    tabs.appendChild(b);
  });
  const B = BOARD[rankTab], data = (rankTab === 'escales' ? S.lbE : rankTab === 'ports' ? S.lbP : S.lb) || { rows: [], me: null };
  $('rk-note').textContent = B.note;
  const hr = $('rank-head'); hr.innerHTML = ''; B.head.forEach(h => hr.appendChild(mk('th', '', h)));
  const tb = $('rank'); tb.innerHTML = '';
  const rows = data.rows || [], me = data.me;
  const add = (r, mine) => {
    const tr = mk('tr', mine ? 'me' : '');
    B.cells(r).forEach(v => tr.appendChild(mk('td', '', String(v))));
    tb.appendChild(tr);
  };
  if (!rows.length) {
    const tr = mk('tr'), td = mk('td', 'empty', B.empty); td.colSpan = 4; tr.appendChild(td); tb.appendChild(tr); return;
  }
  rows.forEach(r => add(r, me && r.rank === me.rank));
  if (me && !rows.some(r => r.rank === me.rank)) {
    const tr = mk('tr'), td = mk('td', 'empty', '…'); td.colSpan = 4; tr.appendChild(td); tb.appendChild(tr);
    add(me, true);
  }
}
/* ---------- newsletter del peu (qui no hi és subscrit; també amb sessió) ---------- */
function renderJoin() {
  const configured = !!(googleClientId && API);
  $('foot-news').hidden = !(configured && S.session !== null && !(S.profile && S.profile.weekly));
  // Qui ja té compte i perfil: un sol clic, sense escriure el correu.
  const acct = S.session === true && !!S.profile && !S.profile.weekly;
  $('wf-account').hidden = !acct; $('wf-form').hidden = acct;
}
$('wf-join').addEventListener('click', async () => {
  const msg = $('wf-amsg'), say = (t, cls) => { msg.textContent = t; msg.className = 'wk-msg ' + (cls || ''); };
  $('wf-join').disabled = true; say('Un moment…');
  try {
    await call('join_weekly');
    if (S.profile) S.profile.weekly = true;
    say(''); toast('Ja estàs apuntat a la newsletter setmanal.');
    renderAll();
  } catch (ex) { say(errText(ex), 'err'); }
  $('wf-join').disabled = false;
});
function renderAll() { renderAuth(); renderStatus(); renderStats(); renderBars(); renderGrid(); renderRank(); renderJoin(); }

/* ---------- nivells del repte ---------- */
const CH_LEVELS = [['inicial', 'Inicial'], ['mitja', 'Mitjà'], ['avancat', 'Avançat']];
const store = {
  get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* sense emmagatzematge: no passa res */ } }
};
const isLevel = k => CH_LEVELS.some(l => l[0] === k);
function levelMap() { try { return JSON.parse(store.get('vn_levels') || '{}') || {}; } catch (e) { return {}; } }
// El nivell es tria cada dia i es recorda en aquest navegador; per defecte, l'últim que s'ha triat (o l'inicial).
function getLevel(d) { const m = levelMap(), last = store.get('vn_level_last'); return isLevel(m[d]) ? m[d] : (isLevel(last) ? last : 'inicial'); }
function setLevel(d, k) { const m = levelMap(); m[d] = k; store.set('vn_levels', JSON.stringify(m)); store.set('vn_level_last', k); }
function levelText(x, k) { const c = x.challenges && x.challenges[k]; return c ? c.text : (x.challenge || ''); }
function levelLabel(k) { const l = CH_LEVELS.find(v => v[0] === k); return l ? l[1] : ''; }
function ruleText(x) {
  const R = RULES, t = R.tierPoints;
  if (x.kind === 'ports') return 'Cada pujada escanejada suma punts segons el port: suau ' + t.suau + ', mitjà ' + t.mitja + ', dur ' + t.dur + ' (fins a ' + R.dayCap + ' al dia a la classificació general, amb ' + (R.gapMinutes === 1 ? '1 minut' : R.gapMinutes + ' minuts') + ' entre escanejos). Els altres dies també compten a la classificació de ports. Tria els ports a la llista. Adapta l’esforç a com et trobes i a les condicions (fred, llum, gel); si un port no és practicable, tria’n un altre.';
  if (x.kind === 'escales') return 'Cada pujada escanejada a les escales de Torelló (' + R.stepsPerClimb + ' escales) suma ' + R.stairsPoints + ' punts a la general (fins a ' + R.dayCap + ' al dia, amb ' + (R.gapMinutes === 1 ? '1 minut' : R.gapMinutes + ' minuts') + ' entre escanejos). Es pot pujar tants cops com vulguis, qualsevol dia: les pujades dels altres dies compten a la classificació d’escales. Es pugen a pas còmode o viu segons el nivell i es baixen sempre caminant. Seguretat: calçat de carrer o esportiu (mai calapeus), mà a la barana, atenció amb el mullat i el gel, i atura’t si notes mareig o dolor.';
  return '';
}
function renderChallenge(x) {
  const lv = $('p-lv'), d = current, has = !!(x.challenges && x.challenges.inicial), sel = getLevel(d);
  lv.innerHTML = ''; lv.hidden = !has;
  if (has) CH_LEVELS.forEach(([k, label]) => {
    const b = mk('button', '', label); b.type = 'button'; b.setAttribute('aria-pressed', String(k === sel));
    b.addEventListener('click', () => { setLevel(d, k); renderChallenge(x); });
    lv.appendChild(b);
  });
  const c = has ? x.challenges[sel] : null;
  $('p-rep-meta').hidden = !(c && c.meta); $('p-rep-meta').textContent = c && c.meta ? c.meta : '';
  $('p-rep').textContent = has ? c.text : (x.challenge || '');
  const note = ruleText(x); $('p-rep-note').hidden = !note; $('p-rep-note').textContent = note;
}

/* ---------- escaneig de QR (ports i escales) ---------- */
// El QR obre aquesta pàgina amb ?c=CODI. Si encara no hi ha sessió, el codi es guarda fins que la persona entri.
let pendingMem = null;
const pend = {
  get() { try { return window.sessionStorage.getItem('vn_code') || pendingMem; } catch (e) { return pendingMem; } },
  set(c) { pendingMem = c; try { window.sessionStorage.setItem('vn_code', c); } catch (e) { /* queda a la memòria */ } },
  clear() { pendingMem = null; try { window.sessionStorage.removeItem('vn_code'); } catch (e) { /* ok */ } }
};
function showScan(title, msg, withLogin) {
  $('sc-title').textContent = title; $('sc-msg').textContent = msg;
  const slot = $('sc-slot'); slot.innerHTML = '';
  if (withLogin) { const g = mk('div'); slot.appendChild(g); gbutton(g); }
  $('sc').classList.add('on'); $('sc').setAttribute('aria-hidden', 'false'); $('sc-title').focus();
}
function hideScan() { $('sc').classList.remove('on'); $('sc').setAttribute('aria-hidden', 'true'); }
$('sc-ok').addEventListener('click', hideScan);
function scanError(e) {
  const d = (e && e.data) || {}, m = (e && e.message) || '';
  if (m === 'out_of_window') return 'Els escanejos només compten del 1 al 24 de desembre.';
  if (m === 'too_soon') { const w = Math.max(1, Number(d.wait) || 0), mn = Math.floor(w / 60); return 'Massa aviat: espera ' + (mn ? mn + ' min ' : '') + (w % 60) + ' s abans del següent escaneig.'; }
  return errText(e);
}
function updateScanCount() {
  if (!current) return;
  const el = $('p-scan-n'), mine = S.scans.filter(s => s.day === current);
  if (!S.session) { el.textContent = 'Entra amb Google per guardar els escanejos i sumar punts.'; return; }
  const pts = mine.reduce((a, s) => a + s.points, 0);
  el.textContent = mine.length ? 'Escanejos d’aquesta etapa: ' + mine.length + ' · ' + pts + '/' + RULES.dayCap + ' punts' : 'Encara no has escanejat cap codi en aquesta etapa.';
}
function renderScan(x) {
  // Es pot escanejar qualsevol dia (fora dels dies marcats compta a les classificacions d'escales i de ports), així que la secció és a totes les etapes.
  $('p-scan').hidden = false;
  $('p-scan-h').textContent = x.kind === 'ports' ? 'QR del cim' : x.kind === 'escales' ? 'QR de les escales' : 'QR de ports i escales';
  updateScanCount();
}
async function doScan(code) {
  try {
    const r = await call('scan', { p_code: code, p_day: current || undefined }); // el dia només el fa servir el mode prova
    S.scans.push({ day: r.day || S.raw, name: r.name, kind: r.kind, tier: r.tier, points: r.points, at: new Date().toISOString() });
    try { await loadBoards(); } catch (e) { /* ok */ }
    renderAll(); updateScanCount();
    let m = 'Pujada ' + r.today.scans + ' d’avui · ' + r.today.points + '/' + r.cap + ' punts d’escaneig.';
    if (r.counts === false) m = r.kind === 'escales' ? 'Pujada guardada: ja tens ' + S.scans.filter(z => z.kind === 'escales').length * RULES.stepsPerClimb + ' escales a la classificació d’escales. Avui no suma punts a la general.' : 'Pujada guardada a la classificació de ports. Avui no suma punts a la general.';
    if (r.counts !== false && r.capped && r.points === 0) m = 'Has arribat al tope de ' + r.cap + ' punts d’escaneig d’avui. L’escaneig queda guardat, però ja no suma.';
    else if (r.counts !== false && r.capped) m += ' Has arribat al tope d’avui.';
    showScan(r.points > 0 ? '+' + r.points + ' punts · ' + r.name : r.name, m, false);
  } catch (e) { showScan('No s’ha pogut validar', scanError(e), false); }
}
// Valida el codi pendent (del QR o escrit a mà) si ja hi ha sessió i perfil; si no, demana entrar o acabar l'alta.
async function resumePending() {
  const code = pend.get();
  if (!code || S.session === null) return;
  if (!S.session) { showScan('Entra per sumar els punts', 'Has escanejat un QR. Entra amb Google i el validem a l’instant.', true); return; }
  if (!S.profile) { hideScan(); showOnboarding(); return; }
  pend.clear(); await doScan(code);
}
$('p-code-form').addEventListener('submit', async e => {
  e.preventDefault();
  const v = $('p-code').value.trim();
  if (!v) return;
  $('p-code').value = '';
  pend.set(v);
  $('p-code-go').disabled = true; await resumePending(); $('p-code-go').disabled = false;
});

/* ---------- lector de QR amb la càmera ---------- */
// Treu el codi d'un QR (l'adreça amb ?c=CODI) o d'un text que ja sigui el codi. Si no s'hi assembla, null.
function extractCode(text) {
  const s = String(text || '').trim();
  let c = s;
  try { c = new URL(s).searchParams.get('c') || ''; } catch (e) { /* no és una adreça: potser és el codi tot sol */ }
  c = String(c).toUpperCase().replace(/[\s-]/g, '');
  return /^[ABCDEFGHJKMNPQRSTUVWXYZ2-9]{6}$/.test(c) ? c : null;
}
let camStream = null, camTimer = null;
function loadJsQR() {
  if (window.jsQR) return Promise.resolve(window.jsQR);
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = 'vendor/jsQR.js'; s.onload = () => (window.jsQR ? ok(window.jsQR) : ko(new Error('jsqr'))); s.onerror = () => ko(new Error('jsqr'));
    document.head.appendChild(s);
  });
}
// Dóna una funció async (vídeo) → text del QR o null: el lector del navegador si n'hi ha, i si no la llibreria jsQR.
async function makeDetector() {
  if (window.BarcodeDetector) {
    try {
      const fmts = await window.BarcodeDetector.getSupportedFormats();
      if (fmts.includes('qr_code')) {
        const det = new window.BarcodeDetector({ formats: ['qr_code'] });
        return async v => { const r = await det.detect(v); return r && r[0] ? r[0].rawValue : null; };
      }
    } catch (e) { /* passem a jsQR */ }
  }
  const jsQR = await loadJsQR();
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
  return async v => {
    const w = v.videoWidth, h = v.videoHeight;
    if (!w || !h) return null;
    const k = Math.min(1, 640 / Math.max(w, h));
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    cx.drawImage(v, 0, 0, cv.width, cv.height);
    const img = cx.getImageData(0, 0, cv.width, cv.height);
    const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
    return r ? r.data : null;
  };
}
function closeCamera() {
  clearTimeout(camTimer); camTimer = null;
  if (camStream) { camStream.getTracks().forEach(t => t.stop()); camStream = null; }
  const v = $('cam-v'); try { v.pause(); } catch (e) { /* ok */ } v.srcObject = null;
  $('cam').classList.remove('on'); $('cam').setAttribute('aria-hidden', 'true');
}
async function openCamera() {
  const msg = $('cam-msg');
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showScan('La càmera no està disponible', 'Aquest navegador no pot obrir la càmera des de la pàgina (passa en alguns navegadors integrats, com el d’Instagram). Escaneja el QR amb l’aplicació de càmera del mòbil, o escriu el codi que hi ha sota el QR.', false);
    return;
  }
  msg.textContent = 'Obrint la càmera…';
  $('cam').classList.add('on'); $('cam').setAttribute('aria-hidden', 'false');
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    const detect = await makeDetector();
    if (!camStream) return; // l'han tancat mentre s'obria
    const v = $('cam-v'); v.srcObject = camStream;
    try { await v.play(); } catch (e) { /* alguns navegadors ja l'engeguen sols */ }
    msg.textContent = 'Apunta la càmera al QR del cartell. Es llegeix sol.';
    let busy = false;
    const tick = async () => {
      if (!camStream) return;
      if (!busy && v.readyState >= 2) {
        busy = true;
        try {
          const code = extractCode(await detect(v));
          if (code) { closeCamera(); pend.set(code); await resumePending(); return; }
        } catch (e) { /* un fotograma que no es pot llegir: seguim */ }
        busy = false;
      }
      camTimer = setTimeout(tick, 200);
    };
    tick();
  } catch (e) {
    closeCamera();
    const denied = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    showScan(denied ? 'Cal permís per a la càmera' : 'No s’ha pogut obrir la càmera', denied ? 'Has denegat l’accés a la càmera. Pots donar-lo des de la configuració del navegador, escanejar el QR amb l’aplicació de càmera del mòbil, o escriure el codi que hi ha sota el QR.' : 'Escaneja el QR amb l’aplicació de càmera del mòbil, o escriu el codi que hi ha sota el QR.', false);
  }
}
$('p-cam').addEventListener('click', openCamera);
$('cam-x').addEventListener('click', closeCamera);

/* ---------- targeta del dia ---------- */
function updateDoneBtn() {
  const b = $('b-done'), done = !!(S.progress[current] && S.progress[current].done);
  b.textContent = !S.session ? 'Entra amb Google per guardar el repte' : (done ? 'Repte fet ✓ (desfer)' : 'Marca el repte com a fet');
  b.className = 'btn' + (done && S.session ? '' : ' pri');
}
async function openDay(d) {
  if (!unlocked(d)) { toast("Aquesta etapa s'obre el " + longDate(d) + '.'); return; }
  const x = CONTENT[d - 1];
  current = d; lastFocus = $('bib-' + d);
  $('p-meta').textContent = 'Etapa ' + d + ' · ' + longDate(d);
  $('p-title').textContent = x.name;
  $('p-type').textContent = x.type;
  $('p-dif').innerHTML = [1, 2, 3, 4, 5].map(k => '<i class="' + (k <= x.difficulty ? 'f' : '') + '"></i>').join('');
  $('p-cur').textContent = CUR_LOCKED;
  $('p-tip-t').textContent = x.tip_title;
  $('p-tip').textContent = x.tip;
  renderChallenge(x);
  renderScan(x);
  $('copybox').classList.remove('on');
  updateDoneBtn();
  $('overlay').classList.add('on'); $('overlay').setAttribute('aria-hidden', 'false');
  $('p-title').focus();
  loadQuiz(d);
  if (S.session && S.profile && !S.progress[d]) {
    try { await call('open_day', { p_day: d }); S.progress[d] = { day: d, done: false }; renderStats(); renderBars(); }
    catch (e) { /* no és crític */ }
  }
}
function closePanel() {
  $('overlay').classList.remove('on'); $('overlay').setAttribute('aria-hidden', 'true');
  const el = current ? $('bib-' + current) : null; current = null; if (el) el.focus();
}

async function loadQuiz(d) {
  const q = $('pq-q'), opts = $('pq-opts'), fb = $('pq-fb');
  opts.innerHTML = ''; fb.innerHTML = ''; fb.className = '';
  if (!S.session) {
    q.textContent = 'Entra amb Google per respondre i sumar punts.';
    const slot = mk('div'); fb.appendChild(slot); gbutton(slot);
    return;
  }
  if (!S.profile) {
    q.textContent = 'Acaba l’alta (triant un àlies) per respondre.';
    const b = mk('button', 'btn pri', 'Acaba l’alta'); b.type = 'button'; b.addEventListener('click', showOnboarding); fb.appendChild(b);
    return;
  }
  q.textContent = 'Carregant la pregunta…';
  try {
    const data = await call('get_question', { p_day: d });
    if (current !== d) return;
    renderQuestion(d, data);
  } catch (e) { if (current === d) q.textContent = errText(e); }
}
function renderQuestion(d, data) {
  const opts = $('pq-opts'), fb = $('pq-fb');
  const rot = (d * 3) % 4, order = [0, 1, 2, 3].map(k => (k + rot) % 4);
  const answered = data.chosen !== undefined && data.chosen !== null;
  $('pq-q').textContent = data.question;
  $('p-cur').textContent = answered && data.curiosity ? data.curiosity : CUR_LOCKED;
  opts.innerHTML = ''; fb.innerHTML = ''; fb.className = '';
  order.forEach((oi, pos) => {
    const b = mk('button', 'opt'); b.type = 'button';
    b.append(mk('span', 'k', 'ABCD'[pos]), mk('span', '', data.options[oi]));
    if (answered) {
      b.disabled = true;
      if (data.correct === 'all' || oi === data.correct) b.classList.add('right'); else if (oi === data.chosen) b.classList.add('wrong');
    } else b.addEventListener('click', () => answer(d, oi));
    opts.appendChild(b);
  });
  if (answered) {
    fb.className = 'fb';
    const p = mk('p'); p.append(mk('b', '', data.correct === 'all' ? 'Totes són bones respostes! +100 punts. ' : (data.points > 0 ? 'Correcte! +100 punts. ' : 'No és aquesta. ')), document.createTextNode(data.explanation));
    fb.appendChild(p);
  }
}
async function answer(d, oi) {
  Array.prototype.forEach.call($('pq-opts').children, b => { b.disabled = true; });
  try {
    const r = await call('answer_question', { p_day: d, p_choice: oi });
    S.answers[d] = { day: d, chosen: oi, points: r.points, correct: r.correct, explanation: r.explanation };
    if (current === d) {
      const data = await call('get_question', { p_day: d });
      renderQuestion(d, data);
    }
    try { await loadBoards(); } catch (e) { /* ok */ }
    renderAll();
  } catch (e) {
    toast(errText(e));
    if (current === d) loadQuiz(d);
  }
}

$('b-done').addEventListener('click', async () => {
  if (!S.session) { focusLogin(); return; }
  if (!S.profile) { showOnboarding(); return; }
  const d = current, now = !(S.progress[d] && S.progress[d].done);
  try {
    await call('set_challenge', { p_day: d, p_done: now });
    S.progress[d] = { day: d, done: now };
    updateDoneBtn(); renderStats(); renderBars(); renderGrid();
    if (now) toast('Un repte més. Pedalem!');
  } catch (e) { toast(errText(e)); }
});
$('b-copy').addEventListener('click', () => {
  const x = CONTENT[current - 1], box = $('copybox'), lvl = getLevel(current);
  const txt = '🪝 ' + x.tip_title + '\n\n💡 Etapa ' + current + ' de la Volta a Nadal: ' + x.name + '.\n' + x.tip +
    "\n\nRepte d'avui" + (x.challenges ? ' (nivell ' + levelLabel(lvl).toLowerCase() + ')' : '') + ': ' + levelText(x, lvl) + "\n\n📣 Guarda-ho i digue'm com t'ha anat als comentaris. Som-hi!\n\n#VoltaANadal #magradaestrujarme";
  box.value = txt;
  const manual = () => { box.classList.add('on'); box.focus(); box.select(); toast('Selecciona el text i copia’l.'); };
  try { navigator.clipboard.writeText(txt).then(() => toast('Text copiat. Ja el pots enganxar a Instagram.'), manual); } catch (e) { manual(); }
});
$('close').addEventListener('click', closePanel);
$('overlay').addEventListener('click', e => { if (e.target === $('overlay')) closePanel(); });
$('ob').addEventListener('click', e => { if (e.target === $('ob')) hideOnboarding(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if ($('cam').classList.contains('on')) closeCamera(); else if ($('sc').classList.contains('on')) hideScan(); else if ($('ob').classList.contains('on')) hideOnboarding(); else if (current) closePanel();
});

/* ---------- inici ---------- */
async function loadStages(fresh) {
  try {
    // Amb la galeta: el servidor sap qui ets i, en mode prova, et dona totes les etapes.
    const r = await fetch(API + '/api/stages', fresh ? { credentials: 'include', cache: 'no-store' } : { credentials: 'include' });
    CONTENT = await r.json();
  } catch (e) { toast('No s’ha pogut carregar el contingut. Torna-ho a provar d’aquí a un moment.'); }
}
async function loadRules() {
  try { const r = await fetch(API + '/api/ports'); const j = await r.json(); if (j && j.rules) RULES = j.rules; } catch (e) { /* es queden els valors per defecte */ }
}
async function init() {
  // El QR d'un port o de les escales obre aquesta pàgina amb ?c=CODI: el guardem i netegem l'adreça.
  const qc = new URLSearchParams(location.search).get('c');
  if (qc) { pend.set(qc); try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* ok */ } }
  await Promise.all([loadStages(), loadRules()]);
  if (googleClientId) startGoogle();
  await refresh();
  await resumePending();
}
init();
window.__advent = { S: S, refresh: refresh, extractCode: extractCode };
})();
