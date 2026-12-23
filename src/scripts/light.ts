// @ts-nocheck
// 첫 화면의 빛: 책상 빈 곳을 누를 때마다 다음 빛으로 넘어감 (2026-12-23 19:27 사용자 "일단 클릭할때마다 바뀌게(순차적으로)").
//   차례 = 하루가 지나가는 순서: 2 하얀 아침 → 14 초여름 한낮 → 62 겨울 낮, 오른쪽 위에서 쏟아지는 빛 → 10 구름 낀 흐린 빛 → 70 해 질 녘 → 빈 책상 → 다시 아침
//   넘어갈 때는 지금 빛이 사그라지는 동안 다음 빛이 같이 들어와 겹침(약 2.7초). 빛 하나하나를 그리는 일은 collected-light.ts
//   다음 빛은 지금 빛이 다 든 뒤 조용히 미리 준비해 둠 → 누르면 바로 들어옴. 방문자가 한 번도 안 누르면 첫 빛의 그림만 내려받음
// 주소 뒤에 붙이면 그 빛 하나만 켜졌다 꺼졌다 함 (손볼 때 쓰는 용도):
//   ?light=curtain3 (2번) · summer (14번) · pane (62번) · haze (10번) · dusk70 (70번),  &grain=still 은 필름 그레인을 멈춘 채로
// WebGL2 를 못 쓰는 브라우저에서는 예전 방식의 초여름 한낮(sunlight.ts) 하나만 켜졌다 꺼짐.
// 내 컴퓨터 미리보기(localhost·127.0.0.1)에서만 아래쪽에 빛을 고르는 작은 창이 뜸. 자리: 오른쪽 아래의 "미리보기" 창(scripts/desk-editor.js, 오른쪽 16px + 폭 240px, 위로 펼쳐짐) 바로 왼쪽. 왼쪽 아래는 62번의 플레어 자리라 비움. 올린 사이트에는 안 보임.
import { makeLight, wakeSound } from './collected-light.ts';
const P = new URLSearchParams(location.search), q = P.get('light');
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
// 차례를 바꾸려면 이 줄만 바꾸면 됨. 번호는 2026-12-22 에 매긴 그대로(사용자가 이 번호로 이야기함)
const ORDER = ['curtain3', 'summer', 'pane', 'haze', 'dusk70'];
const NO = { curtain3: 2, summer: 14, pane: 62, haze: 10, dusk70: 70 };
const only = ORDER.includes(q) ? q : '', list = only ? [only] : [...ORDER];

const made = new Map();
const get = (k) => { if (!made.has(k)) made.set(k, makeLight(k)); return made.get(k); };
const ready = async (k) => { const l = await get(k); if (!l) throw new Error('WebGL2 를 쓸 수 없음'); await l.load(); return l; };
const idle = (f) => (window.requestIdleCallback || ((g) => setTimeout(g, 300)))(f, { timeout: 3000 });
let at = -1, now = null, waiting = false, stepped = 0, later = 0;      // at = 몇 번째 빛인지(-1 = 빈 책상), now = 지금 켜진 빛
let tell = () => {};

async function step() {
  if (waiting || performance.now() - stepped < 400) return;            // 두 번 연달아 눌러도 한 장면만 넘어감
  try { wakeSound(); } catch {}
  waiting = true; clearTimeout(later);
  while (list.length) {
    at = at + 1 < list.length ? at + 1 : -1;
    if (at < 0) { now?.hide(); now = null; break; }
    try {
      const next = await Promise.race([ready(list[at]), new Promise((_, no) => setTimeout(() => no(new Error('빛 그림을 못 받음')), 12000))]);
      now?.hide(false); now = next; next.show(); if (LOCAL) window.__light = next.test;      // 소리는 들어오는 빛의 것만
      break;
    } catch (e) { console.warn(`${list[at]} 빛을 건너뜁니다:`, e); list.splice(at, 1); at -= 1; }      // 못 켜는 빛은 빼고 다음으로
  }
  waiting = false; stepped = performance.now(); label(); tell();
  if (at >= 0 && at + 1 < list.length) later = setTimeout(() => idle(() => ready(list[at + 1]).catch(() => {})), 3200);      // 이 빛이 다 든 뒤에 다음 빛 준비
}

// 자판으로 쓰는 사람을 위한 단추 (Tab 으로 닿았을 때만 보임)
const btn = document.createElement('button');
btn.type = 'button'; btn.className = 'sunlight-key';
const label = () => { btn.textContent = at < 0 ? '햇빛 들이기' : at + 1 < list.length ? '다음 햇빛' : '햇빛 거두기'; };

get(list[0]).then((first) => {
  if (!first) { import('./sunlight.ts'); return; }
  if (LOCAL) { window.__light = first.test; window.__lights = made; }
  label(); document.body.append(btn);
  const css = document.createElement('style');
  css.textContent = `.sunlight-key{position:fixed;left:16px;bottom:16px;z-index:60;padding:2px 8px;font:13px/20px var(--font);background:#fff;border:1px solid #000;clip-path:inset(50%);width:1px;height:1px;overflow:hidden;white-space:nowrap}
.sunlight-key:focus-visible{clip-path:none;width:auto;height:auto}`;
  document.head.append(css);
  btn.addEventListener('click', step);
  // 책상 빈 곳: 종이·책·링크·미리보기 창은 원래 하던 대로
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button !== 0) return;
    const t = e.target;
    if (!(t instanceof Element) || t === btn) return;
    if (t.closest('a,button,input,select,textarea,label,summary,.report,.book,.memo,.site-head p,.desk-panel,.desk-tb,.light-pick')) return;
    if (String(getSelection?.() || '')) return;
    step();
  });
  idle(() => first.load().catch(() => {}));
});

if (LOCAL) {
  const pick = document.createElement('label');
  pick.className = 'light-pick';
  pick.innerHTML = `<span class="n">빛 (미리보기에서만)</span><select class="k">
    <option value="">차례대로: 누를 때마다 다음 빛 (사이트와 같음)</option><option value="curtain3">2. 하얀 아침, 하늘빛: 면 커튼 + 오른쪽 빛</option><option value="summer">14. 초여름 한낮: 나뭇잎 사이 햇빛 + 청록 유리</option>
    <option value="pane">62. 오른쪽 위에서 쏟아지는 창빛 (10번의 질감)</option><option value="haze">10. 흐릿한 6+4 (보고서엔 종이 결, 책상엔 고운 필름 그레인)</option><option value="dusk70">70. 해 질 녘: 커튼 창과 맨 창</option></select>
    <span class="gr">그레인</span><select class="g gr"><option value="">잔잔하게</option><option value="still">멈춤</option></select>`;
  const sel = pick.querySelector('select.k'), gsel = pick.querySelector('select.g'), n = pick.querySelector('.n');
  sel.value = only;
  gsel.value = P.get('grain') === 'still' ? 'still' : '';
  tell = () => { n.textContent = at < 0 ? '빛 (미리보기에서만)' : `지금 ${NO[list[at]]}번`; };      // 몇 번 빛이 켜져 있는지
  const go = () => {
    const u = new URL(location.href);
    if (sel.value) u.searchParams.set('light', sel.value); else u.searchParams.delete('light');
    if (gsel.value) u.searchParams.set('grain', gsel.value); else u.searchParams.delete('grain');
    for (const k of ['tone', 'film']) u.searchParams.delete(k);      // 예전에 쓰던 주소의 흔적
    location.href = u.href;
  };
  sel.addEventListener('change', go); gsel.addEventListener('change', go);
  const css = document.createElement('style');
  css.textContent = `.light-pick{position:fixed;right:272px;bottom:16px;max-width:calc(100vw - 300px);flex-wrap:wrap;z-index:70;display:flex;gap:8px;align-items:center;padding:4px 8px;font:12px/18px var(--font);background:#c0c0c0;border:2px solid;border-color:#fff #808080 #808080 #fff;box-shadow:1px 1px 0 #000;color:#000}
.light-pick select{font:12px var(--font)}
.light-pick select.k{width:230px}`;
  document.head.append(css);
  document.body.append(pick);
}
