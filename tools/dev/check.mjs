// Quick checks without a browser (a second or two): node tools/dev/check.mjs
// every script parses · index.html and the files agree · saves of every age load · race courses are clear of the rocks and drivable
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), rd = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0; const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); };
const html = rd('index.html'), scripts = [...html.matchAll(/<script src="(src\/[^"]+)"/g)].map((m) => m[1]);
const onDisk = ['engine', 'world', 'game'].flatMap((d) => fs.readdirSync(path.join(ROOT, 'src', d)).map((f) => `src/${d}/${f}`)).filter((f) => f.endsWith('.js'));
check('index.html loads every source file', onDisk.every((f) => scripts.includes(f)) && scripts.every((f) => onDisk.includes(f)), `${scripts.length} scripts`);
for (const f of scripts) try { new vm.Script(rd(f), { filename: f }); } catch (e) { check('parse ' + f, false, e.stack.split('\n').slice(0, 3).join(' ')); }
const ids = new Set([...html.matchAll(/id="([\w-]+)"/g)].map((m) => m[1])), used = new Set(scripts.flatMap((f) => [...rd(f).matchAll(/(?:\$|getElementById)\('([\w-]+)'\)/g)].map((m) => m[1])));
check('every element the scripts ask for exists', [...used].every((i) => ids.has(i) || i === 'cL'), [...used].filter((i) => !ids.has(i)).join(', '));

// run the parts that need no renderer
const store = {}, ctx = { console, URLSearchParams, location: { search: '' }, performance, setTimeout, Math, localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, document: { getElementById: () => ({ style: {}, classList: { toggle() {}, add() {}, remove() {} }, set innerHTML(v) {}, set textContent(v) {} }), addEventListener() {} }, addEventListener() {} };
ctx.window = ctx; ctx.self = ctx; vm.createContext(ctx);
for (const f of ['lib/three.min.js', 'src/engine/core.js', 'src/world/world.js']) vm.runInContext(rd(f), ctx, { filename: f });
const DB = ctx.DB; DB.Species = { marlin: { name: 'm' }, tuna: { name: 't' }, seabream: { name: 's' } }; DB.Reef = { wreck: { x: -46, z: 22 }, colliders: [] };
for (const f of ['src/game/ui.js', 'src/game/voyage.js', 'src/game/race.js', 'src/game/salvage.js']) vm.runInContext(rd(f), ctx, { filename: f });
const { Voyage: V, UI, Race, Salvage, World } = DB;
// saves
store['deepblue.log.v1'] = JSON.stringify({ best: { marlin: { n: 2, L: 3.2, kg: 311, by: { rod: 2 } } }, count: 2, score: 4321 });
UI.init(); V.init(); let s = JSON.parse(store['deepblue.log.v1']);
check('a save from before the voyage keeps its records and gains a voyage', s.best.marlin.n === 2 && s.best.marlin.kg === 311 && s.count === 2 && s.score === 4321 && s.voy.coins === 430 && V.granted === 430, `score ${s.score}, coins ${s.voy.coins}`);
V.stow('tuna', 36, 216); V.d.marks.push({ x: 4, z: 9, tier: 2 }); V.d.gear.engine = 2; V.save(); const before = store['deepblue.log.v1'];
UI.log = { best: {}, count: 0, score: 0 }; UI.init(); V.init(); check('a current save round-trips, and is not granted coins twice', JSON.stringify(UI.log) === before && V.lvl('engine') === 2 && V.d.hold.length === 1 && V.d.coins === 430);
check('a damaged voyage falls back field by field', (() => { const z = V.migrate({ score: 9e9, voy: { coins: NaN, parts: -4, gear: { reel: 99, tank: '2' }, hold: [null, { key: 'nope', v: 1 }, { key: 'tuna', v: 5 }], marks: [{ x: 1 }], races: [{ best: 'a' }] } }); return z.coins === 0 && z.parts === 0 && z.gear.reel === 3 && z.gear.tank === 0 && z.hold.length === 1 && z.marks.length === 0 && z.races.length === 3 && z.races[0].best === 0; })());
UI.log = { best: {}, count: 0, score: 0 }; V.init(); check('a new player starts from nothing', V.d.coins === 0 && V.step() === 1);
for (let i = 0; i < 10; i++) V.stow('tuna', 10, 100 + i); check('a full hold lets the cheapest go', V.d.hold.length === V.HOLD && Math.min(...V.d.hold.map((h) => h.v)) === 102);
// courses against the rocks and moored boats of sea.js
const I = World.island, hard = [[0, 0, 31], [43, 10, 17], [-16, -18, 22], [22, -30, 15], [-70, -34, 10], [78, -52, 8], [34, -58, 26]].map(([x, z, r]) => [I.x + x, I.z + z, r]).concat([[-88, 119, 15], [58, 44, 7.5], [-74, 82, 5.5], [-34, 27, 1]]);
Race.COURSES.forEach((c, i) => {
  let clear = 1e9; for (const p of c.line) for (const [x, z, r] of hard) clear = Math.min(clear, Math.hypot(p.x - x, p.z - z) - r - 3.2);
  let turn = 0; for (let k = 1; k < c.pts.length - 1; k++) { const a = c.pts[k - 1], b = c.pts[k], d = c.pts[k + 1]; turn = Math.max(turn, Math.abs(DB.M.wrapPi(Math.atan2(d[0] - b[0], d[1] - b[1]) - Math.atan2(b[0] - a[0], b[1] - a[1]))) * 57.3); }
  check(`course ${i + 1} is clear and drivable`, clear > 5 && turn < 75, `${c.len.toFixed(0)} m, ${c.gates.length} gates, ${clear.toFixed(0)} m to the nearest obstacle, sharpest turn ${turn.toFixed(0)}°, gold needs ${(c.len / c.par[0]).toFixed(1)} m/s`);
});
check('the finish is on the dive site', Math.hypot(...Race.COURSES[0].pts.at(-1)) < 62);
for (const t of [1, 2, 3]) { const L = Salvage.spots(3, t), d = L.map((m) => World.depth(m.x, m.z)), [a, b] = Salvage.DEPTH[t]; check(`salvage marks, band ${t}`, L.length === 3 && d.every((x) => x > a - 4.1 && x < b + 4.1), d.map((x) => x.toFixed(0) + ' m').join(', ')); }
// the arms: every packed bone weight sums to one, and each grip closes on its pole: fingers and thumb touch it, none goes through
ctx.atob = (b) => Buffer.from(b, 'base64').toString('latin1'); ctx.document = ctx.document || {}; vm.runInContext(rd('src/engine/assets.js'), ctx); vm.runInContext(rd('assets/rig.js'), ctx); vm.runInContext(rd('src/game/hands.js'), ctx);
check('the speargun has its rubbers drawn and slack', ctx.DBA.models.rig_speargun.parts.length === 4);
check('the rig pack is in the manifest and has what the game asks for', rd('assets/manifest.js').includes('"rig"') && ['rig_bare', 'rig_glove', 'rig_diver', 'rig_speargun'].every((m) => ctx.DBA.models[m] && ctx.DBA.models[m].mats.every((t) => t.diff && t.nor)));
for (const m of ['rig_bare', 'rig_glove', 'rig_diver']) { const w = DB.Assets.geo(m).attributes.skinWeight.array; let off = 0; for (let i = 0; i < w.length; i += 4) off = Math.max(off, Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 255)); check(`skin weights of ${m} sum to one`, off === 0); }
for (const [name, o] of Object.entries(DB.Rig.GRIPS)) for (const left of [true, false]) {
  const T3 = ctx.THREE, S = DB.Rig.side(left), g = DB.Rig.solve(left, o), A = new T3.Vector3().setFromMatrixColumn(g.inv.clone().transpose(), 0), d = [];
  for (let i = 0; i < 5; i++) { const p = S.F[i][0].clone(); let m = 9; for (let k = 0; k < 3; k++) { const n = S.F[i][k + 1].clone().sub(S.F[i][k]).applyQuaternion(g.rot[`f${i}${k}`]).add(p); for (let t = 0; t <= 4; t++) { const v = p.clone().lerp(n, t / 4).sub(g.C); v.addScaledVector(A, -v.dot(A)); if (k || t > 2) m = Math.min(m, v.length()); } p.copy(n); } d.push((m - o.r) * 1000); }
  const free = o.open ? Object.keys(o.open).map(Number) : [];
  check(`${left ? 'left' : 'right'} hand closes on the ${name}`, d.every((x, i) => x > 3.5 && (free.includes(i) || x < 13)), d.map((x) => x.toFixed(1)).join(' ') + ' mm from bone to surface');
}
// procedural fish and the simple far shapes: finite everywhere, and no normal of length zero (one such corner blackens the whole underwater screen)
{
  vm.runInContext(rd('src/game/fish.js'), ctx);
  const sound = (g) => { const p = g.attributes.position.array, n = g.attributes.normal; for (const x of p) if (!Number.isFinite(x)) return false; for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.01)) return false; return true; };
  const list = Object.values(DB.Species).filter((s) => s.prof), wrong = list.filter((s) => !sound(DB.Fish.build(s, false)) || !sound(DB.Fish.build(s, true))).map((s) => s.key); check('every built fish has sound geometry', !wrong.length, `${list.length} species ${wrong.join(' ')}`);
  const tris = Math.max(...list.map((s) => DB.Fish.build(s, false).attributes.position.count / 3)); check('close-up fish stay light', tris < 9000, `${tris} triangles at most`);
}
// every packed model the scripts name must still be in a pack
{
  const packs = JSON.parse(rd('assets/manifest.js').match(/DBA_PACKS=(\[.*\]);/)[1]).map((p) => rd(`assets/${p.name}.js`)).join('\n');
  const names = new Set(scripts.flatMap((f) => [...rd(f).matchAll(/\b(?:A|Assets)\.(?:geo|parts|maps|object)\('([\w-]+)'(?!\s*\+)/g)].map((m) => m[1]))), gone = [...names].filter((n) => !new RegExp(`["'.]${n}["'\\]=:]`).test(packs));
  check('every model the game asks for is packed', !gone.length, `${names.size} names ${gone.join(' ')}`);
  check('one salvage model for each tier', ctx.DBA.models.rig_cargo.parts.length >= 3);
}
console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
