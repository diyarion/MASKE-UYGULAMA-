const io_ = io(), $ = id => document.getElementById(id);
const mem = {};  // depolama kapalıysa bile oyun çalışsın
const store = { get: k => { try { return localStorage.getItem(k) ?? mem[k] ?? null } catch { return mem[k] ?? null } }, set: (k, v) => { mem[k] = v; try { localStorage.setItem(k, v) } catch {} } };
let lang = store.get('lang') || 'tr', state = null, screen = 'menu', deadline = 0, key = '', ui = {}, hid = new Set(), lastN = -1;
const dev = store.get('dev') || (() => { const d = (crypto.randomUUID && crypto.randomUUID()) || Math.random().toString(36).slice(2) + Date.now(); store.set('dev', d); return d; })();
const tx = k => (X[lang] && X[lang][k]) || X.en[k];
const msg = w => KEYS.includes(w) ? t(w) : tx(w);
const flag = (k, d) => (store.get(k) ?? d) === '1';
const t = k => LANG[lang][KEYS.indexOf(k) + 1];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const btn = (act, label, cls = '', id = '') => `<button class="${cls}" data-act="${act}" data-id="${id}">${label}</button>`;
function toast(msg) { const e = $('toast'); e.textContent = msg; e.hidden = false; clearTimeout(e.t); e.t = setTimeout(() => e.hidden = true, 3000); }
const field = (id, label, value) => `<label class="dim">${label}<input id="${id}" type="number" value="${value}"></label>`;
const people = s => `<div class="card"><h2>${t('players')} (${s.players.length})</h2>${s.players.map(p =>
  `<div class="row"><span>${p.done ? `<span class="ok">✔ ${p.rank}.</span> ` : ''}${esc(p.name)}${p.host ? ' 👑' : ''}${p.on ? '' : ' 💤'}</span>${p.id !== s.me ? `<span class="acts">${s.host && p.rep ? '⚑' + p.rep : ''}${btn('repP', '⚑', 'sm', p.id)}${s.host ? btn('kick', t('kick'), 'sm', p.id) + btn('ban', tx('ban'), 'sm', p.id) : ''}</span>` : ''}</div>`).join('')}</div>`;
const ready = s => people({ ...s, players: s.players.filter(p => p.done).sort((a, b) => a.rank - b.rank) });
const box = (label, act) => `<h2>${label}</h2><textarea id="text" rows="4" maxlength="${act === 'question' ? 200 : 400}"></textarea>${btn(act, t('send'), 'p')}`;

const tog = (k, label, d) => btn('tog_' + k, `${label}: ${flag(k, d) ? tx('on') : tx('off')}`);
const sel = (id, label, opts, cur) => `<label class="dim">${label}<select id="${id}">${opts.map(([v, n]) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`;
const panel = () => `<div class="set">` + sel('theme', t('theme'), [['dark', t('dark')], ['light', t('light')]], document.documentElement.dataset.theme)
  + sel('size', tx('size'), [['small', tx('small')], ['medium', tx('medium')], ['large', tx('large')]], document.documentElement.dataset.size)
  + sel('lang', t('lang'), Object.keys(LANG).map(k => [k, LANG[k][0]]), lang)
  + tog('sfx', tx('sfx'), '1') + tog('music', tx('music'), '0') + tog('vib', tx('vib'), '1')
  + btn('terms', tx('terms')) + btn('privacy', tx('privacy')) + `<a class="mail" href="mailto:${MAIL}">${tx('contact')}: ${MAIL}</a></div>`;
const modal = body => `<div class="modal"><div class="card">${body}${btn('close', t('back'))}</div></div>`;
const overlay = () => ui.rep ? modal(`<h2>${tx('report')}</h2>` + ['abuse', 'harass', 'spam', 'other'].map(k => btn('r_' + k, tx('r_' + k))).join(''))
  : ui.doc ? modal(`<h2>${tx(ui.doc)}</h2><p style="white-space:pre-line">${tx(ui.doc + 'Text')}</p>`)
  : ui.set ? modal(panel()) : '';

function render() {
  if (!store.get('terms')) { $('app').innerHTML = `<h1>MASKE</h1><div class="card"><h2>${tx('terms')}</h2><p style="white-space:pre-line">${tx('termsText')}</p></div>${btn('accept', tx('accept'), 'p')}${btn('privacy', tx('privacy'))}` + overlay(); return; }
  // yazılan taslağı koru
  const drafts = {}; document.querySelectorAll('input,textarea,select').forEach(e => drafts[e.id] = e.type === 'checkbox' ? null : e.value);
  const focus = document.activeElement.id, s = state;
  let h = '';
  if (!s && screen === 'menu') h = `<h1>MASKE</h1><input id="name" maxlength="20" placeholder="${t('name')}" value="${esc(store.get('name') || '')}">${btn('create', t('create'), 'p')}${btn('joinScreen', t('join'))}${btn('about', t('about'))}${btn('settings', t('settings'))}`;
  else if (!s) {
    h = btn('menu', '← ' + t('back'));
    if (screen === 'join') h += `<input id="code" inputmode="numeric" maxlength="6" placeholder="${t('code')}">${btn('join', t('join'), 'p')}`;
    if (screen === 'about') h += `<div class="card"><h2>${t('about')}</h2><p>${t('aboutText')}</p></div>${btn('maker', t('maker'))}`;
    if (screen === 'settings') h += panel();
  } else {
    const me = s.players.find(p => p.id === s.me); if (s.phase !== 'results') hid.clear();
    if (s.phase === 'lobby') {
      h += `${btn('copy', s.code + ' ⧉', 'codepill')}${people(s)}`;
      if (s.host) h += `<div class="card">${field('qTime', t('qTime'), 90)}${field('aTime', t('aTime'), 180)}</div>${btn('start', t('start'), 'p')}`;
    }
    const head = (title, sub = '') => `<h3>${title}</h3>` + (sub && `<p class="dim">${sub}</p>`);
    const chips = () => `<div class="chips">${s.players.map(p => `<span class="pill ${p.done ? 'done' : ''}">${esc(p.name)}${p.host ? ' 👑' : ''}${p.done ? ' ✓' : ''}</span>`).join('')}</div>`;
    const area = (ph, max) => `<textarea id="text" rows="5" maxlength="${max}" placeholder="${ph}"></textarea>`;
    if (s.phase === 'write') h += me.done ? head(t('collecting'), t('waitSub')) + chips() : head(t('writeTitle'), t('writeSub')) + area(t('example'), 200) + btn('question', t('sendQ'), 'p');
    if (s.phase === 'answer') h += s.question ? `<p class="dim">${t('leftN').replace('#', s.total - s.index)}</p><div class="q">${esc(s.question.text)}${btn('rep', '⚑', 'sm flag', 'cur')}</div>` + area(t('privacy'), 400) + `<div class="two">${btn('skip', t('skip'))}${btn('answer', t('reply'), 'p')}</div>` : head(t('answering'), t('waitSub')) + chips();
    if (s.phase === 'results') {
      const n = s.results.length, i = Math.min(+store.get('page') || 0, Math.max(0, n - 1)), x = s.results[i];
      if (x) h += `<p class="dim">${i + 1}/${n}</p><div class="q">${hid.has('q|' + i) ? tx('hidden') : esc(x.q) + btn('rep', '⚑', 'sm flag', 'q|' + i)}</div>` + x.a.map((a, j) => hid.has('a|' + i + '|' + j) ? `<div class="card dim">${tx('hidden')}</div>` : `<div class="card row"><span>${esc(a)}</span>${btn('rep', '⚑', 'sm flag', 'a|' + i + '|' + j)}</div>`).join('');
      h += i < n - 1 ? btn('next', t('next'), 'p') : (s.host ? btn('again', t('again'), 'p') : `<p class="dim">${t('waitHost')}</p>`) + btn('leave', t('leave'));
    } else store.set('page', 0);
    if (s.phase === 'lobby') h += (s.host ? btn('bans', `${tx('banned')} (${s.bans.length})`) + (ui.bans ? `<div class="card">${s.bans.length ? s.bans.map(b => `<div class="row"><span>${esc(b.name)}</span>${btn('unban', tx('unban'), 'sm', b.id)}</div>`).join('') : `<p class="dim">${tx('noBans')}</p>`}</div>` : '') : '') + btn('leave', t('leave'));
    else h = `<div class="row">${btn('copy', s.code + ' ⧉', 'codepill')}<span class="logo">maske</span><span id="clock" class="clock"></span></div>` + h;
    h += btn('set', t('settings'));
  }
  // yeni soruya geçince eski cevap taslağı taşınmasın
  const newKey = s ? s.phase + (s.question?.id || '') + (s.mine?.length || 0) : '';
  const draftKey = s && 'draft_' + s.code + s.me + newKey;
  document.body.classList.toggle('game', !!s && s.phase !== 'lobby');
  h += overlay();
  $('app').innerHTML = h;
  for (const id in drafts) if (drafts[id] !== null && $(id) && (id !== 'text' || key === newKey)) $(id).value = drafts[id];
  if ($('text')) { if (key !== newKey) $('text').value = store.get(draftKey) || ''; $('text').oninput = e => store.set(draftKey, e.target.value); }
  key = newKey;
  if (focus) $(focus)?.focus();
  music(!!s && (s.phase === 'write' || s.phase === 'answer') && flag('music', '0'));
  tick();
}
function tick() {
  const c = $('clock'); if (!c) return;
  const n = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  c.textContent = Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  c.classList.toggle('low', n > 0 && n <= 10);               // son 10 sn kırmızı
  if (n > 0 && n <= 3 && n !== lastN) { if (flag('vib', '1')) navigator.vibrate?.(250); sfx('tick'); }  // son 3 sn titreşim + tik
  lastN = n;
}
setInterval(tick, 250);

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act;
  sfx('click');
  if (a.startsWith('tog_')) { const k = a.slice(4); store.set(k, flag(k, k === 'music' ? '0' : '1') ? '0' : '1'); return render(); }
  if (a === 'set') { ui.set = true; return render(); }
  if (a === 'close') { if (ui.rep) ui.rep = null; else if (ui.doc) ui.doc = null; else ui.set = false; return render(); }
  if (a === 'terms' || a === 'privacy') { ui.doc = a; return render(); }
  if (a === 'accept') { store.set('terms', '1'); return render(); }
  if (a === 'bans') { ui.bans = !ui.bans; return render(); }
  if (a === 'ban') return io_.emit('kick', { id: b.dataset.id, ban: true });
  if (a === 'repP') { ui.rep = { type: 'player', id: b.dataset.id }; return render(); }
  if (a === 'rep') { const [k, i, j] = b.dataset.id.split('|'); ui.rep = k === 'cur' ? { type: 'question', text: state.question.text } : k === 'q' ? { type: 'question', text: state.results[i].q, key: b.dataset.id } : { type: 'answer', text: state.results[i].a[j], key: b.dataset.id }; return render(); }
  if (a.startsWith('r_')) { const r = ui.rep; ui.rep = null; io_.emit('report', { ...r, reason: a.slice(2) }); if (r.key) hid.add(r.key); toast(tx('reported')); return render(); }
  if (['menu', 'about', 'settings', 'joinScreen'].includes(a)) { screen = a === 'joinScreen' ? 'join' : a; if (screen === 'join' && !saveName()) screen = 'menu'; return render(); }
  if (a === 'copy') return copy(state.code);
  if (a === 'maker') return toast(t('maker'));
  if (a === 'create') { if (saveName()) io_.emit('create', { name: store.get('name') || window.nick, dev }); return; }
  if (a === 'join') return io_.emit('join', { name: window.nick, code: $('code').value.trim(), dev });
  if (a === 'start') return io_.emit('start', { qTime: $('qTime').value, aTime: $('aTime').value });
  if (a === 'next') { store.set('page', (+store.get('page') || 0) + 1); return render(); }
  if (a === 'skip') return io_.emit('answer', { skip: true, id: state.question?.id });
  if (a === 'question' || a === 'answer') return io_.emit(a, { text: $('text').value, id: state.question?.id });
  io_.emit(a, { id: b.dataset.id });
});
async function copy(text) {
  try { await navigator.clipboard.writeText(text); }
  catch { const x = document.createElement('textarea'); x.value = text; document.body.append(x); x.select(); const ok = document.execCommand('copy'); x.remove(); if (!ok) return; }
  toast(t('copied'));
}
function saveName() { const n = $('name').value.trim(); if (!n) { toast(t('needName')); return false; } window.nick = n; store.set('name', n); return true; }
document.addEventListener('input', e => { if (e.target.id === 'name') store.set('name', e.target.value.trim()); });
document.addEventListener('change', e => {
  if (e.target.id === 'size') { document.documentElement.dataset.size = e.target.value; store.set('size', e.target.value); }
  if (e.target.id === 'theme') { document.documentElement.dataset.theme = e.target.value; store.set('theme2', e.target.value); }
  if (e.target.id === 'lang') { lang = e.target.value; store.set('lang', lang); render(); }
});
io_.on('connect', () => { const s = JSON.parse(store.get('session') || 'null'); if (s) io_.emit('resume', s); });
io_.on('session', s => store.set('session', JSON.stringify(s)));
io_.on('state', s => { const o = state; if (o && o.phase !== s.phase) sfx('phase'); if (o && s.players.length > o.players.length) sfx('join'); state = s; deadline = Date.now() + s.left; render(); });
io_.on('gone', why => { store.set('session', 'null'); state = null; ui = {}; screen = 'menu'; render(); if (why) toast(msg(why)); });
io_.on('fail', why => toast(msg(why)));
document.documentElement.dataset.theme = store.get('theme2') || 'dark';
document.documentElement.dataset.size = store.get('size') || 'medium';
render();
