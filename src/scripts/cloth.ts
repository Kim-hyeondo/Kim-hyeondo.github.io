// 진짜 천처럼 움직이는 커튼 (2026-12-22 22:26 사용자 "왜 커튼 움직이는게 약간 어색하지?").
//   예전 방식은 천 그림을 공식(사인 물결)대로 옆으로 미끄러뜨린 것이라, 구김·주름·창살 그림자가 한 덩어리로 좌우로 구불거렸음(고무판에 인쇄한 그림처럼).
//   여기서는 봉에 주름 잡아 매단 천을 점 약 1,000개로 나누어 무게·당김·바람을 계산하고, 그 천을 해가 비춘 그림자를 창 평면에 그림. 주름이 펴졌다 잡히고, 부풀었다 꺼지고, 자락이 들리는 것이 모두 계산에서 나옴.
//   좌표(미터): x 창의 왼쪽 기둥에서 오른쪽으로, y 창의 꼭대기에서 바닥으로, z 창에서 방 안쪽으로.
export interface ClothOpt { x0: number; x1: number; top?: number; len: number; pitch: number; depth: number; seed: number; wind: number }

export function makeCloth(o: ClothOpt, wind: { at(x: number, y: number): number; side: number }) {
  let sd = o.seed; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  // 봉에 잡힌 주름: 간격과 깊이가 저마다 다름(고르면 블라인드처럼 보임)
  const W = o.x1 - o.x0, cuts = [0]; while (cuts[cuts.length - 1] < 1) cuts.push(cuts[cuts.length - 1] + (o.pitch / W) * (0.66 + 0.68 * rnd()) * 0.5);
  const last = cuts[cuts.length - 1], n = cuts.length - 1, amp = cuts.map(() => 0.55 + 0.75 * rnd()); for (let i = 0; i <= n; i++) cuts[i] /= last;
  const PER = 4, NX = n * PER + 1, NY = 20, N = NX * NY, Z0 = 0.075;
  const x = new Float64Array(N), y = new Float64Array(N), z = new Float64Array(N), ox = new Float64Array(N), oy = new Float64Array(N), oz = new Float64Array(N), nx = new Float32Array(N), ny = new Float32Array(N), nz = new Float32Array(N);
  const lw = new Float32Array(NX), lb = new Float32Array(NX), top = o.top ?? -0.05, dy = (o.len - top) / (NY - 1);
  for (let i = 0; i < NX; i++) {
    const k = Math.min(n - 1, Math.floor(i / PER)), f = (i - k * PER) / PER, X = o.x0 + W * (cuts[k] + (cuts[k + 1] - cuts[k]) * f), A = (o.depth / 2) * (amp[k] * (1 - f) + amp[k + 1] * f);
    const Z = Z0 + A * (k % 2 ? -1 : 1) * Math.cos(Math.PI * f);
    for (let j = 0; j < NY; j++) { const q = j * NX + i; x[q] = ox[q] = X; y[q] = oy[q] = top + dy * j; z[q] = oz[q] = Z; }
  }
  for (let i = 0; i < NX - 1; i++) lw[i] = Math.hypot(x[i + 1] - x[i], z[i + 1] - z[i]);
  for (let i = 0; i < NX - 2; i++) lb[i] = Math.hypot(x[i + 2] - x[i], z[i + 2] - z[i]);
  // 두 점 사이의 길이를 맞추는 줄들을 미리 늘어놓음: 가로·세로 실, 비스듬한 실, 굽힘. wa·wb = 움직이는 몫(봉에 매달린 점은 0)
  const A: number[] = [], B: number[] = [], len: number[] = [], stiff: number[] = [];
  const tie = (a: number, b: number, l: number, k: number) => { A.push(a); B.push(b); len.push(l); stiff.push(k); };
  for (let j = 1; j < NY; j++) { const r = j * NX; for (let i = 0; i < NX - 1; i++) tie(r + i, r + i + 1, lw[i], 0.9); for (let i = 0; i < NX - 2; i++) tie(r + i, r + i + 2, lb[i], 0.035); }
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX; i++) tie(j * NX + i, (j + 1) * NX + i, dy, 0.95);
  for (let j = 0; j < NY - 2; j++) for (let i = 0; i < NX; i++) tie(j * NX + i, (j + 2) * NX + i, 2 * dy, 0.05);
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const l = Math.hypot(lw[i], dy); tie(j * NX + i, (j + 1) * NX + i + 1, l, 0.12); tie(j * NX + i + 1, (j + 1) * NX + i, l, 0.12); }
  const M = A.length, IA = Uint16Array.from(A), IB = Uint16Array.from(B), LN = Float64Array.from(len), KA = Float64Array.from(stiff.map((k, m) => (A[m] < NX ? 0 : k / 2))), KB = Float64Array.from(stiff.map((k, m) => (A[m] < NX ? k : k / 2)));
  // 바람의 소용돌이는 성긴 격자에서만 계산해 두고 사이를 메움
  const GX = 6, GY = 7, gust = new Float64Array(GX * GY);
  function step(h: number) {
    const drag = Math.exp(-1.1 * h), g = 9.8 * h * h, K = 4.6 * o.wind * o.wind * h * h, K1 = 2.6 * h * h, iv = 1 / (h * o.wind), wx = wind.side;
    for (let b = 0; b < GY; b++) for (let a = 0; a < GX; a++) gust[b * GX + a] = wind.at(o.x0 + (W * a) / (GX - 1), top + ((o.len - top) * b) / (GY - 1));
    for (let j = 1; j < NY; j++) {
      const gy = (j / (NY - 1)) * (GY - 1), g0 = Math.min(GY - 2, gy | 0), fy = gy - g0;
      for (let i = 0; i < NX; i++) {
        const q = j * NX + i, l = i ? q - 1 : q, r = i < NX - 1 ? q + 1 : q, u = q - NX, d = j < NY - 1 ? q + NX : q;
        const ax = x[r] - x[l], ay = y[r] - y[l], az = z[r] - z[l], bx = x[d] - x[u], by = y[d] - y[u], bz = z[d] - z[u];
        let mx = ay * bz - az * by, my = az * bx - ax * bz, mz = ax * by - ay * bx; const m = 1 / (Math.sqrt(mx * mx + my * my + mz * mz) || 1e-9); mx *= m; my *= m; mz *= m;
        const vx = x[q] - ox[q], vy = y[q] - oy[q], vz = z[q] - oz[q], gx = (i / (NX - 1)) * (GX - 1), h0 = Math.min(GX - 2, gx | 0), fx = gx - h0, n0 = g0 * GX + h0;
        const wz = (gust[n0] * (1 - fx) + gust[n0 + 1] * fx) * (1 - fy) + (gust[n0 + GX] * (1 - fx) + gust[n0 + GX + 1] * fx) * fy;
        const rel = (wx - vx * iv) * mx - vy * iv * my + (wz - vz * iv) * mz, a = K * rel * Math.abs(rel) + K1 * rel;      // 천에 부딪히는 바람(천이 바람과 같이 가면 힘이 사라짐 = 공기 저항)
        ox[q] = x[q]; oy[q] = y[q]; oz[q] = z[q];
        x[q] += vx * drag + a * mx; y[q] += vy * drag + a * my + g; z[q] += vz * drag + a * mz;
      }
    }
    for (let it = 0; it < 4; it++) for (let m = 0; m < M; m++) {
      const a = IA[m], b = IB[m], dx = x[b] - x[a], dY = y[b] - y[a], dz = z[b] - z[a], d = Math.sqrt(dx * dx + dY * dY + dz * dz) || 1e-6, e = (d - LN[m]) / d, sa = e * KA[m], sb = e * KB[m];
      x[a] += dx * sa; y[a] += dY * sa; z[a] += dz * sa; x[b] -= dx * sb; y[b] -= dY * sb; z[b] -= dz * sb;
    }
    for (let j = 1; j < NY; j++) { const L = dy * j * 1.004, L2 = L * L; for (let i = 0; i < NX; i++) {
      const q = j * NX + i, dx = x[q] - x[i], dY = y[q] - y[i], dz = z[q] - z[i], d2 = dx * dx + dY * dY + dz * dz;      // 봉에서 천 길이보다 멀어지지 않게(늘어진 고무처럼 되지 않게)
      if (d2 > L2) { const s = L / Math.sqrt(d2); x[q] = x[i] + dx * s; y[q] = y[i] + dY * s; z[q] = z[i] + dz * s; }
      if (z[q] < 0.005) z[q] = 0.005;                                              // 창 쪽으로는 유리에 막힘
    } }
  }
  // 그릴 때 쓰는 자리: 점들의 미세한 떨림(계산의 흔적)을 0.06초쯤 고르게 해서 없앰
  const sx = x.slice(), sy = y.slice(), sz = z.slice();
  const follow = (h: number) => { const k = 1 - Math.exp(-h / 0.07); for (let q = 0; q < N; q++) { sx[q] += (x[q] - sx[q]) * k; sy[q] += (y[q] - sy[q]) * k; sz[q] += (z[q] - sz[q]) * k; } };
  const settle = () => {
    for (let j = 1; j < NY; j++) for (let i = 0; i < NX; i++) {
      const q = j * NX + i, l = i ? q - 1 : q, r = i < NX - 1 ? q + 1 : q, u = q - NX, d = j < NY - 1 ? q + NX : q, ax = sx[r] - sx[l], ay = sy[r] - sy[l], az = sz[r] - sz[l], bx = sx[d] - sx[u], by = sy[d] - sy[u], bz = sz[d] - sz[u], mx = ay * bz - az * by, my = az * bx - ax * bz, mz = ax * by - ay * bx, m = Math.sqrt(mx * mx + my * my + mz * mz) || 1e-9;
      nx[q] = mx / m; ny[q] = my / m; nz[q] = mz / m;
    } };
  settle();
  return { NX, NY, N, x: sx, y: sy, z: sz, nx, ny, nz, step: (h: number) => { step(h); follow(h); }, settle };
}

// 바람: 잔잔하다가 불규칙하게 들어옴. 세기는 초속 m. 소용돌이가 창을 지나가며 곳곳이 다르게 밀림
export function makeWind() {
  const W = { t: 0, u: 0.2, v: 0, goal: 0.2, until: 0.8, gust: false, side: 0, sg: 0, e: [0, 0, 0, 0].map(() => ({ a: 0, b: 0, ph: 0 })), at: (x: number, y: number) => 0 };
  const ph = [0, 1.7, 3.9, 5.1], f = [[2.1, 1.3, 2.6], [-3.4, 2.2, 3.7], [5.2, -1.1, 4.9], [1.2, 4.6, 3.1]];
  let amp = [0, 0, 0, 0];
  const step = (h: number) => {
    const r = Math.random; W.t += h;
    if (W.t > W.until) { W.gust = !W.gust && r() < 0.62; W.goal = W.gust ? 0.6 + 0.36 * r() : 0.2 + 0.24 * r(); W.until = W.t + (W.gust ? 1.1 + 1.6 * r() : 1.4 + 2.8 * r()); W.sg = (r() - 0.5) * 0.5; }
    const w = W.gust ? 2.3 : 1.7; W.v += (w * w * (W.goal - W.u) - 2 * w * W.v) * h; W.u += W.v * h;      // 튕기지 않고 다가감
    W.side += (W.sg * W.u - W.side) * h * 1.2;
    amp = amp.map((a) => a + (-a * 0.8 + (r() - 0.5) * 9) * h); for (let i = 0; i < 4; i++) ph[i] += h * f[i][2] * (0.35 + 0.9 * W.u);
  };
  W.at = (x, y) => W.u * (1 + 0.55 * Math.sin(f[0][0] * x + f[0][1] * y - ph[0]) + 0.4 * Math.sin(f[1][0] * x + f[1][1] * y - ph[1])) + 0.16 * (0.3 + W.u) * (Math.sin(f[2][0] * x + f[2][1] * y - ph[2]) + Math.sin(f[3][0] * x - f[3][1] * y + ph[3]));
  return { W, step };
}

// 천을 지난 빛: 햇살이 천의 어디를 지나는지 따라가 창 평면에 "빛이 얼마나 지나왔나"를 그림. 비스듬한 천·겹친 천은 두꺼워서 어둡고, 해가 점이 아니라서 가장자리는 창에서 멀수록 번짐.
//   R = 지나온 빛(맨 유리 1, 반듯한 천 한 겹 0.705), G = 천에 가리지 않은 정도. 해의 방향 sun = 방 안쪽으로 1m 들어올 때 옆으로, 아래로 가는 거리(m). ray = 천의 명암을 매길 때의 방향(옆으로 더 비스듬히 — 곧게 비추면 주름마다 어두운 줄이 둘씩 생겨 잘게 갈라져 보임)
export const VEIL = { x0: -0.12, y0: -0.1, w: 1.5, h: 1.42, tau: 0.35, size: 256 };
export function makeVeil(gl: WebGL2RenderingContext, build: (vs: string, fs: string) => WebGLProgram, cloths: ReturnType<typeof makeCloth>[], opt: { sun: [number, number]; ray: [number, number]; depth: number; blur: [number, number]; win: [number, number]; span: [number, number, number, number][] }) {
  const S = VEIL.size, head = '#version 300 es\nprecision highp float;\n';
  const mesh = build(`${head}layout(location=0) in vec3 a; out float d; void main(){ d = a.z; gl_Position = vec4((a.xy - vec2(${VEIL.x0}, ${VEIL.y0})) / vec2(${VEIL.w}, ${VEIL.h}) * 2. - 1., 0., 1.); }`, `${head}in float d; out vec4 o; void main(){ o = vec4(exp(-${VEIL.tau} * d), 0., 0., 1.); }`);
  const soft = build(`${head}layout(location=0) in vec2 a; out vec2 q; void main(){ q = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`, `${head}in vec2 q; out vec4 o; uniform sampler2D t; uniform vec2 dir;
void main(){ float s = mix(${opt.blur[0].toFixed(4)}, ${opt.blur[1].toFixed(4)}, clamp(1. - (q.y * ${VEIL.h} + ${VEIL.y0}) / ${opt.win[1].toFixed(3)}, 0., 1.)); vec4 c = vec4(0.); float w = 0.;
  for (int i = -8; i <= 8; i++) { float k = float(i) * .34, g = exp(-.5 * k * k); c += g * texture(t, q + dir * k * s); w += g; } o = c / w; }`);
  const uDir = gl.getUniformLocation(soft, 'dir'), uT = gl.getUniformLocation(soft, 't');
  const tex = [0, 1, 2].map(() => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE); return t; });
  const fbo = tex.map((t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  // 천의 큰 움직임(주름을 뺀): 천에 붙은 구김·올이 어디로 옮겨 갔는지. 16×16 칸, RG = 첫째 폭, BA = 둘째 폭 (m)
  const M = 16, move = new Float32Array(M * M * 4), moveTex = gl.createTexture()!; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, moveTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, M, M, 0, gl.RGBA, gl.FLOAT, move);
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
  const vao0 = gl.getParameter(gl.VERTEX_ARRAY_BINDING), ab0 = gl.getParameter(gl.ARRAY_BUFFER_BINDING), L = Math.hypot(opt.ray[0], opt.ray[1], 1);
  const parts = cloths.map((c) => {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(), v = new Float32Array(c.N * 3), idx = new Uint16Array((c.NX - 1) * (c.NY - 1) * 6); let k = 0;
    for (let j = 0; j < c.NY - 1; j++) for (let i = 0; i < c.NX - 1; i++) { const q = j * c.NX + i; idx.set([q, q + 1, q + c.NX, q + 1, q + c.NX + 1, q + c.NX], k); k += 6; }
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    return { c, vao, vb, v, n: idx.length, rx: c.x.slice(), ry: c.y.slice(), rz: c.z.slice() };
  });
  gl.bindVertexArray(vao0); gl.bindBuffer(gl.ARRAY_BUFFER, ab0);
  function render() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[0]); gl.viewport(0, 0, S, S); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(mesh); gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO);
    parts.forEach((p, pi) => {
      const { c, v } = p;
      for (let q = 0; q < c.N; q++) {
        const j = q < c.NX ? q + c.NX : q, cs = Math.abs(c.nx[j] * opt.ray[0] + c.ny[j] * opt.ray[1] + c.nz[j]) / L, z = c.z[q] - 0.075;
        v[q * 3] = c.x[q] - z * opt.sun[0]; v[q * 3 + 1] = c.y[q] - z * opt.sun[1]; v[q * 3 + 2] = 1 + opt.depth * (Math.min(4, 1 / Math.max(cs, 0.05)) * (1 / L) - 1);
      }
      gl.bindVertexArray(p.vao); gl.bindBuffer(gl.ARRAY_BUFFER, p.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, v); gl.drawElements(gl.TRIANGLES, p.n, gl.UNSIGNED_SHORT, 0);
      const [x0, x1, y0, y1] = opt.span[pi];
      for (let a = 0; a < M; a++) for (let b = 0; b < M; b++) {
        const X = ((b + 0.5) / M) * opt.win[0], Y = ((a + 0.5) / M) * opt.win[1], i = Math.max(0, Math.min(c.NX - 1, Math.round(((X - x0) / (x1 - x0)) * (c.NX - 1)))), j = Math.max(0, Math.min(c.NY - 1, ((Y - y0) / (y1 - y0)) * (c.NY - 1))), j0 = Math.min(c.NY - 2, Math.floor(j)), f = j - j0;
        let dx = 0, dy = 0, n = 0;
        for (let d = -10; d <= 10; d += 2) { const e = i + d; if (e < 0 || e >= c.NX) continue; for (const [r, g] of [[j0, 1 - f], [j0 + 1, f]]) { const q = r * c.NX + e; dx += g * (c.x[q] - p.rx[q] - (c.z[q] - p.rz[q]) * opt.sun[0]); dy += g * (c.y[q] - p.ry[q] - (c.z[q] - p.rz[q]) * opt.sun[1]); n += g; } }
        move[(a * M + b) * 4 + pi * 2] = dx / n; move[(a * M + b) * 4 + pi * 2 + 1] = dy / n;
      }
    });
    gl.disable(gl.BLEND); gl.bindVertexArray(vao0); gl.bindBuffer(gl.ARRAY_BUFFER, ab0);
    gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, moveTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, M, M, gl.RGBA, gl.FLOAT, move);
    gl.useProgram(soft); gl.uniform1i(uT, 8); gl.activeTexture(gl.TEXTURE8);
    gl.bindTexture(gl.TEXTURE_2D, tex[0]); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[1]); gl.uniform2f(uDir, 1 / VEIL.w, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, tex[1]); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo[2]); gl.uniform2f(uDir, 0, 1 / VEIL.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, tex[2]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  return { render };
}
