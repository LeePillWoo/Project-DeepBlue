// Project Deep Blue — underwater world: submerged material (absorption / caustics / fog / torch), seabed, scanned rocks,
// shipwreck, procedural corals + plants, marine snow.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M, G = DB.G;
  const V3 = (x, y, z) => new T.Vector3(x, y, z);

  // ------------------------------------------------------------------ submerged material
  const UW_VERT = /* glsl */ `
varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUv; varying vec3 vCol;
uniform float uWTime;
#ifdef SWIM
${DB.Fish.SWIM}
  #ifdef INST_PHASE
attribute vec4 aPhase;      // phase, amplitude, bend, tint
  #endif
#endif
#ifdef SWAY
uniform vec2 uSway;         // amplitude, height
#endif
#ifdef TERRAIN
attribute float aRock; varying float vRock;
#endif
#ifdef FLAP
uniform vec4 uFlap;         // stroke phase, amplitude
#endif
#ifdef WING
uniform vec4 uFlap;         // stroke phase, amplitude
#endif
#ifdef OCTO
attribute vec2 aArm;        // distance along the arm (0 = body), phase
uniform vec4 uOcto;         // time, writhe amplitude, jet (0 = arms spread on the rock, 1 = trailing behind the mantle)
#endif
#include <skinning_pars_vertex>
void main(){
  vec3 p = position, n = normal;
  vCol = vec3(1.0);
#ifdef USE_COLOR
  vCol *= color;
#endif
#ifdef USE_INSTANCING_COLOR
  vCol *= instanceColor;
#endif
#ifdef SWIM
  #ifdef INST_PHASE
  float ph = aPhase.x + uWTime * aPhase.y; float amp = 1.0;
  #else
  float ph = uSwim.x; float amp = 1.0;
  #endif
  #ifdef SWIM_V
  p.y += swimOff(position.x, ph) * amp; n.x -= swimSlope(position.x, ph) * n.y * amp; n = normalize(n);
  #else
  p.z += swimOff(position.x, ph) * amp; n.x -= swimSlope(position.x, ph) * n.z * amp; n = normalize(n);
  #endif
#endif
#ifdef FLAP
  {     // sea turtle (+x = head): the flippers are whatever sticks out sideways from the shell ellipse
    float ex = (position.x + 0.035) / 0.378, ez = position.z / 0.347;
    float fl = smoothstep(0.92, 1.25, sqrt(ex * ex + ez * ez)) * smoothstep(0.08, 0.2, abs(position.z));
    float front = smoothstep(0.02, 0.2, position.x), reach = max(abs(position.z) - 0.2, 0.0);
    p.y += fl * (front * sin(uFlap.x - reach * 2.5) * uFlap.y * (0.25 + reach * 2.2) + (1.0 - front) * sin(uFlap.x + 1.6) * uFlap.y * 0.14);
    p.x += fl * front * cos(uFlap.x) * uFlap.y * reach * 0.7;
  }
#endif
#ifdef WING
  {     // manta (+x = head, wings along z, half-span 1.1): the beat is a wave that runs out to the tips
    float w = abs(position.z) / 1.1, k = w * w * (3.0 - 2.0 * w), ph = uFlap.x - w * 2.4;
    p.y += sin(ph) * uFlap.y * k; p.z *= 1.0 - 0.12 * k * (0.5 - 0.5 * cos(ph));
  }
#endif
#ifdef OCTO
  {
    float t = aArm.x;
    p += vec3(sin(uOcto.x * 1.3 + aArm.y + t * 5.0), 0.3 * sin(uOcto.x * 1.7 + aArm.y * 2.0 + t * 4.0) + 0.3, cos(uOcto.x * 1.1 + aArm.y * 3.0 + t * 6.0)) * t * t * uOcto.y;
    vec3 trail = vec3(-0.05 - t * 0.62, 0.07 + p.y * 0.3 + sin(uOcto.x * 9.0 + t * 7.0 + aArm.y) * 0.025 * t, p.z * 0.2);
    p = mix(p, trail, uOcto.z * smoothstep(0.0, 0.25, t));
    if (t == 0.0) p.yz *= 1.0 + uOcto.z * 0.12 * sin(uOcto.x * 9.0);      // the mantle pumps while jetting
  }
#endif
#ifdef USE_SKINNING
  {
    #include <skinbase_vertex>
    vec4 sv = bindMatrix * vec4(p, 1.0); mat4 sm = bindMatrixInverse * (skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW);
    p = (sm * sv).xyz; n = mat3(sm) * mat3(bindMatrix) * n;
  }
#endif
  mat4 mm = modelMatrix;
#ifdef USE_INSTANCING
  mm = modelMatrix * instanceMatrix;
#endif
#ifdef SWAY
  vec3 o = (mm * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  float k = pow(clamp(position.y / uSway.y, 0.0, 1.0), 1.5), sp = uWTime * 1.25 + o.x * 0.37 + o.z * 0.29;
  p.x += sin(sp) * k * uSway.x; p.z += cos(sp * 0.83 + 1.3) * k * uSway.x * 0.7;
#endif
  vec4 wp = mm * vec4(p, 1.0);
  vWorld = wp.xyz; vNormal = mat3(mm) * n; vNormal = dot(vNormal, vNormal) > 1e-12 ? normalize(vNormal) : vec3(0.0, 1.0, 0.0); vUv = uv;
#ifdef TERRAIN
  vRock = aRock;
#endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

  const UW_FRAG = /* glsl */ `
varying vec3 vWorld; varying vec3 vNormal; varying vec2 vUv; varying vec3 vCol;
uniform vec3 uColor, uTint; uniform float uUv, uSilver, uNormalFlip, uAlphaTest, uDetail, uEmis, uGloss;
uniform sampler2D map, normalMap, detailMap;
uniform vec4 uTorch; uniform vec3 uTorchPos, uTorchDir;
#ifdef TERRAIN
varying float vRock; uniform sampler2D sandMap, sandNor, rockMap, rockNor, rock2Map;
#endif
${DB.GLSL.common}
${DB.GLSL.water}
vec3 perturb(vec3 N, vec2 uv, vec3 mapN){
  vec3 dp1 = dFdx(vWorld), dp2 = dFdy(vWorld); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 dp2p = cross(dp2, N), dp1p = cross(N, dp1);
  vec3 Tn = dp2p * du1.x + dp1p * du2.x, Bn = dp2p * du1.y + dp1p * du2.y;
  float im = inversesqrt(max(max(dot(Tn, Tn), dot(Bn, Bn)), 1e-12));
  return normalize(mat3(Tn * im, Bn * im, N) * mapN);
}
void main(){
  vec3 N = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  vec3 toP = vWorld - cameraPosition; float dist = length(toP); vec3 rd = toP / dist;
  float depth = max(-vWorld.y, 0.0), camDepth = max(-cameraPosition.y, 0.0);
  vec4 base = vec4(uColor, 1.0);
#ifdef TERRAIN
  vec2 xz = vWorld.xz;
  float big = vnoise(xz * 0.06) * 0.6 + vnoise(xz * 0.21) * 0.4;
  vec3 sand = texture2D(sandMap, xz / 2.7).rgb * mix(texture2D(sandMap, xz / 11.3).rgb * 2.4, vec3(1.0), 0.55);
  vec3 bw = pow(abs(N), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
  vec3 rk = texture2D(rockMap, xz / 3.3).rgb * bw.y + texture2D(rockMap, vWorld.xy / 3.3).rgb * bw.z + texture2D(rockMap, vWorld.zy / 3.3).rgb * bw.x;
  vec3 rk2 = texture2D(rock2Map, xz / 4.7).rgb;
  vec3 rock = mix(rk, rk2, smoothstep(0.35, 0.7, big)) * mix(vec3(0.85, 0.8, 0.95), vec3(1.05, 1.0, 0.8), vnoise(xz * 0.13 + 7.0));
  float rmix = smoothstep(0.35, 0.65, vRock + (texture2D(rockMap, xz / 5.1).g - 0.45) * 0.5 + (1.0 - N.y) * 1.6);
  base.rgb = mix(sand * vec3(2.0, 1.95, 1.8), rock * 0.95, rmix);
  vec3 ns = texture2D(sandNor, xz / 2.7).xyz * 2.0 - 1.0, nr = texture2D(rockNor, xz / 3.3).xyz * 2.0 - 1.0;
  vec3 mn = mix(ns * vec3(0.7, -0.7, 1.0), nr * vec3(1.3, -1.3, 1.0), rmix);
  N = normalize(N + (vec3(mn.x, 0.0, mn.y)) * 0.75 * N.y);
#else
  #ifdef USE_MAP
  vec4 tx = texture2D(map, vUv * uUv);
  base *= tx;
  if (uAlphaTest > 0.0 && tx.a < uAlphaTest) discard;
  #endif
  base.rgb *= vCol;
  #ifdef USE_NORMALMAP
  vec3 mapN = texture2D(normalMap, vUv * uUv).xyz * 2.0 - 1.0; mapN.y *= uNormalFlip;
  N = perturb(N, vUv * uUv, mapN);
  #endif
  #ifdef USE_DETAIL
  vec3 bw = pow(abs(N), vec3(3.0)); bw /= bw.x + bw.y + bw.z;
  float dt = texture2D(detailMap, vWorld.xz * uDetail).g * bw.y + texture2D(detailMap, vWorld.xy * uDetail).g * bw.z + texture2D(detailMap, vWorld.zy * uDetail).g * bw.x;
  base.rgb *= 0.45 + dt * 1.25;
  #endif
#endif
  base.rgb *= uTint;
  // light that survives to this depth, modulated by caustics
  vec3 sun = sunAtDepth(depth) * caustics(vWorld);
  vec3 amb = ambAtDepth(depth);
  float NL = max(dot(N, uSunDirW), 0.0);
  vec3 col = base.rgb * (sun * NL + amb * (0.57 + 0.43 * N.y)) / PI;      // faces turned down still get what the seabed throws back
#ifdef SILVER
  // guanine scales mirror the surrounding water: bright from above, dark from below
  vec3 R = reflect(rd, N);
  float fres = 0.35 + 0.65 * pow(1.0 - max(dot(-rd, N), 0.0), 2.0);
  col += waterColumn(normalize(R + vec3(0.0, 0.25, 0.0)), depth) * uSilver * fres * (0.4 + 0.6 * dot(base.rgb, vec3(0.3333)) * 2.0);
  col += sun * pow(max(dot(normalize(uSunDirW - rd), N), 0.0), 60.0) * uSilver * 0.35;
#endif
#ifdef GLOSS
  {     // wet rubber, painted metal: a tight highlight from the sun and a soft one from the bright surface overhead
    float gl = uGloss * (0.35 + 0.65 * pow(1.0 - max(dot(-rd, N), 0.0), 3.0)); vec3 H = normalize(uSunDirW - rd);
    col += sun * pow(max(dot(H, N), 0.0), 38.0) * uGloss * 0.5 + amb * gl * smoothstep(-0.1, 0.9, reflect(rd, N).y) * 0.55;
  }
#endif
  // dive torch: white light restores the colours water has absorbed
  if (uTorch.x > 0.0) {
    vec3 tl = vWorld - uTorchPos; float td = length(tl); tl /= td;
    float cone = smoothstep(uTorch.z, uTorch.y, dot(tl, uTorchDir));
    col += base.rgb * uTorch.x * cone * max(dot(N, -tl), 0.0) / (1.0 + td * td * 0.35) * exp(-uWC * td);
  }
#ifdef SWIM
  // water scatters light round a body: animals keep an edge and some belly when the sun is behind them
  col += base.rgb * amb * 0.2 + amb * 0.05 * pow(1.0 - max(dot(-rd, N), 0.0), 3.0);
#endif
  col += base.rgb * uEmis;
  col = waterFog(col, rd, dist, camDepth);
  gl_FragColor = vec4(col, 1.0);
}`;

  const torchU = { uTorch: { value: new T.Vector4(0, 0.93, 0.8, 0) }, uTorchPos: { value: V3() }, uTorchDir: { value: V3(0, 0, -1) } };
  const white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;

  const UW = (DB.UW = {
    torch: torchU,
    // o: { map, normalMap, normalFlip, color, vertexColors, uv, detail, detailScale, silver, gloss, swim, swimV, instPhase, sway:[amp,h], alphaTest, side, tint, emis, flap, wing, octo, terrain:{...} }
    material(o = {}) {
      const defines = {};
      if (o.map) defines.USE_MAP = 1;
      if (o.normalMap) defines.USE_NORMALMAP = 1;
      if (o.detail) defines.USE_DETAIL = 1;
      if (o.silver) defines.SILVER = 1;
      if (o.gloss) defines.GLOSS = 1;
      if (o.swim) defines.SWIM = 1;
      if (o.swimV) defines.SWIM_V = 1;
      if (o.instPhase) defines.INST_PHASE = 1;
      if (o.sway) defines.SWAY = 1;
      if (o.terrain) defines.TERRAIN = 1;
      if (o.flap) defines.FLAP = 1;
      if (o.wing) defines.WING = 1;
      if (o.octo) defines.OCTO = 1;
      const u = Object.assign({
        uColor: { value: new T.Color(o.color === undefined ? 0xffffff : o.color) }, uTint: { value: new T.Color(o.tint === undefined ? 0xffffff : o.tint) },
        uUv: { value: o.uv || 1 }, uSilver: { value: o.silver || 0 }, uNormalFlip: { value: o.normalFlip === undefined ? 1 : o.normalFlip }, uAlphaTest: { value: o.alphaTest || 0 },
        uDetail: { value: o.detailScale || 0.7 }, uEmis: { value: o.emis || 0 }, uGloss: { value: o.gloss || 0 }, map: { value: o.map || white }, normalMap: { value: o.normalMap || white }, detailMap: { value: o.detail || white },
        uSwim: { value: new T.Vector4(0, 1, 0, 0) }, uSway: { value: new T.Vector2(o.sway ? o.sway[0] : 0, o.sway ? o.sway[1] : 1) },
        uFlap: { value: new T.Vector4(0, 0.3, 0, 0) }, uOcto: { value: new T.Vector4(0, 0.05, 0, 0) },
      }, o.terrain || {}, DB.Ocean.water, torchU);
      const m = new T.ShaderMaterial({ vertexShader: UW_VERT, fragmentShader: UW_FRAG, uniforms: u, defines, side: o.side === undefined ? T.FrontSide : o.side, vertexColors: !!o.vertexColors, toneMapped: false });
      return m;
    },
  });

  // ------------------------------------------------------------------ procedural coral / plant geometry
  // a far-away stand-in for a heavy scan: corners that fall into the same cell of a coarse grid become one. Corners from different patches of
  // the texture share the place but keep their own UVs, so nothing smears and no gaps open.
  function coarse(g, cells = 9) {
    const p = g.attributes.position.array, uv = g.attributes.uv.array, n = g.attributes.position.count, ix = g.index.array; if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox, sx = b.max.x - b.min.x, sy = b.max.y - b.min.y, sz = b.max.z - b.min.z, st = Math.cbrt((sx * sy + sy * sz + sz * sx) * Math.max(sx, sy, sz)) / cells, cell = new Map(), vert = new Map(), map = new Int32Array(n), C = [], V = [];
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2], u = uv[i * 2], v = uv[i * 2 + 1], k = (((x - b.min.x) / st) | 0) * 4096 + (((y - b.min.y) / st) | 0) * 64 + (((z - b.min.z) / st) | 0), kv = k * 4096 + ((Math.floor(u * 7) & 63) * 64 + (Math.floor(v * 7) & 63));
      let c = cell.get(k); if (c === undefined) { cell.set(k, (c = C.length / 4)); C.push(0, 0, 0, 0); } C[c * 4] += x; C[c * 4 + 1] += y; C[c * 4 + 2] += z; C[c * 4 + 3]++;
      let w = vert.get(kv); if (w === undefined) { vert.set(kv, (w = V.length / 4)); V.push(c, 0, 0, 0); } V[w * 4 + 1] += u; V[w * 4 + 2] += v; V[w * 4 + 3]++; map[i] = w;
    }
    const idx = [], seen = new Set(), nc = C.length / 4, N = new Float32Array(nc * 3); for (let i = 0; i < C.length; i += 4) { C[i] /= C[i + 3]; C[i + 1] /= C[i + 3]; C[i + 2] /= C[i + 3]; }
    for (let i = 0; i < ix.length; i += 3) {
      const A = map[ix[i]], B = map[ix[i + 1]], D = map[ix[i + 2]], a = V[A * 4], e = V[B * 4], d = V[D * 4]; if (a === e || e === d || a === d) continue;
      const key = a < e && a < d ? (a * nc + e) * nc + d : e < d ? (e * nc + d) * nc + a : (d * nc + a) * nc + e; if (seen.has(key)) continue; seen.add(key); idx.push(A, B, D);
      const x1 = C[e * 4] - C[a * 4], y1 = C[e * 4 + 1] - C[a * 4 + 1], z1 = C[e * 4 + 2] - C[a * 4 + 2], x2 = C[d * 4] - C[a * 4], y2 = C[d * 4 + 1] - C[a * 4 + 1], z2 = C[d * 4 + 2] - C[a * 4 + 2], nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
      for (const q of [a, e, d]) { N[q * 3] += nx; N[q * 3 + 1] += ny; N[q * 3 + 2] += nz; }
    }
    const nv = V.length / 4, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uo = new Float32Array(nv * 2), o = new T.BufferGeometry();
    for (let i = 0; i < nv; i++) { const c = V[i * 4], l = Math.hypot(N[c * 3], N[c * 3 + 1], N[c * 3 + 2]) || 1; if (l === 1 && !N[c * 3 + 1]) N[c * 3 + 1] = 1; for (let k = 0; k < 3; k++) { pos[i * 3 + k] = C[c * 4 + k]; nor[i * 3 + k] = N[c * 3 + k] / l; } uo[i * 2] = V[i * 4 + 1] / V[i * 4 + 3]; uo[i * 2 + 1] = V[i * 4 + 2] / V[i * 4 + 3]; }
    o.setAttribute('position', new T.BufferAttribute(pos, 3)); o.setAttribute('normal', new T.BufferAttribute(nor, 3)); o.setAttribute('uv', new T.BufferAttribute(uo, 2)); o.setIndex(idx); return o;
  }
  function grassTuft(seed, blades = 9, steps = 5) {      // seagrass: ribbon blades, dark at the root
    const r = M.rng(seed), pos = [], uv = [], col = [], idx = [];
    for (let b = 0; b < blades; b++) {
      const a = r() * 6.28, h = 0.3 + r() * 0.5, lean = 0.12 + r() * 0.38, w = 0.009 + r() * 0.008, d = Math.sqrt(r()) * 0.13, o = r() * 6.28, ox = Math.cos(o) * d, oz = Math.sin(o) * d, tw = (r() - 0.5) * 1.6, n0 = pos.length / 3;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, ww = w * Math.pow(1 - t, 0.35) * (0.75 + 0.25 * Math.sin(Math.PI * Math.min(t * 1.4, 1))), cx = ox + Math.cos(a) * lean * t * t * h, cz = oz + Math.sin(a) * lean * t * t * h, f = a + tw * t, k = 0.35 + 0.75 * t;
        pos.push(cx - Math.sin(f) * ww, t * h, cz + Math.cos(f) * ww, cx + Math.sin(f) * ww, t * h, cz - Math.cos(f) * ww); uv.push(0, t, 1, t); col.push(k, k, k * 0.9, k, k, k * 0.9);
        if (s < steps) idx.push(n0 + s * 2, n0 + s * 2 + 1, n0 + s * 2 + 2, n0 + s * 2 + 1, n0 + s * 2 + 3, n0 + s * 2 + 2);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // sea fan: ribs that give off evenly spaced side branches, again and again, all in one slightly cupped plane
  function fanTexture() {
    return DB.canvasTex(512, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.lineCap = 'round'; const r = M.rng(5);
      const br = (x, y, a, len, lw, d) => {
        const n = Math.max(Math.round(len / 13), 2), side = r() < 0.5 ? 1 : -1; let px = x, py = y, aa = a;
        for (let i = 1; i <= n; i++) {
          aa += (r() - 0.5) * 0.14; const nx = px + (Math.cos(aa) * len) / n, ny = py + (Math.sin(aa) * len) / n, t = i / n; if (nx < 8 || nx > w - 8 || ny < 8) return;
          const v = 200 + Math.round(55 * (1 - t) - (d === 3 ? 60 : 0)); c.strokeStyle = `rgb(${v},${v},${v})`; c.lineWidth = Math.max(lw * (1 - t * 0.55), 2.2); c.beginPath(); c.moveTo(px, py); c.lineTo(nx, ny); c.stroke(); px = nx; py = ny;
          if (d > 0 && i < n && (d < 3 || t > 0.12)) br(px, py, aa + side * (i % 2 ? 1 : -1) * (0.62 + r() * 0.2), len * (1 - t * 0.72) * (d === 3 ? 0.62 : 0.46), lw * 0.58, d - 1);
        }
      };
      for (const [a, l] of [[-1.57, 455], [-2.12, 380], [-1.02, 380], [-2.6, 270], [-0.54, 270]]) br(w / 2, h - 2, a, l, 11, 3);
    }, { repeat: false });
  }

  // ------------------------------------------------------------------ reef
  const Reef = (DB.Reef = {
    group: new T.Group(), size: 220, step: 1, radius: 78, wreck: V3(-46, 0, 22), t: 0, colliders: [],

    init(scene) {
      const A = DB.Assets, W = DB.World, grp = this.group, rnd = M.rng(909);
      grp.visible = false; scene.add(grp);

      // water-column backdrop
      const bg = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({
        vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
        fragmentShader: `varying vec2 vP; uniform vec3 uCamRight, uCamUp, uCamFwd; uniform float uTanHalfFov, uAspect;\n${DB.GLSL.common}\n${DB.GLSL.water}\n void main(){ vec3 rd = normalize(uCamFwd + uCamRight * (vP.x * uTanHalfFov * uAspect) + uCamUp * (vP.y * uTanHalfFov)); gl_FragColor = vec4(waterColumn(rd, max(-cameraPosition.y, 0.0)), 1.0); }`,
        uniforms: Object.assign({}, DB.Env.camU, DB.Ocean.water), depthTest: false, depthWrite: false, toneMapped: false,
      }));
      bg.frustumCulled = false; bg.renderOrder = -1000; grp.add(bg);

      // seabed mesh
      const S = this.size, st = this.step, n = Math.round(S / st) + 1, half = S / 2;
      const hgt = new Float32Array(n * n), pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), rock = new Float32Array(n * n), idx = new Uint32Array((n - 1) * (n - 1) * 6);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) hgt[j * n + i] = W.height(-half + i * st, -half + j * st);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const o = j * n + i, x = -half + i * st, z = -half + j * st;
        pos[o * 3] = x; pos[o * 3 + 1] = hgt[o]; pos[o * 3 + 2] = z;
        const hx = hgt[j * n + Math.min(i + 1, n - 1)] - hgt[j * n + Math.max(i - 1, 0)], hz = hgt[Math.min(j + 1, n - 1) * n + i] - hgt[Math.max(j - 1, 0) * n + i];
        const l = Math.hypot(hx, 2 * st, hz); nor[o * 3] = -hx / l; nor[o * 3 + 1] = (2 * st) / l; nor[o * 3 + 2] = -hz / l;
        rock[o] = W.rockiness(x, z);
      }
      let k = 0;
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
      const tg = new T.BufferGeometry();
      tg.setAttribute('position', new T.BufferAttribute(pos, 3)); tg.setAttribute('normal', new T.BufferAttribute(nor, 3)); tg.setAttribute('aRock', new T.BufferAttribute(rock, 1));
      tg.setIndex(new T.BufferAttribute(idx, 1));
      const sand = A.texSet('coast_sand_01'), r1 = A.texSet('coral_fort_wall_02'), r2 = A.texSet('coral_ground_02');
      this.terrain = new T.Mesh(tg, UW.material({ terrain: { sandMap: { value: sand.map }, sandNor: { value: sand.normalMap }, rockMap: { value: r1.map }, rockNor: { value: r1.normalMap }, rock2Map: { value: r2.map } } }));
      this.terrain.frustumCulled = false; grp.add(this.terrain);
      this.detailTex = r1.map;

      const up = V3(0, 1, 0), q = new T.Quaternion(), e = new T.Euler(), m4 = new T.Matrix4(), sc = V3(), pp = V3(), col = new T.Color();
      // height of the drawn seabed: the mesh cuts corners between its 1 m samples, so on a crest it lies lower than W.height and things would hover
      const ground = (x, z) => {
        const u = M.clamp((x + half) / st, 0, n - 1.001), v = M.clamp((z + half) / st, 0, n - 1.001), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, a = j * n + i, h1 = hgt[a + 1], h2 = hgt[a + n];
        return fu + fv < 1 ? hgt[a] + (h1 - hgt[a]) * fu + (h2 - hgt[a]) * fv : hgt[a + n + 1] + (h2 - hgt[a + n + 1]) * (1 - fu) + (h1 - hgt[a + n + 1]) * (1 - fv);
      };
      const slope = V3(), qs = new T.Quaternion();
      // place n instances; pick(i) → {x,z,s,sink,tilt} or null. lean: how far it follows the slope (0 upright … 1 square to it), base: radius of its foot, steep: least upward normal it grows on
      const scatter = (geo, mat, count, pick, colors, far) => {      // far: the simple shape drawn beyond a few metres
        const im = new T.InstancedMesh(geo, mat, count); let c = 0;
        for (let i = 0; i < count * 30 && c < count; i++) {
          const o = pick(i); if (!o) continue;
          let y = ground(o.x, o.z);
          if (o.foot) {     // rest on the lowest ground under the footprint; skip steep spots, where the rock would sink into the slope and only its tips poke out
            let hi = y;
            for (let a = 0; a < 6; a++) { const h = ground(o.x + Math.cos(a) * o.foot, o.z + Math.sin(a) * o.foot); y = Math.min(y, h); hi = Math.max(hi, h); }
            if (hi - y > o.foot * 0.55) continue;
          }
          slope.set(ground(o.x - 0.4, o.z) - ground(o.x + 0.4, o.z), 0.8, ground(o.x, o.z - 0.4) - ground(o.x, o.z + 0.4)).normalize();
          if (slope.y < (o.steep || 0)) continue;
          if (o.base) y -= o.base * (1 - (o.lean || 0)) * Math.sqrt(1 - slope.y * slope.y) / slope.y;      // the downhill edge of the foot still touches
          y -= o.sink || 0;
          q.setFromEuler(e.set((rnd() - 0.5) * (o.tilt || 0), rnd() * Math.PI * 2, (rnd() - 0.5) * (o.tilt || 0)));
          if (o.lean) q.premultiply(qs.setFromUnitVectors(up, slope.lerp(up, 1 - o.lean).normalize()));
          m4.compose(pp.set(o.x, y, o.z), q, sc.set(o.s * (o.sx || 1), o.s * (o.sy || 1), o.s * (o.sz || 1)));
          im.setMatrixAt(c, m4);
          if (o.solid) this.colliders.push({ x: o.x, y: y + o.solid * o.s * 0.9, z: o.z, r: o.solid * o.s });
          if (colors) im.setColorAt(c, col.set(colors[Math.floor(rnd() * colors.length)]).multiplyScalar(0.8 + rnd() * 0.4));
          c++;
        }
        im.count = c; im.frustumCulled = false; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        this.addCull(im, far);
        grp.add(im); return im;
      };
      const inRange = (x, z, rmax = this.radius + 8) => x * x + z * z < rmax * rmax && Math.hypot(x - this.wreck.x, z - this.wreck.z) > 13;
      const rockSpot = (min = 0.5) => () => { const a = rnd() * 6.283, d = Math.pow(rnd(), 0.72) * (this.radius + 6), x = Math.cos(a) * d, z = Math.sin(a) * d; return W.rockiness(x, z) > min && W.height(x, z) > -42 && inRange(x, z) ? { x, z } : null; };
      const sandSpot = () => { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * this.radius, x = Math.cos(a) * d, z = Math.sin(a) * d; return W.rockiness(x, z) < 0.3 && W.height(x, z) > -32 && inRange(x, z) ? { x, z } : null; };
      const bommieSpot = () => { const b = W.bommies[Math.floor(rnd() * W.bommies.length)], a = rnd() * 6.283, d = Math.sqrt(rnd()) * b.r * 1.15; const x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d; return inRange(x, z) ? { x, z } : null; };

      // scanned mossy rocks (Poly Haven CC0)
      this.rocks = [];
      for (const set of ['rock_moss_set_02']) {
        if (!A.has(set)) continue;
        const mp = A.maps(set, 0), mat = UW.material({ map: mp.map, normalMap: mp.normalMap, normalFlip: -1, detail: r1.map, detailScale: 0.45, tint: 0xd8e0c8 });
        A.parts(set).forEach((part, pi) => {
          const g = A.geo(set, pi); this.rocks.push(scatter(g, mat, 11, (i) => {
            const o = i % 3 === 0 ? rockSpot(0.55)() : bommieSpot(); if (!o) return null;
            o.s = 1.6 + Math.pow(rnd(), 1.5) * 3.6; o.sy = 0.85 + rnd() * 0.6; o.sink = 0.22 * o.s; o.tilt = 0.35; o.foot = 0.9 * o.s; o.solid = Math.max(part.bmax[0] - part.bmin[0], part.bmax[2] - part.bmin[2]) * 0.3; return o;
          }, null, coarse(g, 11)));
        });
      }
      // boulders with coralline crusts, orange sponge and turf (tools/blender/reef.py)
      const rmat = (() => { const mp = A.maps('rig_reef_rock1'); return UW.material({ map: mp.map, normalMap: mp.normalMap, normalFlip: -1, detail: r1.map, detailScale: 0.9 }); })();
      for (let v = 1; v <= 3; v++) this.rocks.push(scatter(A.geo('rig_reef_rock' + v, 0), rmat, 26, (i) => {
        const o = i % 3 === 0 ? rockSpot(0.55)() : bommieSpot(); if (!o) return null;
        o.s = 1.3 + Math.pow(rnd(), 1.6) * 3.4; o.sy = 0.85 + rnd() * 0.5; o.sink = 0.06 * o.s; o.tilt = 0.3; o.foot = 0.62 * o.s; o.solid = 0.5; return o;
      }, null, A.geo('rig_reef_rock' + v, 1)));
      // shipwreck resting on the slope beyond the reef edge
      if (A.has('dutch_ship_medium')) {
        const ship = (this.ship = new T.Group());
        A.parts('dutch_ship_medium').forEach((part, pi) => {
          const mp = A.maps('dutch_ship_medium', part.mat);
          const mesh = new T.Mesh(A.geo('dutch_ship_medium', pi), UW.material({ map: mp.map, normalMap: mp.normalMap, normalFlip: -1, side: T.DoubleSide, tint: 0x9fb09a, detail: r2.map, detailScale: 0.35 }));
          ship.add(mesh);
        });
        const wx = this.wreck.x, wz = this.wreck.z; this.wreck.y = W.height(wx, wz);
        const keel = Math.min(...A.parts('dutch_ship_medium').filter((p) => p.bmax[1] - p.bmin[1] < 12).map((p) => p.bmin[1]));
        ship.position.set(wx, this.wreck.y - keel - 1.3, wz); ship.rotation.order = 'YXZ'; ship.rotation.set(0.42, -0.93, 0.07);
        grp.add(ship);
      }
      // scanned Megascans (Fab): boulders + rock formations on the reef, coral heads on the bommies, starfish & shells on the sand
      const fabMat = (name, extra) => { const mp = A.maps(name, A.parts(name)[0].mat); return UW.material(Object.assign({ map: mp.map, normalMap: mp.normalMap, normalFlip: -1 }, extra)); };
      const fabScatter = (name, count, pick) => { if (!A.has(name)) return; const mat = fabMat(name); A.parts(name).forEach((part, pi) => { const ext = Math.max(part.bmax[0] - part.bmin[0], part.bmax[2] - part.bmin[2]); const g = A.geo(name, pi); scatter(g, mat, Math.ceil(count / A.parts(name).length), () => pick(ext, part), null, coarse(g, 10)); }); };
      for (const [name, n, smin, smax] of [['fab_boulder', 14, 0.8, 2.0], ['fab_rock_formation', 8, 0.7, 1.4], ['fab_beach_rocks', 10, 0.8, 1.8]]) fabScatter(name, n, (ext) => {
        const o = rnd() < 0.5 ? rockSpot(0.5)() : bommieSpot(); if (!o) return null;
        o.s = smin + rnd() * (smax - smin); o.sink = 0.15 * o.s; o.tilt = 0.25; o.foot = ext * 0.35 * o.s; o.solid = ext * 0.32; return o;
      });
      for (const name of ['fab_corals_a', 'fab_corals_b', 'fab_coral_c', 'fab_coral_d', 'fab_coral_set', 'fab_coral_stone']) fabScatter(name, 170, (ext) => {
        const o = rnd() < 0.65 ? bommieSpot() : rockSpot(0.4)(); if (!o || W.height(o.x, o.z) < -30) return null;
        o.s = (0.45 + Math.pow(rnd(), 1.6) * 1.3) / Math.max(ext, 0.08);     // 0.45–1.75 m coral heads
        o.sink = 0.1 * o.s * ext; o.tilt = 0.35; o.lean = 0.85; o.base = 0.3 * o.s * ext; o.steep = 0.6; return o;
      });
      // (starfish, conch shells and urchins are things you can pick up — dive.js places those)
      fabScatter('fab_shells', 50, () => { const o = sandSpot(); if (o) { o.s = 1.2 + rnd(); o.sink = 0.01; o.tilt = 0.2; } return o; });

      // corals + plants
      // corals, sponge and kelp modelled for the reef (tools/blender/reef.py): one skin for all, tinted piece by piece
      const cm = A.maps('rig_reef_stag1'), cmat = (extra) => UW.material(Object.assign({ map: cm.map, normalMap: cm.normalMap, normalFlip: -1, vertexColors: true, emis: 0.13 }, extra)), still = cmat(), waving = cmat({ sway: [0.035, 0.5] }), leafy = cmat({ sway: [0.13, 0.8], side: T.DoubleSide });
      const grow = (kind, vs, mat, n, colors, spot) => { for (let v = 1; v <= vs; v++) scatter(A.geo(`rig_reef_${kind}${v}`, 0), mat, n, spot, colors, A.geo(`rig_reef_${kind}${v}`, 1)); };
      const place = (pb, rock, smin, smax, deep, tilt, shallow, foot, lean) => () => { const o = rnd() < pb ? bommieSpot() : rockSpot(rock)(); if (!o) return null; const y = W.height(o.x, o.z); if (y < -deep || y > -shallow) return null; o.s = smin + rnd() * (smax - smin); o.sink = 0.03; o.tilt = tilt; o.base = foot * o.s; o.lean = lean; o.steep = 0.66; return o; };
      grow('stag', 2, still, 85, [0xd8b27a, 0xe0c45e, 0xd99a7e, 0xa9c98f, 0xe6d6b4, 0xb9a0d0, 0xe89a62], place(0.55, 0.5, 0.9, 2.4, 30, 0.25, 0, 0.12, 0.7));
      grow('table', 2, still, 26, [0xc9b684, 0xb3a486, 0xbac888, 0xc9a08c], place(0.5, 0.55, 0.9, 2.5, 28, 0.2, 0, 0.12, 0.3));
      grow('soft', 2, waving, 62, [0xff8a78, 0xffa070, 0xffa0b8, 0xffc27a, 0xe8a0d8, 0xfff0e4], place(0.6, 0.55, 0.8, 1.9, 34, 0.4, 5, 0.07, 0.7));
      grow('tubes', 1, still, 80, [0xc88ad8, 0xf0b84a, 0xe8804a, 0xdccb70], place(0.5, 0.5, 0.8, 1.9, 34, 0.25, 0, 0.12, 0.7));
      grow('kelp', 2, leafy, 150, [0xffffff, 0xe8f0c0, 0xffe0b0, 0xd0dcb0], place(0.35, 0.42, 0.9, 1.9, 20, 0.12, 0, 0.12, 0.25));
      const fanTex = fanTexture();
      const fanGeo = new T.PlaneGeometry(1, 1, 6, 5).translate(0, 0.5, 0); { const p = fanGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, 0.55 * p.getX(i) * p.getX(i) - 0.10 * p.getY(i) * p.getY(i)); fanGeo.computeVertexNormals(); }
      scatter(fanGeo, UW.material({ map: fanTex, alphaTest: 0.4, side: T.DoubleSide, sway: [0.05, 1], emis: 0.14 }), 130, () => { const o = rnd() < 0.5 ? bommieSpot() : rockSpot(0.5)(); if (o) { o.s = 0.6 + rnd() * 1.1; o.sink = 0.03; o.lean = 0.35; o.steep = 0.55; } return o; }, [0xb8573f, 0xa87a3c, 0xc79a52, 0x9c6470, 0xb9a08a]);
      for (let v = 0; v < 2; v++) scatter(grassTuft(90 + v), UW.material({ side: T.DoubleSide, sway: [0.16, 0.8], vertexColors: true }), 700, () => { const o = rnd() < 0.7 ? sandSpot() : rockSpot(0.3)(); if (o) { o.s = 0.7 + rnd() * 1.0; o.sink = 0.02; if (M.noise2(o.x * 0.09, o.z * 0.09) < 0.42) return null; } return o; }, [0x6f9a4a, 0x8aa84a, 0x5f8a5a, 0x9aa85a]);

      // marine snow: specks wrapped around the camera
      const NS = 1400, sp = new Float32Array(NS * 3), sd = new Float32Array(NS);
      for (let i = 0; i < NS; i++) { sp[i * 3] = rnd() * 26; sp[i * 3 + 1] = rnd() * 26; sp[i * 3 + 2] = rnd() * 26; sd[i] = rnd(); }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('aSeed', new T.BufferAttribute(sd, 1));
      this.snow = new T.Points(sg, new T.ShaderMaterial({
        vertexShader: `attribute float aSeed; uniform float uWTime, uScale; varying float vA; varying vec3 vW;
          void main(){ vec3 p = position + vec3(sin(uWTime * 0.3 + aSeed * 40.0) * 0.4, -uWTime * (0.02 + aSeed * 0.03), cos(uWTime * 0.27 + aSeed * 31.0) * 0.4);
            p = mod(p - cameraPosition, 26.0) - 13.0 + cameraPosition; vW = p; vec4 mv = viewMatrix * vec4(p, 1.0);
            gl_Position = projectionMatrix * mv; float d = -mv.z; gl_PointSize = clamp((0.012 + aSeed * 0.02) * uScale / max(d, 0.1), 1.0, 9.0);
            vA = smoothstep(0.25, 1.2, d) * (1.0 - smoothstep(8.0, 13.0, d)) * step(p.y, -0.2); }`,
        fragmentShader: `varying float vA; varying vec3 vW;\n${DB.GLSL.common}\n${DB.GLSL.water}\n void main(){ vec2 q = gl_PointCoord * 2.0 - 1.0; float a = smoothstep(1.0, 0.1, length(q)) * vA; if (a < 0.01) discard;
            float depth = max(-vW.y, 0.0); vec3 c = (sunAtDepth(depth) * 0.3 + ambAtDepth(depth) * 0.4) * 0.6; gl_FragColor = vec4(c, a * 0.55); }`,
        uniforms: Object.assign({ uScale: { value: 500 } }, DB.Ocean.water), transparent: true, depthWrite: false, toneMapped: false,
      }));
      this.snow.frustumCulled = false; this.snow.renderOrder = 18; grp.add(this.snow);

      // anchor line from the bow to the seabed
      const rope = G.tube([V3(0, 0, 0), V3(0.22, -0.4, 0.22), V3(0.58, -0.8, 0.58), V3(1, -1, 1)], 0.004, 6);      // unit curve, stretched to fit each frame
      this.rope = new T.Mesh(rope, UW.material({ color: 0xb9ad8c, side: T.DoubleSide })); this.rope.frustumCulled = false; grp.add(this.rope);
      this.buildHullTwin();
    },

    // The reef is some 3,000 scattered pieces and seven million triangles; the water hides anything past ~45 m and most of the rest is
    // behind you. Each scattered mesh keeps its full list here, and only the pieces in view and near enough to make out are drawn.
    addCull(im, far) {
      const n = im.count; if (!n) return;
      im.geometry.computeBoundingSphere(); const bs = im.geometry.boundingSphere, m = new T.Matrix4(), c = V3(), sph = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { im.getMatrixAt(i, m); c.copy(bs.center).applyMatrix4(m); sph.set([c.x, c.y, c.z, bs.radius * m.getMaxScaleOnAxis()], i * 4); }
      let fm = null; if (far) { fm = new T.InstancedMesh(far, im.material, n); if (im.instanceColor) fm.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); fm.frustumCulled = false; this.group.add(fm); }
      (this.culled = this.culled || []).push({ fm, im, n, sph, mat: im.instanceMatrix.array.slice(0, n * 16), col: im.instanceColor ? im.instanceColor.array.slice(0, n * 3) : null });
    },
    cull(camera) {
      const f = this._fr || (this._fr = new T.Frustum()), pm = this._pm || (this._pm = new T.Matrix4()), P = camera.position;
      pm.copy(camera.matrixWorld).invert().premultiply(camera.projectionMatrix); f.setFromProjectionMatrix(pm);
      const pl = f.planes, side = this._side || (this._side = new Float32Array(20)); for (let i = 0; i < 5; i++) { const q = pl[i]; side.set([q.normal.x, q.normal.y, q.normal.z, q.constant], i * 4); }
      let shown = 0;
      for (const k of this.culled || []) {
        const S = k.sph; let near = 0, far = 0;
        for (let i = 0; i < k.n; i++) {
          const o = i * 4, x = S[o], y = S[o + 1], z = S[o + 2], r = S[o + 3], dx = x - P.x, dy = y - P.y, dz = z - P.z, d2 = dx * dx + dy * dy + dz * dz, lim = Math.min(12 + r * 45, 50) + r;
          if (d2 > lim * lim) continue;
          let out = false; for (let p = 0; p < 20 && !out; p += 4) out = side[p] * x + side[p + 1] * y + side[p + 2] * z + side[p + 3] < -r - 0.4;
          if (out) continue;
          const lod = 3 + r * 8, m = k.fm && d2 > lod * lod ? k.fm : k.im, c = m === k.im ? near++ : far++, A = m.instanceMatrix.array;
          for (let e = 0; e < 16; e++) A[c * 16 + e] = k.mat[i * 16 + e];
          if (k.col) { const C = m.instanceColor.array; C[c * 3] = k.col[i * 3]; C[c * 3 + 1] = k.col[i * 3 + 1]; C[c * 3 + 2] = k.col[i * 3 + 2]; }
        }
        shown += near + far;
        for (const [m, c] of [[k.im, near], [k.fm, far]]) if (m) { m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.needsUpdate = true; if (k.col) m.instanceColor.needsUpdate = true; } }
      }
      if (this.ship) this.ship.visible = Math.hypot(P.x - this.wreck.x, P.z - this.wreck.z) < 75;
      this.shown = shown;
    },

    // the boat seen from below uses submerged shading: twin meshes that follow the hull
    buildHullTwin() {
      const B = DB.Boat, twin = (this.hull = new T.Group());
      const pick = { hull: 0xe9e9e4, bottom: 0x0d2440, stripe: 0x0b1c33, steel: 0x9aa3ab, deck: 0x9c7a52, gold: 0xa8843a, rubber: 0x141414, gel: 0xdcdcd6, glass: 0x0a0e12, black: 0x101214 };
      for (const k in pick) if (B.parts[k]) { const mm = new T.Mesh(B.parts[k].geometry, UW.material({ color: pick[k], side: T.DoubleSide })); mm.frustumCulled = false; twin.add(mm); }
      twin.visible = false; B.group.add(twin);
    },

    setVisible(on) {
      this.group.visible = on; this.hull.visible = on;
      const B = DB.Boat;
      B.group.children.forEach((c) => { if (c !== this.hull) c.visible = !on; });
      if (B.buoy) B.buoy.visible = !on;
    },

    update(dt, camera) {
      this.t += dt;
      this.snow.material.uniforms.uScale.value = DB.Post.h / (2 * Math.tan((camera.fov * Math.PI) / 360));
      // anchor rode: bow chock → seabed
      const B = DB.Boat, bow = this._bow || (this._bow = V3()); bow.set(0, 0.6, -5.3).applyMatrix4(B.group.matrixWorld);
      const ax = B.anchor.x + 3, az = B.anchor.z - 16, ay = DB.World.height(ax, az);
      this.cull(camera);
      this.rope.position.copy(bow); this.rope.scale.set(ax - bow.x, bow.y - ay, az - bow.z);
    },
  });
})();
