// Stemvo ribbon scene. One ribbon slides along one rail (rail.js), one camera follows it, scroll drives both.
import * as THREE from './vendor/three.module.min.js';
import { buildRail, NV, U, V as VV, X } from './rail.js';
import logo from './logo-data.js';
import voice from './voice-data.js';

const root = document.getElementById('ribbonStage');
const html = document.documentElement;
const $ = (s, r = root) => r.querySelector(s), $$ = (s, r = root) => [...r.querySelectorAll(s)];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); };
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

/* ---------- things you may want to tune ---------- */
const RUN = { hold: .55, move: 1.12, last: 1.3, end: .4 };   // scroll lengths, relative to each other
const LAG = .3;        // how far the tail trails the leading end (0 = rigid)
const VOICE = .13;     // height of the voice ripple, in ribbon-mark units
const STRETCH = [0, .1, 1.05, .25, 0];   // extra length of the ribbon at each stop
const BREATH = .02;    // movement at rest

/* ---------- ribbon ---------- */
const rail = buildRail(logo), SHIFT = rail.shift, GAP = logo.pEnd - logo.mStart;
const HEAD = Math.max(...logo.cap), TAIL = Math.min(...logo.tail), LEN = HEAD - TAIL - GAP;
const rgb = Uint8Array.from(atob(logo.rgb), c => c.charCodeAt(0));
const ROUND = Float32Array.from({ length: NV }, (_, j) => Math.sin(Math.PI * j / (NV - 1)));   // round ends while the ribbon travels
const PIECES = [{ rows: 120, a: () => logo.pEnd, b: j => logo.cap[j], fb: j => HEAD - .29 * (1 - ROUND[j]), hue: 0 }, { rows: 112, a: j => logo.tail[j], b: () => logo.mStart, fa: j => TAIL + .29 * (1 - ROUND[j]), hue: 1 }];

// where the ribbon rests in each city: its middle sits on a chosen point of the rail
const MIDDLE = (HEAD + TAIL) / 2, nearest = (x, y, z) => { let best = 0, d = 1e9; for (let r = rail.logoLen; r * rail.step < SHIFT; r++) { const i = (r * NV + (NV >> 1)) * 3, e = Math.hypot(rail.P[i] - x, rail.P[i + 1] - y, rail.P[i + 2] - z); if (e < d) { d = e; best = r; } } return best * rail.step; };
const stops = [0, ...[[X.berlin + .05, .4, 0], [X.utrecht, .06, -.42], [X.paris, .05, 0]].map(q => nearest(...q) - MIDDLE), SHIFT];

const mat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: `attribute vec3 rest; attribute vec4 baked; attribute vec3 info; attribute float glow; varying float vG; varying vec3 vN, vR; varying vec4 vB; varying vec3 vI;
    void main(){ vN = normalMatrix * normal; vR = normalMatrix * rest; vB = baked; vI = info; vG = glow; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
  fragmentShader: `varying float vG; varying vec3 vN, vR; varying vec4 vB; varying vec3 vI;
    vec3 ramp(float h, float k){
      k = clamp(k, 0., 1.);
      vec3 p = mix(vec3(.135,.062,.27), vec3(.27,.115,.5), smoothstep(0.,.42,k)); p = mix(p, vec3(.42,.2,.64), smoothstep(.38,.72,k)); p = mix(p, vec3(.72,.5,.89), smoothstep(.68,1.05,k));
      vec3 m = mix(vec3(.14,.62,.58), vec3(.25,.77,.71), smoothstep(0.,.42,k)); m = mix(m, vec3(.47,.88,.79), smoothstep(.38,.72,k)); m = mix(m, vec3(.7,.96,.87), smoothstep(.68,1.05,k));
      return mix(mix(p, m, h), mix(vec3(.15,.27,.55), vec3(.5,.68,.92), smoothstep(.1,.95,k)), 1.1*h*(1.-h));
    }
    float lit(vec3 n){
      float side = dot(n, vec3(.80,.28,.0)), turn = 1. - n.z;
      return .16 + .62*smoothstep(-.05,.95,side) + .34*smoothstep(.0,.9,-side) + .16*turn;
    }
    void main(){
      vec3 n = normalize(vN), r = normalize(vR); if (n.z < 0.) n = -n; if (r.z < 0.) r = -r;
      float kf = lit(n), dk = lit(n) - lit(r);
      vec3 flow = ramp(vI.x, kf + vG*.6 + .1*vI.x);
      vec3 base = mix(ramp(vI.x, vB.a + dk*.8), vB.rgb * (1. + dk*1.1), vI.z);
      vec3 c = mix(flow, base, vI.y);
      gl_FragColor = vec4(c, 1.);
    }`
});
const meshes = PIECES.map(pc => {
  const g = new THREE.BufferGeometry(), n = pc.rows * NV;
  const at = (k, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a.array; };
  pc.pos = at('position', 3); pc.nor = at('normal', 3); pc.rest = at('rest', 3); pc.baked = at('baked', 4); pc.info = at('info', 3); pc.glow = at('glow', 1);
  const ix = []; for (let r = 0; r < pc.rows - 1; r++) for (let j = 0; j < NV - 1; j++) { const a = r * NV + j, b = a + NV; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  g.setIndex(ix); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; pc.g = g; return m;
});

// colour and light of the logo folds at a place on the rail
const zone = sig => sig < rail.logoLen * rail.step + .7 ? sig : sig > SHIFT - .6 ? Math.max(0, sig - SHIFT) : -1;
const lum = (h, r, g, b) => h ? clamp(((r + g + b) / 3 - 128) / 92) : clamp(((r * 1.2 + g + b * .8) / 3 - 38) / 118);

const FLARE = [[0, 0], [.14, 12], [.23, 32], [.27, 23], [.34, 7], [.42, 0]];
const flare = z => { for (let i = 1; i < 6; i++) if (z <= FLARE[i][0]) { const [a, p] = FLARE[i - 1], [b, q] = FLARE[i]; return lerp(p, q, (z - a) / (b - a)) * U; } return 0; };
function layRibbon(shiftAt, close, wave, breath) {
  const { P, N, step, count } = rail, w3 = NV * 3, logoEnd = (rail.logoLen - 1) * step;
  for (const pc of PIECES) {
    const { pos, nor, rest, baked, info, glow, rows, hue } = pc;
    for (let r = 0; r < rows; r++) {
      const u = r / (rows - 1);
      for (let j = 0; j < NV; j++) {
        const a = lerp(pc.a(j), pc.fa ? pc.fa(j) : pc.a(j), close), b = lerp(pc.b(j), pc.fb ? pc.fb(j) : pc.b(j), close), m = lerp(a, b, u), s = clamp((HEAD - m - (hue ? GAP : 0)) / LEN);   // s: 0 leading end, 1 tail
        const sig = m + shiftAt(s) + (hue ? GAP * close : 0);
        const f = clamp(sig / step, 0, count - 1.001), i0 = Math.floor(f), t = f - i0, q = (i0 * NV + j) * 3, o = r * NV + j, o3 = o * 3;
        const nx = lerp(N[q], N[q + w3], t), ny = lerp(N[q + 1], N[q + w3 + 1], t), nz = lerp(N[q + 2], N[q + w3 + 2], t);
        let x = lerp(P[q], P[q + w3], t), y = lerp(P[q + 1], P[q + w3 + 1], t), z = lerp(P[q + 2], P[q + w3 + 2], t);
        // the flare at the mint tip belongs to the resting mark, not to a ribbon on the move
        const z0 = zone(sig); if (z0 >= 0 && z0 < .42 && close > 0) { const fl = flare(z0) * (VV[j] + 1) * .5 * close; x -= fl * .466; y += fl * .885; }
        const d = wave(s, j), e = breath(s);
        x += nx * d[1]; y += ny * d[1] + d[0] + e; z += nz * d[1] + e * .8;
        pos[o3] = x; pos[o3 + 1] = y; pos[o3 + 2] = z; rest[o3] = nx; rest[o3 + 1] = ny; rest[o3 + 2] = nz;
        // colour
        const zs = zone(sig); let on = 0, own = 0, R = 0, G = 0, B = 0, k = 0;
        if (zs >= 0) {
          on = zs === sig ? smooth(logoEnd + .42, logoEnd - .06, sig) : smooth(SHIFT - .42, SHIFT + .06, sig);
          on *= 1 - smooth(logo.mStart - .02, logo.mStart + .08, zs) * smooth(logo.pEnd + .02, logo.pEnd - .08, zs);
          const c = clamp(zs / step, 0, rail.logoLen - 1.001), c0 = Math.floor(c), ct = c - c0, ci = (c0 * NV + j) * 3;
          R = lerp(rgb[ci], rgb[ci + w3], ct); G = lerp(rgb[ci + 1], rgb[ci + w3 + 1], ct); B = lerp(rgb[ci + 2], rgb[ci + w3 + 2], ct);
          const zoneMint = zs < (logo.mStart + logo.pEnd) / 2;
          k = lum(zoneMint, R, G, B);
          own = hue ? smooth(logo.mStart + .1, logo.mStart + .01, zs) : smooth(logo.pEnd - .1, logo.pEnd - .01, zs);
        }
        const bl = o * 4; baked[bl] = R / 255; baked[bl + 1] = G / 255; baked[bl + 2] = B / 255; baked[bl + 3] = k;
        // where the two colours meet they melt into each other while the ribbon is one piece
        const seam = close * smooth(.34, 0, Math.abs(m - (hue ? logo.mStart : logo.pEnd))) * .5;
        info[o3] = hue ? 1 - seam : seam; info[o3 + 1] = on; glow[o] = hue ? Math.pow(Math.abs(u - .42) * 1.7, 1.7) * (u > .42 ? .145 : 1) : Math.pow(Math.abs(u - .4) * 1.65, 2.2) * (u > .4 ? 1 : .35); info[o3 + 2] = own * (1 - clamp(seam * 6) );
      }
    }
    for (let r = 0; r < rows; r++) for (let j = 0; j < NV; j++) {
      const a = (Math.max(0, r - 1) * NV + j) * 3, b = (Math.min(rows - 1, r + 1) * NV + j) * 3, c = (r * NV + Math.max(0, j - 1)) * 3, d = (r * NV + Math.min(NV - 1, j + 1)) * 3, i = (r * NV + j) * 3;
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[d], vy = pos[c + 1] - pos[d + 1], vz = pos[c + 2] - pos[d + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1;
      nor[i] = x / l; nor[i + 1] = y / l; nor[i + 2] = z / l;
    }
    for (const k of ['position', 'normal', 'rest', 'baked', 'info', 'glow']) pc.g.attributes[k].needsUpdate = true;
  }
}

/* ---------- stage, camera, words ---------- */
const pin = $('.rb-pin'), canvas = $('.rb-canvas'), slotA = $('.rb-slot'), slotB = $('.rb-card-slot'), card = $('.rb-card'), copy = $('.hero-copy');
const says = $$('.rb-say'), frameLine = $('.rb-card-line rect');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0xffffff, 0);
const scene = new THREE.Scene(); meshes.forEach(m => scene.add(m));
const FOV = 20, cam = new THREE.PerspectiveCamera(FOV, 1, .1, 200);
let W = 0, H = 0, T = {}, geo = {}, dpr = Math.min(2, devicePixelRatio || 1);

function measure() {
  W = pin.clientWidth; H = pin.clientHeight;
  renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
  const top = root.getBoundingClientRect().top + scrollY, phone = W < 860;
  const rect = el => { let x = 0, y = 0, e = el; while (e && e !== root && e !== pin) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };
  const a = rect(slotA), b = rect(slotB), c = rect(copy); b.y = slotB.getBoundingClientRect().top - pin.getBoundingClientRect().top;
  const usable = Math.min(H, innerHeight);
  geo = { phone, top, usable,
    a: { ax: a.x + a.w / 2, ay: a.y + a.h / 2, ppu: a.h / 2 },
    b: { ax: b.x + b.w / 2, ay: b.y + b.h / 2, ppu: b.h / 2 },
    city: phone ? { ax: W / 2, ay: usable * .37, ppu: Math.min(W / 2.58, usable * .22) } : { ax: W / 2, ay: usable * .42, ppu: Math.min(W / 4.7, usable * .315) } };
  // timeline in pixels of scroll
  const total = root.offsetHeight - H, copyEnd = c.y + c.h;
  const start = phone ? Math.max(20, a.y + a.h / 2 - usable * .5) : 10;
  const camFrom = copyEnd - usable * (phone ? .6 : .46), first = copyEnd + usable * (phone ? .14 : .38);
  const k = (total - first) / (RUN.hold * 3 + RUN.move * 2 + RUN.last + RUN.end); let t = first;
  const seg = [[start, first]], hold = [];
  for (const d of [RUN.move, RUN.move, RUN.last]) { hold.push([t, t + RUN.hold * k]); t += RUN.hold * k; seg.push([t, t + d * k]); t += d * k; }
  T = { seg, camSeg: [[camFrom, first], ...seg.slice(1)], hold, total };
}

// ribbon travel: the leading end starts first, the tail follows and catches up
function shiftFor(p) {
  return s => { let x = 0; for (let i = 0; i < 4; i++) { const [a, b] = T.seg[i], d = (b - a), lag = LAG * d; x += (stops[i + 1] - stops[i] + (STRETCH[i + 1] - STRETCH[i]) * (.5 - s)) * ease((p - a - lag * s) / (d - lag)); } return x; };
}
const camAt = p => { let c = 0; for (const [a, b] of T.camSeg) c += ease((p - a - (b - a) * .06) / ((b - a) * .94)); return c; };

const shot = { wx: 0, wy: 0, ax: 0, ay: 0, ppu: 1 };
function shotAt(c, raw) {
  const g = geo, st = i => i === 0 ? { wx: 0, wy: 0, ax: g.a.ax, ay: g.a.ay - raw * (g.phone ? 1 : .3), ppu: g.a.ppu } : i === 4 ? { wx: X.b, wy: 0, ...g.b } : { wx: [X.berlin, X.utrecht, X.paris][i - 1], wy: [.1, -.04, .1][i - 1], ...g.city };
  const i = Math.min(3, Math.floor(c)), t = c - i, a = st(i), b = st(i + 1);
  for (const k of ['wx', 'wy', 'ax', 'ay']) shot[k] = lerp(a[k], b[k], t);
  shot.ppu = Math.exp(lerp(Math.log(a.ppu), Math.log(b.ppu), t));
}

/* ---------- voice ---------- */
const LANG = ['de', 'nl', 'fr'], RATE = 40;
const env = Object.fromEntries(LANG.map(l => [l, Float32Array.from(voice[l].match(/../g), x => x / 99)]));
const level = (l, t) => { const e = env[l], f = t * RATE; if (f < 0 || f >= e.length - 1) return 0; const i = Math.floor(f); return lerp(e[i], e[i + 1], f - i); };
const soft = (l, t) => (level(l, t - .05) + 2 * level(l, t) + 2 * level(l, t + .04) + level(l, t + .09)) / 6;
const audio = new Audio(); audio.preload = 'none';
const sitePlayer = document.getElementById('player');
const talk = { i: -1, t: 99, sound: false };
const words = says.map((el, i) => {
  const q = $('.rb-line', el), txt = q.textContent; q.setAttribute('aria-label', txt);
  q.innerHTML = txt.split(' ').map(w => `<span aria-hidden="true">${w}</span>`).join(' ');
  const list = [...q.children], e = env[LANG[i]]; let sum = 0; const cum = [...e].map(v => sum += v > .12 ? 1 : 0), chars = list.reduce((s, w) => s + w.textContent.length + 1, 0);
  let c = 0; return list.map(w => { const at = c / chars * sum; c += w.textContent.length + 1; return { w, t: Math.max(0, cum.findIndex(v => v >= at)) / RATE }; });
});
const buttons = says.map((el, i) => { const b = $('button', el); b.addEventListener('click', () => talk.sound && talk.i === i ? hush() : hear(i)); return b; });
function hush() { talk.sound = false; talk.t = 99; audio.pause(); buttons.forEach(b => b.classList.remove('is-playing')); }
function hear(i) {
  hush(); if (sitePlayer && !sitePlayer.paused) sitePlayer.pause();
  audio.src = `audio/greet2-${LANG[i]}.mp3`; talk.i = i; talk.t = 0; talk.sound = true; buttons[i].classList.add('is-playing');
  audio.play().catch(hush);
}
audio.addEventListener('ended', hush);
if (sitePlayer) sitePlayer.addEventListener('play', () => { if (talk.sound) hush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && talk.sound) hush(); });

/* ---------- frame ---------- */
let pos = null, last = 0, clock = 0, here = -1, ready = false, slow = 0, frames = 0, forced = null;
const wv = [0, 0];
function draw(dt) {
  const raw = clamp(scrollY - geo.top, 0, T.total + H); pos = pos === null ? raw : pos + (raw - pos) * (1 - Math.exp(-dt * 8.5)); if (Math.abs(raw - pos) < .05) pos = raw;
  const c = camAt(pos); shotAt(c, raw);
  // arriving in a city: its greeting runs once through the ribbon, without sound
  const city = Math.round(c) - 1, near = Math.abs(c - Math.round(c)) < .16 && city >= 0 && city < 3 ? city : -1;
  if (near !== here) { if (near >= 0 && !(talk.sound && talk.i === near)) { hush(); talk.i = near; talk.t = -.25; } else if (near < 0 && talk.sound) hush(); here = near; }
  if (talk.sound) talk.t = audio.currentTime; else if (talk.t < 90) talk.t += dt;
  const L = LANG[talk.i], tt = talk.t, dur = L ? env[L].length / RATE : 0, live = L && tt < dur + 1.2;
  words.forEach((ws, i) => { const speaking = live && i === talk.i && tt < dur; says[i].classList.toggle('is-speaking', !!speaking); if (speaking) ws.forEach(o => o.w.classList.toggle('on', tt >= o.t)); });

  const inLogo = Math.max(1 - smooth(0, .5, c), smooth(3.5, 4, c)), warm = smooth(0, 2.5, clock), t = clock;
  const there = 1 - smooth(.12, .55, Math.abs(c - talk.i - 1));   // the voice stays in its city
  const wave = live && there > 0 ? (s, j) => {
    const a = soft(L, tt - s * .5) * VOICE * there * smooth(-.04, .1, s) * (1 - .35 * s), v = VV[j];
    wv[0] = a * Math.sin(s * 25 + tt * -13 + v * .25) * .85; wv[1] = a * Math.cos(s * 25 - tt * 13 + v * .4) * 1.05; return wv;
  } : () => { wv[0] = wv[1] = 0; return wv; };
  const bAmp = BREATH * warm * lerp(1.6, .45, inLogo), breath = s => bAmp * Math.sin(t * .85 - s * 3.4);
  const close = smooth(T.seg[0][0], lerp(T.seg[0][0], T.seg[0][1], .2), pos) * (1 - smooth(lerp(T.seg[3][0], T.seg[3][1], .8), T.seg[3][1], pos));
  layRibbon(shiftFor(pos), close, wave, breath);

  const f = c - Math.floor(c), swing = Math.sin(Math.PI * f) * [.2, -.2, .2, -.16][Math.min(3, Math.floor(c))];
  const yaw = swing + warm * .075 * Math.sin(t * .42), pitch = warm * .035 * Math.sin(t * .31 + 1) + Math.sin(Math.PI * f) * .05;
  const D = H / shot.ppu / 2 / Math.tan(FOV * Math.PI / 360);
  cam.aspect = W / H; cam.position.set(shot.wx + D * Math.sin(yaw) * Math.cos(pitch), shot.wy + D * Math.sin(pitch), D * Math.cos(yaw) * Math.cos(pitch)); cam.lookAt(shot.wx, shot.wy, 0);
  cam.setViewOffset(W, H, W / 2 - shot.ax, H / 2 - shot.ay, W, H);
  renderer.render(scene, cam);

  // the words are fixed to the same world as the ribbon
  says.forEach((el, i) => { const dx = ([X.berlin, X.utrecht, X.paris][i] - shot.wx) * Math.max(shot.ppu, geo.city.ppu) + shot.ax - geo.city.ax, on = Math.abs(dx) < W * 1.05; el.style.visibility = on ? 'visible' : 'hidden'; if (on) el.style.transform = `translate3d(${dx.toFixed(1)}px,0,0)`; });
  const dx = (X.b - shot.wx) * shot.ppu + shot.ax - geo.b.ax, on = dx < W * 1.05; card.style.visibility = on ? 'visible' : 'hidden';
  if (on) { card.style.transform = `translate3d(${dx.toFixed(1)}px,0,0)`; frameLine.style.strokeDashoffset = 1 - smooth(3.3, 3.97, c); }
}
function loop(now) {
  requestAnimationFrame(loop);
  const r = root.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) { if (talk.sound) hush(); last = now; return; }
  const dt = Math.min(.05, (now - last) / 1000 || .016); 
  if (forced === null) {
    // slow machine: drop the pixel ratio once or twice instead of dropping frames
    if (++frames > 20) { slow = now - last > 24 ? slow + 1 : Math.max(0, slow - .5); if (slow > 24 && dpr > 1) { dpr = Math.max(1, dpr - .5); slow = 0; measure(); } }
    clock += dt; draw(dt);
  }
  last = now;
  if (!ready) { ready = true; html.classList.add('rb-ready'); }
}
let seenW = 0, seenH = 0;
const onSize = () => { if (pin.clientWidth === seenW && Math.abs(pin.clientHeight - seenH) < 2) return; seenW = pin.clientWidth; seenH = pin.clientHeight; measure(); };
addEventListener('resize', onSize); 
canvas.addEventListener('webglcontextlost', () => html.classList.remove('rb-live', 'rb-ready'));
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { seenW = pin.clientWidth; seenH = pin.clientHeight; measure(); requestAnimationFrame(t => { last = t; loop(t); }); new ResizeObserver(() => measure()).observe(copy); });

// used by the QA scripts: jump to a moment and freeze it
root.stage = { get T() { return T; }, freeze(clk, p, talkI = -1, talkT = 99) { forced = 1; clock = clk; pos = p; scrollTo({ top: geo.top + p, behavior: 'instant' }); talk.i = talkI; here = Math.round(camAt(p)) - 1; if (here > 2 || Math.abs(camAt(p) - here - 1) > .16) here = -1; talk.t = talkT; draw(0); }, run() { forced = null; } };
