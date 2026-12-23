// @ts-nocheck
// ─────────────────────────────────────────────────────────────
// 첫 화면의 햇빛 (2026-11-08 시안을 사이트로 옮김)
// 책상 빈 곳을 누르면 소리와 함께 화면 밖 왼쪽 창으로 빛이 들어옴. 한 번 더 누르면 거둬짐.
// 움직임은 두 단계: ① 빛이 창 쪽(왼쪽)에서 오른쪽으로 커튼 걷듯 퍼짐(1.9초)
//                  ② 0.35초 뒤 방 톤(필름 색)이 빛이 떨어진 자리에서 바깥으로 번짐(3초) — 눈·카메라가 밝은 빛에 적응하듯.
// 닫을 때는 빛이 창 쪽으로 물러나고(2.6초), 방이 천천히 흰색으로 돌아옴(4초).
// 초여름 한낮: 나뭇잎 사이로 든 빛(가운데 하얗고 가장자리 연두) + 청록 무늬 유리를 지난 빛, 잎이 바람에 일렁임
//    (빛 크기·위치는 시안에서 정한 값 1.15배, 아래로 150px 을 그림에 구워 넣음, 2026-11-09)
// 빛 모양은 미리 계산한 그림(public/light/*.webp, 960×540, R·G·B 채널에 빛의 층이 나뉘어 있음)이고,
// 색은 여기서 입힘. 그림은 처음 누를 때(또는 한가해질 때) 불러옴.
// 해 질 녘 빛과 시간에 맞춰 바꾸기는 2026-12-22 에 뺌(사용자 결정).
// 빛은 책상 위에 떨어진 것이라 스크롤하면 책상과 함께 움직임(첫 화면 높이만큼).
// ─────────────────────────────────────────────────────────────
const CW = 960, CH = 540, ROOM_W = 1920, ROOM_H = 1080;
const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// 물건 그림자 방향(떠 있는 높이 1px당): 해가 63° 높이·벽에서 24°
const M = { sh: [0.47, 0.21], deep: 0.7, E: 4.8, H: 0.9, G: 0.3, files: [1, 2, 3, 4, 5, 6].map((i) => `sum${i}`) };

// ── 층: 빛(곱하기). body 바로 아래에 따로 둬야 섞임이 됨
function layer(tag, css) {
  const el = document.createElement(tag);
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;' + css;
  document.body.append(el);
  return el;
}
const lightC = layer('canvas', `width:${CW}px;height:${CH}px;transform-origin:0 0;z-index:50;mix-blend-mode:multiply;visibility:hidden`);
lightC.width = CW; lightC.height = CH;
const lctx = lightC.getContext('2d');
const out = lctx.createImageData(CW, CH);

// 키보드로도: 평소엔 안 보이는 버튼 (Tab 으로 오면 왼쪽 아래에 나타남)
const btn = document.createElement('button');
btn.type = 'button';
btn.className = 'sunlight-key';
btn.textContent = '햇빛 들이기';
btn.setAttribute('aria-pressed', 'false');
document.body.append(btn);
const st = document.createElement('style');
st.textContent = `.sunlight-key{position:fixed;left:16px;bottom:16px;z-index:60;padding:2px 8px;font:13px/20px var(--font);background:#fff;border:1px solid #000;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
.sunlight-key:focus-visible{clip-path:none;width:auto;height:auto}`;
document.head.append(st);

let frames = null, F0 = null, halos = null, loading = null;
let occ = new Float32Array(CW * CH).fill(1);
const noise = new Float32Array(CW * CH);
for (let i = 0; i < noise.length; i++) noise[i] = Math.random() - 0.5;
let p = 0, pL = 0, T = 0, isOpen = false, anims = [], scale = 1, drawnKey = '', lastIdle = 0, running = false;
let DMAP = null; // 빛이 떨어진 자리 0 … 먼 곳 1023

// ① 빛: 넓고 부드럽게, 커튼 자락처럼 살짝 일렁이는 경계가 왼쪽에서 오른쪽으로
const SOFT = 300;
const wave = new Float32Array(CH);
for (let y = 0; y < CH; y++) wave[y] = 26 * Math.sin(y / 70 + 0.6) + 11 * Math.sin(y / 23 + 1.9) + 5 * Math.sin(y / 9);
const RV = new Float32Array(SOFT + 1);
for (let k = 0; k <= SOFT; k++) { const u = k / SOFT; RV[k] = u * u * (3 - 2 * u); }
const front = () => -SOFT * 0.5 + pL * (CW + SOFT * 1.5 + 40);
// ② 방 톤: 빛에서 먼 곳일수록 늦게
const TS = new Float32Array(1024);
function buildTone() { for (let k = 0; k < 1024; k++) { const d = k / 1023; let u = (T - 0.62 * d) / 0.38; u = u < 0 ? 0 : u > 1 ? 1 : u; TS[k] = u * u * (3 - 2 * u); } }
function makeDmap(px) {
  let mx = 0; for (let q = 2; q < px.length; q += 4) if (px[q] > mx) mx = px[q];
  const d = new Uint16Array(CW * CH);
  for (let i = 0, q = 2; i < d.length; i++, q += 4) d[i] = Math.round((1 - Math.pow(px[q] / (mx || 1), 0.7)) * 1023);
  return d;
}

// ── 빛 그림 불러오기 ──
async function grab(name) {
  const img = new Image();
  img.src = `${BASE}light/${name}.webp`;
  await img.decode();
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  return x.getImageData(0, 0, CW, CH).data;
}
function makeHalos(fr) {
  // 가장 밝은 빛 둘레의 번짐 (초여름)
  const c = document.createElement('canvas'); c.width = CW; c.height = CH; const x = c.getContext('2d');
  const b = document.createElement('canvas'); b.width = CW; b.height = CH; const bx = b.getContext('2d', { willReadFrequently: true });
  return fr.map((f) => {
    const im = x.createImageData(CW, CH);
    for (let q = 0; q < f.length; q += 4) { const v = f[q]; im.data[q] = im.data[q + 1] = im.data[q + 2] = v; im.data[q + 3] = 255; }
    x.putImageData(im, 0, 0); bx.clearRect(0, 0, CW, CH); bx.filter = 'blur(16px)'; bx.drawImage(c, 0, 0); bx.filter = 'none';
    const d = bx.getImageData(0, 0, CW, CH).data, h = new Uint8Array(CW * CH);
    for (let i = 0; i < h.length; i++) h[i] = d[i * 4];
    return h;
  });
}
function load() {
  if (!loading) {
    loading = Promise.all(M.files.map(grab)).then((a) => {
      frames = a; F0 = a[0]; halos = makeHalos(a); DMAP = makeDmap(a[0]);
      drawnKey = '';
    });
  }
  return loading;
}

// ── 그리기 ──
function weights(now) {
  if (!frames) return [];
  if (reduce.matches) return [[0, 1]];
  const s = now / 1000 / 1.15, i0 = Math.floor(s) % 6, f = s % 1, fr = f * f * (3 - 2 * f);
  return [[i0, 1 - fr], [(i0 + 1) % 6, fr]];
}
function draw(now) {
  const ws = weights(now);
  const key = ws.map((w) => w[0] + ':' + w[1].toFixed(3)).join() + '|' + pL.toFixed(3) + '|' + T.toFixed(3);
  if (key === drawnKey) return;
  drawnKey = key;
  buildTone();
  lightC.style.visibility = p > 0 ? 'visible' : 'hidden';
  drawSummer(ws);
}
const ATAB = [new Float32Array(257), new Float32Array(257), new Float32Array(257)];
{
  const shade = [1 - M.deep * 0.44, 1 - M.deep * 0.4, 1 - M.deep * 0.35]; // 초여름 그늘: 차갑고 중립적인 회색
  for (let k = 0; k <= 256; k++) { const l = k / 256; for (let c = 0; c < 3; c++) ATAB[c][k] = -Math.log(1 - (0.998 + (shade[c] - 0.998) * l)); }
}
function drawSummer(ws) {
  const { E, H, G } = M;
  const W = [E * 0.8, E, E * 0.4];     // 잎 사이 햇빛: 가운데는 하얗게, 옅은 곳은 연두
  const C = [E * 0.1, E * 0.4, E * 0.4]; // 청록 유리를 지난 빛
  const HL = [H * 0.62, H, H * 0.18];   // 밝은 빛 둘레의 연두 번짐
  const o = out.data, n = ws.length, F = ws.map((w) => frames[w[0]]), K = ws.map((w) => w[1]), HS = halos ? ws.map((w) => halos[w[0]]) : null, fr = front();
  for (let y = 0, i = 0, q = 0; y < CH; y++) {
    const fy = fr + wave[y];
    for (let x = 0; x < CW; x++, i++, q += 4) {
      const e = fy - x, g = e >= SOFT ? 1 : e <= 0 ? 0 : RV[e | 0];
      let d = 0, c = 0, h = 0;
      const gl = (F0 ? F0[q + 2] : 0) / 255;
      for (let j = 0; j < n; j++) { const f = F[j], k = K[j] / 255; d += f[q] * k; c += f[q + 1] * k; if (HS) h += HS[j][i] * k; }
      d *= occ[i] * g; c *= occ[i] * g; h *= g;
      const t = DMAP ? TS[DMAP[i]] : T, l = t * gl, li = (l * 256) | 0; // 빛 둘레와 창 쪽만 어두워짐
      const nz = noise[i] * (1 + 34 * G * l);
      o[q] = 255 * (1 - Math.exp(-(ATAB[0][li] + d * W[0] + c * C[0] + h * HL[0]))) + nz;
      o[q + 1] = 255 * (1 - Math.exp(-(ATAB[1][li] + d * W[1] + c * C[1] + h * HL[1]))) + nz;
      o[q + 2] = 255 * (1 - Math.exp(-(ATAB[2][li] + d * W[2] + c * C[2] + h * HL[2]))) + nz;
      o[q + 3] = 255;
    }
  }
  lctx.putImageData(out, 0, 0);
}

// ── 책상 위 물건이 빛을 가림 (물건 자리 + 떠 있는 높이만큼 비켜 난 그림자) ──
const LIFTED = [
  ['.reports .report[data-mode="cover"] .report__pages', 5],
  ['.reports .book .book__lift', 18],
];
function buildOcclusion() {
  const c = document.createElement('canvas'); c.width = CW; c.height = CH;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = '#fff'; x.fillRect(0, 0, CW, CH);
  const k = 1 / (scale * 2);
  const boxes = [];
  for (const [sel, lift] of LIFTED) {
    document.querySelectorAll(sel).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const ds = r.width / (el.offsetWidth || r.width);
      boxes.push({ l: (r.left + scrollX) * k, t: (r.top + scrollY) * k, w: r.width * k, h: r.height * k, ox: M.sh[0] * lift * ds * k, oy: M.sh[1] * lift * ds * k });
    });
  }
  x.fillStyle = '#000'; for (const b of boxes) x.fillRect(b.l + b.ox, b.t + b.oy, b.w, b.h);
  x.fillStyle = '#fff'; for (const b of boxes) x.fillRect(b.l, b.t, b.w, b.h);
  const bc = document.createElement('canvas'); bc.width = CW; bc.height = CH;
  const bx = bc.getContext('2d', { willReadFrequently: true }); bx.filter = 'blur(0.6px)'; bx.drawImage(c, 0, 0);
  const d = bx.getImageData(0, 0, CW, CH).data;
  for (let i = 0; i < occ.length; i++) occ[i] = d[i * 4] / 255;
  drawnKey = '';
}
function fit() {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  scale = Math.max(vw / ROOM_W, vh / ROOM_H);
  lightC.style.transform = `scale(${scale * 2})`;
  buildOcclusion();
  if (p > 0) draw(performance.now());
}
addEventListener('resize', fit);

// ── 소리 (파일 없이 합성) ──
let ac = null, master = null, noiseBuf = null;
function audio() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.6; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function noiseSrc(t0, dur) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05); return s; }
function air(t0, dur) { // 바깥 공기
  const s = noiseSrc(t0, dur), lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 380;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.16, t0 + dur * 0.4); g.gain.linearRampToValueAtTime(0, t0 + dur);
  s.connect(lp).connect(g).connect(master);
}
function rustle(t0, dur, loud) { // 잎 스치는 소리
  const s = noiseSrc(t0, dur), hp = ac.createBiquadFilter(), bp = ac.createBiquadFilter(), g = ac.createGain();
  hp.type = 'highpass'; hp.frequency.value = 1600; bp.type = 'bandpass'; bp.frequency.value = 4200; bp.Q.value = 0.5;
  g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.1 * loud, t0 + dur * 0.25);
  for (let t = t0 + dur * 0.25; t < t0 + dur * 0.8; t += 0.045) g.gain.linearRampToValueAtTime((0.05 + Math.random() * 0.1) * loud, t);
  g.gain.linearRampToValueAtTime(0, t0 + dur);
  s.connect(hp).connect(bp).connect(g).connect(master);
}
function bird(t0) { // 먼 새소리
  const notes = 2 + Math.floor(Math.random() * 2), base = 3400 + Math.random() * 900;
  for (let i = 0; i < notes; i++) {
    const t = t0 + i * (0.09 + Math.random() * 0.04), o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 6500;
    o.type = 'sine'; o.frequency.setValueAtTime(base * (0.92 + Math.random() * 0.1), t); o.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.06);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.018, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
    o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + 0.09);
  }
}
function playSound(opening) {
  try { audio(); } catch { return; }
  const t = ac.currentTime + 0.02;
  if (opening) { air(t + 0.1, 2.0); rustle(t, 2.6, 1); bird(t + 0.9); bird(t + 1.9); }
  else rustle(t, 1.2, 0.7);
}

// ── 열고 닫기 ──
const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2); // 천천히 시작해 천천히 멈춤
async function toggle() {
  isOpen = !isOpen;
  btn.setAttribute('aria-pressed', String(isOpen));
  btn.textContent = isOpen ? '햇빛 거두기' : '햇빛 들이기';
  playSound(isOpen);
  if (isOpen) { await load(); buildOcclusion(); }
  const now = performance.now();
  const go = (get, set, to, delay, dur) => ({ get, set, from: get(), to, t0: now + delay, dur: reduce.matches ? 1 : dur });
  const L = (v) => (pL = v), Tn = (v) => (T = v);
  anims = isOpen
    ? [go(() => pL, L, 1, 80, 1900), go(() => T, Tn, 1, 350, 3000)]
    : [go(() => pL, L, 0, 0, 2600), go(() => T, Tn, 0, 400, 4000)];
  if (!running) { running = true; requestAnimationFrame(tick); }
}
function tick(now) {
  let moving = false;
  for (const a of anims) {
    const u = Math.max(0, Math.min(1, (now - a.t0) / a.dur));
    a.set(a.from + (a.to - a.from) * ease(u)); moving = true;
    if (u >= 1) a.done = true;
  }
  anims = anims.filter((a) => !a.done);
  p = Math.max(pL, T);
  // 움직이는 동안, 그리고 빛이 든 동안 바람에 따라 초당 12번쯤
  if (moving || (p > 0 && now - lastIdle > 83)) { lastIdle = now; draw(now); }
  if (p > 0 || anims.length) requestAnimationFrame(tick);
  else { running = false; draw(now); }
}

btn.addEventListener('click', toggle);
// 책상 빈 곳: 종이·책·링크·미리보기 창은 원래 하던 대로
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0) return;
  const t = e.target;
  if (!(t instanceof Element) || t === btn) return;
  if (t.closest('a,button,input,select,textarea,label,summary,.report,.book,.memo,.site-head p,.desk-panel,.desk-tb')) return;
  if (String(getSelection?.() || '')) return;
  toggle();
});

fit();
document.fonts?.ready.then(() => buildOcclusion());
// 한가할 때 미리 불러 둠 (처음 누를 때 기다리지 않게)
(window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => load());
