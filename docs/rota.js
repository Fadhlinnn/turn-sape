/*
 Works out whose turn it is. Nothing here touches the screen or the internet, so it can be tested alone.
 Every phone runs the same rules on the same data and gets the same answer.

 The rules, in order:
  1. Missed it?       It stays yours until you do it. The next person gets a free pass.
  2. Agreed a swap?   The swap counts.
  3. Someone covered for you?  You take their next turn.
  4. Away?            Whoever has done the least steps in.
  5. Otherwise        the list just goes round.

 A job can also follow a weekly timetable, Monday first, that starts again after its last week.
 The weeks carry on whatever the month does. Its order then holds one name for each day.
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
        const t = { key: id + '_' + date, chore: id, date, who: base, why: '', done: slot.done || null, missed: false, late: 0, week: c.weekly ? Math.floor((k + (+c.offset || 0)) % c.order.length / 7) + 1 : 0 };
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

  /** Where a day sits in the timetable: 0 is Monday of week 1, 7 is Monday of week 2. */
  const place = (week, date) => (week - 1) * 7 + (day(date).getDay() + 6) % 7;
  const week = (c, date) => { const n = c.order.length; return Math.floor((((gap(c.start, date) + (+c.offset || 0)) % n) + n) % n / 7) + 1 };

  /**
   Draws a fair timetable at random. With 8 people it lasts 8 weeks, and everyone gets
   exactly 7 nights: each day of the week once, never twice in one week, and never close together.
   pin holds places that are already decided. busy holds who should be left free on a day.
  */
  function fair(order, pin = {}, busy = {}, random = Math.random) {
    const n = order.length, size = n * 7, apart = Math.min(4, Math.max(1, Math.floor(n / 2)));
    for (let strict = apart; strict >= 0; strict--) for (let go = 0; go < 60; go++) {
      const grid = Array(size).fill(null); let steps = 0;
      const ok = (i, p) => {
        for (let w = 0; w < n; w++) if (grid[w * 7 + i % 7] === p) return false; // one of each weekday
        if (n > 7) for (let d = 0; d < 7; d++) if (grid[i - i % 7 + d] === p) return false; // once a week
        for (let g = 1; g < strict; g++) if (grid[(i + g) % size] === p || grid[(i - g + size) % size] === p) return false;
        return strict === 0 || !(busy[i] || []).includes(p);
      };
      for (const [i, p] of Object.entries(pin)) grid[i] = p;
      const fill = () => {
        if (++steps > 4000) return false;
        // Always fill the place with the fewest people left to choose from
        let at = -1, best = null;
        for (let i = 0; i < size; i++) if (!grid[i]) {
          const c = order.filter(p => ok(i, p));
          if (!best || c.length < best.length || c.length === best.length && random() < .3) { at = i; best = c }
          if (!c.length) return false;
        }
        if (at < 0) return true;
        for (const p of best.map(p => [random(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1])) { grid[at] = p; if (fill()) return true; grid[at] = null }
        return false;
      };
      if (fill()) return grid;
    }
    return Array.from({ length: size }, (_, i) => order[i % n]); // plain turns are even too
  }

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

  return { iso, day, add, gap, tonight, plan, place, week, fair, current, streak, score };
})();
if (typeof module !== 'undefined') module.exports = Rota;
