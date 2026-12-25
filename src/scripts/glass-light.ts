// @ts-nocheck
// 유리를 지난 빛 (단추 4번, 2026-12-25 16:54 사용자 "그냥 유리를 통해 책상에 비춘 빛이 드리운 모습 … 너무 꼭 유리잔을 통과해서 생긴그런 뚜렷한 기하학적 느낌보다는").
//   창밖의 틈 몇 군데로 든 해가 두껍고 고르지 않은 유리에 휘어, 가라앉은 책상 위 몇 자리에 고임. 한쪽은 하얗게 타고 반대쪽은 스르르 풀리며, 가장자리에 푸른 기와 주황 기가 얇게 갈라짐.
//   빛의 모양은 굴절을 셈해서 구운 것(tools/glass): file = 16장면(4×4)이 한 바퀴 — 틈이 아주 천천히 흔들려 고인 빛이 모였다 풀림, file + 'h' = 멀리 번진 빛(같은 차례, 작게)
//   쓰는 곳: 앞쪽 층(collected-light.ts, 화면 전체에 종이의 색을 곱함)과 뒤쪽 층(dusk-desk.ts 의 makeDesk, 종이 뒤에 책상 ÷ 종이). 함수 이름은 블루아워(DUSK)와 같게 맞춤
const F = (v) => v.toFixed(5), V = (a) => `vec3(${a.map(F).join(', ')})`;
export const GLASS = (K, second) => `
uniform vec4 uLit;${second === 'uT1' ? '' : ` uniform sampler2D ${second};`}
const vec2 DIR = vec2(${F(K.dir[0])}, ${F(K.dir[1])});
vec3 gEnc(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 cellOf(sampler2D s, vec2 u, float i, vec2 pad){ vec2 c = vec2(mod(i, 4.), floor(i / 4.)); return texture(s, (c + pad + u * (1. - 2. * pad)) / 4.).rgb; }      // pad = 장면마다 둘레에 둔 여유(옆 장면이 배지 않게)
vec3 frames(sampler2D s, vec2 q, vec2 pad){ vec2 u = clamp(q / vec2(1920., 1200.), 0., 1.); float f = mod(uLit.x, 16.), i = floor(f), k = f - i; vec3 a = cellOf(s, u, i, pad), b = cellOf(s, u, mod(i + 1., 16.), pad); return mix(a * a, b * b, k * k * (3. - 2. * k)); }
vec3 pools(sampler2D s, vec2 q){                                         // 고인 빛 + 멀리 번진 빛
  float low = 1. - .75 * smoothstep(1060., 1195., q.y);                  // 방의 아래 끝에서 사그라짐(긴 페이지에서 빛이 세로 줄로 늘어지지 않게)
  vec3 a = frames(s, q, vec2(8. / 640., 8. / 400.)) * 5., h = frames(${second}, q, vec2(4. / 96., 4. / 60.)) * 2.;
  return uLit.y * low * (${F(K.gain)} * pow(a, vec3(${F(K.gather)})) * ${V(K.sun)} + ${F(K.haze)} * h * ${V(K.air)}); }
vec3 room(vec2 q){ return ${F(K.amb)} * (1. - ${F(K.fall)} * smoothstep(200., 1100., q.y) + ${F(K.fall)} * .5 * smoothstep(500., 1900., q.x)) * ${V(K.shade)}; }
vec3 develop(vec3 x){                                                    // 필름: 밝은 곳은 부드럽게 타고, 그늘은 조금 가라앉음. 색끼리 조금 섞여 갈라진 색이 무지개처럼 튀지 않음
  x = mat3(.92, .04, .02, .05, .90, .08, .03, .06, .90) * max(x, 0.) * ${F(K.expose)};
  x = ${F(K.pivot)} * pow(max(x, vec3(1e-6)) / ${F(K.pivot)}, ${V(K.curve)}); x = 1. - exp(-x);
  float l = dot(x, vec3(.2126, .7152, .0722)); x = mix(vec3(l), x, ${F(K.chroma)}); x *= mix(${V(K.low)}, ${V(K.high)}, smoothstep(.02, .5, l));
  return gEnc(clamp(x, 0., 1.));
}
vec3 halo(sampler2D s, vec2 q){ vec3 h = frames(${second}, q, vec2(4. / 96., 4. / 60.)); return ${F(K.halo)} * max(h - .02, 0.) * vec3(1., .36, .14); }      // 밝은 곳 둘레로 번지는 붉은 기(할레이션)
vec3 onPaper(sampler2D s, vec2 q, vec3 bend){ return develop(${V(K.paper)} * (room(q) * (1. + ${F(K.bottom)} * smoothstep(620., 1080., q.y)) + pools(s, q + DIR * ${F(K.step)}) + halo(s, q)) * bend); }
vec3 onDesk(sampler2D s, vec2 q, vec2 sh){ return develop(${V(K.wood)} * (room(q) * ${F(K.sink)} * sh.g + (pools(s, q) + halo(s, q)) * sh.r)); }`;
