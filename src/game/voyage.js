// Project Deep Blue — the voyage: what ties the rod, the helm and the dive into one round.
//   fish → the hold → race it to the buyer → the finishing grade sets the price and how many wreck marks he shares → dive and float
//   the salvage up → coins + parts → gear → bigger fish, longer courses, deeper marks.
// This file owns the numbers (saved inside the catch log as `voy`) and the logbook. race.js runs the course, salvage.js the dive.
(function () {
  'use strict';
  const DB = window.DB, $ = (id) => document.getElementById(id);

  const HOLD = 8, MAX = 3;
  // cost of level 1, 2, 3: [coins, parts]
  const COST = [[600, 1], [1800, 3], [4200, 6]];
  const GEAR = [
    { key: 'reel', name: '릴과 낚싯줄', tag: '낚시', eff: ['줄이 더 오래 버티고 릴이 12% 빨라집니다', '맑은 날에도 깊은 수심에서 황새치가 뭅니다', '가장 큰 개체가 자주 뭅니다'] },
    { key: 'engine', name: '엔진', tag: '운전', eff: ['추력 +8%, 2번 코스가 열립니다', '추력 +16%, 3번 코스가 열립니다', '추력 +24%, 부스트가 오래갑니다'] },
    { key: 'tank', name: '공기통', tag: '잠수', eff: ['공기가 35% 오래가고 한계 수심이 44 m가 됩니다', '공기가 70% 오래가고 한계 수심이 48 m가 됩니다', '공기가 두 배로 가고 한계 수심이 52 m가 됩니다'] },
    { key: 'spear', name: '작살과 오리발', tag: '잠수', eff: ['작살 위력 +35%, 유영 속도 +10%', '작살 위력 +70%, 유영 속도 +20%', '작살 위력 두 배, 유영 속도 +30%'] },
  ];
  const GRADE = [{ name: '금', mult: 2, marks: 3 }, { name: '은', mult: 1.5, marks: 2 }, { name: '동', mult: 1.2, marks: 1 }, { name: '완주', mult: 1, marks: 1 }];
  // what the buyer may ask for: fish that can be had in fair weather, from the deck or with the spear
  const WANTS = ['seabream', 'tuna', 'amberjack', 'mahi', 'grouper', 'sailfish', 'parrotfish', 'marlin'];

  const num = (v, d, lo = 0, hi = 1e9) => (typeof v === 'number' && isFinite(v) ? Math.min(Math.max(v, lo), hi) : d);
  // Read whatever is in the save and return a complete record. Logs from before the voyage have none: they start with coins for the points already earned.
  function migrate(log) {
    const o = log && typeof log.voy === 'object' && log.voy ? log.voy : null, g = (o && o.gear) || {}, r = (o && o.races) || [];
    const old = o ? 0 : Math.min(Math.round((num(log && log.score, 0) * 0.1) / 10) * 10, 2000);
    return {
      v: 1, coins: num(o && o.coins, old), parts: num(o && o.parts, 0), laps: num(o && o.laps, 0), salvaged: num(o && o.salvaged, 0), want: num(o && o.want, 0, 0, 1e6),
      gear: Object.fromEntries(GEAR.map((d) => [d.key, Math.floor(num(g[d.key], 0, 0, MAX))])),
      hold: (o && Array.isArray(o.hold) ? o.hold : []).filter((h) => h && DB.Species[h.key] && num(h.v, -1) >= 0).slice(0, HOLD).map((h) => ({ key: h.key, kg: num(h.kg, 0), v: num(h.v, 0) })),
      marks: (o && Array.isArray(o.marks) ? o.marks : []).filter((m) => m && typeof m.x === 'number' && typeof m.z === 'number').slice(0, 5).map((m) => ({ x: m.x, z: m.z, tier: num(m.tier, 1, 1, 3) })),
      races: [0, 1, 2].map((i) => ({ best: num(r[i] && r[i].best, 0), runs: num(r[i] && r[i].runs, 0), grade: num(r[i] && r[i].grade, 9, 0, 9) })),
    };
  }

  const V = (DB.Voyage = {
    HOLD, MAX, COST, GEAR, GRADE, WANTS, migrate, d: null, isOpen: false, granted: 0,

    init() {
      const UI = DB.UI, had = !!UI.log.voy; this.d = UI.log.voy = migrate(UI.log);
      if (!had) { this.granted = this.d.coins; UI.save(); }
      this.hud();
    },
    lvl(k) { return this.d ? this.d.gear[k] : 0; },
    save() { DB.UI.save(); this.hud(); },
    // courses open with the engine: 0 … 2
    course() { return Math.min(this.lvl('engine'), 2); },
    want() { return WANTS[this.d.want % WANTS.length]; },
    price(h) { return h.v * (h.key === this.want() ? 2 : 1); },
    worth() { return this.d.hold.reduce((a, h) => a + this.price(h), 0); },
    // 1 fish, 2 race, 3 dive: what the round is waiting for
    step() { const d = this.d; return DB.Race && DB.Race.on ? 2 : d.marks.length ? 3 : d.hold.length >= 3 ? 2 : 1; },

    // into the hold. When it is full the cheapest thing goes over the side, and the caller is told what
    stow(key, kg, v) {
      const H = this.d.hold; H.push({ key, kg: +kg.toFixed(2), v }); let out = null;
      if (H.length > HOLD) { let m = 0; H.forEach((h, i) => { if (this.price(h) < this.price(H[m])) m = i; }); out = H.splice(m, 1)[0]; }
      this.save(); return out;
    },

    // the finish: sell the hold at this grade. spoil 0 … 0.25 = share of the value knocked out of it on the way
    deliver(grade, course, spoil) {
      const d = this.d, g = GRADE[grade], n = d.hold.length, purse = [150, 300, 500][course] * [1, 0.6, 0.3, 0.1][grade];
      const r = { n, grade, base: this.worth(), mult: g.mult, spoil, purse, marks: 0, coins: 0 };
      r.coins = Math.round((r.base * g.mult * (1 - spoil) + purse) / 10) * 10;
      if (n) {
        r.marks = Math.min(g.marks, 5 - d.marks.length);
        for (const s of DB.Salvage.spots(r.marks, course + 1, d.marks)) d.marks.push(s);
        d.hold.length = 0; d.want = (d.want + 1) % WANTS.length;
      }
      d.coins += r.coins; this.save(); return r;
    },
    // one piece of salvage on its way up
    raised(mark) { const d = this.d; d.marks = d.marks.filter((m) => m !== mark); d.parts += mark.tier; d.salvaged++; this.save(); return mark.tier; },
    // back aboard with something raised: that closes the round
    lap(tier) { const d = this.d, pay = 200 * tier; d.laps++; d.coins += pay; this.save(); return pay; },

    can(i) { const g = GEAR[i], l = this.d.gear[g.key], c = COST[l]; return l < MAX && this.d.coins >= c[0] && this.d.parts >= c[1]; },
    upgrade(i) {
      if (!this.can(i)) return false;
      const g = GEAR[i], l = this.d.gear[g.key]; this.d.coins -= COST[l][0]; this.d.parts -= COST[l][1]; this.d.gear[g.key]++; this.save(); return true;
    },

    // ---------------------------------------------------------------- HUD: three short lines under the minimap
    hud() {
      const d = this.d, s = this.step(); if (!$('voy')) return;
      const row = (n, name, val) => `<div class="${s === n ? 'on' : ''}"><span>${name}</span><b>${val}</b></div>`;
      $('voy').innerHTML = row(1, '낚시', `어창 ${d.hold.length}/${HOLD}`) + row(2, '배송', d.hold.length ? `${this.worth().toLocaleString()} 코인` : '빈 어창') + row(3, '인양', d.marks.length ? `좌표 ${d.marks.length}` : '좌표 없음')
        + `<p>${d.coins.toLocaleString()} 코인 · 부품 ${d.parts}<kbd>Q</kbd></p>`;
    },

    // ---------------------------------------------------------------- the logbook (Q): the game is frozen while it is open, like the field guide
    render() {
      const d = this.d, s = this.step(), want = this.want(), SP = DB.Species, fmt = (t) => (t ? `${t.toFixed(1)}초` : '기록 없음');
      const NEXT = {
        1: `물고기를 낚아 어창을 채우세요. 세 마리부터 배송할 만합니다 (지금 ${d.hold.length}마리).`,
        2: 'E로 보트를 몰아 미니맵의 출발 게이트를 지나면 배송 레이스가 시작됩니다.',
        3: `인양 좌표가 ${d.marks.length}곳 있습니다. REEF에 닻을 내리고 F로 잠수해 표시된 화물에 부양백을 다세요.`,
      };
      $('logSub').textContent = `${d.laps}바퀴 완주 · ${d.coins.toLocaleString()} 코인 · 부품 ${d.parts}`;
      const holdList = d.hold.length ? d.hold.map((h) => `<li${h.key === want ? ' class="hot"' : ''}><span>${SP[h.key].name}${h.kg ? ` ${h.kg.toFixed(1)} kg` : ''}</span><b>${this.price(h).toLocaleString()}</b></li>`).join('') : '<li><span>비어 있습니다</span></li>';
      const gear = GEAR.map((g, i) => {
        const l = d.gear[g.key], c = COST[l], ok = this.can(i);
        return `<article class="dexcard gear"><hgroup><h3>${g.name}</h3><p>${g.tag} · ${l}단계</p></hgroup><p class="how">${l < MAX ? '다음: ' + g.eff[l] : '최고 단계입니다'}</p>`
          + (l < MAX ? `<button class="mini" data-gear="${i}" aria-disabled="${!ok}"><kbd>${i + 1}</kbd>${c[0].toLocaleString()} 코인 · 부품 ${c[1]}</button>` : '') + '</article>';
      }).join('');
      const races = DB.Race.COURSES.map((c, i) => `<li><span>${i + 1}. ${c.name}</span><b>${i > this.course() ? `엔진 ${i}단계 필요` : d.races[i].runs ? `${GRADE[Math.min(d.races[i].grade, 3)].name} · ${fmt(d.races[i].best)}` : '기록 없음'}</b></li>`).join('');
      $('logBody').innerHTML = `<p class="next">${NEXT[s]}</p><div class="cols"><section><h3>어창 ${d.hold.length}/${HOLD}</h3><ul>${holdList}</ul><p class="how">이번 배송에서 두 배로 사는 어종: ${SP[want].name}</p></section><section><h3>배송 코스</h3><ul>${races}</ul><p class="how">금은 값 2배에 좌표 3곳, 은은 1.5배에 2곳, 동은 1.2배에 1곳입니다.</p></section></div><h3>장비</h3><div class="gears">${gear}</div>`;
    },
    open() { if (this.isOpen) return; this.isOpen = true; this.render(); $('logbook').show(); },
    close() { if (!this.isOpen) return; this.isOpen = false; $('logbook').close(); },
    toggle() { this.isOpen ? this.close() : this.open(); return this.isOpen; },
    // a number key or a click on a gear button, with the logbook open
    buy(i) {
      const g = GEAR[i]; if (!g) return;
      if (this.upgrade(i)) { DB.Audio.play('record'); DB.UI.toast(`${g.name} ${this.d.gear[g.key]}단계: ${g.eff[this.d.gear[g.key] - 1]}`, 'good', 5); }
      else { const l = this.d.gear[g.key], c = COST[l]; DB.Audio.play('lost'); DB.UI.toast(l >= MAX ? `${g.name}은 이미 최고 단계입니다` : `${Math.max(c[0] - this.d.coins, 0).toLocaleString()} 코인, 부품 ${Math.max(c[1] - this.d.parts, 0)}개가 더 필요합니다`, 'warn', 3); }
      this.render();
    },
  });
  void V;
})();
