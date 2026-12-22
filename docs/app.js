const $ = s => document.querySelector(s), app = $('#app'), box = $('#box');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const COLOURS = ['#ffcf33', '#ff8a6b', '#5fd6a4', '#7cc4ff', '#c3a6ff', '#ff9ccf', '#b8e04a', '#54d3d6', '#ffb35c', '#cfd3dc'];
const newId = () => Math.random().toString(36).slice(2, 8);
const DEMO = new URLSearchParams(location.search).has('demo') || window.START_DEMO;
const save = (k, v) => { try { localStorage.setItem(k, v) } catch {} }, load = k => { try { return localStorage.getItem(k) } catch { return null } };

// The house is found by a long secret code in the link, after the #
// A link ending in #new=… fills in the first screen with a house someone already planned
let planned = null;
try { const m = location.hash.match(/^#new=([\w-]+)$/); if (m) planned = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)))) } catch {}
// ?new always starts an empty house, even on a phone that already has one
const NEW = new URLSearchParams(location.search).has('new');
let code = planned || NEW ? '' : location.hash.slice(1).match(/^[a-z0-9]{16,40}$/)?.[0] || (location.hash || NEW ? '' : load('turnsape-code'));
if (!code) code = [...crypto.getRandomValues(new Uint8Array(20))].map(b => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
if (DEMO) code = 'demo';
let me = DEMO ? 'p0' : load('turnsape-me-' + code), view = 'now', H = {}, today = Rota.tonight(), P = {};
let draft = null; // the names being typed on the first screen

const people = () => H.setup?.people || {}, order = () => (H.setup?.order || []).filter(i => people()[i]);
const name = id => people()[id]?.name || 'Someone', colour = id => COLOURS[(people()[id]?.colour ?? 0) % COLOURS.length];
const who = id => id === me ? 'You' : name(id);
const job = id => H.setup.chores[id] || {};
const nice = (d, long) => {
  const n = Rota.gap(today, d);
  if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
  return Rota.day(d).toLocaleDateString('en-GB', long || Math.abs(n) > 6 ? { weekday: 'short', day: 'numeric', month: 'short' } : { weekday: 'long' });
};
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dot = id => `<span class="dot" style="--c:${colour(id)}" aria-hidden="true">${esc([...name(id)][0]?.toUpperCase())}</span>`;
const nightly = () => Object.keys(P).find(i => +job(i).every === 1) || Object.keys(P)[0];
const link = () => DEMO ? location.href : location.origin + location.pathname + '#' + code;
const write = c => Sync.set(c);

function why(t) {
  const n = who(t.who), was = t.instead ? name(t.instead) : '';
  if (t.why === 'again') return t.who === me ? "You missed the last one, so it's still yours" : `Missed the last one, so it's still ${n}'s turn`;
  if (t.why === 'payback') return t.who === me ? `${was} covered for you, so this one is yours` : `Paying ${t.instead === me ? 'you' : was} back for covering`;
  if (t.why === 'swap') return 'Swapped';
  if (t.why === 'away') return `Stepping in while ${t.instead === me ? 'you are' : was + ' is'} away`;
  return '';
}

// Sending to WhatsApp

function whatsapp(text) { window.open('https://wa.me/?text=' + encodeURIComponent(window.START_DEMO ? text : text + '\n' + link()), '_blank', 'noopener') }
const remind = t => whatsapp(`*${name(t.who)}*, giliran kau ${t.late ? 'dah lepas' : Rota.gap(today, t.date) <= 0 ? (+job(t.chore).every === 1 ? 'malam ni' : 'hari ni') : nice(t.date).toLowerCase()}: ${job(t.chore).name.toLowerCase()} 🙏`);
const brag = t => whatsapp(`${job(t.chore).name}: settled ✅ by *${name(t.done.by)}*${t.done.by !== t.who ? `. ${name(t.who)} owes a turn 👀` : ''}`);

// Screens

function draw() {
  H = Sync.data(); today = Rota.tonight();
  const nav = $('#nav');
  if (!H.setup) { nav.hidden = true; return Sync.isReady() || !DATABASE ? first() : void (app.innerHTML = '<div class="in" style="padding-top:80px"><p class="m">Opening your house. This needs internet the first time.</p></div>') }
  // Only a house that exists becomes this phone's own, so looking at an empty one changes nothing
  if (!DEMO && load('turnsape-code') !== code) save('turnsape-code', code);
  P = Rota.plan(H.setup, H.slots, today);
  if (!people()[me]) { nav.hidden = true; return choose() }
  nav.hidden = false;
  nav.querySelectorAll('button').forEach(b => b.dataset.v === view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  // Never wipe a box someone is typing in
  if (app.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
  app.innerHTML = view === 'now' ? now() : view === 'mine' ? mine() : house();
}

function now() {
  const main = nightly(), t = Rota.current(P[main].list, today), last = P[main].list.filter(x => x.date < today).at(-1);
  const verb = t.week && t.date === today ? `Week ${t.week}, ${Rota.day(today).toLocaleDateString('en-GB', { weekday: 'long' })}` : t.date > today && !t.done ? `Starts ${/^To/.test(nice(t.date)) ? nice(t.date).toLowerCase() : nice(t.date)}` : +job(main).every === 1 ? 'Tonight' : nice(t.date);
  const asks = Object.entries(H.asks || {}).filter(([, a]) => a.to === me && valid(a));
  const show = t.done ? t.done.by : t.who, long = Math.max(...name(show).split(' ').map(w => w.length), 4);
  let s = `<div class="hero" style="--c:${colour(show)};--fit:${Math.min(24, 145 / long)}vw"><div class="in"><div class="top"><button class="home" data-do="settings" aria-label="Edit house, people and jobs">${esc(H.setup.house || 'Our house')} <span aria-hidden="true">✎</span></button><button data-do="who">${esc(name(me))}</button></div>
  <p class="job">${t.done ? 'Done' + (t.week ? `, week ${t.week} ${Rota.day(t.date).toLocaleDateString('en-GB', { weekday: 'long' })}` : '') : esc(verb)}: ${esc(job(main).name.toLowerCase())}</p><h1>${esc(name(show))}</h1>`;
  if (t.done) s += `<p class="why">${t.done.by === t.who ? `Ticked at ${clock(t.done.at)}` : `Covered for ${t.who === me ? 'you' : esc(name(t.who))} at ${clock(t.done.at)}. ${t.who === me ? 'You take' : esc(name(t.who)) + ' takes'} ${t.done.by === me ? 'your' : 'the'} next turn`}</p>
  <div class="row"><button class="go" data-do="brag" data-k="${t.key}">Tell the group</button><button class="txt" data-do="undo" data-k="${t.key}">Undo</button></div>`;
  else s += `<p class="why">${esc(why(t))}</p><div class="row">${t.date > today ? '' : `<button class="go" data-do="done" data-k="${t.key}">${t.who === me ? "It's done" : `I did it for ${esc(name(t.who))}`}</button>`}${t.who === me ? `<button class="alt" data-do="swap" data-k="${t.key}">Swap</button>` : `<button class="alt" data-do="remind" data-k="${t.key}">Remind in WhatsApp</button>`}</div>`;
  s += '</div></div><div class="in">';
  for (const [id, a] of asks) s += `<div class="note" style="--c:${colour(a.from)}"><b>${esc(name(a.from))} wants to swap ${esc(job(a.chore).name.toLowerCase())}</b><p>You take ${nice(a.a)}. ${esc(name(a.from))} takes ${nice(a.b)}.</p><div class="row"><button class="go" data-do="yes" data-id="${id}">Accept</button><button class="alt" data-do="no" data-id="${id}">No</button></div></div>`;
  if (last?.missed) s += `<div class="line" style="border:0;margin-top:14px"><div class="grow"><b>${nice(last.date)} wasn't ticked</b><p class="m">${esc(who(last.who))} had it. Was it done?</p></div><button class="alt" data-do="late" data-k="${last.key}">It was</button></div>`;
  if (keepable()) s += `<div class="note" style="--c:#cfd3dc"><b>Keep Turn Sape on your home screen</b><p>${installer ? 'Then it opens in one tap, like an app.' : howToKeep()}</p><div class="row">${installer ? '<button class="go" data-do="install">Add it</button>' : ''}<button class="${installer ? 'alt' : 'go'}" data-do="gotit">${installer ? 'Not now' : 'Got it'}</button></div></div>`;
  if (P[main].list.length > 1) s += `<h2>Coming up</h2>` + P[main].list.filter(x => x.date > t.date).slice(0, 6).map(x => `<div class="line">${dot(x.who)}<div class="grow"><b>${esc(who(x.who))}</b>${why(x) ? `<p class="m">${esc(why(x))}</p>` : ''}</div><span class="m">${nice(x.date)}</span></div>`).join('');
  const others = Object.keys(P).filter(i => i !== main);
  if (others.length) s += '<h2>Around the house</h2>';
  for (const i of others) {
    const x = Rota.current(P[i].list, today); if (!x) continue;
    const n = Rota.gap(today, x.date), can = n <= 3;
    s += `<div class="line">${dot(x.done ? x.done.by : x.who)}<div class="grow"><b>${esc(job(i).name)}: ${esc(who(x.done ? x.done.by : x.who))}</b><p class="m">${x.done ? 'Done' : x.late ? `${x.late} day${x.late > 1 ? 's' : ''} late` : n === 0 ? 'Due today' : `Due ${nice(x.date, 1)}, in ${n} day${n > 1 ? 's' : ''}`}${!x.done && why(x) ? '. ' + esc(why(x)) : ''}</p></div>${x.done ? `<button class="txt" data-do="undo" data-k="${x.key}">Undo</button>` : can ? `<button class="alt" data-do="done" data-k="${x.key}">${x.who === me ? 'Done' : 'I did it'}</button>` : ''}</div>`;
  }
  const st = Sync.status();
  return s + `<p class="m" style="margin-top:26px">${DEMO ? 'This is a made-up house. Try anything, nothing is saved.' : st === 'local' ? 'Only on this phone for now. Housemates can\'t see it yet.' : st === 'offline' ? 'No connection. Your changes are kept and will be sent.' : st === 'sending' ? 'Sending' : 'Everyone in the house sees this.'}</p>${DEMO && window.START_DEMO ? '' : DEMO ? '<div class="row" style="margin-top:12px"><a href="?new" class="go" style="display:inline-grid;place-items:center;text-decoration:none">Make your own house</a></div>' : ''}</div>`;
}

// Keeping it on the home screen, so nobody has to scroll through WhatsApp for the link
let installer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installer = e; draw() });
const keepable = () => !DEMO && !matchMedia('(display-mode: standalone)').matches && !navigator.standalone && /iPhone|iPad|Android/.test(navigator.userAgent) && !load('turnsape-kept');
const howToKeep = () => /Android/.test(navigator.userAgent) ? 'Tap the ⋮ menu at the top, then Add to Home screen.' : 'Tap the Share button, then Add to Home Screen. If you don\'t see it, open this link in Safari first.';

const slots = () => Object.values(P).flatMap(p => p.list);
const slot = k => slots().find(t => t.key === k);
const valid = a => { const x = slot(a.chore + '_' + a.a), y = slot(a.chore + '_' + a.b); return x && y && !x.done && !y.done && x.date >= today && y.date >= today && x.who === a.from && y.who === a.to };

function mine() {
  const list = slots().filter(t => t.who === me && !t.done && !t.missed && t.date >= today).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 8);
  const sent = Object.entries(H.asks || {}).filter(([, a]) => a.from === me && valid(a)), trips = Object.entries(people()[me].away || {}).filter(([, a]) => a.to >= today);
  return `<div class="in"><h2 style="font-size:40px;margin-top:28px">My turns</h2>
  ${list.map(t => `<div class="line"><div class="grow"><b>${nice(t.date, Rota.gap(today, t.date) > 1)}</b><p class="m">${esc(job(t.chore).name)}${why(t) ? '. ' + esc(why(t)) : ''}</p></div><button class="alt" data-do="swap" data-k="${t.key}">Swap</button></div>`).join('') || '<p class="m">Nothing for you in the next 2 months.</p>'}
  ${sent.map(([id, a]) => `<div class="line"><div class="grow"><b>Waiting for ${esc(name(a.to))}</b><p class="m">Your ${nice(a.a)} for their ${nice(a.b)}</p></div><button class="txt" data-do="no" data-id="${id}">Cancel</button></div>`).join('')}
  ${window.START_DEMO ? '' : `<h2>Get reminded</h2><p class="m">Puts your next turns in your phone's calendar, with an alert at 9 pm. Add them again after a swap.</p><div class="row" style="margin-top:12px"><button class="go" data-do="calendar">Add to my calendar</button></div>`}
  <h2>Going away?</h2><p class="m">Balik kampung or a trip: you won't be given a turn, and you won't owe anyone.</p>
  ${trips.map(([id, a]) => `<div class="line"><div class="grow"><b>${nice(a.from, 1)} to ${nice(a.to, 1)}</b></div><button class="txt" data-do="back" data-id="${id}">Remove</button></div>`).join('')}
  <div class="row" style="flex-wrap:nowrap"><div style="flex:1"><label for="from">From</label><input type="date" id="from" min="${today}" value="${Rota.add(today, 1)}"></div><div style="flex:1"><label for="to">Until</label><input type="date" id="to" min="${today}" value="${Rota.add(today, 3)}"></div></div>
  <div class="row" style="margin-top:14px"><button class="alt" data-do="away">I'm away these days</button></div></div>`;
}

function house() {
  const main = nightly(), month = today.slice(0, 7), s = Rota.score(P, order(), month), n = Rota.streak(P[main].list, today);
  const most = Math.max(0, ...Object.values(s).map(x => x.missed)), worst = most ? order().filter(i => s[i].missed === most) : [];
  const past = slots().filter(t => (t.done || t.missed) && t.date <= today).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 14);
  return `<div class="in"><h2 style="font-size:40px;margin-top:28px">${esc(H.setup.house || 'Our house')}</h2><div class="row"><button class="go" data-do="settings">Edit names and jobs</button><button class="alt" data-do="invite">Invite housemates</button></div><div style="padding-top:32px"><p class="big">${n}</p><p class="m">${n === 1 ? 'night' : 'nights'} in a row with the ${esc(job(main).name.toLowerCase())} done</p></div>
  <div class="note" ${worst.length ? `style="--c:${colour(worst[0])}"` : 'style="--c:#cfd3dc"'}><b>${worst.length ? `Most missed: ${esc(worst.map(name).join(' and '))}, ${most} each`.replace(worst.length > 1 ? '' : ' each', '') : 'Nobody has missed a turn this month'}</b><p>Whoever has missed the most on the last day of the month ${esc(H.setup.forfeit || 'loses')}.</p></div>
  <h2>This month</h2><div class="score head"><span></span><span>Done</span><span>Helped</span><span>Missed</span></div>
  ${order().sort((a, b) => s[b].done - s[a].done || s[a].missed - s[b].missed).map(i => `<div class="score"><span>${dot(i)}${esc(who(i))}</span><span>${s[i].done}</span><span>${s[i].cover}</span><span>${s[i].missed}</span></div>`).join('')}
  ${timetable()}
  <h2>What happened</h2>${past.map(t => `<div class="line"><div class="grow"><b>${esc(job(t.chore).name)}, ${nice(t.date).toLowerCase().replace(/^./, c => c.toUpperCase())}</b><p class="m">${t.done ? `${esc(who(t.done.by))}${t.done.by !== t.who ? ` for ${t.who === me ? 'you' : esc(name(t.who))}` : ''}` : `${esc(who(t.who))} missed it`}</p></div>${t.done ? `<button class="txt" data-do="undo" data-k="${t.key}">Not done</button>` : `<button class="txt" data-do="late" data-k="${t.key}">It was done</button>`}</div>`).join('') || '<p class="m">Nothing yet.</p>'}
</div>`;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** The weekly timetable, with today marked. */
function timetable() {
  return Object.values(H.setup.chores).filter(c => c.weekly).map(c => {
    const now = Rota.place(Rota.week(c, today), today);
const weeks = c.order.length / 7, parts = [];
    for (let from = 0; from < weeks; from += 4) {
      const ws = [0, 1, 2, 3].map(w => from + w).filter(w => w < weeks);
      parts.push(`<table class="grid"><thead><tr><td></td>${ws.map(w => `<th scope="col">Week ${w + 1}</th>`).join('')}</tr></thead><tbody>${DAYS.map((d, i) => `<tr><th scope="row">${d}</th>${ws.map(w => { const id = c.order[w * 7 + i]; return `<td${w * 7 + i === now ? ' class="now" aria-current="date"' : ''} style="--c:${colour(id)}">${esc(people()[id] ? name(id) : '?')}</td>` }).join('')}</tr>`).join('')}</tbody></table>`);
    }
    return `<h2>${esc(c.name)} timetable</h2>${parts.join('<div style="height:16px"></div>')}<p class="m" style="margin-top:8px">After week ${weeks} it goes back to week 1. The outlined box is today.</p>`;
  }).join('');
}

// First time, and choosing who you are

function first() {
  draft = draft || (planned ? { house: planned.house || '', names: planned.people.map(p => String(p[0])), start: planned.start > today ? planned.start : today, keep: true } : { house: '', names: Array(10).fill(''), start: today, keep: false });
  if (document.activeElement?.closest?.('#app')) return;
  app.innerHTML = `<div class="in start" style="padding-top:44px"><h1>Turn Sape?</h1><p style="margin-top:14px;font-size:19px">Whose turn is it? Never argue about the trash again.</p>
  <h2>Who lives here?</h2><label for="hn">House name</label><input id="hn" value="${esc(draft.house)}" placeholder="Rumah kami" maxlength="30">
  <label>Names. ${planned ? 'In the order they take turns' : 'The first one is you. Leave the rest empty'}</label>${draft.names.map((n, i) => `<input class="nm" data-i="${i}" value="${esc(n)}" placeholder="${i || planned ? 'Housemate' : 'Your name'}" aria-label="Name ${i + 1}" maxlength="20" style="margin-bottom:8px">`).join('')}
  <button class="txt" data-do="more">Add another person</button>
  <label for="st">First night</label><input type="date" id="st" min="${today}" value="${draft.start}"><label for="or">Order</label><select id="or"><option value="">Fair random timetable</option><option value="1" ${draft.keep ? 'selected' : ''}>Keep the order above</option></select>
  <p class="m" style="margin-top:18px">Everyone gets the same number of trash nights, and each day of the week once. Sweeping and mopping are every 2 weeks, from the first Saturday. You can change all of it later.</p>
  <div class="row" style="margin-top:18px"><button class="go" data-do="create">Start our house</button><a class="txt" href="?demo">See an example first</a></div><p id="msg" role="alert" style="margin-top:12px"></p></div>`;
}
function choose() {
  app.innerHTML = `<div class="in start" style="padding-top:44px"><h1>Who are you?</h1><p class="m" style="margin:12px 0 18px">Tap your name. This phone will remember it.</p>${order().map(i => `<button class="pick" data-do="iam" data-id="${i}">${dot(i)}${esc(name(i))}</button>`).join('')}</div>`;
}
function create() {
  const rows = draft.names.map((n, i) => ({ n: n.trim(), i })).filter(r => r.n), names = rows.map(r => r.n);
  if (names.length < 2) return $('#msg').textContent = 'Type at least 2 names';
  if (new Set(names.map(n => n.toLowerCase())).size < names.length) return $('#msg').textContent = 'Two people have the same name. Add a letter so you can tell them apart';
  const people = {}, ids = names.map((n, i) => { const id = newId() + i; people[id] = { name: n, colour: planned?.people[rows[i].i]?.[1] ?? i }; return id });
  if (!planned) { me = ids[0]; save('turnsape-me-' + code, me) }
  const start = draft.start >= today ? draft.start : today, jobs = chores(ids.length, start);
  if (planned) for (const [k, j] of Object.entries(planned.jobs || {})) if (jobs[k]) { if (j.name) jobs[k].name = String(j.name); if (j.order) { jobs[k].order = j.order.map(x => ids[rows.findIndex(r => r.i === x)]).filter(Boolean); jobs[k].offset = 0 } }
  const order = draft.keep ? ids : shuffle(ids);
  if (!draft.keep) Object.assign(jobs.trash, { weekly: true, order: fairOrder(order, jobs, start), offset: Rota.place(1, start) });
  write({ setup: { house: draft.house.trim(), people, order, chores: jobs, forfeit: planned?.forfeit || 'buys teh tarik for the house' } });
  view = 'now'; draw(); reveal(start);
}
function chores(n, start) {
  const sat = Rota.add(start, (6 - Rota.day(start).getDay() + 7) % 7);
  return { trash: { name: 'Trash', every: 1, start, offset: 0 }, sweep: { name: 'Sweep the floor', every: 14, start: sat, offset: Math.floor(n / 2) }, mop: { name: 'Mop the floor', every: 14, start: sat, offset: 0 } };
}
/** A fair timetable whose week 1 holds this date. Whoever has another job that day is left free. */
function fairOrder(ids, jobs, date, tonight) {
  const monday = Rota.add(date, -((Rota.day(date).getDay() + 6) % 7)), size = ids.length * 7, busy = {}, others = Object.fromEntries(Object.entries(jobs).filter(([, x]) => !x.weekly && +x.every > 1));
  for (const { list } of Object.values(Rota.plan({ people: Object.fromEntries(ids.map(i => [i, {}])), order: ids, chores: others }, {}, monday, size))) for (const t of list) { const at = Rota.gap(monday, t.date) % size; if (at >= 0) (busy[at] = busy[at] || []).push(t.who) }
  const now = Rota.place(1, date);
  return Rota.fair(ids, ids.includes(tonight) && !(busy[now] || []).includes(tonight) ? { [now]: tonight } : {}, busy);
}
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }
function reveal(start) {
  const first = P[nightly()].list.filter(t => t.date >= start).slice(0, 7);
  ask(`<h2>Your first week</h2>${first.map(t => `<div class="line">${dot(t.who)}<b class="grow">${esc(name(t.who))}</b><span class="m">${nice(t.date)}</span></div>`).join('')}<p class="m" style="margin-top:12px">The full timetable is under House.</p><div class="row"><button class="go" data-do="invite">Invite housemates</button><button class="alt" data-do="close">Close</button></div>`);
}

// Boxes

function ask(html) { box.innerHTML = html; if (!box.open) box.showModal(); box.scrollTop = 0 }
function pickPerson(title, k) { ask(`<h2>${title}</h2>${order().map(i => `<button class="pick" data-do="did" data-k="${k}" data-id="${i}">${dot(i)}${esc(who(i))}</button>`).join('')}<div class="row"><button class="txt" data-do="close">Cancel</button></div>`) }
function swapBox(k) {
  const t = slot(k), seen = new Set(), others = P[t.chore].list.filter(x => x.date > today && x.date !== t.date && x.who !== me && !x.done && !seen.has(x.who) && seen.add(x.who));
  ask(`<h2>Swap ${/^To/.test(nice(t.date)) ? nice(t.date).toLowerCase() : nice(t.date)} with</h2><p class="m">They have to accept. Until then it stays yours.</p>${others.map(x => `<button class="pick" data-do="askswap" data-k="${k}" data-to="${x.key}">${dot(x.who)}<span style="flex:1">${esc(name(x.who))}</span><span class="m">${nice(x.date, 1)}</span></button>`).join('')}<div class="row"><button class="txt" data-do="close">Cancel</button></div>`);
}
let S = null; // settings being edited
function settings() {
  if (!S) {
    S = JSON.parse(JSON.stringify({ house: H.setup.house || '', forfeit: H.setup.forfeit || '', people: people(), order: order(), chores: H.setup.chores }));
    for (const c of Object.values(S.chores)) if (c.weekly) c.now = Rota.week(c, today);
  }
  ask(`<h2>Edit house</h2><label for="sh">House name</label><input id="sh" data-s="house" value="${esc(S.house)}" maxlength="30">
  <label>People, in order</label>${S.order.map((i, k) => `<div class="edit"><span class="dot" style="--c:${COLOURS[(S.people[i].colour || 0) % COLOURS.length]}">${k + 1}</span><input data-p="${i}" value="${esc(S.people[i].name)}" aria-label="Name" maxlength="20"><button data-do="up" data-n="${k}" aria-label="Move ${esc(S.people[i].name)} up" ${k ? '' : 'disabled style="opacity:.3"'}>↑</button><button data-do="drop" data-n="${k}" aria-label="Remove ${esc(S.people[i].name)}">✕</button></div>`).join('')}
  <div class="row" style="margin-top:4px"><button class="alt" data-do="addp">Add person</button><button class="alt" data-do="mix">Draw again</button></div>
  <h2 style="margin-top:28px">Jobs</h2>${Object.entries(S.chores).map(([i, c]) => `<div class="job2"><div><label for="c${i}">Job</label><input id="c${i}" data-c="${i}" data-f="name" value="${esc(c.name)}" maxlength="30"></div><div><label for="e${i}">Every how many days</label><input id="e${i}" data-c="${i}" data-f="every" inputmode="numeric" value="${esc(c.every)}"></div><div><label for="d${i}">First day</label><input id="d${i}" type="date" data-c="${i}" data-f="start" value="${esc(c.start)}"></div>${jobExtra(i, c)}<button class="txt" data-do="dropc" data-id="${i}" style="justify-self:start">Remove job</button></div>`).join('')}
  <button class="alt" data-do="addc">Add job</button>
  <label for="sf">Most misses in a month…</label><input id="sf" data-s="forfeit" value="${esc(S.forfeit)}" maxlength="60" placeholder="buys teh tarik for the house">
  <p class="m" style="margin-top:14px">Adding or removing people draws a new fair timetable from today. Fixing a name changes nothing else.</p>
  <div class="row"><button class="go" data-do="keep">Save</button><button class="txt" data-do="close">Cancel</button></div><p id="smsg" role="alert" style="margin-top:10px"></p>`);
}
const round = c => { const own = (c.order || []).filter(i => S.order.includes(i)); return own.length ? [...own, ...S.order.filter(i => !own.includes(i))] : S.order };
/** Below each job: its weekly timetable, or who goes first. */
function jobExtra(i, c) {
  const pick = (id, k, now) => `<select data-c="${i}" data-f="${k}" id="${k}${i}">${S.order.map(p => `<option value="${p}" ${p === now ? 'selected' : ''}>${esc(S.people[p].name || 'New')}</option>`).join('')}</select>`;
  if (+c.every !== 1) { const r = round(c); return `<div class="wide"><label for="first${i}">Who goes first</label>${pick(i, 'first', c.first || r[(+c.offset || 0) % r.length])}</div>` }
  if (!c.weekly) return `<div class="wide" style="margin-top:12px"><button class="alt" data-do="weekly" data-id="${i}">Use a fair weekly timetable</button></div>`;
  return `<div class="wide"><label for="now${i}">This week is</label><select id="now${i}" data-c="${i}" data-f="now">${c.order.map((_, k) => k / 7 + 1).filter(Number.isInteger).map(w => `<option value="${w}" ${w === +c.now ? 'selected' : ''}>Week ${w}</option>`).join('')}</select>
  <div style="margin:12px 0 4px"><button class="alt" data-do="weekly" data-id="${i}">Shuffle fairly</button><p class="m" style="margin-top:8px">Everyone gets the same number of nights, and each day of the week once.</p></div>
  ${c.order.map((_, k) => k / 7).filter(Number.isInteger).map(w => `<details><summary>Week ${w + 1}</summary><div class="days">${DAYS.map((d, k) => `<label>${d}<select data-c="${i}" data-g="${w * 7 + k}">${S.order.map(p => `<option value="${p}" ${p === c.order[w * 7 + k] ? 'selected' : ''}>${esc(S.people[p].name || 'New')}</option>`).join('')}</select></label>`).join('')}</div></details>`).join('')}</div>`;
}
function keepSettings() {
  S.order = S.order.filter(i => S.people[i].name.trim());
  if (S.order.length < 2) return $('#smsg').textContent = 'Keep at least 2 people';
  if (!Object.keys(S.chores).length) return $('#smsg').textContent = 'Keep at least 1 job';
  const old = H.setup, ch = { 'setup/house': S.house.trim(), 'setup/forfeit': S.forfeit.trim() };
  const again = JSON.stringify(old.order) !== JSON.stringify(S.order), pairs = {};
  for (const i of S.order) S.people[i].name = S.people[i].name.trim();
  // Past nights stay in the list, so only a real change to who or when starts it again
  let k = 0;
  for (const [i, c] of Object.entries(S.chores).sort(([, a], [, b]) => !!a.weekly - !!b.weekly)) {
    c.name = c.name.trim() || 'Job'; c.every = Math.min(365, Math.max(1, parseInt(c.every) || 1));
    if (!/^\d{4}-\d\d-\d\d$/.test(c.start)) c.start = today;
    if (c.weekly) {
      // Only a different timetable, or a different week, starts it again. Fixing a name does not.
      const was = old.chores[i], moved = S.order.some(p => !c.order.includes(p)) || c.order.some(p => !S.order.includes(p));
      // Someone moved in or out: draw it again, so everyone still gets the same number of nights
      if (moved) { c.order = fairOrder(S.order, S.chores, today, P[i]?.list.find(t => t.date === today)?.who); c.now = 1 }
      const w = +c.now, same = was?.weekly && Rota.week(was, today) === w && JSON.stringify(was.order) === JSON.stringify(c.order);
      delete c.now; delete c.first; c.every = 1;
      if (same) { c.start = was.start; c.offset = was.offset } else { c.start = today; c.offset = Rota.place(w, today) }
      continue;
    }
    const first = c.first; delete c.first; delete c.now;
    const was = old.chores[i], moved = !was || was.every !== c.every || was.start !== c.start;
    if ((again || moved) && c.start < today) { while (c.start < today) c.start = Rota.add(c.start, c.every) }
    if (c.order) c.order = c.order.filter(p => S.people[p] && S.order.includes(p));
    if (again && c.order && !first) {
      // Whoever is next stays next. New people go in the middle and at the end, and a second job on
      // the same day runs half a round behind, so pairs stay together and nobody gets both jobs
      const day = c.every + '/' + c.start, half = Math.ceil(S.order.length / 2);
      if (!pairs[day]) {
        const own = c.order.filter(p => S.order.includes(p)), next = own.indexOf(P[i]?.list.find(t => t.date === c.start)?.who), line = [...own.slice(Math.max(0, next)), ...own.slice(0, Math.max(0, next))], at = Math.floor(line.length / 2);
        S.order.filter(p => !own.includes(p)).forEach((p, k) => k % 2 ? line.push(p) : line.splice(at + Math.floor(k / 2), 0, p));
        pairs[day] = line; c.order = line;
      } else c.order = [...pairs[day].slice(half), ...pairs[day].slice(0, half)];
      c.offset = 0; continue;
    }
    if (first && S.order.includes(first)) { c.offset = round(c).indexOf(first); continue }
    if ((again || !was) && !c.order) c.offset = c.every === 1 ? 0 : (Math.floor(S.order.length / 2) + k++) % S.order.length;
  }
  Object.assign(ch, { 'setup/people': Object.fromEntries(S.order.map(i => [i, S.people[i]])), 'setup/order': S.order, 'setup/chores': S.chores });
  S = null; box.close(); write(ch);
}

function calendar() {
  const list = slots().filter(t => t.who === me && !t.done && t.date >= today).slice(0, 30), z = s => s.replace(/-/g, '');
  const text = s => String(s).replace(/([\\;,])/g, '\\$1');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Turn Sape//EN', ...list.flatMap(t => ['BEGIN:VEVENT', `UID:${t.key}-${me}@turnsape`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART:${z(t.date)}T210000`, `DTEND:${z(t.date)}T211500`, `SUMMARY:${text('Your turn: ' + job(t.chore).name)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Your turn', 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n') + '\r\n';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' })); a.download = 'my-turns.ics'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// Every button

const tick = (t, by, at = Date.now()) => write({ [`slots/${t.key}/done`]: { by, who: t.who, at } });
const actions = {
  done: b => tick(slot(b.k), me),
  undo: b => write({ [`slots/${b.k}/done`]: null }),
  late: b => pickPerson('Who did it?', b.k),
  did: b => { box.close(); tick(slot(b.k), b.id) },
  remind: b => remind(slot(b.k)), brag: b => brag(slot(b.k)),
  swap: b => swapBox(b.k),
  askswap: b => {
    const x = slot(b.k), y = slot(b.to), id = newId();
    write({ ['asks/' + id]: { chore: x.chore, a: x.date, b: y.date, from: me, to: y.who } });
    const text = `*${name(y.who)}*, swap ${job(x.chore).name.toLowerCase()} dengan aku? Kau ambil ${nice(x.date, 1)}, aku ambil ${nice(y.date, 1)} 🙏`;
    ask(`<h2>Asked ${esc(name(y.who))}</h2><p>They'll see it when they open the app. Send a message so they know.</p><div class="row"><button class="go" id="tell">Tell them in WhatsApp</button><button class="alt" data-do="close">Close</button></div>`);
    $('#tell').onclick = () => whatsapp(text);
  },
  yes: b => { const a = H.asks[b.id]; if (valid(a)) write({ [`slots/${a.chore}_${a.a}/over`]: a.to, [`slots/${a.chore}_${a.b}/over`]: a.from, ['asks/' + b.id]: null }) },
  no: b => write({ ['asks/' + b.id]: null }),
  away: () => { const f = $('#from').value, t = $('#to').value; if (!f || !t || t < f) return $('#to').focus(); document.activeElement.blur(); write({ [`setup/people/${me}/away/${newId()}`]: { from: f, to: t } }) },
  back: b => write({ [`setup/people/${me}/away/${b.id}`]: null }),
  calendar, settings: () => { S = null; settings() }, keep: keepSettings,
  up: b => { const n = +b.n; [S.order[n - 1], S.order[n]] = [S.order[n], S.order[n - 1]]; settings() },
  drop: b => { S.order.splice(+b.n, 1); settings() },
  addp: () => { const id = newId(), used = S.order.map(i => S.people[i].colour); S.people[id] = { name: '', colour: Math.max(0, COLOURS.findIndex((_, i) => !used.includes(i))) }; S.order.push(id); settings(); box.querySelector(`[data-p="${id}"]`).focus() },
  mix: () => { S.order = shuffle(S.order); settings() },
  weekly: b => {
    const c = S.chores[b.id], others = {}, t = P[b.id]?.list.find(t => t.date === today);
    for (const [i, x] of Object.entries(S.chores)) if (i !== b.id) others[i] = { ...x, offset: x.first ? round(x).indexOf(x.first) : x.offset };
    // Tonight stays with whoever has it now
    c.order = fairOrder(S.order, others, today, t?.who); c.weekly = true; c.every = 1; c.now = 1;
    settings(); $('#now' + b.id).focus();
  },
  addc: () => { const id = newId(); S.chores[id] = { name: '', every: 7, start: today }; settings(); $('#c' + id).focus() },
  dropc: b => { delete S.chores[b.id]; settings() },
  invite: () => whatsapp(DATABASE || DEMO ? `Guys, tak payah gaduh pasal sampah lagi 😂 Tekan link, pilih nama, siap. Pin this one:` : 'Turn Sape'),
  install: async () => { const i = installer; installer = null; i.prompt(); if ((await i.userChoice).outcome === 'accepted') save('turnsape-kept', 1); draw() },
  gotit: () => { save('turnsape-kept', 1); draw() },
  who: () => ask(`<h2>Who are you?</h2>${order().map(i => `<button class="pick" data-do="iam" data-id="${i}">${dot(i)}${esc(name(i))}</button>`).join('')}`),
  iam: b => { me = b.id; if (!DEMO) save('turnsape-me-' + code, me); if (box.open) box.close(); draw() },
  more: () => { draft.names.push(''); document.activeElement.blur(); first() },
  create, close: () => { S = null; box.close() },
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-do]'); if (b && !b.disabled) return actions[b.dataset.do]?.(b.dataset);
  const v = e.target.closest('[data-v]')?.dataset.v; if (v) { document.activeElement.blur(); view = v; draw(); scrollTo(0, 0) }
});
document.addEventListener('input', e => {
  const d = e.target.dataset, v = e.target.value;
  if (e.target.id === 'hn') draft.house = v; if (e.target.id === 'st') draft.start = v; if (e.target.id === 'or') draft.keep = !!v; if (d.i) draft.names[+d.i] = v;
  if (S && d.s) S[d.s] = v; if (S && d.p) S.people[d.p].name = v; if (S && d.c) { if (d.g) S.chores[d.c].order[+d.g] = v; else S.chores[d.c][d.f] = v }
});
document.addEventListener('focusout', () => setTimeout(() => { if (H.setup && people()[me]) draw() }, 200));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { Sync.again(); draw() } });
setInterval(() => { if (Rota.tonight() !== today) draw() }, 60000);

// An example house, so anyone can try it

function demo() {
  const names = ['Adam', 'Danish', 'Haziq', 'Irfan', 'Aiman', 'Syafiq', 'Zul', 'Kamal'], people = {}, slots = {};
  names.forEach((n, i) => people['p' + i] = { name: n, colour: i });
  // Three weeks of history before this one. The draw is the same every time, so the example does not jump about
  const start = Rota.add(today, -21 - (Rota.day(today).getDay() + 6) % 7), days = Rota.gap(start, today), order = ['p3', 'p5', 'p1', 'p7', 'p0', 'p2', 'p6', 'p4'];
  let seed = 12; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const setup = { house: 'Rumah No. 12', people, order, forfeit: 'buys teh tarik for the house', chores: { trash: { name: 'Trash', every: 1, weekly: true, start, offset: 0, order: Rota.fair(order, {}, {}, random) }, sweep: { name: 'Sweep the floor', every: 14, start: Rota.add(today, -12), offset: 4 }, mop: { name: 'Mop the floor', every: 14, start: Rota.add(today, -12), offset: 6 } } };
  for (let i = 0; i < days; i++) {
    const d = Rota.add(start, i), t = Rota.plan(setup, slots, d, 0).trash.list.at(-1);
    if (i === 4 || i === 13) continue;
    slots[t.key] = { done: { by: i === 16 ? 'p0' : t.who, who: t.who, at: +Rota.day(d) + 9.6 * 36e5 + i * 1e5 } };
  }
  for (const c of ['sweep', 'mop']) { const t = Rota.plan(setup, slots, today)[c].list[0]; slots[t.key] = { done: { by: t.who, who: t.who, at: +Rota.day(t.date) } } }
  return { setup, slots };
}
if (DEMO) {
  const D = demo(); let d = D;
  Sync.data = () => JSON.parse(JSON.stringify(d)); Sync.isReady = () => true; Sync.again = () => {};
  Sync.set = c => { for (const [p, v] of Object.entries(c)) { const k = p.split('/'); let o = d; for (const x of k.slice(0, -1)) o = o[x] = o[x] || {}; if (v === null) delete o[k.at(-1)]; else o[k.at(-1)] = v } draw() };
  draw();
} else {
  history.replaceState(null, '', location.pathname + '#' + code);
  Sync.open(code, draw); draw();
}
if ('serviceWorker' in navigator && /^https:|localhost/.test(location.protocol + location.hostname) && !window.START_DEMO) {
  // When a newer version takes over, open it straight away, but never while someone is typing
  const had = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !/INPUT|SELECT/.test(document.activeElement?.tagName) && !box.open) location.reload() });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
}
addEventListener('hashchange', () => { if (!DEMO && location.hash.slice(1) !== code) location.reload() });
