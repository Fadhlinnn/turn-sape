/*
 Works out whose turn it is. Nothing here touches the screen or the internet, so it can be tested alone.
 Every phone runs the same rules on the same data and gets the same answer.

 The rules, in order:
  1. Missed it?       It stays yours until you do it. The next person gets a free pass.
  2. Agreed a swap?   The swap counts.
  3. Someone covered for you?  You take their next turn.
  4. Away?            Whoever has done the least steps in.
  5. Otherwise        the list just goes round.

 A job can also follow a weekly timetable: 4 weeks of 7 days, Monday first, then back to week 1.
 The weeks carry on whatever the month does. Its order then holds 28 names, one for each day.
*/
const Rota = (() => {
  const pad = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const day = s => { const [y, m, d] = s.split('-'); return new Date(+y, m - 1, +d, 12) };
  const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d) };
  const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
  /** The turn changes at midnight, by the phone's own clock. */
  const tonight = (now = new Date()) => iso(now);

  function plan(setup, slots, today, ahead = 60) {
    const people = setup.people || {}, order = (setup.order || []).filter(id => people[id]);
    const out = {};
    if (!order.length) return out;
    const away = (id, date) => !people[id] || Object.values(people[id].away || {}).some(a => a.from <= date && date <= a.to);
    for (const [id, c] of Object.entries(setup.chores || {})) {
      const every = Math.max(1, +c.every || 1), own = (c.order || []).filter(p => people[p]), list = [], debts = [], load = {};
      // A job can go round in its own order. Anyone new joins at the end of it
      const round = c.weekly ? c.order : own.length ? [...own, ...order.filter(p => !own.includes(p))] : order;
      order.forEach(p => load[p] = 0);
      let stuck = null;
      for (let k = 0; ; k++) {
        const date = add(c.start, k * every);
        if (gap(today, date) > ahead || k > 2000) break;
        const slot = (slots || {})[id + '_' + date] || {}, base = round[(k + (+c.offset || 0)) % round.length];
        const t = { key: id + '_' + date, chore: id, date, who: base, why: '', done: slot.done || null, missed: false, late: 0, week: c.weekly ? Math.floor((k + (+c.offset || 0)) % 28 / 7) + 1 : 0 };
        const owed = debts.findIndex(d => d.to === base && !away(d.from, date));
        if (stuck && !away(stuck, date)) { t.who = stuck; t.why = 'again' }
        else if (slot.over && people[slot.over]) { t.who = slot.over; t.why = 'swap' }
        else if (owed >= 0) { t.who = debts[owed].from; t.why = 'payback'; t.instead = base; debts.splice(owed, 1) }
        else if (away(base, date)) {
          const free = order.filter(p => !away(p, date)).sort((a, b) => load[a] - load[b] || order.indexOf(a) - order.indexOf(b));
          if (free.length || !people[base]) { t.who = free[0] || order[0]; t.why = people[base] ? 'away' : ''; t.instead = base }
        }
        // What was true when it was ticked stays true, even if the list is edited later
        if (t.done && people[t.done.who]) t.who = t.done.who;
        stuck = null;
        if (t.done) {
          const by = t.done.by;
          if (people[by]) load[by]++;
          if (people[by] && by !== t.who) {
            const even = debts.findIndex(d => d.from === by && d.to === t.who);
            if (even >= 0) debts.splice(even, 1); else debts.push({ from: t.who, to: by });
          }
        } else {
          load[t.who]++;
          if (date < today) t.late = gap(date, today);
          // A nightly job is missed the next day. A job every 2 weeks stays open until the next one is due.
          if (gap(date, today) >= every) { t.missed = true; stuck = t.who }
        }
        list.push(t);
      }
      out[id] = { list, debts };
    }
    return out;
  }

  /** Where a day sits in the timetable: 0 is Monday of week 1, 27 is Sunday of week 4. */
  const place = (week, date) => (week - 1) * 7 + (day(date).getDay() + 6) % 7;
  const week = (c, date) => Math.floor((((gap(c.start, date) + (+c.offset || 0)) % 28) + 28) % 28 / 7) + 1;

  /** The one to do now: the oldest that is still open, or the next one coming. */
  const current = (list, today) => list.find(t => !t.missed && (!t.done || t.date >= today)) || null;

  /** Nights in a row that were done. Tonight only counts once it is done. */
  function streak(list, today) {
    let n = 0;
    for (const t of list.filter(t => t.date <= today).reverse()) {
      if (t.done) n++; else if (t.date === today) continue; else break;
    }
    return n;
  }

  /** This month's score for everyone: jobs done, done for others, and missed. */
  function score(plans, order, month) {
    const s = Object.fromEntries(order.map(id => [id, { done: 0, cover: 0, missed: 0 }]));
    for (const { list } of Object.values(plans)) for (const t of list) {
      if (!t.date.startsWith(month)) continue;
      if (t.done && s[t.done.by]) { s[t.done.by].done++; if (t.done.by !== t.who) s[t.done.by].cover++ }
      if (t.missed && s[t.who]) s[t.who].missed++;
    }
    return s;
  }

  return { iso, day, add, gap, tonight, plan, place, week, current, streak, score };
})();
if (typeof module !== 'undefined') module.exports = Rota;
