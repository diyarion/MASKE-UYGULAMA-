const express = require('express'), http = require('http'), crypto = require('crypto');
const app = express(), server = http.createServer(app), io = require('socket.io')(server);
app.use(express.static(__dirname + '/public'));
app.get(['/gizlilik', '/privacy'], (q, r) => r.sendFile(__dirname + '/public/gizlilik.html'));
const rooms = {};
const clean = (s, n) => String(s || '').trim().slice(0, n);
const num = (v, min, max, d) => Math.min(max, Math.max(min, parseInt(v) || d));
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

function view(r, p) {
  const host = p.id === r.host;
  const s = { code: r.code, phase: r.phase, host, me: p.id, cfg: r.cfg,
    left: Math.max(0, r.end - Date.now()),
    players: [...r.players.values()].map(x => ({ id: x.id, name: x.name, on: !!x.socket, done: x.done, rank: x.rank, host: x.id === r.host, rep: host && x.rep ? x.rep.size : 0 })),
    bans: host ? [...r.bans].map(([id, b]) => ({ id, name: b.name })) : [] };
  if (r.phase === 'write') s.mine = r.questions.filter(q => q.by === p.id).map(q => q.text);
  if (r.phase === 'answer') {
    s.total = p.order.length;
    s.index = p.order.filter(q => q.answers.has(p.id)).length;
    const q = p.order.find(q => !q.answers.has(p.id));
    if (q) s.question = { id: q.id, text: q.text };
  }
  if (r.phase === 'results') s.results = r.results;
  return s;
}
const send = r => r.players.forEach(p => p.socket && p.socket.emit('state', view(r, p)));

function phase(r, name, sec) {
  clearTimeout(r.timer);
  r.phase = name; r.rank = 0;
  r.players.forEach(p => { p.done = false; p.rank = 0; });
  r.end = sec ? Date.now() + sec * 1000 : 0;
  if (name === 'answer') {
    if (!r.questions.length) return phase(r, 'results');
    r.players.forEach(p => p.order = shuffle([...r.questions]));
  }
  if (name === 'results') r.results = shuffle([...r.questions]).map(q => ({ q: q.text, a: shuffle([...q.answers.values()].filter(Boolean)) }));
  if (sec) r.timer = setTimeout(() => phase(r, name === 'write' ? 'answer' : 'results', name === 'write' ? r.cfg.aTime : 0), sec * 1000);
  send(r);
}
function finish(r, p) { if (!p.done) { p.done = true; p.rank = ++r.rank; } }
function check(r) {
  if ((r.phase === 'write' || r.phase === 'answer') && [...r.players.values()].every(p => p.done || p.gone) && [...r.players.values()].some(p => p.done))
    phase(r, r.phase === 'write' ? 'answer' : 'results', r.phase === 'write' ? r.cfg.aTime : 0);
  else send(r);
}

io.on('connection', socket => {
  let r, p;
  const attach = (room, player) => {
    r = room; p = player;
    if (p.socket && p.socket !== socket) p.socket.disconnect();
    p.socket = socket; p.gone = false; clearTimeout(r.cleanup);
    socket.emit('session', { code: r.code, token: p.token });
    send(r);
  };
  const add = (room, name, dev) => {
    const player = { id: crypto.randomUUID(), token: crypto.randomUUID(), name, dev: clean(dev, 64) };
    room.players.set(player.id, player);
    return player;
  };
  const active = () => r && p && r.players.has(p.id);
  const on = (ev, fn) => socket.on(ev, d => fn(d || {}));
  on('create', d => {
    const name = clean(d.name, 20); if (!name || active()) return;
    let code; do code = String(crypto.randomInt(100000, 1000000)); while (rooms[code]);
    const room = rooms[code] = { code, players: new Map(), phase: 'lobby', questions: [], cfg: {}, end: 0, bans: new Map() };
    const player = add(room, name, d.dev); room.host = player.id; attach(room, player);
  });
  on('join', d => {
    const name = clean(d.name, 20), room = rooms[d.code];
    if (!name || active()) return;
    if (!room) return socket.emit('fail', 'notFound');
    if (room.phase !== 'lobby') return socket.emit('fail', 'started');
    if ([...room.bans.values()].some(b => b.dev && b.dev === clean(d.dev, 64))) return socket.emit('fail', 'bannedMsg');
    attach(room, add(room, name, d.dev));
  });
  on('resume', d => {
    const room = rooms[d.code], player = room && [...room.players.values()].find(x => x.token === d.token);
    player ? attach(room, player) : socket.emit('gone');
  });
  on('start', d => {
    if (!active() || p.id !== r.host || r.phase !== 'lobby') return;
    if (r.players.size < 2) return socket.emit('fail', 'min2');
    r.cfg = { qTime: num(d.qTime, 30, 600, 90), aTime: num(d.aTime, 60, 900, 180) };
    r.questions = []; phase(r, 'write', r.cfg.qTime);
  });
  on('question', d => {
    const text = clean(d.text, 200);
    if (!active() || r.phase !== 'write' || p.done || !text) return;
    r.questions.push({ id: crypto.randomUUID(), by: p.id, text, answers: new Map() });
    if (r.questions.filter(q => q.by === p.id).length >= 1) finish(r, p);
    check(r);
  });
  on('done', () => { if (active() && r.phase === 'write') { finish(r, p); check(r); } });
  on('answer', d => {
    const text = clean(d.text, 400);
    if (!active() || r.phase !== 'answer' || (!text && !d.skip)) return;
    const q = p.order.find(q => q.id === d.id); if (!q || q.answers.has(p.id)) return;
    q.answers.set(p.id, d.skip ? '' : text);
    if (p.order.every(q => q.answers.has(p.id))) finish(r, p);
    check(r);
  });
  on('again', () => { if (active() && p.id === r.host && r.phase === 'results') { r.questions = []; phase(r, 'lobby'); } });
  const remove = x => {
    r.players.delete(x.id);
    if (!r.players.size) { clearTimeout(r.timer); delete rooms[r.code]; return; }
    if (r.host === x.id) { r.host = r.players.keys().next().value; }
    check(r);
  };
  on('kick', d => {
    if (!active() || p.id !== r.host) return;
    const x = r.players.get(d.id); if (!x || x === p) return;
    if (d.ban) r.bans.set(crypto.randomUUID(), { dev: x.dev, name: x.name });
    if (x.socket) x.socket.emit('gone', d.ban ? 'bannedMsg' : 'kicked');
    remove(x);
  });
  on('unban', d => { if (active() && p.id === r.host && r.bans.delete(d.id)) send(r); });
  // Şikayet: oyuncu ya da içerik. İçerik şikayetinde yazanın kimliği kaydedilmez. Kayıtlar sunucu loguna (REPORT) düşer.
  on('report', d => {
    if (!active() || (p.rc = (p.rc || 0) + 1) > 15) return;
    const log = { room: r.code, type: clean(d.type, 10), reason: clean(d.reason, 10), t: new Date().toISOString() };
    if (d.type === 'player') {
      const x = r.players.get(d.id); if (!x || x === p) return;
      (x.rep = x.rep || new Set()).add(p.id); log.name = x.name;
    } else log.text = clean(d.text, 300);
    console.log('REPORT', JSON.stringify(log)); send(r);
  });
  on('leave', () => { if (active()) { remove(p); p = r = null; socket.emit('gone'); } });
  socket.on('disconnect', () => {
    if (!p || p.socket !== socket) return;
    p.socket = null; send(r);
    const x = p, rm = r;
    setTimeout(() => { if (!x.socket && rm.players.has(x.id)) { x.gone = true; check(rm); } }, 15000);
    const room = r;
    if (![...room.players.values()].some(x => x.socket))
      room.cleanup = setTimeout(() => { clearTimeout(room.timer); delete rooms[room.code]; }, 30 * 60000);
  });
});
server.listen(process.env.PORT || 3000, () => console.log('Maske: http://localhost:' + (process.env.PORT || 3000)));
