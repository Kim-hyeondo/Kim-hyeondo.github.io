// @ts-nocheck
// 첫 화면의 빛: 머리말 왼쪽 끝의 작은 숫자 단추로 고름 (2026-12-25 16:39 사용자 "일단 임시로, 사이트에 (현재는 클릭하면 다음걸로 바뀌는 건데) 그냥 번호 1 2 3 4~ 해서 선택할 수 있는 작은 버튼 만들어줘").
//   켜진 번호를 한 번 더 누르면 꺼져서 빈 책상으로. 책상 빈 곳을 눌러 넘기던 것은 뺌.
//   넘어갈 때는 지금 빛이 사그라지는 동안 다음 빛이 같이 들어와 겹침(약 2.7초). 빛 하나하나를 그리는 일은 collected-light.ts
//   첫 빛은 페이지가 한가할 때, 다음 번호는 지금 빛이 다 든 뒤, 다른 번호는 마우스를 올렸을 때 미리 준비해 둠 → 누르면 바로 들어옴
// WebGL2 를 못 쓰는 브라우저에서는 단추 없이 예전 방식의 초여름 한낮(sunlight.ts) 하나만, 책상 빈 곳을 누르면 켜졌다 꺼짐.
// 주소 뒤 ?grain=still 은 필름 그레인을 멈춘 채로 (손볼 때 쓰는 용도)
import { makeLight, wakeSound } from './collected-light.ts';

// 번호 = 이 차례(하루가 지나가는 순서). [코드에서 쓰는 이름, 단추에 마우스를 올리면 뜨는 이름]. 괄호는 2026-12-22 부터 매긴 시안 번호(사용자와 이 번호로 이야기해 옴)
const LIGHTS = [
  ['curtain3', '하얀 아침'],      // (2)
  ['summer', '초여름 한낮'],      // (14)
  ['pane', '겨울 낮'],            // (62)
  ['ivory', '아이보리'],          // 2026-12-25 새로 만듦. 그 전에는 흐린 날(10)
  ['dusk70', '해 질 녘'],         // (70)
  ['dusk125', '블루아워'],        // (125)
];
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

const made = new Map();
const get = (k) => { if (!made.has(k)) made.set(k, makeLight(k)); return made.get(k); };
const ready = async (k) => { const l = await get(k); if (!l) throw new Error('WebGL2 를 쓸 수 없음'); await l.load(); return l; };
const idle = (f) => (window.requestIdleCallback || ((g) => setTimeout(g, 300)))(f, { timeout: 3000 });
const prepare = (i) => { if (LIGHTS[i] && !keys[i].disabled) ready(LIGHTS[i][0]).catch(() => {}); };

const keys = [];                                          // 숫자 단추들
let want = -1, now = null, asked = 0, later = 0;          // want = 고른 번호(-1 = 빈 책상), now = 지금 켜진 빛, asked = 몇 번째로 누른 것인지(빨리 여러 번 누르면 마지막 것만)
const mark = (wait = -1) => keys.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === want)); b.classList.toggle('is-wait', i === wait); });

async function choose(i) {
  try { wakeSound(); } catch {}
  clearTimeout(later); const mine = ++asked; want = i === want ? -1 : i;
  if (want < 0) { mark(); now?.hide(); now = null; return; }
  const slow = setTimeout(() => { if (mine === asked) mark(i); }, 180);      // 아직 받는 중이면 단추가 천천히 깜박임
  try {
    const next = await Promise.race([ready(LIGHTS[i][0]), new Promise((_, no) => setTimeout(() => no(new Error('빛 그림을 못 받음')), 12000))]);
    if (mine !== asked) return;
    if (next !== now) { now?.hide(false); now = next; next.show(); }          // 소리는 들어오는 빛의 것만
    if (LOCAL) window.__light = next.test;
    later = setTimeout(() => idle(() => prepare(i + 1)), 3200);
  } catch (e) {                                           // 못 켜는 빛: 그 단추만 못 누르게 하고, 켜져 있던 빛은 그대로 둠
    console.warn(`${LIGHTS[i][0]} 빛을 못 켰습니다:`, e); keys[i].disabled = true;
    if (mine === asked) want = LIGHTS.findIndex(([k]) => k === now?.kind);
  } finally { clearTimeout(slow); if (mine === asked) mark(); }
}

get(LIGHTS[0][0]).then((first) => {
  if (!first) { import('./sunlight.ts'); return; }
  if (LOCAL) { window.__light = first.test; window.__lights = made; }
  const box = document.createElement('span');
  box.className = 'light-keys'; box.setAttribute('role', 'group'); box.setAttribute('aria-label', '책상에 드는 빛 고르기');
  LIGHTS.forEach(([, name], i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = String(i + 1); b.title = name; b.setAttribute('aria-label', `${i + 1} ${name}`);
    b.addEventListener('click', () => choose(i)); b.addEventListener('pointerenter', () => prepare(i)); b.addEventListener('focus', () => prepare(i));
    keys.push(b); box.append(b);
  });
  const css = document.createElement('style');
  css.textContent = `.light-keys{position:absolute;left:4px;top:8px;display:flex;gap:4px}
.light-keys button{position:relative;box-sizing:border-box;width:20px;height:20px;margin:0;padding:0;font:13px/18px var(--font);text-align:center;color:inherit;background:none;border:1px solid #a8a8a8;border-radius:0;cursor:pointer;transition:border-color .2s}
.light-keys button::after{content:'';position:absolute;inset:-6px -3px}
.light-keys button:hover{border-color:currentColor}
.light-keys button:focus-visible{outline:1px solid var(--link);outline-offset:2px}
.light-keys button[aria-pressed=true]{background:#000;border-color:#000;color:#fff}
.light-keys button:disabled{opacity:.3;cursor:default}
.light-keys .is-wait{animation:light-wait 1.1s ease-in-out infinite alternate}
@keyframes light-wait{to{opacity:.3}}
html.is-dusk .light-keys button{border-color:rgb(170 179 198/.5)}html.is-dusk .light-keys button:hover{border-color:currentColor}
html.is-dusk .light-keys button[aria-pressed=true]{background:#aab3c6;border-color:#aab3c6;color:#1b2536}
@media (pointer:coarse){.light-keys{top:2px;gap:8px}.light-keys button{width:34px;height:34px;font-size:20px;line-height:32px}}
@media (prefers-reduced-motion:reduce){.light-keys .is-wait{animation:none;opacity:.5}}`;
  document.head.append(css);
  mark(); (document.querySelector('.site-head p') || document.body).append(box);
  idle(() => first.load().catch(() => {}));
});
