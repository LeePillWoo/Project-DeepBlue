// Project Deep Blue — fish: species table, procedural bodies/fins, painted skins, swim deformation.
// Model space: unit length, +x = snout, +y = dorsal. Skin = side projection: u = 0.5 - x, v = (y + 0.25) / 0.5.
(function () {
  'use strict';
  const DB = window.DB, T = THREE, M = DB.M, G = DB.G;
  const TW = 1024, TH = 512;

  const forkTail = (x0, hb, tipY, notch) => [[x0, hb], [x0 - 0.06, tipY * 0.5], [-0.5, tipY], [-0.5 + 0.035, tipY * 0.5], [notch, 0], [-0.5 + 0.035, -tipY * 0.5], [-0.5, -tipY], [x0 - 0.06, -tipY * 0.5], [x0, -hb]];
  const dots = (c, h, n, col, r0, r1, u0 = 0.1, u1 = 0.95, s0 = 0.1, s1 = 0.95) => {
    c.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const u = u0 + h.r() * (u1 - u0), [t, b] = h.prof(u), s = s0 + h.r() * (s1 - s0);
      c.beginPath(); c.arc(h.X(u), h.Y(-b + (t + b) * s), r0 + h.r() * (r1 - r0), 0, 7); c.fill();
    }
  };
  const lineAt = (c, h, u0, u1, s, col, lw) => {       // stroke a line following normalized body height s
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
    for (let i = 0; i <= 24; i++) { const u = u0 + ((u1 - u0) * i) / 24, [t, b] = h.prof(u); const x = h.X(u), y = h.Y(-b + (t + b) * s); i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  };
  const gill = (c, h, u, col = 'rgba(0,0,0,0.38)') => {
    const [t, b] = h.prof(u); c.strokeStyle = col; c.lineWidth = 3; c.beginPath();
    c.moveTo(h.X(u), h.Y(t * 0.7)); c.quadraticCurveTo(h.X(u + 0.035), h.Y((t - b) * 0.2), h.X(u - 0.004), h.Y(-b * 0.8)); c.stroke();
  };

  const billProf = [[0, .003, .003, .003], [.1, .006, .005, .005], [.2, .011, .012, .010], [.255, .042, .040, .028], [.33, .076, .070, .046], [.48, .070, .066, .043], [.68, .043, .043, .029], [.87, .015, .015, .012], [1, .009, .009, .013]];
  const grouperProf = [[0, .02, .032, .022], [.05, .07, .075, .058], [.18, .125, .125, .088], [.38, .158, .15, .096], [.6, .145, .135, .082], [.8, .088, .082, .046], [.93, .056, .056, .028], [1, .056, .056, .02]];
  const grouperFins = [
    { p: [[.29, .13], [.33, .195], [.5, .19], [.58, .155]], spines: 9 }, { p: [[.56, .14], [.62, .21], [.76, .17], [.82, .075]] },
    { p: [[.62, -.12], [.66, -.19], [.76, -.16], [.82, -.08], [.66, -.1]] },
    { p: [[.33, -.13], [.36, -.2], [.44, -.17], [.42, -.12]] },
  ];
  const fanTail = [[-.29, .055], [-.36, .1], [-.44, .125], [-.49, .09], [-.5, 0], [-.49, -.09], [-.44, -.125], [-.36, -.1], [-.29, -.055]];
  const fanPec = { u: .27, y: -.045, sw: .75, dr: .25, vert: true, pts: [[0, .04], [.07, .065], [.13, .05], [.16, 0], [.13, -.05], [.07, -.065], [0, -.04]] };

  // L: length range (m); wK: kg = wK * L^3; power/stamina/jump: fight traits; score: points per kg
  // Builder options: body = share of the length before the tail fin; wrap = paint runs around the girth (wide, flat bodies);
  // fluke = horizontal tail; swimV = the tail beats up and down; hammer = a hammerhead's head; eye.z = eye placed out there
  const SP = (DB.Species = {
    marlin: {
      name: '청새치', en: 'Blue Marlin', L: [2.5, 3.8], wK: 9.5, body: .83, power: 1.0, stamina: 1.0, jump: 1.0, score: 3, rod: 'deep',
      prof: billProf,
      fins: [
        { p: [[.285, .05], [.30, .185], [.33, .16], [.37, .115], [.46, .085], [.6, .062], [.73, .048], [.74, .03], [.3, .04]] },
        { p: [[.80, .016], [.825, .05], [.87, .018]] }, { p: [[.60, -.045], [.63, -.115], [.66, -.085], [.71, -.035]] }, { p: [[.80, -.016], [.83, -.048], [.87, -.016]] },
      ],
      tail: [[-.325, .012], [-.39, .095], [-.5, .2], [-.468, .1], [-.41, 0], [-.468, -.1], [-.5, -.2], [-.39, -.095], [-.325, -.012]],
      pec: { u: .335, y: -.035, sw: .35, dr: .45, pts: [[0, .014], [.06, .022], [.15, .008], [.175, -.004], [.1, -.012], [0, -.012]] },
      eye: { u: .268, y: .012, r: .0105 },
      style: { back: '#0a1c46', flank: '#5d7ea9', belly: '#ccd6de', s: [.3, .58, .82], fin: '#0b1a3c', iris: '#c9d2da' },
      extra(c, h) {
        for (let i = 0; i < 15; i++) {
          const u = .3 + i * .039, [t, b] = h.prof(u);
          c.strokeStyle = 'rgba(150,205,255,0.34)'; c.lineWidth = 5; c.beginPath(); c.moveTo(h.X(u), h.Y(t * .85)); c.lineTo(h.X(u + .008), h.Y(-b * .25)); c.stroke();
        }
        lineAt(c, h, .29, .95, .55, 'rgba(20,40,80,0.35)', 2); gill(c, h, .3);
        c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; c.beginPath(); c.moveTo(h.X(.19), h.Y(-.006)); c.lineTo(h.X(.262), h.Y(-.02)); c.stroke();
      },
    },
    sailfish: {
      name: '돛새치', en: 'Sailfish', L: [1.9, 2.9], wK: 2.7, body: .83, power: .62, stamina: .7, jump: 1.2, score: 5, rod: 'deep',
      prof: [[0, .003, .003, .003], [.1, .005, .005, .004], [.2, .009, .01, .008], [.25, .035, .033, .022], [.33, .058, .055, .034], [.5, .055, .052, .032], [.7, .035, .035, .022], [.88, .013, .013, .01], [1, .008, .008, .011]],
      fins: [
        { p: [[.27, .04], [.285, .17], [.33, .215], [.42, .228], [.52, .215], [.62, .17], [.7, .1], [.74, .04], [.5, .03]], col: '#16379a', spots: true },
        { p: [[.80, .014], [.825, .045], [.87, .016]] }, { p: [[.60, -.04], [.63, -.1], [.66, -.075], [.71, -.03]] }, { p: [[.80, -.014], [.83, -.042], [.87, -.014]] },
      ],
      tail: [[-.325, .011], [-.39, .09], [-.5, .19], [-.468, .095], [-.41, 0], [-.468, -.095], [-.5, -.19], [-.39, -.09], [-.325, -.011]],
      pec: { u: .33, y: -.03, sw: .35, dr: .5, pts: [[0, .012], [.06, .018], [.14, .006], [.16, -.004], [.09, -.011], [0, -.011]] },
      eye: { u: .262, y: .01, r: .0105 },
      style: { back: '#11275c', flank: '#8794a6', belly: '#d6dbdf', s: [.32, .6, .84], fin: '#0c1a3a', iris: '#cdd4da' },
      extra(c, h) {
        for (let i = 0; i < 16; i++) { const u = .3 + i * .037, [t, b] = h.prof(u); c.fillStyle = 'rgba(140,200,255,0.4)'; for (let k = 0; k < 6; k++) { c.beginPath(); c.arc(h.X(u), h.Y(t * .8 - k * (t + b) * .13), 2.6, 0, 7); c.fill(); } }
        gill(c, h, .295);
      },
    },
    tuna: {
      name: '황다랑어', en: 'Yellowfin Tuna', L: [0.9, 1.8], wK: 21, body: .84, power: .85, stamina: 1.1, jump: 0.05, score: 6, rod: 'deep',
      prof: [[0, .004, .004, .004], [.05, .046, .04, .03], [.15, .095, .086, .06], [.34, .125, .122, .084], [.55, .106, .108, .074], [.75, .06, .06, .04], [.92, .016, .016, .014], [1, .009, .009, .017]],
      fins: [
        { p: [[.3, .1], [.315, .168], [.36, .13], [.45, .11], [.46, .09]], col: '#1a2638' },
        { p: [[.52, .09], [.55, .205], [.566, .195], [.578, .12], [.6, .095]], col: '#e2bd1c' }, { p: [[.56, -.09], [.6, -.205], [.612, -.195], [.618, -.12], [.64, -.09]], col: '#e2bd1c' },
        ...[.66, .71, .76, .81, .86].flatMap((u) => { const t = .125 - (u - .34) * .19; return [{ p: [[u, t - .012], [u + .022, t + .014], [u + .032, t - .014]], col: '#e8c61e' }, { p: [[u, -t + .012], [u + .022, -t - .014], [u + .032, -t + .014]], col: '#e8c61e' }]; }),
      ],
      tail: forkTail(-.335, .012, .19, -.42),
      pec: { u: .27, y: -.012, sw: .3, dr: .3, pts: [[0, .016], [.07, .02], [.16, .006], [.17, -.002], [.08, -.012], [0, -.014]] },
      eye: { u: .085, y: .012, r: .014 },
      style: { back: '#0b1830', flank: '#7b8da3', belly: '#e0e6ea', s: [.3, .52, .74], fin: '#1c2a3f', iris: '#d8d8c8' },
      extra(c, h) { c.shadowColor = 'rgba(235,195,40,0.9)'; c.shadowBlur = 10; lineAt(c, h, .1, .86, .56, 'rgba(235,196,44,0.55)', 9); c.shadowBlur = 0; gill(c, h, .2); },
    },
    mahi: {
      name: '만새기', en: 'Mahi-mahi', L: [0.8, 1.5], wK: 8.5, body: .8, power: .5, stamina: .55, jump: 0.9, score: 6, rod: 'deep',
      prof: [[0, .018, .02, .012], [.035, .09, .05, .028], [.11, .132, .085, .043], [.28, .118, .09, .044], [.55, .078, .066, .032], [.85, .026, .024, .014], [1, .013, .013, .01]],
      fins: [
        { p: [[.07, .1], [.1, .2], [.2, .19], [.4, .15], [.6, .1], [.85, .05], [.87, .02], [.1, .1]], col: '#1c5ab6' },
        { p: [[.5, -.06], [.52, -.1], [.7, -.07], [.86, -.04], [.86, -.02]], col: '#c9b820' },
      ],
      tail: forkTail(-.3, .013, .19, -.36),
      pec: { u: .2, y: -.01, sw: .5, dr: .4, pts: [[0, .014], [.05, .02], [.1, .01], [.11, 0], [.05, -.012], [0, -.014]] },
      eye: { u: .075, y: .012, r: .012 },
      style: { back: '#157a66', flank: '#c4c636', belly: '#e9e290', s: [.25, .5, .8], fin: '#c8b21e', iris: '#e8e0a0' },
      extra(c, h) { dots(c, h, 150, 'rgba(30,110,235,0.7)', 2, 4.5, .1, .92, .25, .98); dots(c, h, 60, 'rgba(10,60,50,0.4)', 2, 4, .05, .9, .5, .98); gill(c, h, .17); },
    },
    amberjack: {
      name: '부시리', en: 'Yellowtail Amberjack', L: [0.6, 1.35], wK: 15, body: .82, power: .6, stamina: .7, jump: 0, score: 8, rod: 'reef', spear: true,
      prof: [[0, .006, .006, .005], [.06, .05, .045, .03], [.2, .095, .09, .055], [.4, .11, .105, .06], [.62, .085, .085, .045], [.85, .03, .03, .018], [1, .014, .014, .014]],
      fins: [
        { p: [[.33, .1], [.36, .13], [.42, .1]] }, { p: [[.45, .1], [.48, .16], [.55, .125], [.85, .04], [.86, .02]] }, { p: [[.55, -.09], [.58, -.14], [.64, -.1], [.85, -.04], [.86, -.02]] },
      ],
      tail: forkTail(-.32, .014, .17, -.4),
      pec: { u: .27, y: -.02, sw: .45, dr: .4, pts: [[0, .014], [.05, .02], [.09, .008], [.1, -.002], [.05, -.012], [0, -.014]] },
      eye: { u: .09, y: .015, r: .012 },
      style: { back: '#35473c', flank: '#a7afa6', belly: '#e7e9e5', s: [.28, .5, .72], fin: '#8a7a2c', iris: '#d8d4b0' },
      extra(c, h) { lineAt(c, h, .08, .9, .56, 'rgba(225,190,40,0.6)', 8); gill(c, h, .2); },
    },
    seabream: {
      name: '참돔', en: 'Red Seabream', L: [0.35, 0.9], wK: 21, body: .78, power: .35, stamina: .4, jump: 0, score: 12, rod: 'reef', spear: true,
      prof: [[0, .015, .02, .012], [.07, .1, .07, .035], [.22, .185, .135, .058], [.42, .2, .155, .062], [.65, .135, .12, .045], [.88, .05, .048, .02], [1, .042, .042, .014]],
      fins: [
        { p: [[.24, .165], [.3, .235], [.45, .24], [.6, .2], [.75, .13], [.81, .06]], col: '#c0503f', spines: 13 },
        { p: [[.55, -.13], [.58, -.19], [.7, -.14], [.8, -.07], [.6, -.1]], col: '#d8806a' }, { p: [[.3, -.13], [.32, -.2], [.4, -.14]], col: '#d8806a' },
      ],
      tail: forkTail(-.28, .04, .17, -.4),
      pec: { u: .25, y: -.03, sw: .6, dr: .5, pts: [[0, .02], [.07, .03], [.15, .012], [.16, 0], [.08, -.018], [0, -.02]] },
      eye: { u: .095, y: .04, r: .02 },
      style: { back: '#b03f36', flank: '#d97a6b', belly: '#f1ddd3', s: [.25, .55, .82], fin: '#b84a3c', iris: '#e8d090' },
      extra(c, h) { dots(c, h, 70, 'rgba(120,195,255,0.85)', 1.8, 3.2, .2, .85, .5, .95); gill(c, h, .21); },
    },
    grouper: {
      name: '자바리', en: 'Longtooth Grouper', L: [0.5, 1.2], wK: 23, body: .8, power: .7, stamina: .5, jump: 0, score: 14, rod: 'reef', spear: true,
      prof: grouperProf, fins: grouperFins, tail: fanTail, pec: fanPec, eye: { u: .105, y: .06, r: .017 },
      style: { back: '#8a7557', flank: '#a8946e', belly: '#d8cbae', s: [.3, .6, .9], fin: '#6a573f', iris: '#c8a850' },
      extra(c, h) {
        for (let i = 0; i < 6; i++) { const u = .2 + i * .12, [t, b] = h.prof(u); c.fillStyle = 'rgba(30,22,14,0.32)'; c.beginPath(); c.ellipse(h.X(u), h.Y((t - b) * .5), 26, (t + b) * h.H * .95, .12, 0, 7); c.fill(); }
        dots(c, h, 34, 'rgba(32,24,16,0.42)', 8, 26, .08, .95, .1, .95); dots(c, h, 160, 'rgba(214,198,160,0.5)', 2, 5, .05, .98, .05, .98);
        gill(c, h, .24); c.strokeStyle = 'rgba(20,14,10,0.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(h.X(0), h.Y(-.012)); c.quadraticCurveTo(h.X(.06), h.Y(-.03), h.X(.115), h.Y(-.05)); c.stroke();
      },
    },
    giantGrouper: {
      name: '대왕바리', en: 'Giant Grouper', L: [1.5, 2.3], wK: 26, body: .8, power: 1.0, stamina: .8, jump: 0, score: 5, spear: true,
      prof: grouperProf, fins: grouperFins, tail: fanTail, pec: fanPec, eye: { u: .105, y: .06, r: .013 },
      style: { back: '#5e6254', flank: '#7b7d68', belly: '#b3b295', s: [.3, .6, .9], fin: '#42453a', iris: '#b8a850' },
      extra(c, h) {
        dots(c, h, 60, 'rgba(18,20,14,0.45)', 10, 34, .05, .97, .05, .97); dots(c, h, 240, 'rgba(206,190,96,0.42)', 2, 6, .03, .99, .03, .99);
        gill(c, h, .24); c.strokeStyle = 'rgba(10,10,8,0.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(h.X(0), h.Y(-.012)); c.quadraticCurveTo(h.X(.06), h.Y(-.03), h.X(.115), h.Y(-.05)); c.stroke();
      },
    },
    parrotfish: {
      name: '파랑비늘돔', en: 'Parrotfish', L: [0.3, 0.62], wK: 28, body: .8, power: .2, stamina: .3, jump: 0, score: 18, spear: true,
      prof: [[0, .03, .035, .02], [.06, .09, .08, .045], [.2, .14, .125, .06], [.42, .15, .14, .062], [.65, .12, .11, .048], [.85, .06, .058, .026], [1, .05, .05, .016]],
      fins: [{ p: [[.2, .13], [.24, .172], [.5, .182], [.75, .15], [.8, .08], [.26, .12]], col: '#2f7fd0' }, { p: [[.58, -.11], [.62, -.152], [.76, -.12], [.8, -.07], [.62, -.09]], col: '#2f7fd0' }],
      tail: [[-.29, .05], [-.36, .09], [-.5, .14], [-.46, .06], [-.45, 0], [-.46, -.06], [-.5, -.14], [-.36, -.09], [-.29, -.05]],
      pec: { u: .27, y: -.03, sw: .7, dr: .3, vert: true, pts: [[0, .03], [.06, .05], [.12, .035], [.14, 0], [.1, -.03], [0, -.03]] },
      eye: { u: .12, y: .055, r: .017 },
      style: { back: '#1f8f96', flank: '#35b3a2', belly: '#86d6b2', s: [.3, .6, .9], fin: '#e58aa0', iris: '#f0c070' },
      extra(c, h) {
        c.strokeStyle = 'rgba(255,135,160,0.5)'; c.lineWidth = 2;
        for (let u = .2; u < .95; u += .035) { const [t, b] = h.prof(u); for (let k = 0; k < 7; k++) { c.beginPath(); c.arc(h.X(u + (k % 2) * .017), h.Y(-b + (t + b) * (k + .5) / 7), 11, -1.2, 1.2); c.stroke(); } }
        c.fillStyle = 'rgba(240,240,225,0.9)'; c.beginPath(); c.ellipse(h.X(.012), h.Y(-.004), 14, 16, 0, 0, 7); c.fill(); gill(c, h, .22, 'rgba(255,120,150,0.5)');
      },
    },
    jack: {
      name: '줄전갱이', en: 'Striped Jack', L: [0.24, 0.36], wK: 14, body: .8, power: .1, stamina: .1, jump: 0, score: 30, spear: true, school: true,
      prof: [[0, .008, .008, .006], [.07, .06, .055, .028], [.25, .11, .105, .042], [.45, .115, .11, .042], [.7, .075, .075, .028], [.9, .022, .022, .012], [1, .014, .014, .012]],
      fins: [{ p: [[.36, .1], [.4, .15], [.5, .12], [.85, .035], [.86, .02], [.4, .09]], col: '#8fa0aa' }, { p: [[.5, -.1], [.54, -.14], [.62, -.1], [.85, -.035], [.86, -.02]], col: '#c9c06a' }],
      tail: forkTail(-.3, .014, .17, -.4),
      pec: { u: .27, y: -.02, sw: .5, dr: .4, pts: [[0, .014], [.05, .02], [.09, .008], [.1, -.002], [.05, -.012], [0, -.014]] },
      eye: { u: .1, y: .02, r: .018 },
      style: { back: '#3a6686', flank: '#b8c7d2', belly: '#eff3f5', s: [.25, .45, .7], fin: '#dcc040', iris: '#e8e8d8' },
      extra(c, h) { lineAt(c, h, .1, .9, .6, 'rgba(230,200,50,0.75)', 9); gill(c, h, .21); },
    },
    shark: {
      name: '흉상어', en: 'Bull Shark', L: [2.3, 3.1], wK: 9, body: .76, power: 1, stamina: 1, jump: 0, score: 0,
      prof: [[0, .008, .012, .014], [.05, .034, .03, .042], [.14, .058, .052, .064], [.3, .076, .07, .07], [.5, .07, .07, .06], [.72, .042, .042, .034], [.9, .022, .02, .016], [1, .017, .015, .012]],
      fins: [
        { p: [[.33, .065], [.385, .2], [.41, .2], [.44, .085], [.46, .06]] }, { p: [[.73, .036], [.76, .075], [.79, .036]] },
        { p: [[.74, -.036], [.77, -.07], [.8, -.036]] }, { p: [[.6, -.05], [.64, -.095], [.67, -.045]] },
      ],
      tail: [[-.26, .016], [-.33, .07], [-.5, .23], [-.46, .11], [-.4, .03], [-.385, -.02], [-.44, -.1], [-.42, -.11], [-.33, -.05], [-.26, -.014]],
      pec: { u: .27, y: -.045, sw: .85, dr: .45, pts: [[0, .045], [.1, .05], [.2, .012], [.21, 0], [.12, -.02], [0, -.035]] },
      eye: { u: .066, y: .012, r: .0075 },
      style: { back: '#565f68', flank: '#717a82', belly: '#e8eaec', s: [.42, .52, .6], fin: '#4d555d', iris: '#20242a' },
      extra(c, h) { for (let i = 0; i < 5; i++) { const u = .2 + i * .012, [t, b] = h.prof(u); c.strokeStyle = 'rgba(15,18,22,0.55)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(h.X(u), h.Y(t * .25)); c.lineTo(h.X(u + .004), h.Y(-b * .45)); c.stroke(); } },
    },
  });
  // not made by the fish builder: things you gather by hand, shoot, or simply meet underwater (dive.js owns their models)
  Object.assign(SP, {
    octopus: { name: '문어', en: 'Common Octopus', L: [0.45, 0.9], wK: 6.5, score: 60, spear: true, hand: true },
    urchin: { name: '보라성게', en: 'Purple Sea Urchin', L: [0.14, 0.21], wK: 40, score: 200, hand: true },
    conch: { name: '거미고둥', en: 'Spider Conch', L: [0.17, 0.28], wK: 45, score: 120, hand: true },
    starfish: { name: '불가사리', en: 'Sea Star', L: [0.16, 0.27], wK: 22, score: 150, hand: true },
    treasure: { name: '해적의 보물상자', en: 'Pirate Treasure', L: [0.7, 0.7], wK: 35, score: 100, hand: true },
    turtle: { name: '푸른바다거북', en: 'Green Sea Turtle', L: [0.9, 1.35], wK: 62, score: 2, watch: true },
  });
  SP.shark.watch = true; SP.shark.score = 1;
  // the fish that only take the lure in a storm: stronger and more stubborn than anything in fair weather
  Object.assign(SP, {
    swordfish: {
      name: '황새치', en: 'Swordfish', L: [2.3, 3.6], wK: 8.5, body: .84, power: 1.15, stamina: 1.25, jump: 0.6, score: 7, rod: 'storm',
      prof: [[0, .0025, .002, .004], [.12, .004, .003, .008], [.26, .008, .007, .013], [.315, .05, .046, .032], [.4, .086, .078, .052], [.52, .082, .074, .05], [.7, .05, .048, .033], [.88, .016, .016, .014], [1, .009, .009, .016]],
      fins: [
        { p: [[.36, .08], [.375, .21], [.4, .2], [.43, .12], [.47, .085]] }, { p: [[.83, .018], [.85, .045], [.875, .018]] },
        { p: [[.62, -.05], [.645, -.12], [.67, -.085], [.71, -.04]] }, { p: [[.83, -.018], [.85, -.042], [.875, -.018]] },
      ],
      tail: [[-.335, .012], [-.4, .1], [-.5, .215], [-.47, .105], [-.415, 0], [-.47, -.105], [-.5, -.215], [-.4, -.1], [-.335, -.012]],
      pec: { u: .4, y: -.045, sw: .3, dr: .6, pts: [[0, .014], [.06, .02], [.15, .008], [.17, -.004], [.1, -.012], [0, -.012]] },
      eye: { u: .335, y: .014, r: .014 },
      style: { back: '#2b2622', flank: '#8a7f73', belly: '#d9d6d0', s: [.3, .55, .8], fin: '#231f1c', iris: '#b9c4cc' },
      extra(c, h) { lineAt(c, h, .33, .95, .56, 'rgba(20,16,12,0.3)', 2); gill(c, h, .37); },
    },
    gt: {
      name: '자이언트 트레발리', en: 'Giant Trevally', L: [0.9, 1.5], wK: 24, body: .8, power: .95, stamina: .95, jump: 0, score: 16, rod: 'storm',
      prof: [[0, .012, .014, .01], [.04, .085, .06, .03], [.12, .15, .1, .05], [.28, .175, .13, .06], [.5, .15, .125, .055], [.72, .085, .08, .035], [.9, .026, .026, .014], [1, .016, .016, .013]],
      fins: [
        { p: [[.3, .16], [.33, .215], [.38, .17], [.43, .15]] }, { p: [[.46, .145], [.5, .225], [.56, .16], [.86, .04], [.87, .02]] },
        { p: [[.52, -.12], [.56, -.2], [.62, -.13], [.86, -.04], [.87, -.02]] },
      ],
      tail: forkTail(-.3, .016, .19, -.39),
      pec: { u: .27, y: -.03, sw: .5, dr: .55, pts: [[0, .016], [.06, .024], [.14, .012], [.17, -.004], [.08, -.016], [0, -.016]] },
      eye: { u: .085, y: .05, r: .016 },
      style: { back: '#3d4a52', flank: '#aab4b8', belly: '#e9ecec', s: [.25, .5, .78], fin: '#2a3237', iris: '#d8d8cc' },
      extra(c, h) { dots(c, h, 90, 'rgba(20,26,30,0.35)', 1.5, 3, .15, .9, .45, .95); lineAt(c, h, .5, .95, .52, 'rgba(30,36,40,0.5)', 5); gill(c, h, .2); },
    },
    jewfish: {
      name: '돗돔', en: 'Striped Jewfish', L: [1.2, 1.9], wK: 26, body: .8, power: 1.05, stamina: 1.3, jump: 0, score: 12, rod: 'storm',
      prof: [[0, .018, .03, .02], [.05, .07, .07, .05], [.18, .13, .12, .08], [.38, .16, .145, .09], [.6, .145, .13, .078], [.8, .09, .082, .044], [.93, .055, .054, .026], [1, .055, .054, .02]],
      fins: [
        { p: [[.29, .14], [.33, .21], [.46, .2], [.57, .13]], spines: 9 }, { p: [[.55, .13], [.6, .21], [.72, .19], [.81, .07]] },
        { p: [[.62, -.12], [.66, -.19], [.76, -.16], [.82, -.08], [.66, -.1]] }, { p: [[.33, -.13], [.36, -.2], [.44, -.17], [.42, -.12]] },
      ],
      tail: [[-.29, .055], [-.37, .105], [-.5, .13], [-.485, 0], [-.5, -.13], [-.37, -.105], [-.29, -.055]],
      pec: fanPec, eye: { u: .1, y: .06, r: .014 },
      style: { back: '#3b3a3c', flank: '#5c5a58', belly: '#b4b0a8', s: [.3, .6, .9], fin: '#2c2b2d', iris: '#c0a868' },
      extra(c, h) { for (let k = 0; k < 5; k++) lineAt(c, h, .1, .92, .9 - k * .14, 'rgba(210,205,195,0.16)', 5); dots(c, h, 200, 'rgba(15,15,16,0.25)', 2, 6); gill(c, h, .24); },
    },
  });
  // the giants and the other things modelled here rather than downloaded: only met, never caught
  Object.assign(SP, {
    whaleShark: {
      name: '고래상어', en: 'Whale Shark', L: [9.5, 12], wK: 9.5, body: .8, pts: 1200, watch: true, wrap: true,
      prof: [[0, .004, .006, .025], [.012, .018, .022, .06], [.04, .032, .034, .076], [.12, .05, .046, .08], [.25, .066, .058, .078], [.42, .07, .062, .068], [.6, .058, .052, .05], [.78, .036, .034, .03], [.92, .02, .018, .016], [1, .014, .012, .011]],
      fins: [
        { p: [[.5, .06], [.575, .14], [.6, .135], [.63, .07], [.66, .05]] }, { p: [[.78, .034], [.81, .068], [.835, .034]] },
        { p: [[.8, -.03], [.83, -.06], [.85, -.028]] }, { p: [[.62, -.048], [.66, -.085], [.69, -.044]] },
      ],
      tail: [[-.3, .014], [-.36, .07], [-.5, .24], [-.465, .12], [-.41, .03], [-.4, -.02], [-.455, -.13], [-.43, -.135], [-.35, -.05], [-.3, -.012]],
      pec: { u: .21, y: -.03, sw: .9, dr: .35, pts: [[0, .05], [.1, .056], [.2, .02], [.215, 0], [.13, -.02], [0, -.04]] },
      eye: { u: .05, y: .004, r: .0055 },
      style: { back: '#2c3c50', flank: '#3a4f66', belly: '#e6eaec', s: [.44, .57, .66], fin: '#2a394b', iris: '#0e1216' },
      extra(c, h) {
        for (let i = 0; i < 27; i++) {      // pale bars down the back and flank …
          const u = .08 + i * .032, [t, b] = h.prof(u);
          c.strokeStyle = 'rgba(215,228,236,0.22)'; c.lineWidth = 2; c.beginPath(); c.moveTo(h.X(u), h.Y(t)); c.lineTo(h.X(u + .003), h.Y(-b + (t + b) * .44)); c.stroke();
        }
        c.fillStyle = 'rgba(236,243,247,0.88)';      // … and rows of white spots between them
        for (let i = 0; i < 46; i++) {
          const u = .02 + i * .0205, [t, b] = h.prof(u);
          for (let k = 0; k < 7; k++) { const j = Math.sin(i * 12.99 + k * 78.23) * 43758.5, n = j - Math.floor(j), r = 1.3 + n * 2.7; c.beginPath(); c.ellipse(h.X(u + (k % 2) * .01 + (n - .5) * .012), h.Y(-b + (t + b) * (.47 + k * .08 + (((n * 7) % 1) - .5) * .045)), r, r * .45, 0, 0, 7); c.fill(); }      // squat on the texture: the wrap stretches them round the girth
        }
        for (const s of [.9, .78]) lineAt(c, h, .16, .92, s, 'rgba(10,16,24,0.32)', 2.5);      // the ridges along the back
        for (let i = 0; i < 5; i++) { const u = .165 + i * .011, [t, b] = h.prof(u); c.strokeStyle = 'rgba(8,12,18,0.6)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(h.X(u), h.Y(-b + (t + b) * .7)); c.lineTo(h.X(u + .004), h.Y(-b + (t + b) * .46)); c.stroke(); }
      },
    },
    blueWhale: {
      name: '흰수염고래', en: 'Blue Whale', L: [22, 26], wK: 7.5, body: .9, pts: 2500, watch: true, wrap: true, fluke: true, swimV: true,
      prof: [[0, .003, .004, .006], [.02, .014, .02, .03], [.08, .028, .045, .052], [.2, .045, .075, .066], [.35, .058, .08, .07], [.5, .06, .07, .066], [.65, .052, .054, .052], [.8, .034, .034, .03], [.92, .017, .017, .012], [1, .01, .01, .008]],
      fins: [{ p: [[.74, .04], [.775, .062], [.79, .058], [.8, .036]] }],
      tail: [[-.4, .01], [-.43, .05], [-.475, .115], [-.5, .118], [-.492, .06], [-.47, 0], [-.492, -.06], [-.5, -.118], [-.475, -.115], [-.43, -.05], [-.4, -.01]],
      pec: { u: .27, y: -.045, sw: .95, dr: .5, pts: [[0, .022], [.05, .03], [.11, .018], [.125, .004], [.08, -.01], [0, -.02]] },
      eye: { u: .16, y: -.014, r: .0042 },
      style: { back: '#3a4e60', flank: '#4c6276', belly: '#8796a2', s: [.4, .6, .8], fin: '#33475a', iris: '#0c1014', tailCol: '#374b5d' },
      extra(c, h) {
        dots(c, h, 300, 'rgba(165,186,202,0.26)', 4, 15, .05, .98, .2, .98); dots(c, h, 120, 'rgba(20,30,42,0.2)', 5, 16, .1, .98, .3, .98);      // the mottling
        for (let k = 0; k < 11; k++) lineAt(c, h, .03, .56, .03 + k * .034, 'rgba(18,28,38,0.42)', 2.2);      // throat pleats
        lineAt(c, h, .0, .17, .46, 'rgba(8,12,18,0.55)', 3);      // the jaw line
      },
    },
    hammerhead: {
      name: '귀상어', en: 'Scalloped Hammerhead', L: [2.4, 3.1], wK: 8, body: .76, score: 1, watch: true,
      prof: [[0, .006, .008, .012], [.05, .026, .024, .03], [.14, .05, .046, .05], [.3, .066, .06, .056], [.5, .06, .058, .048], [.72, .036, .036, .028], [.9, .02, .018, .014], [1, .015, .013, .011]],
      fins: [
        { p: [[.3, .058], [.35, .215], [.375, .21], [.4, .08], [.42, .056]] }, { p: [[.73, .032], [.755, .06], [.785, .032]] },
        { p: [[.74, -.032], [.77, -.07], [.8, -.032]] }, { p: [[.58, -.046], [.62, -.085], [.65, -.04]] },
      ],
      tail: [[-.26, .014], [-.33, .07], [-.5, .25], [-.47, .12], [-.4, .03], [-.385, -.02], [-.44, -.09], [-.42, -.1], [-.33, -.045], [-.26, -.012]],
      pec: { u: .25, y: -.04, sw: .85, dr: .45, pts: [[0, .04], [.09, .045], [.17, .012], [.18, 0], [.1, -.018], [0, -.03]] },
      eye: { u: .036, y: 0, r: .0085, z: .128 }, hammer: { x: .472, len: .045, thick: .0115, span: .132 },
      style: { back: '#6b6a5b', flank: '#86806d', belly: '#eceae4', s: [.4, .52, .62], fin: '#5b594d', iris: '#16171b' },
      extra(c, h) { for (let i = 0; i < 5; i++) { const u = .19 + i * .012, [t, b] = h.prof(u); c.strokeStyle = 'rgba(15,16,18,0.55)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(h.X(u), h.Y(t * .2)); c.lineTo(h.X(u + .004), h.Y(-b * .45)); c.stroke(); } },
    },
    manta: { name: '만타가오리', en: 'Reef Manta Ray', L: [1.5, 2.1], wK: 95, pts: 600, watch: true, wing: true, real: 'rig_manta' },      // L = disc length; the wings span 2.2 L (tools/blender/manta.py)
  });
  // real models (assets/fab.js, assets/life.js), already in fish space. `real` names the packed model; species without a
  // `prof` exist only when their pack is loaded (Fish.has). pts: flat score for a sighting. swimV: tail beats up and down.
  SP.tuna.real = 'fab_tuna'; SP.shark.real = 'fab_shark';
  Object.assign(SP, {
    greatWhite: { name: '백상아리', en: 'Great White Shark', L: [3.9, 4.7], wK: 10, score: 1, watch: true, real: 'fab_greatwhite' },
    pyjama: { name: '파자마상어', en: 'Pyjama Shark', L: [0.75, 1.0], wK: 7, pts: 180, watch: true, real: 'fab_pyjama' },
    orca: { name: '범고래', en: 'Orca', L: [4.2, 7.2], wK: 13, pts: 800, watch: true, real: 'fab_orca', swimV: true },
    spermWhale: { name: '향유고래', en: 'Sperm Whale', L: [13, 15], wK: 9, pts: 1500, watch: true, real: 'fab_spermwhale', swimV: true },
    mullet: { name: '숭어', en: 'Grey Mullet', L: [0.3, 0.48], wK: 12, score: 26, spear: true, school: true, real: 'fab_mullet' },
    humpback: { name: '혹등고래', en: 'Humpback Whale', L: [12, 14], wK: 12, pts: 2000, watch: true, real: 'fab_humpback', swimV: true },
    seadragon: { name: '나뭇잎해룡', en: 'Weedy Seadragon', L: [0.3, 0.45], wK: 2.5, pts: 350, watch: true, real: 'fab_seadragon' },
    crab: { name: '청게', en: 'Blue Crab', L: [0.22, 0.34], wK: 14, score: 260, hand: true },      // L = leg span
    nudibranch: { name: '갯민숭달팽이', en: 'Nudibranch', L: [0.07, 0.11], wK: 30, pts: 150, watch: true },
  });
  // not animals, but they go in the field guide once seen (events.js shows them; `model` builds the portrait)
  Object.assign(SP, {
    ghostShip: { name: '유령선', en: 'Ghost Ship', L: [54, 54], wK: 0, pts: 1500, watch: true, model: () => DB.Events.portrait('ghost') },
    serpent: { name: '바다뱀', en: 'Sea Serpent', L: [45, 45], wK: 0, pts: 2000, watch: true, model: () => DB.Events.portrait('serpent') },
    kraken: { name: '크라켄', en: 'Kraken', L: [30, 30], wK: 0, pts: 1000, watch: true, model: () => DB.Events.portrait('kraken') },
  });
  for (const k in SP) SP[k].key = k;
  for (const k in SP) for (const f of SP[k].fins || []) if (f.p[f.p.length - 1][0] < f.p[f.p.length - 2][0] - 0.05) f.p.pop();      // outlines run from the front of the base to its rear; no need to come back

  function profAt(sp, u) {
    const p = sp.prof; let i = 0;
    while (i < p.length - 2 && u > p[i + 1][0]) i++;
    const a = p[Math.max(i - 1, 0)], b = p[i], c = p[i + 1], d = p[Math.min(i + 2, p.length - 1)];
    const t = M.sat((u - b[0]) / (c[0] - b[0])), t2 = t * t, t3 = t2 * t, out = [0, 0, 0];
    for (let k = 1; k <= 3; k++) {
      const m1 = ((c[k] - a[k]) / (c[0] - a[0] || 1)) * (c[0] - b[0]), m2 = ((d[k] - b[k]) / (d[0] - b[0] || 1)) * (c[0] - b[0]);
      out[k - 1] = Math.max((2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m2, 0.0015);
    }
    return out;
  }

  function projUV(g) {
    const p = g.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = 0.5 - p.getX(i); uv[i * 2 + 1] = (p.getY(i) + 0.25) / 0.5; }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
  }
  function constUV(g, u, v, dv = 0) {      // swatch mapping (eye uses its own v as a gradient)
    const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, u, v - a.getY(i) * dv); return g;
  }

  // ---- body details shared by the mesh, the skin and its relief
  const gillAt = (sp) => sp.pec.u - 0.035;
  const mouthOf = (sp) => { if (sp.mouth) return sp.mouth; if (sp.wrap || sp.hammer || sp === SP.shark || sp.prof[1][1] < 0.02) return null; const [t, b] = sp.prof[0].slice(1); return { len: Math.min(sp.eye.u * 0.85, 0.095), y: (t - b) * 0.5 - 0.002, drop: 0.016 }; };
  // smooth outline of a fin from its corner points (first = front of the base, last = rear of the base); spines: the edge dips between them
  function finEdge(pts, n, spines) {
    const P = (i) => pts[M.clamp(i, 0, pts.length - 1)], out = [], K = pts.length - 1, b0 = pts[0], b1 = pts[K];
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * K, k = Math.min(Math.floor(f), K - 1), t = f - k, q = [0, 1].map((c) => { const p0 = P(k - 1)[c], p1 = P(k)[c], p2 = P(k + 1)[c], p3 = P(k + 2)[c], m1 = (p2 - p0) * 0.3, m2 = (p3 - p1) * 0.3; return (2 * t * t * t - 3 * t * t + 1) * p1 + (t * t * t - 2 * t * t + t) * m1 + (3 * t * t - 2 * t * t * t) * p2 + (t * t * t - t * t) * m2; });
      if (spines) { const e = i / n, d = 0.13 * Math.pow(Math.abs(Math.sin(Math.PI * spines * e)), 0.7), bx = b0[0] + (b1[0] - b0[0]) * e, by = b0[1] + (b1[1] - b0[1]) * e; q[0] += (bx - q[0]) * d; q[1] += (by - q[1]) * d; }
      out.push(q);
    }
    return out;
  }
  // a fin with a thick root and a thin edge: two sheets over the outline. at(x, y, z) puts a fin-plane point into the body's space
  // move(x, y, r): how far a point swings when the fin beats (r: 0 at the root, 1 at the edge)
  function finGeo(edge, thick, at, uvAt, R = 3, move = null) {
    const n = edge.length, b0 = edge[0], b1 = edge[n - 1], pos = [], uv = [], idx = [], mv = [];
    for (const sd of [1, -1]) for (let i = 0; i < n; i++) for (let j = 0; j <= R; j++) {
      const e = i / (n - 1), r = j / R, bx = b0[0] + (b1[0] - b0[0]) * e, by = b0[1] + (b1[1] - b0[1]) * e, x = bx + (edge[i][0] - bx) * r, y = by + (edge[i][1] - by) * r;
      const p = at(x, y, sd * thick * Math.pow(1 - r, 0.7) * Math.pow(Math.sin(Math.PI * M.clamp(e, 0.02, 0.98)), 0.4)); pos.push(p[0], p[1], p[2]); const w = uvAt(x, y); uv.push(w[0], w[1]); if (move) mv.push(...move(x, y, r));
    }
    for (let k = 0; k < 2; k++) for (let i = 0; i < n - 1; i++) for (let j = 0; j < R; j++) { const a = (k * n + i) * (R + 1) + j, c = a + R + 1; if (k) idx.push(a, a + 1, c, c, a + 1, c + 1); else idx.push(a, c, a + 1, c, c + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); if (move) g.setAttribute('aFin', new T.Float32BufferAttribute(mv, 3)); return g;
  }
  const PEC = { x: 18, y: 2, w: 124, h: 60 };      // where the paired fins are painted on the skin (px)
  const pecBox = (pc) => { const X = pc.pts.map((p) => p[0]), Y = pc.pts.map((p) => p[1]); return { x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) }; };
  const paired = (f) => f.p.every(([u, y]) => u < 0.5 && y < 0);      // belly fins come in twos

  function buildGeo(sp, lod) {
    const N = lod ? 12 : 52, Mr = lod ? 8 : 24, parts = [], warp = lod ? 1.08 : 1.45, ug = gillAt(sp), mo = lod ? null : mouthOf(sp), sm = M.smooth;
    // body: gill covers stand out over the shoulder, the eyes sit in shallow sockets, the lips part
    const pos = new Float32Array((N * Mr + 2) * 3), jaw = new Float32Array((N * Mr + 2) * 3), idx = [], H = Mr / 2;
    const slit = (u) => mo.y - mo.drop * Math.min(u / mo.len, 1), GAPE = 0.42;      // height of the mouth line; how far (rad) the jaw drops when wide open
    const hinge = mo && [0.5 - mo.len * 1.04 * sp.body, slit(mo.len)], drop = (x, y, a) => { const dx = Math.max(x - hinge[0], 0), dy = y - hinge[1], c = Math.cos(a), s = Math.sin(a); return [dx * c + dy * s - dx, -dx * s + dy * c - dy]; };
    for (let i = 0; i < N; i++) {
      const u = Math.pow(i / (N - 1), warp), [t, b, w] = profAt(sp, u), x = 0.5 - u * sp.body;
      for (let j = 0; j < Mr; j++) {
        const o = (i * Mr + j) * 3; let a = (j / Mr) * Math.PI * 2, k = 1;
        const split = mo ? 1 - sm(mo.len, mo.len * 1.7, u) : 0, below = j > H;      // rings at the mouth are cut in two along its line: upper lip on columns 0 and H, lower lip just under them
        if (split && below) a = M.lerp(a, Math.PI + ((j - H - 1) / (H - 2)) * Math.PI, split);
        const s = Math.sin(a), c = Math.cos(a); let y = (s >= 0 ? t : b) * s;
        if (split) { const l = slit(u), e = 0.0007; y = M.lerp(y, below ? l - e - (b + l) * Math.max(-s, 0) : l + e + (t - l) * Math.max(s, 0), split); }
        if (!lod && !sp.wrap) {
          k += 0.055 * sm(ug * 0.45, ug * 0.9, u) * (1 - sm(ug + 0.002, ug + 0.02, u)) * Math.pow(Math.abs(c), 0.5) * sm(-0.98, -0.5, s) * (1 - sm(0.55, 0.9, s));
          if (!sp.eye.z) { const d = Math.hypot((u - sp.eye.u) * sp.body, y - sp.eye.y) / (sp.eye.r * 1.9); k -= 0.07 * Math.exp(-d * d) * Math.abs(c); }
          if (mo && u < mo.len) { const d = (y - (mo.y - mo.drop * (u / mo.len))) / 0.0055; k -= 0.22 * Math.exp(-d * d) * (1 - u / mo.len) * Math.abs(c); }
        }
        pos[o] = x; pos[o + 1] = y; pos[o + 2] = k * w * Math.sign(c) * Math.pow(Math.abs(c), 0.85);
        if (mo) {
          const wt = 1 - sm(mo.len * 1.0, mo.len * 1.9, u), d = drop(x, y, below ? GAPE : -GAPE * 0.22); jaw[o] = d[0] * wt; jaw[o + 1] = d[1] * wt;
          jaw[o + 2] = Math.sign(c) * 0.10 * w * sm(ug * 0.6, ug * 0.95, u) * (1 - sm(ug + 0.002, ug + 0.02, u)) * Math.pow(Math.abs(c), 0.6);      // the gill covers lift with the breath
        }
      }
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < Mr; j++) { const j2 = (j + 1) % Mr, a = i * Mr + j, b = i * Mr + j2, c = a + Mr, d = b + Mr; idx.push(a, b, c, b, d, c); }
    {      // close the snout: one tip for the upper lip, one for the lower
      const [t, b] = profAt(sp, 0), l = mo ? slit(0) : 0, up = N * Mr, dn = up + 1;
      for (const [v, y, a] of [[up, l + 0.0007 + t * 0.35, -GAPE * 0.22], [dn, l - 0.0007 - b * 0.35, GAPE]]) { const x = 0.5 + Math.min(t, 0.02) * 0.45; pos.set([x, y, 0], v * 3); if (mo) { const d = drop(x, y, a); jaw.set([d[0], d[1], 0], v * 3); } }
      for (let j = 0; j < H; j++) idx.push(up, j + 1, j); for (let j = H + 1; j < Mr - 1; j++) idx.push(dn, j + 1, j);
      if (!mo) idx.push(up, dn, H, dn, H + 1, H, up, 0, dn, dn, 0, Mr - 1);
    }
    for (let j = 1; j < Mr - 1; j++) idx.push((N - 1) * Mr, (N - 1) * Mr + j, (N - 1) * Mr + j + 1);
    const body = new T.BufferGeometry();
    body.setAttribute('position', new T.BufferAttribute(pos, 3)); body.setIndex(idx); body.computeVertexNormals(); if (mo) body.setAttribute('aJaw', new T.BufferAttribute(jaw, 3));
    if (sp.wrap) {      // wide, flat bodies: v runs round the girth (belly → flank → back) rather than with height, so the pattern is not smeared across the back
      const uv = new Float32Array((N * Mr + 2) * 2); for (const v of [N * Mr, N * Mr + 1]) uv.set([0, (pos[v * 3 + 1] + 0.25) / 0.5], v * 2);
      for (let i = 0; i < N; i++) {
        const [t, b] = profAt(sp, Math.pow(i / (N - 1), warp));
        for (let j = 0; j < Mr; j++) { const s = 0.5 + Math.asin(Math.sin((j / Mr) * Math.PI * 2)) / Math.PI, o = (i * Mr + j) * 2; uv[o] = 0.5 - pos[(i * Mr + j) * 3]; uv[o + 1] = (-b + (t + b) * s + 0.25) / 0.5; }
      }
      body.setAttribute('uv', new T.BufferAttribute(uv, 2)); parts.push(body);
    } else parts.push(projUV(body));
    if (sp.hammer) { const hm = sp.hammer, g = new T.SphereGeometry(1, 14, 8); g.scale(hm.len, hm.thick, hm.span); g.translate(hm.x, 0, 0); parts.push(projUV(g)); }
    // median fins + tail (a whale's flukes are laid over into XZ after they have taken their paint coordinates)
    const side = (x, y) => [0.5 - x, (y + 0.25) / 0.5];
    if (lod) {
      const flat = (pts) => projUV(new T.ShapeGeometry(new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1])))));
      for (const f of sp.fins) parts.push(flat(f.p.map(([u, y]) => [0.5 - u * sp.body, y])));
      const tail = flat(sp.tail); if (sp.fluke) tail.rotateX(-Math.PI / 2); parts.push(tail);
    } else {
      for (const f of sp.fins) {
        const long = Math.hypot(f.p[0][0] - f.p[f.p.length - 1][0], 0) > 0.2, e = finEdge(f.p, f.spines ? f.spines * 4 : long ? 28 : 16, f.spines).map(([u, y]) => [0.5 - u * sp.body, y]);
        if (paired(f)) { const w = profAt(sp, f.p[0][0])[2] * 0.42, y0 = f.p[0][1]; for (const sd of [1, -1]) parts.push(finGeo(e, 0.003, (x, y, z) => [x, y0 + (y - y0) * 0.92, sd * (w + (y0 - y) * 0.42) + z], (x, y) => side(x, Math.min(y, -profAt(sp, (0.5 - x) / sp.body)[1] * 1.03 - 0.006)), 3, (x, y, r) => [0, 0, sd * 0.016 * r * r])); }      // painted clear of the pale belly
        else parts.push(finGeo(e, sp.wrap ? 0.011 : 0.0045, (x, y, z) => [x, y, z], side, 3, (x, y, r) => [0, 0, (sp.wrap ? 0.002 : 0.009) * r * r]));
      }
      const tail = finGeo(finEdge(sp.tail, 40), Math.max(sp.prof[sp.prof.length - 1][3] * (sp.wrap ? 1.25 : 0.8), 0.004), (x, y, z) => [x, y, z], side, 5); if (sp.fluke) tail.rotateX(-Math.PI / 2); parts.push(tail);
    }
    // pectoral fins, a little cupped
    const pc = sp.pec, [, , pw] = profAt(sp, pc.u), bx = pecBox(pc);
    for (const sd of [1, -1]) {
      const O = new T.Vector3(0.5 - pc.u * sp.body, pc.y, pw * 0.92 * sd);
      const sAx = new T.Vector3(-Math.cos(pc.sw) * Math.cos(pc.dr), -Math.sin(pc.dr), Math.sin(pc.sw) * Math.cos(pc.dr) * sd).normalize();
      const ref = pc.vert ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0);
      const tAx = ref.clone().addScaledVector(sAx, -ref.dot(sAx)).normalize(), nAx = new T.Vector3().crossVectors(sAx, tAx).multiplyScalar(sd), q = new T.Vector3();
      parts.push(finGeo(lod ? pc.pts : finEdge(pc.pts, 18), lod ? 0.001 : sp.wrap ? 0.010 : 0.004, (x, y, z) => { q.copy(O).addScaledVector(sAx, x).addScaledVector(tAx, y).addScaledVector(nAx, z - x * x * 0.5 / Math.max(bx.x1, 0.08) * 0.5); return [q.x, q.y, q.z]; },
        (x, y) => [(PEC.x + ((x - bx.x0) / (bx.x1 - bx.x0)) * PEC.w) / TW, 1 - (PEC.y + (1 - (y - bx.y0) / (bx.y1 - bx.y0)) * PEC.h) / TH], lod ? 1 : 3,
        lod || sp.wrap || sp.hammer || sp === SP.shark ? null : (x) => { const k = Math.pow(M.sat(x / bx.x1), 1.4) * bx.x1 * 0.42; return [nAx.x * k, nAx.y * k, nAx.z * k]; }));
    }
    // eyes: a ball in a lidded rim
    if (!lod) {
      const e = sp.eye, [et, , ew] = profAt(sp, e.u);
      for (const sd of [1, -1]) {
        const z = (e.z || ew * Math.sqrt(Math.max(1 - Math.pow(e.y / et, 2), 0.1))) * sd, x = 0.5 - e.u * sp.body;
        parts.push(constUV(G.xf(G.sph(e.r, 16, 10), [x, e.y, z - e.r * 0.5 * sd], [sd * Math.PI / 2, 0, 0]), 6 / TW, 1 - 62 / TH, -60 / TH));
        parts.push(constUV(G.xf(G.sph(e.r * 0.17, 8, 6), [x + e.r * 0.34, e.y + e.r * 0.42, z + e.r * 0.30 * sd]), 6 / TW, 1 - 69 / TH));      // the glint that makes an eye look wet
        if (!e.z) parts.push(constUV(G.xf(G.torus(e.r * 0.9, e.r * 0.15, 6, 20), [x, e.y, z - e.r * 0.02 * sd], [0, sd * (e.u < 0.2 ? 0.32 : 0.1), 0]), 6 / TW, 1 - 58 / TH));
      }
    }
    const geo = G.merge(parts), n = geo.attributes.normal;
    for (let i = 0; i < n.count; i++) if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.01)) n.setXYZ(i, 0, 0, 1);      // points where a fin runs out have no direction of their own, and a normal of zero turns into a black screen
    geo.computeBoundingSphere(); geo.boundingSphere.radius *= 1.25;
    return geo;
  }

  // the skin and its relief are drawn side by side on two canvases: colour, and height in grey (scales, fin rays, gill cover, mouth, lateral line)
  let scaleTile = null;
  function scales() {      // overlapping scales, two rows to the tile: [height, shade]
    if (scaleTile) return scaleTile;
    const S = 32, mk = (f) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S); for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) { let best = 0; for (const [cx, cy] of [[0, 0], [0, S], [S, 0], [S, S], [S / 2, S / 2], [-S / 2, S / 2], [S * 1.5, S / 2]]) { const d = Math.hypot((j - cx - 6) / (S * 0.56), (i - cy) / (S * 0.5)); if (d < 1) best = Math.max(best, 1 - (cx - j + S * 1.2) / (S * 2.6) * 0.7 - d ** 6 * 0.5); } im.data.set(f(best), (i * S + j) * 4); } x.putImageData(im, 0, 0); return c; };
    return (scaleTile = [mk((v) => [v * 255, v * 255, v * 255, 255]), mk((v) => (v < 0.45 ? [0, 0, 0, 90] : [255, 255, 255, (v - 0.45) * 90]))]);
  }
  function paint(sp) {
    const hc = document.createElement('canvas'); hc.width = TW; hc.height = TH; const g2 = hc.getContext('2d', { willReadFrequently: true });
    g2.fillStyle = '#808080'; g2.fillRect(0, 0, TW, TH);
    const tex = DB.canvasTex(TW, TH, (c, W, H) => {
      const st = sp.style, X = (u) => u * sp.body * W, XM = (x) => (0.5 - x) * W, Y = (y) => (0.5 - 2 * y) * H;
      const h = { X, XM, Y, W, H, r: M.rng(sp.key.length * 131 + sp.key.charCodeAt(0)), prof: (u) => profAt(sp, M.sat(u)) };
      c.fillStyle = st.fin; c.fillRect(0, 0, W, H);
      // a fin: colour deepening to the edge, with its rays (which stand out in the relief)
      const fin = (pts, conv, col, spines) => {
        const e = finEdge(pts, spines ? spines * 4 : 36, spines).map(conv), n = e.length - 1, a = e[0], b = e[n], bx = (a[0] + b[0]) / 2, by = (a[1] + b[1]) / 2;
        for (const x of [c, g2]) { x.save(); x.beginPath(); e.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); }
        let far = 0; for (const q of e) far = Math.max(far, Math.hypot(q[0] - bx, q[1] - by));
        const gr = c.createRadialGradient(bx, by, far * 0.1, bx, by, far); gr.addColorStop(0, 'rgba(255,255,255,0.05)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.20)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.05)'); gr.addColorStop(1, 'rgba(0,0,0,0.42)');
        c.fillStyle = col; c.fill(); c.fillStyle = gr; c.fill(); c.lineWidth = 6; c.strokeStyle = col; c.stroke(); c.clip(); g2.clip();
        const rays = spines || Math.round(M.clamp(far / 7, 10, 34));
        for (let k = 1; k < rays * (spines ? 1 : 2); k++) {
          const f = k / (rays * (spines ? 1 : 2)), q = e[Math.round(f * n)], r0 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], main = spines || k % 2 === 0;
          c.strokeStyle = main ? 'rgba(0,0,0,0.44)' : 'rgba(255,255,255,0.20)'; c.lineWidth = main ? 1.6 : 1.2; c.beginPath(); c.moveTo(r0[0], r0[1]); c.lineTo(q[0], q[1]); c.stroke();
          g2.strokeStyle = main ? '#dcdcdc' : '#a8a8a8'; g2.lineWidth = spines ? 4 : main ? 2.6 : 1.4; g2.beginPath(); g2.moveTo(r0[0], r0[1]); g2.lineTo(q[0], q[1]); g2.stroke();
        }
        c.restore(); g2.restore();
      };
      for (const f of sp.fins) {
        fin(f.p, (p) => [X(p[0]), Y(p[1])], f.col || st.fin, f.spines);
        if (f.spots) { c.fillStyle = 'rgba(6,10,30,0.7)'; for (let i = 0; i < 60; i++) { c.beginPath(); c.arc(X(.3 + h.r() * .4), Y(.07 + h.r() * .14), 3 + h.r() * 3, 0, 7); c.fill(); } }
      }
      fin(sp.tail, (p) => [XM(p[0]), Y(p[1])], st.tailCol || st.fin);
      // body: counter-shaded strips in normalised body height
      const shape = new Path2D(); for (let i = 0; i <= 60; i++) shape.lineTo(X(i / 60), Y(h.prof(i / 60)[0]) - 2); for (let i = 60; i >= 0; i--) shape.lineTo(X(i / 60), Y(-h.prof(i / 60)[1]) + 2); shape.closePath();
      for (let px = 0; px < Math.ceil(X(1)) + 2; px++) {
        const [t, b] = h.prof(px / (W * sp.body)), y0 = Y(t), y1 = Y(-b), g = c.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, st.back); g.addColorStop(st.s[0], st.back); g.addColorStop(st.s[1], st.flank); g.addColorStop(st.s[2], st.belly); g.addColorStop(1, st.belly);
        c.fillStyle = g; c.fillRect(px, y0 - 3, 1, y1 - y0 + 6);
      }
      g2.fillStyle = '#909090'; g2.fill(shape);
      const ug = gillAt(sp), smooth_ = sp.wrap || sp.hammer || sp === SP.shark, size = sp.scale || (smooth_ ? 0 : 0.5);
      if (size) for (const [x, tile, al] of [[g2, 0, 0.85], [c, 1, 0.85]]) {      // scales behind the gill cover, fading out on the cheek
        const pt = x.createPattern(scales()[tile], 'repeat'); pt.setTransform(new DOMMatrix().scale(size, size)); x.save(); x.clip(shape); x.fillStyle = pt; x.globalAlpha = al; x.fillRect(X(ug + 0.012), 0, W, H); x.globalAlpha = al * 0.35; x.fillRect(X(ug * 0.55), 0, X(ug * 0.45 + 0.012), H); x.restore();
      }
      for (let i = 0; i < 1600; i++) {      // speckle
        const u = h.r(), [t, b] = h.prof(u); c.fillStyle = h.r() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
        c.fillRect(X(u), Y(-b + (t + b) * h.r()), 2 + h.r() * 3, 1.5);
      }
      if (sp.extra) sp.extra(c, h);
      if (!smooth_) {
        // gill cover: a raised plate with a shadow behind its edge, a second line on the cheek
        const edge = (x, u, bend) => { const [t, b] = h.prof(u); x.beginPath(); x.moveTo(X(u - 0.02), Y(t * 0.62)); x.quadraticCurveTo(X(u + bend), Y((t - b) * 0.2), X(u - 0.03), Y(-b * 0.86)); };
        g2.save(); g2.clip(shape); g2.filter = 'blur(2px)'; g2.lineWidth = 7; g2.strokeStyle = '#d8d8d8'; edge(g2, ug - 0.006, 0.03); g2.stroke(); g2.strokeStyle = '#202020'; g2.lineWidth = 5; edge(g2, ug + 0.005, 0.034); g2.stroke(); g2.strokeStyle = '#5c5c5c'; g2.lineWidth = 3; edge(g2, ug * 0.74, 0.02); g2.stroke(); g2.restore();
        c.save(); c.clip(shape); c.strokeStyle = 'rgba(0,0,0,0.30)'; c.lineWidth = 5; edge(c, ug + 0.006, 0.034); c.stroke(); c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = 3; edge(c, ug * 0.74, 0.02); c.stroke(); c.restore();
        lineAt(g2, h, ug + 0.02, 0.97, 0.6, '#5a5a5a', 2.5); lineAt(c, h, ug + 0.02, 0.97, 0.6, 'rgba(0,0,0,0.16)', 2);
      }
      if (!smooth_) {      // the head has no scales: skin mottled in soft patches, a pale cheek, a rim of light on the gill cover
        c.save(); c.clip(shape); for (let i = 0; i < 130; i++) { const u = h.r() * ug, [t, b] = h.prof(u), y = -b + (t + b) * h.r(), r = 3 + h.r() * 10; const gr = c.createRadialGradient(X(u), Y(y), 0, X(u), Y(y), r), v = h.r() < 0.5 ? '255,250,235' : '10,8,6'; gr.addColorStop(0, `rgba(${v},0.13)`); gr.addColorStop(1, `rgba(${v},0)`); c.fillStyle = gr; c.fillRect(X(u) - r, Y(y) - r, r * 2, r * 2); }
        c.strokeStyle = 'rgba(255,250,235,0.28)'; c.lineWidth = 4; { const [t, b] = h.prof(ug - 0.006); c.beginPath(); c.moveTo(X(ug - 0.028), Y(t * 0.6)); c.quadraticCurveTo(X(ug + 0.024), Y((t - b) * 0.2), X(ug - 0.038), Y(-b * 0.84)); c.stroke(); } c.restore();
      }
      const mo = mouthOf(sp);
      if (mo && !smooth_) for (const [d, col, lw] of [[-7, 'rgba(255,240,225,0.26)', 7], [8, 'rgba(255,240,225,0.34)', 8], [15, 'rgba(0,0,0,0.20)', 4]]) { c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(X(0), Y(mo.y) + d); c.quadraticCurveTo(X(mo.len * 0.6), Y(mo.y - mo.drop * 0.35) + d, X(mo.len * 0.97), Y(mo.y - mo.drop) + d * 0.5); c.stroke(); }      // lips
      if (mo) for (const [x, col, lw] of [[g2, '#303030', 7], [c, 'rgba(18,8,8,0.92)', 4.5]]) { x.strokeStyle = col; x.lineWidth = lw; x.lineCap = 'round'; x.beginPath(); x.moveTo(X(0), Y(mo.y)); x.quadraticCurveTo(X(mo.len * 0.6), Y(mo.y - mo.drop * 0.35), X(mo.len), Y(mo.y - mo.drop)); x.stroke(); }
      if (!sp.eye.z && !smooth_) { const ex = X(sp.eye.u), ey = Y(sp.eye.y), R = sp.eye.r * W; const g = c.createRadialGradient(ex, ey, R * 0.8, ex, ey, R * 1.7); g.addColorStop(0, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(ex, ey, R * 1.7, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,0.6)'; { const nx = X(Math.max((sp.eye.u - sp.eye.r) * 0.62, 0.012)), ny = Y(sp.eye.y * 0.85); c.save(); c.translate(nx, ny); c.rotate(-0.5); c.beginPath(); c.ellipse(0, 0, 4.2, 1.9, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,0.22)'; c.beginPath(); c.ellipse(0.5, -3, 4.6, 1.2, 0, 0, 7); c.fill(); c.restore(); } }
      // swatches (top-left corner is never covered by a body): eye gradient strip + the paired fins
      const eg = c.createLinearGradient(0, 2, 0, 62);
      eg.addColorStop(0, '#020203'); eg.addColorStop(0.155, '#050506'); eg.addColorStop(0.17, '#f4ecd0'); eg.addColorStop(0.195, st.iris); eg.addColorStop(0.27, st.iris); eg.addColorStop(0.315, '#1a1612'); eg.addColorStop(0.36, '#1a1612'); eg.addColorStop(0.42, st.back); eg.addColorStop(1, st.back);      // from the middle of the pupil outward
      c.fillStyle = eg; c.fillRect(0, 0, 14, 64); c.fillStyle = '#ffffff'; c.fillRect(0, 64, 14, 10); g2.fillStyle = '#808080'; g2.fillRect(0, 0, 14 + PEC.w + 14, 66);
      const pb = pecBox(sp.pec), pcol = sp.pecCol || st.fin; c.fillStyle = pcol; c.fillRect(14, 0, PEC.w + 12, 66);
      fin(sp.pec.pts, (p) => [PEC.x + ((p[0] - pb.x0) / (pb.x1 - pb.x0)) * PEC.w, PEC.y + (1 - (p[1] - pb.y0) / (pb.y1 - pb.y0)) * PEC.h], pcol);
    }, { repeat: false, aniso: 8 });
    // height → normal map
    const src = g2.getImageData(0, 0, TW, TH).data, nm = g2.createImageData(TW, TH), d = nm.data, at = (x, y) => src[(Math.min(Math.max(y, 0), TH - 1) * TW + Math.min(Math.max(x, 0), TW - 1)) * 4];
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) / 72, dy = (at(x, y + 1) - at(x, y - 1)) / 72, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = (y * TW + x) * 4; d[o] = 127.5 - dx * l * 127.5; d[o + 1] = 127.5 + dy * l * 127.5; d[o + 2] = 127.5 + l * 127.5; d[o + 3] = 255; }
    g2.putImageData(nm, 0, 0); const nor = new T.CanvasTexture(hc); nor.anisotropy = 4;
    return { tex, nor };
  }

  // vertex deformation shared by every fish material (uSwim: phase, amplitude, bend, how far the mouth is held open)
  const SWIM = /* glsl */ `
uniform vec4 uSwim; attribute vec3 aJaw, aFin;
// mouth and gill covers open with each breath (uSwim.w opens them further), paired fins scull, the others ripple; models without these attributes stay as they are
vec3 fishMove(vec3 p, float ph){ return p + aJaw * clamp(0.11 + 0.10 * sin(ph * 0.6) + uSwim.w, 0.0, 1.1) + aFin * (sin(ph * 0.85 + p.x * 15.0) + 0.25); }
float swimOff(float x, float ph){ float t = clamp(0.5 - x, 0.0, 1.0); return sin(ph - t * 6.0) * uSwim.y * (0.012 + 0.11 * t * t) + uSwim.z * t * t * 0.3; }
float swimSlope(float x, float ph){ return (swimOff(x + 0.01, ph) - swimOff(x - 0.01, ph)) * 50.0; }
`;

  const cache = {};
  const Fish = (DB.Fish = {
    SWIM, profAt, build: buildGeo,
    // can this species be built? (procedural ones always; the others need their pack)
    has(key) { const sp = SP[key]; return !!sp && (!!sp.prof || (!!sp.real && DB.Assets.has(sp.real))); },
    // { geo, tex, nor, col }. tex is null and col true for models that carry vertex colours instead of a texture
    get(key, lod = false) {
      const id = key + (lod ? '_lod' : '');
      const real = SP[key].real, A = DB.Assets;
      if (!cache[id] && real && A.has(real)) {     // scanned/modelled asset from Fab, already in fish space (+x snout, length 1)
        const part = A.parts(real)[0], m = A.maps(real, part.mat); let geo = A.geo(real, 0).clone();
        if (real === 'fab_shark') {      // packed lying on its side, with the eyes as a part of their own: set it upright and give the eyes back (black, with a glint)
          const uv = geo.attributes.uv, n = geo.attributes.normal, at = (z) => { let b = 0; for (let i = 0; i < n.count; i++) if (n.getZ(i) * z > n.getZ(b) * z) b = i; return [uv.getX(b), uv.getY(b)]; }, one = (g, [u, v]) => { const a = new Float32Array(g.attributes.position.count * 2); for (let i = 0; i < a.length; i += 2) { a[i] = u; a[i + 1] = v; } g.setAttribute('uv', new T.BufferAttribute(a, 2)); return g; };
          const eyes = one(A.geo(real, 1).clone(), at(1)), pale = at(-1); eyes.computeBoundingBox(); const b = eyes.boundingBox;
          geo = G.merge([geo, eyes, ...[1, -1].map((s) => one(new T.SphereGeometry(0.0016, 6, 4).translate(b.max.x - 0.003, s > 0 ? b.max.y - 0.0004 : b.min.y + 0.0004, b.max.z - 0.004), pale))]); geo.rotateX(-Math.PI / 2);
        }
        geo.computeBoundingSphere(); geo.boundingSphere.radius *= 1.25;
        cache[id] = { geo, tex: m.map, nor: m.normalMap, col: !!part.col };
      }
      if (!cache[id]) { const other = cache[lod ? key : key + '_lod'], skin = other || paint(SP[key]); cache[id] = { geo: buildGeo(SP[key], lod), tex: skin.tex, nor: skin.nor, up: 1 }; }
      return cache[id];
    },
    // random individual of a species (size skewed toward the small end)
    roll(key, rnd = Math.random, bias = 1.8) {
      const sp = SP[key], L = sp.L[0] + (sp.L[1] - sp.L[0]) * Math.pow(rnd(), bias);
      return { key, sp, L, kg: sp.wK * L * L * L };
    },
    // PBR material for fish seen from the boat. Submerged fragments write alpha < 1 so the ocean surface blends over them.
    surfaceMaterial(key) {
      const { tex, col, nor, up } = this.get(key), ax = SP[key].swimV ? 'y' : 'z';      // whales and dolphins beat the tail up and down
      const m = new T.MeshPhysicalMaterial({ map: tex, normalMap: nor || null, normalScale: new T.Vector2(0.8, up ? 0.8 : -0.8), vertexColors: !!col, roughness: 0.3, metalness: tex ? 0.28 : 0.05, clearcoat: 1, clearcoatRoughness: 0.12, side: T.DoubleSide });
      const u = (m.userData.u = { uSwim: { value: new T.Vector4(0, 1, 0, 0) }, uWaterY: { value: 0 }, uSeaCol: { value: DB.Env.seaColor } });
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.vertexShader = SWIM + 'varying float vWorldY;\n' + sh.vertexShader
          .replace('#include <beginnormal_vertex>', `vec3 objectNormal = vec3(normal); objectNormal.x -= swimSlope(position.x, uSwim.x) * objectNormal.${ax}; objectNormal = normalize(objectNormal);`)
          .replace('#include <begin_vertex>', `vec3 transformed = fishMove(position, uSwim.x); transformed.${ax} += swimOff(position.x, uSwim.x);`)
          .replace('#include <project_vertex>', '#include <project_vertex>\n vWorldY = (modelMatrix * vec4(transformed, 1.0)).y;');
        sh.fragmentShader = 'uniform float uWaterY; uniform vec3 uSeaCol; varying float vWorldY;\n' + sh.fragmentShader
          .replace('#include <dithering_fragment>', `#include <dithering_fragment>
            float dz = uWaterY - vWorldY;
            if (dz > 0.0) { float k = exp(-dz * 0.55); gl_FragColor.rgb = mix(uSeaCol * 1.2, gl_FragColor.rgb * vec3(0.45, 0.8, 0.95), k); gl_FragColor.a = 1.0 - 0.8 * exp(-dz * 0.9); }`);
      };
      return m;
    },
  });
})();
