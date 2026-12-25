// @ts-nocheck
// 어스름(블루아워 106번, 2026-12-25): 해 진 뒤 불 켜기 전의 책상. 빛의 셈과, 종이 뒤에 까는 책상 면의 층.
//   빛은 하나인데 받는 것이 다름: 흰 종이는 0.90, 책상은 0.36 을 되돌려 보냄. 그래서 앞쪽 층(collected-light.ts)은 화면 전체에 "종이의 색"을 곱하고, 이 층은 종이·쪽지·책보다 뒤, 흰 바닥보다 앞에서
//   책상 자리에 (책상의 색 ÷ 종이의 색)을 그려 둠 → 종이의 윤곽은 페이지에 있는 그대로 떨어짐(들리거나 기울어도).
//   종이는 책상보다 조금 높아서 빛의 무늬가 아주 조금 어긋나고(step), 그림자는 빛 반대쪽으로 부드럽게 짐. 하늘빛에는 물건 둘레의 옅은 그늘만.
//   마지막에 필름으로 현상(film): 사용자의 필름 사진(12-23)에서 잰 대로 어두운 곳은 청록 쪽, 밝은 곳은 장밋빛 크림, 밝은 곳 둘레의 붉은 번짐, 새까맣지 않은 검정(맨 앞의 veil).
//   꼭 지킬 것(101번이 102~104번보다 나았던 까닭): 빛이 책상과 종이에서 비슷하게 환해서 한 자락으로 이어질 것 / 푸름과 크림 사이에 라벤더가 있을 것
const F = (v) => v.toFixed(5), V = (a) => `vec3(${a.map(F).join(', ')})`;
// 빛 하나의 셈: 앞쪽 층과 뒤쪽 층이 함께 씀. tex = 빛의 모양 그림을 읽는 법, low = 화면 맨 아래의 종이만 더 밝힘(노트북 크기에서 본문이 읽히도록)
const LOOK = (K, tex, low = K.low ? ` + sky(q).b * ${F(K.low)} * smoothstep(760., 1100., q.y) * vec3(.43, .48, .73)` : '') => `${K.tail ? `// 창밖을 지나가는 차의 불빛 (111번): 다가올 때는 전조등의 옅은 살구빛이 오른쪽에서 점점 깊이 들어오고, 지나치는 순간 붉은 후미등으로 바뀌어 다시 오른쪽 끝으로 물러남.
//   uTail = [붉은빛의 세기, 그 높이, 살구빛의 세기, 그 높이], uReach = [붉은빛이 닿는 폭, 살구빛이 닿는 폭](방 px). 창빛이 드는 자리(그림의 B)에 더 들고, 그늘은 옅게 물듦
vec3 gTail = vec3(0.);
void tailLight(sampler2D s, vec2 q, float xr){
  float w = min(1., xr / 1920.), d = max(0., xr - q.x + 34. * sin(q.y * .0041 + .9) + 20. * sin(q.y * .0087 - 1.3)) / w, m = ${tex('clamp(q / vec2(1920., 1200.), vec2(0.), vec2(1.))')}.b;
  vec2 y = (q.y - uTail.yw) / vec2(470., 520.), a = ${F(K.tail.edge)} * exp(-pow(vec2(d) / uReach, vec2(1.3))) + ${F(1 - K.tail.edge)} * exp(-d / ${F(K.tail.reach)}); a *= (.45 + .55 * exp(-y * y)) * (${F(1 - K.tail.pane)} + ${F(K.tail.pane)} * 1.4 * m * m);
  gTail = uTail.x * a.x * ${V(K.tail.color)} + uTail.z * a.y * ${V(K.tail.head)}; }` : ''}
vec2 shape(sampler2D s, vec2 q){                                        // 이 자리에 드는 노을의 세기 [그대로, 번진 것]. 바람에 가장자리가 흔들리고, 구름 같은 농담이 천천히 지나감
  float t = uLit.y; vec2 w = vec2(sin(q.y * .0047 + t) + .6 * sin(q.x * .0079 - t * .75 + 1.7), .7 * sin(q.x * .0058 + t * .86 + .6) + .5 * sin(q.y * .0091 - t * .6)) * uLit.z;
  float c = uLit.w, u = q.x * .0021 + 1.1 * sin(q.y * .0037 + c * .7) + .6 * sin(q.x * .0031 - c * .5), v = q.y * .0033 + .9 * sin(q.x * .0026 - c * .6 + 2.1), n = sin(u * 1.7 - c + 1.2) * cos(v * 1.3 + c * .45) + .5 * sin(u * 2.9 + v * 1.7 - c * 1.3);      // 굽이치는 농담(곧은 물결이면 줄처럼 보임)
  vec2 f = ${tex('clamp((q + w) / vec2(1920., 1200.), vec2(0.), vec2(1.))')}.rg; return f * f * 1.4 * (1. + ${F(K.flow)} * n);
}
vec3 sky(vec2 q){ return ${F(K.amb)} * (${F(K.floor)} + ${F(1 - K.floor)} * exp(-pow(max(q.y, 0.) / 560., 1.25))) * (${F(1 - (K.fall ?? 0.2))} + ${F(K.fall ?? 0.2)} * smoothstep(0., 1500., q.x)) * ${V(K.sky)}; }
${K.heat ? `vec3 tint(vec2 q, float f){                                            // 117번부터: 색을 자리마다 칠하지 않고 빛의 세기를 따름. 푸른빛이 바탕이고, 방 안쪽의 센 빛만 옅은 크림으로 데워짐(가운데 밝기에 분홍 띠가 생기지 않게)
  float d = 1. - smoothstep(${F(K.nearAt[0])}, ${F(K.nearAt[1])}, q.x + .3 * q.y); float h = d * smoothstep(${F(K.heat[0])}, ${F(K.heat[1])}, f); return mix(${V(K.near)}, ${V(K.core)}, h); }
` : ''}vec3 glow(vec2 q, float f){                                              // 노을 = 빛 한 자락(가장자리 장밋빛 → 뭉친 곳 크림, 내 쪽으로 올수록 조금 옅게) + 저 끝에 밴 옅은 장밋빛
  vec2 b = (q - vec2(1430., 60.)) / vec2(620., 420.); float y = (q.y - 120.) / 620.;
  return ${F(K.gain)} * f * (.55 + .45 * exp(-y * y)) * ${K.heat ? 'tint(q, f)' : K.near ? `mix(mix(${V(K.edge)}, ${V(K.core)}, smoothstep(.45, 1.05, f)), ${V(K.near)}, smoothstep(${F(K.nearAt[0])}, ${F(K.nearAt[1])}, q.x + .3 * q.y))` : `mix(${V(K.edge)}, ${V(K.core)}, smoothstep(.45, 1.05, f))`} + ${F(K.cool)} * f * ${V(K.sky)} + ${F(K.far)} * exp(-dot(b, b)) * ${V(K.edge)}${K.tail ? ' + gTail' : ''};
}
${K.film ? `// 112번부터의 필름: 세 색의 층이 서로 다른 기울기로 받아들임(curve [빨강, 초록, 파랑]) → 그늘에서는 붉은 기가 먼저 사라지고 밝은 곳에서는 먼저 차오름. 그늘·가운데·밝은 곳을 서로 다른 색으로 물들이고(low·mid·high, OKLab 의 a·b), 진한 색일수록 조금 어둡게(dens)
vec3 film(vec3 x){
  x = max(x * ${F(K.expose)}, vec3(1e-6)); x = mat3(.95, .025, .015, .035, .915, .075, .015, .06, .91) * x;
  x = ${F(K.film.pivot)} * pow(x / ${F(K.film.pivot)}, ${V(K.film.curve)}); x = x * ${F(1 + K.film.knee)} / (1. + ${F(K.film.knee)} * x);
  vec3 l = pow(mat3(.4122214708, .2119034982, .0883024619, .5363325363, .6806995451, .2817188376, .0514459929, .1073969566, .6299787005) * clamp(x, 0., 1.), vec3(1. / 3.));
  vec3 o = mat3(.2104542553, 1.9779984951, .0259040371, .793617785, -2.428592205, .7827717662, -.0040720468, .4505937099, -.808675766) * l;
  float lo = 1. - smoothstep(${F(K.film.at[0])}, ${F(K.film.at[1])}, o.x), hi = smoothstep(${F(K.film.at[2])}, ${F(K.film.at[3])}, o.x), md = 1. - lo - hi;
  o.yz *= ${F(K.chroma)} * (1. - .35 * smoothstep(.8, 1., o.x)); o.x -= ${F(K.film.dens)} * length(o.yz) * o.x;
  o.yz += (lo * smoothstep(.02, .22, o.x) * vec2(${F(K.film.low[0])}, ${F(K.film.low[1])}) + max(md, 0.) * vec2(${F(K.film.mid[0])}, ${F(K.film.mid[1])}) + hi * vec2(${F(K.film.high[0])}, ${F(K.film.high[1])}));
  l = vec3(o.x + .3963377774 * o.y + .2158037573 * o.z, o.x - .1055613458 * o.y - .0638541728 * o.z, o.x - .0894841775 * o.y - 1.291485548 * o.z); l *= l * l;
  x = mat3(4.0767416621, -1.2684380046, -.0041960863, -3.3077115913, 2.6097574011, -.7034186147, .2309699292, -.3413193965, 1.707614701) * l;
  return dEnc(clamp(x, 0., 1.)) * .992 + .008 * vec3(.9, 1., 1.05);
}` : ''}
${K.film ? 'vec3 filmOld' : 'vec3 film'}(vec3 x){
  x = max(x * ${F(K.expose)}, vec3(1e-6)); x = mat3(.95, .025, .015, .035, .915, .075, .015, .06, .91) * x;
  x = .1 * pow(x / .1, vec3(${F(K.contrast)})); x = clamp(x / (1. + .42 * x), 0., 1.);
  vec3 l = pow(mat3(.4122214708, .2119034982, .0883024619, .5363325363, .6806995451, .2817188376, .0514459929, .1073969566, .6299787005) * x, vec3(1. / 3.));
  vec3 o = mat3(.2104542553, 1.9779984951, .0259040371, .793617785, -2.428592205, .7827717662, -.0040720468, .4505937099, -.808675766) * l;
  float lo = 1. - smoothstep(.18, .52, o.x), hi = smoothstep(.42, .78, o.x); o.yz *= ${F(K.chroma)}; o.y += -.004 * lo * smoothstep(.05, .25, o.x) + .0077 * hi; o.z += .004 * lo + .014 * hi;
  l = vec3(o.x + .3963377774 * o.y + .2158037573 * o.z, o.x - .1055613458 * o.y - .0638541728 * o.z, o.x - .0894841775 * o.y - 1.291485548 * o.z); l *= l * l;
  x = mat3(4.0767416621, -1.2684380046, -.0041960863, -3.3077115913, 2.6097574011, -.7034186147, .2309699292, -.3413193965, 1.707614701) * l;
  return dEnc(clamp(x, 0., 1.)) * .988 + .012 * vec3(.9, 1., 1.05);
}
vec3 develop(vec3 L, vec3 alb, vec2 q, float fb){                        // 둘레로 번지는 붉은 기(필름의 할레이션) + 현상
  vec3 b = alb * (sky(q) + glow(q, fb)); return film(L + ${F(K.halo)} * max(max(b.r, max(b.g, b.b)) - .1, 0.) * ${K.haloC ? V(K.haloC) : 'vec3(1., .3, .16)'});
}
const vec3 PAPER = ${V(K.paper.map((v) => v * 0.9))}, DESK = ${V(K.wood.map((v) => v * 0.36))};
vec3 onPaper(sampler2D s, vec2 q, vec3 bend){ vec2 f = shape(s, q + DIR * ${F(K.step)}); ${K.lift0 ? `float up = ${F(K.lift0 - 1)} + ${F(K.lift1)} * smoothstep(${F((K.liftAt ?? [560])[0])}, ${F((K.liftAt ?? [0, 900])[1])}, q.y) + ${F(K.lift2)} * (1. - smoothstep(120., 760., q.x));      // 그늘 속 종이: 푸른빛만 키우면 종이가 새파래지므로, 방 안에서 되비친 옅은 라벤더(liftC)로 떠오르게
  return develop(PAPER * (sky(q) + sky(q).b * up * ${V(K.liftC)}${low} + glow(q, f.x))` : `return develop(PAPER * (sky(q) * (1. + .4 * smoothstep(780., 1250., q.y))${low} + glow(q, f.x))`} * bend, PAPER, q, f.y); }      // 아래쪽 종이는 조금 밝게: 작은 화면에서 빛 아래 본문이 읽히도록
vec3 onDesk(sampler2D s, vec2 q, vec2 sh){ vec2 f = shape(s, q); return develop(DESK * (sky(q) * sh.g + glow(q, f.x) * sh.r), DESK, q, f.y); }`;
// 함께 쓰는 것: uLit = [안 씀, 흔들림의 시계, 흔들리는 폭(방 px), 농담의 시계], uAge = 세 빛이 이어질 때 지금 어디쯤인지(0 = 첫째, 1 = 둘째, 2 = 셋째)
const BASE_GLSL = (K) => `
uniform vec4 uLit;${K.tail ? ' uniform vec4 uTail; uniform vec2 uReach;' : ''}
const vec2 DIR = vec2(${F(K.dir[0])}, ${F(K.dir[1])});
vec3 dLin(vec3 c){ return mix(c / 12.92, pow((max(c, 0.) + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 dEnc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
`;
// 세 빛(looks)의 셈을 이름만 달리해 나란히 두고, 지금 지나는 두 빛만 셈해서 화면의 색으로 섞음 → 0·1·2 에서는 111·124·120번 그대로이고 그 사이가 이어짐.
//   second = 셋째 빛의 그림. 둘째 빛의 그림은 첫째와 셋째의 한가운데라서(d124 를 그렇게 구웠음) 따로 받지 않음
const NAMES = /\b(gTail|tailLight|shape|sky|tint|glow|film|develop|PAPER|DESK|onPaper|onDesk)\b/g;
export const DUSK = (K, second) => BASE_GLSL(K) + `uniform float uAge; ${second === 'uT1' ? '' : `uniform sampler2D ${second};`}
vec4 both(sampler2D a, sampler2D b, vec2 u){ vec4 x = texture(a, u), y = texture(b, u); return sqrt(.5 * (x * x + y * y)); }
` + K.looks.map((k, i) => LOOK(k, [(u) => `texture(s, ${u})`, (u) => `both(s, ${second}, ${u})`, (u) => `texture(${second}, ${u})`][i]).replace(/\/\/[^\n]*/g, '').replace(NAMES, `$1_${i}`)).join('\n') + `
void tailLight(sampler2D s, vec2 q, float xr){ if (uAge < 1.) tailLight_0(s, q, xr); if (uAge > 0. && uAge < 2.) tailLight_1(s, q, xr); if (uAge > 1.) tailLight_2(s, q, xr); }
vec3 dark(vec3 c){ return max(1. - (1. - c) * (1. - mix(mix(${V(K.looks[0].veil.map((v) => v / 255))}, ${V(K.looks[1].veil.map((v) => v / 255))}, min(uAge, 1.)), ${V(K.looks[2].veil.map((v) => v / 255))}, max(uAge - 1., 0.))) / (1. - ${V(K.veil.map((v) => v / 255))}), 0.); }      // 들뜬 검정(맨 앞의 막)은 한 단계씩만 바뀔 수 있어 툭툭 끊겨 보임 → 막은 그대로 두고 그 차이를 여기서 메움
vec3 onPaper(sampler2D s, vec2 q, vec3 bend){ if (uAge <= 0.) return dark(onPaper_0(s, q, bend)); if (uAge >= 2.) return dark(onPaper_2(s, q, bend)); vec3 m = onPaper_1(s, q, bend); return dark(uAge < 1. ? mix(onPaper_0(s, q, bend), m, uAge) : mix(m, onPaper_2(s, q, bend), uAge - 1.)); }
vec3 onDesk(sampler2D s, vec2 q, vec2 sh){ if (uAge <= 0.) return dark(onDesk_0(s, q, sh)); if (uAge >= 2.) return dark(onDesk_2(s, q, sh)); vec3 m = onDesk_1(s, q, sh); return dark(uAge < 1. ? mix(onDesk_0(s, q, sh), m, uAge) : mix(m, onDesk_2(s, q, sh), uAge - 1.)); }`;
// 시계: 구름 같은 농담이 천천히 흐름
export const lit = (K, t) => [1, t * K.pace, 0, t * 0.062];

// 이어지는 빛이 지금 어디쯤인지 [0~2]. path = [첫 빛에 머무는 동안, 셋째 빛까지 가는 동안, 거기 머무는 동안, 돌아오는 동안](초). 눈에 보이는 달라짐이 고르게: 첫째→둘째가 전체의 0.4
export const ageAt = (K, t, still) => {
  if (still) return 1; const [a, go, b, back] = K.path, ease = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); }, c = Math.max(0, t) % (a + go + b + back);
  const d = c < a + go + b ? ease((c - a) / go) : 1 - ease((c - a - go - b) / back); return d < 0.4 ? d / 0.4 : 1 + (d - 0.4) / 0.6;
};
// 세 빛의 값을 지금 자리에서 섞음 (차 불빛의 세기·깊이)
export const between = (K, age, f) => { const i = Math.min(1, Math.floor(age)), m = age - i, a = f(K.looks[i]), b = f(K.looks[i + 1]); return Array.isArray(a) ? a.map((v, n) => v + (b[n] - v) * m) : a + (b - a) * m; };

export function setTail(gl, U, t) { gl.uniform4f(U.uTail, t[0], t[1], t[2], t[3]); gl.uniform2f(U.uReach, t[4], t[5]); }

export function makeDesk(K, BASE) {
  const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true'); cv.className = 'light-cv light-desk';
  cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:-1;display:none';
  const gl = cv.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return null;
  const VS = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uPx, uT; uniform sampler2D uForm, uShade;${DUSK(K, 'uForm2')}
out vec4 o;
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y), p = px / uPx, q = p; q.x += max(0., 1920. - uRes.x / uPx) * .5;      // 폭이 좁은 화면(전화기)에서는 빛이 있는 쪽을 보여 줌
  ${K.tail ? 'tailLight(uForm, q, uRes.x / uPx + max(0., 1920. - uRes.x / uPx) * .5); ' : ''}vec2 s = texture(uShade, px / uRes).rg;
  vec3 D = onDesk(uForm, q, s), P = onPaper(uForm, q, vec3(1.));
  float Tl = clamp(uT * 1.3 - .3 * clamp(p.y / 1080., 0., 1.), 0., 1.);
  o = vec4(mix(vec3(1.), min(D / max(P, vec3(.02)), vec3(1.)), Tl), 1.);
}`;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  const U = Object.fromEntries(['uRes', 'uPx', 'uT', 'uLit', 'uForm', 'uShade', 'uTail', 'uReach', 'uAge', 'uForm2'].map((n) => [n, gl.getUniformLocation(pr, n)]));
  const tex = [0, 1, 2].map(() => gl.createTexture());
  const put = (i, img) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  const veil = document.createElement('div'); veil.setAttribute('aria-hidden', 'true'); veil.className = 'light-cv light-desk'; veil.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;z-index:51;display:none;mix-blend-mode:screen;background:rgb(${K.veil.join(',')})`;
  document.body.append(cv, veil);
  // 맨 위의 이름·목록은 책상에 바로 놓인 글자라 어두워지면 안 보임 → 이 장면에서만 빛보다 앞에 두고, 어둠에 맞춰 옅은 색으로 바꿈
  const css = document.createElement('style'); css.textContent = `.site-head{transition:color 2.4s ease .3s}.site-head a:not(.site-head__home){transition:color 2.4s ease .3s}
html.is-dusk .site-head{position:relative;z-index:52;color:${K.ink[0]}}html.is-dusk .site-head a:not(.site-head__home){color:${K.ink[1]}}
@media (prefers-reduced-motion:reduce){.site-head,.site-head a:not(.site-head__home){transition:none}}`; document.head.append(css);
  let size = null;
  return {
    async load() { await Promise.all([[0, K.looks[0].file], [2, K.looks[2].file]].map(async ([i, f]) => { const im = new Image(); im.src = `${BASE}light/${f}.webp`; await im.decode(); put(i, im); })); },
    // 이 층은 절반 크기로만 그림: 부드러운 것뿐이고, 종이의 또렷한 가장자리는 페이지가 그려 주므로 차이가 안 보임
    fit(w, h, dpr, scale) { for (const e of [cv, veil]) { e.style.width = w + 'px'; e.style.height = h + 'px'; } const W = Math.round((w * dpr) / 2), H = Math.round((h * dpr) / 2); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } size = { w, h, scale }; },
    // 그늘 [직접 든 빛을 가리는 그림자, 하늘빛을 가리는 옅은 그늘]
    shade() {
      if (!size) return; const { w, h, scale } = size, k = 0.5, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const x = c.getContext('2d'), z = k * scale;
      const R = []; for (const [sel, lift] of K.items) document.querySelectorAll(sel).forEach((el) => { 
        const r = el.getBoundingClientRect(); if (!r.width) return; const rep = el.closest('.report'), ps = rep && rep.offsetWidth ? rep.getBoundingClientRect().width / rep.offsetWidth : 1, m = new DOMMatrixReadOnly(getComputedStyle(el).transform);      // 기울어진 쪽지는 기울어진 채로
        R.push([(r.left + scrollX + r.width / 2) * k, (r.top + scrollY + r.height / 2) * k, el.offsetWidth * ps * k, el.offsetHeight * ps * k, lift, Math.atan2(m.b, m.a)]); });
      const cast = (d, blur, fill) => { x.filter = `blur(${(blur * z).toFixed(2)}px)`; x.fillStyle = fill; for (const [cx, cy, W, H, lift, a] of R) { x.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), cx + K.dir[0] * d * z * lift, cy + K.dir[1] * d * z * lift); const e = lift < 1 ? 3 * z : 0; x.fillRect(-W / 2 + e, -H / 2 + e, W - 2 * e, H - 2 * e); } x.resetTransform(); };
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'darken';
      for (let i = 1; i <= 7; i++) { const d = (K.shadow * i) / 7, v = Math.round(255 * (1 - 0.5 * (1 - (0.45 * i) / 7))); cast(d, 1 + d * 0.34, `rgb(${v},255,255)`); }
      x.globalCompositeOperation = 'multiply'; for (const [d, b, a] of [[5, 6, 0.19], [27, 30, 0.19]]) { const v = Math.round(255 * (1 - a)); cast(d, b, `rgb(255,${v},255)`); }
      x.filter = 'none'; put(1, c);
    },
    draw(T, L, tail, age) {
      cv.style.display = veil.style.display = T > 0 ? 'block' : 'none'; veil.style.opacity = Math.max(0, Math.min(1, T)).toFixed(3); if (T <= 0 || !size) return;
      gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(pr); tex.forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); }); gl.uniform1i(U.uForm, 0); gl.uniform1i(U.uShade, 1); if (K.tail) setTail(gl, U, tail);
      gl.uniform1i(U.uForm2, 2); gl.uniform1f(U.uAge, age);
      gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform1f(U.uPx, (size.scale * cv.width) / size.w); gl.uniform1f(U.uT, T); gl.uniform4fv(U.uLit, L); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    head(on) { document.documentElement.classList.toggle('is-dusk', on); },
    rest() { cv.width = cv.height = 1; },
  };
}
