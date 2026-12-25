// @ts-nocheck
// ─────────────────────────────────────────────────────────────
// 모은 빛 (2026-11-22): 내가 찍어 모은 빛 사진에서 떼어 낸 빛을 화면 밖 왼쪽 창에서 든 빛으로 책상 위에 놓음.
// 빛의 종류는 아래 KINDS. 이 파일은 빛 하나를 만드는 일만 함(makeLight). 어느 빛을 언제 들이고 거둘지, 누르면 다음 빛으로 넘기는 일은 light.ts.
// 빛 지도(public/light/*.webp): 빛마다 "그늘보다 얼마나 더 밝은가"(색 포함)를 sqrt 로 담은 그림.
// 흰 책상은 더 밝게 할 수 없어서, 빛이 아닌 곳이 그늘로 내려앉는 것(곱하기 층)으로 빛이 보임.
// 켜질 때: 해가 구름에서 나오듯 — 처음엔 크게 번져 있던 빛이 또렷해지고, 방은 그만큼 천천히 어두워짐(2.6초).
//   빛의 양은 늘 방이 어두워지는 정도보다 앞서서, 빛이 드는 자리는 한 번도 먼저 어두워지지 않음. 창 쪽(왼쪽)이 아주 조금 먼저.
// 꺼질 때: 거꾸로(2.8초). 소리는 천 쓸림 + 바깥 공기.
// WebGL2 가 없으면 null 을 돌려줌 → light.ts 가 예전 햇빛(sunlight.ts, 초여름 한낮)으로 대신함.
//
// 2026-12-20 에 더한 "방의 공기" — 빛 조각을 새로 지어 넣은 게 아니라, 이미 있는 빛이 방 안에서 하는 일을 보탠 것:
//   ① 빛 둘레의 은은한 번짐: 그늘만 아주 조금 들어 올림 (air 그림의 G)
//   ② 창(왼쪽)에서 멀수록 그늘이 조금 깊음
//   ③ 엷은 구름: 켜고 20초쯤 뒤에 한 번, 그 뒤로 가끔, 직사광만 10초쯤 살짝 잦아들었다 돌아옴
//   ③은 켜져 있는 동안만 초당 15번쯤 다시 그림. "움직임 줄이기" 설정이면 안 함.
// 같은 날 haze(예전 4번)도 고침: 6번 빛 조각의 뚜렷한 사각형 테두리를 반그림자로 풀고(h6s), 4번의 먼지 점과 우글우글한 잔 얼룩을 지우고(h4c), 그늘 깊이와 엷은 구름을 더하고,
//   얼룩이 있던 자리에는 화면 픽셀 크기로 그린 종이 결을 얹음(파일 없이 계산).
// 2026-12-23 정리: 사용자가 고른 것만 남김(미리보기 번호 70·2·10·62, 그리고 sunlight.ts 의 14). 버린 빛의 배치값은 프로젝트 문서 desk-sunlight.md 의 "버린 빛 되살리기"에.
// 캔버스는 꺼져 있는 동안 display:none 이고, 켤 때 페이지 크기에 맞춤 (방이 화면보다 넓은 세로 화면에서도 가로 스크롤을 만들지 않음).
// ─────────────────────────────────────────────────────────────
import { makeCloth, makeVeil, makeWind, VEIL } from './cloth';
import { ageAt, between, DUSK, lit, makeDesk, setTail } from './dusk-desk.ts';
// 소리는 빛들이 같이 씀. 브라우저는 누른 순간에만 소리를 켜게 해 주므로 light.ts 가 누를 때마다 wakeSound() 를 먼저 부름
let ac = null, master = null, noiseBuf = null;
export function wakeSound() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0.6; master.connect(ac.destination);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
}
export async function makeLight(kind) {
  const ROOM_W = 1920, ROOM_H = 1080;
  const AIR_UNIT = 0.25, AMB0 = 0.93, AMB1 = 1.08;   // air 그림 값 1 = 빛 0.25 / 그늘 깊이 배수(창 쪽, 먼 쪽)
  const BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  // 빛 하나: 그림, 그림 크기, 가운데(방 좌표 px), 가로 폭, 각도(도), 가로로 늘이기, 세기, 부드럽게(밉맵 치우침)
  const ROOM = (name) => ['a', 'b'].map((e) => ({ file: name + e, w0: 1440, h0: 1200, x: 960, y: 800, w: 1920, rot: 0, str: 1, s: 1, soft: 0 }));      // 방 전체를 덮는 그림 두 장
  // A4 보고서의 종이 결. 처음 값 [0.0053, 1, 1] 은 "A4 보다는 자갈밭처럼 조금 거칠다"(사용자, 2026-12-20) → 전체를 4분의 1쯤 낮추고, 그중에서도 굵은 요철을 더 낮춤
  const PAPER_A4 = [0.0041, 0.8, 1];
  const FILM_LIVE = 0.027, FILM_STILL = 0.0205;      // 필름 그레인 세기(책상 그늘에서 밝기 255단계 중 약 2.0 / 1.5단계. 움직이는 알갱이는 눈이 평균해서 덜 보이므로 조금 더 줌)
  // 빛의 분위기를 정하는 값들: deep 그늘의 깊이, shadeK 그늘의 색(빨강·초록·파랑을 얼마나 어둡게), tint 두 빛의 색(커튼을 지난 빛, 맨 유리의 빛)
  //   look = 필름 영화의 색과 빛: warm 밝은 곳의 색, halo 빛 둘레로 번지는 색, vig 가장자리로 갈수록 살짝 어두움, flick 장면마다 아주 조금 다른 노출,
  //          roll 밝은 곳이 부드럽게 눕는 정도, curve 반그림자의 색(1 보다 작은 색이 빛의 가장자리에서 먼저 살아남)
  //   장면마다 독특한 분위기와 구도를 가질 것(사용자, 12-22 21:17): 70 해 질 녘 / 2 하얀 아침의 하늘빛(유일하게 밝은 방) / 62 겨울 낮
  const FILM = { film: [0.031, 0.6, 24], filmLive: 0.33, filmSize: [0.75, 1.7, 0.55], filmHi: 0.26 };      // 필름 질감 "옅게·잔잔하게"(pane 의 설명 참고)
  // 진짜 천(cloth.ts). wind 바람의 세기(사용자 12-23 "움직임 약간만 줄여줄래" → 0.84 에서 낮춤), slow 빠르기, shade 주름의 진하기, blur 그림자의 번짐(창 가까이, 멀리)
  const CLOTH = { len: 1.27, pitch: 0.17, depth: 0.075, wind: 0.72, slow: 0.76, sun: [0.16, 0.62], ray: [0.5, 0.45] };
  // 어스름 (106번). 해 진 방에 남은 빛 한 자락이 책상에서 종이로 이어짐. 셈은 dusk-desk.ts, 만든 법은 tools/dusk106.
  //     빛의 모양 d106 = 사용자가 찍은 종이 위의 빛(4번 사진, IMG_9565)을 눕히고, 종이에서 멀어질수록(오른쪽) 점점 넓게 푼 것. 단면을 길게 늘이면 나란한 줄이 생겨 작위적으로 보임(105번). 색은 사용자의 필름 사진(12-23)에서 잰 대로
  //     dir 빛이 가는 쪽, step 종이 턱에서 빛이 어긋나는 거리(방 px), shadow 그림자의 길이, items 그늘을 지우는 물건 [고르는 말, 두께], amb 하늘빛의 세기, floor 내 앞쪽에 남는 하늘빛, sky·edge·core 하늘빛·노을의 가장자리·뭉친 곳의 색, cool 노을에 섞인 하늘빛, far 저 끝에 밴 장밋빛,
  //     paper·wood 종이와 책상의 색, expose·contrast·chroma·halo 필름의 노출·대비·색의 진하기·번짐, veil 들뜬 검정, ink 맨 위 글자의 색 [글, 링크], lift·dip A4 종이의 아주 약한 휨, eye 눈이 어둠에 익는 정도(켠 직후 조금 더 어두웠다가 돌아옴)
  //     gain 노을의 세기, sway·pace 흔들리는 폭(방 px)과 빠르기, flow 지나가는 농담의 세기
  const GLOAMING = { file: 'd106', gain: 0.335, sway: 4, pace: 0.4, flow: 0.11, dir: [-0.72, 0.69], step: 6, shadow: 14, items: [['.reports .report[data-mode="cover"] .report__pages', 1], ['.reports .report[data-mode="cover"] .flag', 0.5], ['.reports .report[data-mode="cover"] .memo--peek', 0.45], ['.reports .book .book__lift', 2.2]], amb: 0.312, floor: 0.52, sky: [0.25, 0.48, 1], edge: [1, 0.44, 0.41], core: [1, 0.68, 0.58], cool: 0.026, far: 0.05, paper: [1.04, 1, 0.95], wood: [1.05, 1, 0.955], expose: 1.2, contrast: 1.33, chroma: 1.05, halo: 0.12, veil: [9, 13, 17], ink: ['#aab3c6', '#a9bbee'], lift: 0.22, dip: 0.14, eye: 0.17 };
  // 창밖을 지나친 차의 후미등 (110번). 12-25 01:10 사용자 "차가 오른쪽 모서리 끝에서 빨간색 후미등? 그런 느낌으로 아주 약간만 티를 냈으면 좋겠어. 지금처럼 책상 중심부 까지 침범하지 않고", 01:12 "약간 어느정도 영향이 있는 것은 좋을 듯", 자리는 "오른쪽 가장자리 전체"
  //   k 세기, edge 가장자리에 몰린 몫(나머지는 가운데까지 옅게), wide 가장자리의 폭, reach 옅은 빛이 닿는 거리(방 px), y 붉은 곳의 높이(멀어지며 위로), sound 소리(첫 차만), loud 소리의 크기, wait 켠 뒤 첫 차의 소리가 시작할 때까지, pass 소리가 시작하고 창 앞을 지나칠 때까지, away 사그라지는 빠르기, gap 다음 차까지 [가장 짧게, 평균 더하기, 가장 길게](초)
  //   소리는 사용자가 직접 녹음한 도로(12-25 01:26 "내가 직접 녹음한 도로 소리야. 이거 기반으로 만들어줘. 매번 다른 차 소리가 나도록 하면 좋을 듯")에서 차 다섯 대를 잘라 다듬은 것. 섞인 차례로 돌아가며 냄
  //   cars = [소리, 소리가 시작하고 창 앞을 지나칠 때까지(초. 둘이면 두 대가 잇따라), 길이, 불빛의 세기, 사그라지는 빠르기]. 불빛은 녹음에서 소리가 가장 날카롭게 솟는 순간에 맞춤
  //   k 세기, edge 가장자리에 몰린 몫, wide 가장자리의 폭, reach 옅은 빛이 닿는 거리, y 붉은 곳의 높이(멀어지며 위로), loud 소리의 크기, first 켠 뒤 첫 차가 지나칠 때까지, away 사그라지는 빠르기, gap 앞차 소리가 끝나고 다음 차까지 [가장 짧게, 평균 더하기, 가장 길게](초)
  const TAILLIGHT = {
    k: 0.31, edge: 0.64, wide: 290, reach: 900, color: [1, 0.085, 0.07], y: [640, 330], loud: 0.5, first: 6.8, away: 0.62, gap: [7, 11, 40],
    cars: [['car1', [4.95], 11.9, 1, 0.95], ['car2', [5.7], 12, 1, 0.9], ['car3', [4.9], 12, 0.8, 0.75], ['car4', [5.25], 12.9, 1.05, 1.05], ['car5', [6.5, 8.7], 13, 0.85, 1.25]],
  };
  // 창밖을 지나가는 차 (111번). 12-25 01:43 사용자 "차 지나갈 때 빛 지나가는 거 좀 더 자연스럽게 해야할 것 같아" (92번: 화면 전체가 한꺼번에 차올랐다가 뚝 끊김)
  //   → 녹음에서 잰 크기(env, 0.25초마다 한 글자 0~z)대로 빛도 움직임: 다가오는 만큼 천천히 차오르고 멀어지는 만큼 사그라짐. 다가올 때 옅은 살구빛(head) → 지나치며 붉은 후미등으로 이어짐(그 사이에 어두워지는 틈이 없음)
  //   headK·k 두 빛의 세기, pane 창빛이 드는 자리에 몰리는 정도, deep [가장 물러났을 때, 가장 깊이 들 때]의 폭(방 px)
  const PASSBY = { ...TAILLIGHT, k: 0.46, head: [1, 0.47, 0.25], headK: 0.23, pane: 0.55, edge: 0.7, reach: 900, deep: [230, 620], env: {
    car1: '012469dfhihghjjjjkpwyojiijihfdcbaa87654432211000', car2: '001134568abcddegiifeipuwyzyywqljjigeba9986432100', car3: '012468adfgijklnqrsvzyxwttvwwvtrssrpmigeca8643210',
    car4: '012469bddgjlmnpomlnrxyoihhijkkihfeeffeeedddb86432100', car5: '0123579ceffeeghkmnnnopqtvwzysoopqrvvneba9aa987643210' } };
  // 블루아워의 세 빛. FIRST 111번(해가 막 진 뒤, 분홍이 남아 있음) → THEN 124번 → LAST 120번(짙은 남색)
  const FIRST = { ...GLOAMING, file: 'd111b', sway: 0, gain: 0.4, amb: 0.245, edge: [0.72, 0.43, 0.6], core: [1, 0.7, 0.62], near: [0.36, 0.5, 0.94], nearAt: [960, 1760], far: 0.03, contrast: 1.36, tail: PASSBY };
  const THEN = { ...GLOAMING, file: 'd124', sway: 0, gain: 0.413, amb: 0.243, edge: [0.68, 0.46, 0.61], core: [1, 0.715, 0.62], near: [0.36, 0.488, 0.96], nearAt: [850, 1840], far: 0.03, contrast: 1.50, expose: 1.218, chroma: 1.09, fall: 0.25, paper: [0.955, 0.918, 0.872], wood: [1.097, 1.045, 0.998], veil: [8, 12, 16], lift0: 1.03, lift1: 1.15, lift2: 0.22, liftC: [0.42, 0.48, 0.74], liftAt: [640, 1100], tail: { ...PASSBY, k: 0.44, headK: 0.235, color: [1, 0.118, 0.06], head: [1, 0.535, 0.275], pane: 0.455, deep: [220, 560] } };
  const LAST = { ...GLOAMING, sway: 0, file: 'd112b', paper: [0.82, 0.79, 0.755], wood: [1.18, 1.13, 1.08], lift0: 1.36, lift1: 0.6, lift2: 0.4, liftC: [0.44, 0.48, 0.72], gain: 0.57, amb: 0.205, fall: 0.28, sky: [0.2, 0.44, 1], core: [1, 0.735, 0.62], near: [0.37, 0.48, 0.97], nearAt: [720, 1950], far: 0.02, expose: 1.04, chroma: 1.16, halo: 0.15, film: { pivot: 0.12, curve: [1.35, 1.32, 1.27], knee: 0.35, at: [0.18, 0.44, 0.5, 0.8], low: [-0.005, -0.003], mid: [0, 0], high: [0.007, 0.012], dens: 0.3 }, veil: [7, 10, 14], heat: [0.1, 1.1], edge: [0.62, 0.5, 0.62], tail: { ...PASSBY, k: 0.42, headK: 0.24, pane: 0.36, deep: [210, 500], color: [1, 0.15, 0.05], head: [1, 0.6, 0.3] } };
  const dusk = (o) => ({
    layers: [o.looks[0].file, o.looks[2].file].map((file) => ({ file, w0: 960, h0: 600, x: 960, y: 600, w: 1920, rot: 0, str: 1, s: 1, soft: 0 })), deep: 0.5, shadeK: [1, 1, 1], grain: 0.2, keepHue: false, amb: [1, 1], breathe: true, dip: [0, 0, 0], airK: [0, 0],
    paper: PAPER_A4, sheetOnly: true, side: 'top', ...FILM, look: { warm: [1, 1, 1], halo: [1, 1, 1], vig: 0, flick: 0.005 }, dim: o, open: 4200,
  });
  const KINDS = {
    // 값 뜻: air = 방의 공기 그림(방 좌표 그대로 960×540, G = 빛 둘레의 번짐. R 은 이제 안 씀), amb = 그늘 깊이가 창 쪽(왼쪽)에서 먼 쪽으로 조금 깊어짐,
    //   breathe = 엷은 구름이 지나듯 가끔 살짝 잦아듦, dip = 그때 잦아드는 정도 [첫째 빛, 둘째 빛, 둘레의 번짐].
    // curtain3 (시안 E, 미리보기 2번, 2026-12-22). 왼쪽 = 천을 지난 빛(레퍼런스에서 떼어 낸 r4)을 기존 창 크기(0.68배)로 줄인 것, 오른쪽 = 6번 빛을 제자리에 띄워 둔 것. 둘 사이는 그늘로 비움.
    //   사용자 "커튼을 기존 창만큼 작게", "오른쪽 유리는 커튼에 붙이지 말고 띄우고 기울기는 맞추기", "한 줄로 이어지도록 기울기를 어느 정도 조절해서 자연스럽게."
    //   위 테두리·창살·아래 끝이 두 빛을 지나는 공통의 세 줄 위에 놓임: 줄의 기울기 0.24(천의 원래 기울기 0.42 그대로면 오른쪽 빛이 첫 화면 밖으로 나감).
    //   r7.webp·c6i.webp 는 빛을 새로 그린 것이 아니라 천의 빛과 6번 빛을 열마다 세로로만 옮기고 늘인 것(옆선은 세로 그대로, 천을 지난 창살의 물결은 남김).
    //   2026-12-22 오후, 사용자 "커튼이 바람에 흔들리는 듯이, 최대한 실제같이. 예전 필름 영화의 한 장면같이."
    //   → 빛을 창의 모양(r7w: 테두리·창살·큰 밝기. 창은 안 움직이므로 그대로)과 천으로 나누고, 천만 바람에 움직임(sway, cloth.ts).
    //   색 = 하얀 아침의 하늘빛(12-23). 올과 구김을 또렷하게 얹은 판은 "너무 징그러워 … 직물 너무 살렸어"(11:13) → 버림. 천은 부드러운 주름과 움직임으로만 느껴지게 할 것(r7e = 올을 모두 뺀 천).
    //   c6m = 6번 빛에서 양옆의 흐린 옆 창을 형체 없는 번짐으로 푼 것(밝고 또렷해지니 창살이 창 밖으로 삐져나와 보여서).
    //   커튼은 위(봉)에 매달려 아래로 드리움: 화면 아래쪽 = 창의 바닥(사용자, 12-22 21:32·21:39)
    curtain3: {
      layers: [{ file: 'r7w', w0: 768, h0: 1152, x: 860, y: 540, w: 640, rot: 0, str: 1, s: 1.08, soft: 1.3, hem: true }, { file: 'c6m', w0: 780, h0: 1074, x: 1555, y: 540, w: 700, rot: 0, str: 1, s: 1.17, soft: 1.9 }],
      deep: 0.25, shadeK: [1.12, 0.955, 0.83], grain: 0.15, keepHue: false, air: 'a56i', airK: [0, 1.15], amb: [AMB0, AMB1], breathe: true, dip: [0.26, 0.26, 0.26],
      paper: PAPER_A4, sheetOnly: true, ...FILM,
      // sway = 커튼이 걸린 자리(방 좌표): 왼쪽 끝, 폭, 왼쪽 위 높이, 줄의 기울기, 높이, 두 폭이 만나는 자리(폭의 비율), 오른 폭의 결을 옮기는 거리, 천 그림의 진하기. panels = 두 폭의 왼쪽·오른쪽 끝(창의 왼쪽 기둥에서, m)
      sway: { file: 'r7e', x: 573, w: 552, top: 86, slope: 0.24, h: 545, mid: 0.5, shift: 46, weave: 0.5, cloth: { ...CLOTH, panels: [{ x0: -0.11, x1: 0.63, seed: 5 }, { x0: 0.54, x1: 1.27, seed: 11 }], shade: 0.75, blur: [0.015, 0.022] } },
      look: { warm: [1, 0.997, 0.945], halo: [1.15, 1, 0.8], vig: 0.08, flick: 0.006, roll: 1.4, curve: [0.87, 1, 1.11] },
    },
    // dusk70 (미리보기 70번, 2026-12-22 22:00) = 사이트 기본(12-23 부터): 해 질 녘. 빛이 화면 위 밖의 창에서 내 쪽으로 뻗어 옴. 왼쪽은 커튼 두 폭을 친 창, 오른쪽은 맨 창.
    //   그 전의 기본이던 33번(커튼 창에 옅은 십자 + 오른쪽 맨 유리)의 새 구도로 만든 것. 33번과 72번(큰 창 하나, 커튼 반만)은 12-23 에 뺌.
    //   persp = 원근. 창과 천은 반듯한 틀(FRAME)에서 계산하고, 그 틀을 화면의 네 귀퉁이(왼위, 오위, 오아래, 왼아래)로 펼침. a 첫째 층, b 둘째 층
    //   rod: 'far' = 봉이 화면 아랫변(사용자, 2026-12-22 22:13 "이런 구도라면 아랫변에 커튼이 부착되어있어야지. 지금 윗변이 창문 바닥이잖아").
    //     빛이 위 밖의 창에서 들어오면 창에 가까운 윗변 = 창의 바닥(밑단, 크게 흔들림), 멀리 뻗은 아랫변 = 창의 꼭대기(봉, 가만히). 2번(아랫변이 바닥)과 반대이니 섞지 말 것
    //   fall = 거리(화면 높이)에 따라 옅어지고 붉어짐 [가까운 쪽 세기, 먼 쪽 세기], bare = 자락이 들려 드러난 맨 노을빛의 색
    //   d70a·d70b = 창과 맨 유리의 빛에 거리에 따른 흐림을 미리 구운 것, r9d = 천의 구김, a70 = 둘레의 번짐
    dusk70: {
      layers: [{ file: 'd70a', w0: 816, h0: 984, x: 930, y: 440, w: 680, rot: 0, str: 1, s: 0.95, soft: 0 }, { file: 'd70b', w0: 792, h0: 1296, x: 1580, y: 600, w: 660, rot: 0, str: 1, s: 1.12, soft: 0 }],
      deep: 0.54, shadeK: [0.94, 0.995, 0.98], tint: [[1, 0.79, 0.54], [1, 0.6975, 0.387]], grain: 0.15, keepHue: false, air: 'a70', airK: [0, 1.15], amb: [AMB0, AMB1], breathe: true, dip: [0.26, 0.26, 0.26],
      paper: PAPER_A4, sheetOnly: true, ...FILM, side: 'top',
      sway: { file: 'r9d', x: 640, w: 580, top: 90, slope: 0.24, h: 560, mid: 0.5, shift: 34, weave: 0.72, rod: 'far', bare: [0.86, 0.75, 0.6], cloth: { ...CLOTH, panels: [{ x0: -0.11, x1: 0.665, seed: 5 }, { x0: 0.585, x1: 1.36, seed: 11 }], shade: 0.62, blur: [0.017, 0.038] } },
      persp: { a: [[600, -100], [1060, -110], [1230, 950], [330, 905]], b: [[1165, -110], [1420, -115], [1800, 945], [1400, 950]] }, fall: [[1.15, 0.55], [0.86, 0.5]],
      look: { warm: [1, 1, 1], halo: [1.25, 0.68, 0.38], vig: 0.16, flick: 0.006, roll: 1.4, curve: [0.72, 1.1, 1.28] },
    },
    // ivory (단추 4번, 2026-12-25 21:56 확정 "오케이 이걸로 가자."): 오래되고 두꺼운 유리를 지난 빛이 아이보리빛 책상에 드리운 것. 무늬는 가만히 있음.
    //   빛의 모양 = 예전 4번(haze: 흐릿한 6+4)의 빛에, 그 빛을 찍은 사진(IMG_9565)에 원래 있던 유리의 결(접히고 모인 자국)을 되돌려 준 것. 새로 그린 무늬는 없음.
    //              왼쪽 빛은 같은 사진의 아래쪽 결을 뒤집어 기울인 것(오른쪽 빛과 같은 쪽으로 흐르게). 그림은 방 전체(1920×1600)를 덮음.
    //   색 = 그늘 (197,188,172) → 중간 (229,221,204) → 밝은 곳 (255,254,250). 그림에 구워 넣음. shadeK 는 1 - 그늘색/255
    //   필름 = 박힌 알갱이(FILM), 밝은 빛이 둘레로 붉게 번짐(halate, t4ih), 반그림자에 도는 따뜻한 색(curve), 노출의 숨(flick). 밝기는 바꾸지 않음(vig 0).
    //          사용자 20:09 "왜 어두워진거지? 고치기 전에 필름 효과만 넣어" → 21:51 "약간 과한 듯. 조금만 줄여줘." → 3할쯤 줄인 것이 지금 값
    //   paper = 종이 결(아래 PAPER_GLSL): [세기(밝기가 오르내리는 비율 ÷ 1.8), 굵은 요철의 비중, 방향 없는 잔 알갱이의 비중]. sheetOnly = A4 보고서(.sheet) 위에만. 보고서가 움직이면 결도 같이 움직임
    //   film = 필름 그레인(아래 PKF): [세기, 보고서 위에서는 이만큼만, 초당 몇 번 새 알갱이로 바뀌는지]. 사용자 생각(2026-12-20): 종이는 종이답게, 책상은 필름 사진처럼
    //   만드는 법과 버린 판(청회색 haze·oldglass, 유리컵, 초록·흑백·포도주, 어두운 아이보리)의 값은 프로젝트 문서 desk-light-glass.md 에.
    ivory: {
      layers: ROOM('t4i'), deep: 1, shadeK: [0.2275, 0.2627, 0.3255], grain: 0.2, keepHue: false, amb: [0.94, 1.08], breathe: true, dip: [0.14, 0.5, 0],
      paper: PAPER_A4, sheetOnly: true, ...FILM, film: [0.031, 0.55, 24],
      air: 't4ih', airK: [0, 0.34], halate: [1, 0.46, 0.2],
      look: { warm: [1, 1, 1], halo: [1, 1, 1], vig: 0, flick: 0.004, curve: [0.92, 1, 1.07] },
    },
    // pane (미리보기 62번, 2026-12-22): 오른쪽 위에서 비스듬히 쏟아지는 창빛 + haze(10번)의 질감. 사용자가 54번과 59번 사이에서 고름("62 정도가 적당해 보이네").
    //   p62w = 창으로 든 부드러운 빛(옅은 창살 그늘 포함), p62g = 그 위에 뭉쳐 하얗게 피어오르는 빛. 둘을 더하면 고른 그림이 됨.
    //   창의 모양만 레퍼런스에서 가져오고, 뭉친 빛과 얼룩은 haze 와 같은 사진(4번·6번)의 빛을 옮겨 풀어 쓴 것 — 그려 넣은 덩어리는 어색해서 버림(52~54번).
    //   side: 'right' = 빛이 오른쪽 위에서 옴 → 종이 그림자·종이 결의 명암·켜질 때 먼저 밝아지는 쪽이 다른 빛과 반대. amb 도 오른쪽이 창 쪽.
    //   shimmer = 창가의 더운 공기: 유리 앞을 천천히 오르는 공기가 빛을 조금 굽혀서, 뭉친 빛이 모였다 풀렸다 함(아래 WARM). [밀리는 거리 px, 모이고 풀리며 밝기가 오르내리는 정도, 빠르기]
    pane: {
      layers: [{ file: 'p62w', w0: 1440, h0: 810, x: 960, y: 540, w: 1920, rot: 0, str: 1, s: 0.9149, soft: 0 }, { file: 'p62g', w0: 1440, h0: 810, x: 960, y: 540, w: 1920, rot: 0, str: 1, s: 0.8761, soft: 0 }],
      deep: 0.5, shadeK: [1, 0.93, 0.8], grain: 0.2, keepHue: false, amb: [1.08, 0.94], breathe: true, dip: [0.16, 0.5, 0],
      paper: PAPER_A4, sheetOnly: true, side: 'right',
      // 필름 질감은 "옅게"가 기본(사용자, 12-22 20:58 "필름은 옅게가 맞는 것 같은데, 그레인의 움직임이 너무 많아") → 알갱이가 장면마다 통째로 바뀌면 화면이 지글거려 보여서,
      //   대부분은 사진처럼 제자리에 박아 두고 filmLive 만큼만 장면마다 바뀜(0 = 멈춤, 1 = 전부 새것. 힘으로 치면 제곱이라 0.33 이면 1할쯤)
      ...FILM,
      air: 'a62', airK: [0, 0.65], halate: [1, 0.4, 0.16],
      look: { warm: [1, 0.985, 0.95], halo: [1, 1, 1], vig: 0.1, flick: 0.006 },
      shimmer: [1.4, 1.35, 1],
      // flare = 렌즈 플레어. 재료는 사용자가 자기 노트북 화면을 찍은 사진(2026-12-22)에 나타난 푸른 반점을 떼어 낸 것(p62f). 처음엔 사진 속 자리에 둘을 나란히 두었는데
      //   같은 높이에 비슷한 크기라 얼룩처럼 보여서("위치·정도·개수도 수정하는 게") 진짜 렌즈처럼 고침: 창빛이 드는 곳(1612, 30)과 화면 가운데(960, 430)를 잇는 줄 위에, 크기·색·진하기를 저마다 다르게.
      //   값 = [x, y, 크기(방 px), 세기, 빨강·초록·파랑 배율, 돌린 각도, 흐리게]. 하나·둘·셋을 견줘 보고 사용자가 셋을 고름("세개로 가보자", 12-22 17:05)
      flare: {
        file: 'p62f',
        spots: [
          [308, 830, 620, 0.78, 0.9, 1.05, 1, 20, 2.5],         // 왼쪽 아래, 크고 옅은 푸른빛
          [406, 770, 270, 0.8, 1.05, 0.8, 1.05, 200, 2],        // 거기에 살짝 겹친 작은 보랏빛
          [1306, 218, 260, 0.7, 0.5, 1.15, 0.85, 70, 2],        // 빛 쪽 창살 그늘에 옅은 하늘빛
        ],
      },
    },
    // summer (미리보기 14번): 초여름 한낮. 창 두 칸의 빛 — 위 칸은 나뭇잎 사이로 든 햇빛, 아래 칸은 청록 무늬 유리를 지난 빛. 구도는 2026-11-08 의 예전 그림(sum1~6) 그대로.
    //   2026-12-23 11:31 사용자 "바이브가 나쁘진 않긴 해 구도도 좋고 말이야. 근데 좀더 개선 시킬 수 있지 않을까" → sunlight.ts 에서 이리로 옮겨 다시 만듦.
    //   s14a = R 위 칸의 창(안 움직임), G 아래 칸의 유리(납선·난초 무늬는 사용자 방 창문 사진을 반듯하게 펴서 떼어 낸 것), B 그늘이 지는 자리(빛 둘레만. 화면 전체를 물들이지 말 것)
    //   s14b = R 큰 잎 덩어리(예전 구도), G 가까운 잎 틈, B 먼 잎 틈(창밖 나무 사진에서 하늘이 보이는 곳. 해가 둥글어서 틈마다 해의 동그라미가 맺히므로 원판 모양으로 번지게 함)
    //   leaf = E 노출, sun 햇빛의 색, thru 잎을 지난 옅은 풀빛(색·세기), glass 유리를 지난 빛의 색, sway 흔들리는 거리(방 px: 큰 가지, 먼 잎, 가까운 잎), floor 빛에서 먼 곳의 그늘
    //   빛의 자리와 크기는 예전 그림과 똑같이(사용자, 12-23 12:09 "위치와 크기는 기존과 동일하게 … 사이즈감과 구도 전부 좋았거든"): 잎이 흔들리는 동안의 평균이 예전 그림의 평균과 같아지도록 그림을 맞춰 구움 → 아래 식의 숫자나 sway 를 바꾸면 bake14.py 도 같이 바꿔 다시 구울 것
    //   색은 사용자가 같은 창을 필름으로 찍은 사진 두 장에서(12-23 12:58 "약간 이런 색감을 구현하고 싶어"): 그늘 = 가라앉은 청록(초록으로 기울면 민트, 파랑으로 기울면 강철빛이 됨), 빛의 가장자리 = 크림빛 금색, 유리 = 탁한 청록 + 하늘이 비치는 데는 회청(glass2)
    //     색을 바꿀 때 sun·thru·halo 의 초록은 1, 유리의 초록은 0.42 로 둘 것: 밝기는 대부분 초록이 정하므로 초록이 줄면 빛이 작아 보임(빨강·파랑으로만 색을 고름)
    //   창 칸의 네모가 또렷이 드러나면 "너무 창문!" 이 됨 → 잎 그늘이 테두리를 녹이는 지금 세기를 지킬 것
    summer: {
      layers: [{ file: 's14a', w0: 960, h0: 800, x: 960, y: 800, w: 1920, rot: 0, str: 1, s: 1, soft: 0 }, { file: 's14b', w0: 960, h0: 800, x: 960, y: 800, w: 1920, rot: 0, str: 1, s: 1, soft: 0 }],
      deep: 0.378, shadeK: [1.09, 0.8, 0.812], grain: 0.15, keepHue: false, air: 'a14', airK: [0, 4], amb: [1, 1], breathe: true, dip: [0.3, 0.22, 0.3],
      paper: PAPER_A4, sheetOnly: true, ...FILM, filmHi: 0.1,      // 빛에서 먼 하얀 책상에는 알갱이가 거의 안 보이게
     
      look: { warm: [1, 1, 1], halo: [1.27, 1, 0.505], vig: 0, flick: 0.004 },
      leaf: { E: 4.8, sun: [1.176, 1, 0.353], thru: [1.02, 1, 0.17], thruK: 0.022, glass: [0.155, 0.42, 0.465], glass2: [0.265, 0.42, 0.545], sway: [24, 16, 20], floor: 0.03,
        // fill (2026-12-25 22:03 "초록의 창밖이 일부분에만 색을 칠하고 있어서 약간 어색해보이기도 해. 나머지 부분에도 색이 들어서면 어떨까?"): 흰 바탕으로 끊기던 오른쪽 책상까지 그늘의 색을 이음. 왼쪽 빛의 자리·크기는 그대로
        //   **오른쪽에 모양 있는 빛을 넣지 말 것**: 옆 칸의 창("똑같은 창을 똑같이 옆에 … 약간 어색")도, 되튄 빛의 잔상("기존의 창이 오히려 창으로 안보이는 악영향", 22:29)도 버림. 창이 창으로 보이는 것은 모양 있는 빛이 그것 하나뿐이기 때문
        //   22:41 확정 "2로 가자". 버린 것: 고른 색(k2 .5), 멀수록 밝게 트임(k2 .2, shadeK2 [.98, .62, 1.05]), 고치기 전(fill 없음)
        //   k = 창에서 가까운 책상의 그늘 깊이(왼쪽 끝과 같은 밝기), k2 = 먼 구석, shadeK·shadeK2 = 그 자리들의 색, u = 깊어지기 시작하는 자리와 끝(x + 0.38y), x·y = 색이 이어지기 시작하는 자리와 다 이어진 자리
        fill: { k: 0.5, k2: 0.8, x: [420, 1250], y: [900, 1300], u: [1000, 2100], shadeK: [1.09, 0.8, 0.812], shadeK2: [1.13, 0.8, 0.8] },
      },
    },
    // 125번 블루아워: 111 → 124 → 120번이 하나로 이어짐. 여기까지 온 길(74~124번)은 프로젝트의 desk-blue-hour.md. 12-25 16:14 사용자 "다 맘에 드는데 … 111 124 120이 그냥 연속적으로 이어지도록 하면 어떨까? 하나의 색감이 아니라, 하나에서 3개를 다 즐길수 있게하는거지.근데 자연스럽게 이어지도록 말이야."
    //   path = [111번에 머무는 동안, 120번까지 가는 동안, 120번에 머무는 동안, 되돌아오는 동안](초). look 은 세 빛 저마다의 세기(켠 지 9초쯤, 견주어 고르신 때의 것)
    dusk125: dusk({ ...GLOAMING, sway: 0, veil: THEN.veil, tail: PASSBY, path: [8, 72, 30, 90], looks: [[FIRST, 1.065, 0.6], [THEN, 1.03, 0], [LAST, 0.995, 0.85]].map(([k, g, low]) => ({ ...k, gain: k.gain * g, low })) }),
  };
  const K = KINDS[kind];
  // 주소에 grain=still 이 있으면 필름 그레인을 멈춘 채로 (멈춘 알갱이는 더 잘 보여서 세기를 조금 낮춤). 미리보기에서 견줘 보는 용도
  if (K.film && K.film[2] > 0 && new URLSearchParams(location.search).get('grain') === 'still') K.film = [K.film[0] * (K.filmLive ? 1 : FILM_STILL / FILM_LIVE), K.film[1], 0];

  const cv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;z-index:50;mix-blend-mode:multiply;display:none';   // 꺼져 있는 동안은 페이지에 없는 것과 같음
  const gl = cv.getContext('webgl2', { premultipliedAlpha: false, antialias: false });
  if (!gl) return null;
  cv.className = 'light-cv'; document.body.append(cv);


  // 종이 결: 비스듬히 든 빛에 드러나는 종이 겉면의 잔 요철. 그림 파일을 늘려 붙이는 게 아니라 화면 픽셀마다 계산하기 때문에
  // 어떤 화면에서도 확대되어 뭉개지지 않음. 크기 다섯 겹: 가장 잔 두 겹은 화면 픽셀에 놓인 흰 잡음에 "왼쪽 위에서 비스듬히
  // 비춘 요철" 모양의 5×5 거르개를 씌운 것(+방향 없는 잔 알갱이 조금), 나머지 세 겹은 6·12·24픽셀 크기의 완만한 요철.
  // 화면의 네 귀퉁이 q 를 반듯한 틀의 네 귀퉁이 r 로 옮기는 원근 변환(3×3). GLSL mat3 글로 돌려줌
  const quadTo = (q, r) => {
    const M = []; q.forEach(([x, y], i) => { const [u, v] = r[i]; M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let c = 0; c < 8; c++) {
      let b = c; for (let i = c; i < 8; i++) if (Math.abs(M[i][c]) > Math.abs(M[b][c])) b = i;
      [M[c], M[b]] = [M[b], M[c]]; for (let i = 0; i < 8; i++) if (i !== c) { const f = M[i][c] / M[c][c]; for (let k = c; k < 9; k++) M[i][k] -= f * M[c][k]; }
    }
    const h = M.map((m, i) => m[8] / m[i]); return `mat3(${[h[0], h[3], h[6], h[1], h[4], h[7], h[2], h[5], 1].map((v) => v.toExponential(9)).join(', ')})`;
  };
  // 반듯한 틀 = 원근을 입히기 전 두 창의 자리(방 좌표): 커튼 창, 맨 유리
  const FRAME = { a: [[637.5, 78.33], [1229.17, 217.5], [1229.17, 815], [637.5, 675.83]], b: [[1465, 278.33], [1697.5, 328.33], [1697.5, 926.67], [1465, 872.5]] };
  const PD = K.side === 'top' ? [0.1, 0.995] : K.side === 'right' ? [-0.82, 0.57] : [0.82, 0.57];   // 빛이 나아가는 방향(오른쪽 아래, 빛이 오른쪽에서 오면 왼쪽 아래)
  const PK = (s, iso) => {                              // 5×5 거르개의 숫자들. s = 결의 크기(픽셀), iso = 방향 없는 알갱이용
    const k = [];
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) { const g = Math.exp(-(x * x + y * y) / (2 * s * s)); k.push(iso ? g : -(x * PD[0] + y * PD[1]) * g); }
    if (iso) { const m = k.reduce((a, b) => a + b) / 25; k.forEach((v, i) => (k[i] = v - m)); }
    const n = Math.sqrt(k.reduce((a, b) => a + b * b, 0));
    return k.map((v) => (v / n).toFixed(6)).join(', ');
  };
  // 필름 그레인용 5×5 거르개: 고운 알갱이 하나(σ 0.6픽셀)에서 넓게 퍼진 것(σ 1.3)을 덜어 냄 → 픽셀 한두 개 크기의 알갱이만 남고
  // 여러 픽셀에 걸친 뭉침(얼룩)은 흰 잡음 수준으로 눌림. (처음 판은 반대로 넓은 것을 "더해서" 흐린 덩이가 생겼음)
  const PKF = () => {
    const g = (s) => { const k = []; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) k.push(Math.exp(-(x * x + y * y) / (2 * s * s))); const n = k.reduce((a, b) => a + b); return k.map((v) => v / n); };
    const [s0, s1, w] = K.filmSize || [0.6, 1.3, 0.6], a = g(s0), b = g(s1), k = a.map((v, i) => v - w * b[i]), n = Math.sqrt(k.reduce((x, y) => x + y * y, 0));
    return k.map((v) => (v / n).toFixed(6)).join(', ');
  };
  const PAPER_GLSL = `
uint fmix(uint h){ h ^= h >> 16u; h *= 0x85ebca6bu; h ^= h >> 13u; h *= 0xc2b2ae35u; h ^= h >> 16u; return h; }
uint hash1(ivec2 i){ return fmix(uint(i.x) + fmix(uint(i.y) + 0x9E3779B9u)); }       // 픽셀마다 고른 난수 (줄무늬·격자 없이)
vec2 grd(ivec2 i){ uint h = hash1(i); return vec2(float(h >> 16u), float(h & 0xffffu)) / 32767.5 - 1.; }
float gnoise(vec2 p){
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); ivec2 I = ivec2(i);
  float a = dot(grd(I), f), b = dot(grd(I + ivec2(1, 0)), f - vec2(1., 0.)), c = dot(grd(I + ivec2(0, 1)), f - vec2(0., 1.)), d = dot(grd(I + ivec2(1, 1)), f - vec2(1., 1.));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
const float K1[25] = float[25](${PK(0.7)});
const float K2[25] = float[25](${PK(1.25)});
const float KI[25] = float[25](${PK(0.9, true)});
const float KF[25] = float[25](${PKF()});
vec2 film;                                                                // 필름 그레인 두 장(서로 무관. 그릴 때 섞고 밀어서 매번 새 알갱이를 만듦). paper() 가 같이 채움
float paper(vec2 dp){                                                     // dp: 화면 픽셀 좌표(캔버스 왼쪽 위에서)
  ivec2 I = ivec2(floor(dp)); float e1 = 0., e2 = 0., iso = 0.; film = vec2(0.);
  for (int y = 0; y < 5; y++) {
    uint row = fmix(uint(I.y + y - 2) + 0x9E3779B9u);
    for (int x = 0; x < 5; x++) {
      uint h = fmix(uint(I.x + x - 2) + row);
      float w = float(h >> 16u) / 65536. - .5, w2 = float(h & 0xffffu) / 65536. - .5;
      int k = y * 5 + x; e1 += K1[k] * w; e2 += K2[k] * w; iso += KI[k] * w2;
      uint g = fmix(h ^ 0x68E31DA4u), g2 = fmix(h ^ 0xB5297A4Du);          // 고른 난수 둘을 더하면 알갱이 세기가 종 모양에 가까워짐(튀는 점이 줄어듦)
      film += KF[k] * (vec2(float(g >> 16u) + float(g & 0xffffu), float(g2 >> 16u) + float(g2 & 0xffffu)) / 65536. - 1.);
    }
  }
  film *= 2.4495;
  float t = 3.4641 * (e1 + .75 * e2 + .35 * uPaper.z * iso), lam = 6., wt = .5;
  for (int j = 0; j < 3; j++) {
    float a = 1.1 + 2.4 * float(j), c = cos(a), s = sin(a); mat2 R = mat2(c, s, -s, c);   // 겹마다 격자를 돌려 바둑판 느낌이 안 나게
    vec2 q = R * dp / lam + 37.7 * float(j), e = R * vec2(${PD[0]}, ${PD[1]}) * .27;       // 빛이 나아가는 쪽으로 어긋난 두 점의 높이 차 = 요철의 명암
    t += uPaper.y * wt * 4.5 * (gnoise(q - e) - gnoise(q + e));
    lam *= 2.; wt *= .64;
  }
  return t;                                                               // 평균 0, 크기(RMS) 약 1.8
}
`;
  const VS = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a,0.,1.); }`;
  // 창가의 더운 공기: 물결 여섯. 모두 창(오른쪽 위)에서 책상 안쪽(왼쪽 아래)으로 천천히 지나가되 방향·크기·빠르기가 서로 달라서 같은 모양이 되풀이되지 않음.
  //   len = 물결 하나의 길이(방 좌표 px), dir = 나아가는 방향(도, 0 = 오른쪽, 90 = 아래), sec = 한 번 지나가는 데 걸리는 시간, d = 빛이 밀리는 거리(px)
  const WARM = [[620, 118, 13.7, 6.5], [470, 158, 10.9, 6], [360, 96, 8.3, 4.6], [300, 140, 7.1, 4], [225, 172, 5.3, 2.4], [190, 112, 4.7, 2]].map(([len, dir, sec, d]) => {
    const k = (2 * Math.PI) / len, a = (dir * Math.PI) / 180; return { k: [k * Math.cos(a), k * Math.sin(a)], w: (2 * Math.PI) / sec, d, f: 1 };
  });
  const NS = 6;                                         // 결을 얹는 보고서 종이는 여섯 장까지
  // 두 단계로 그림(2026-12-23 "팬이 돌긴하네"). ① 빛·그늘·천: 부드러우므로 화소를 절반(넓이로 4분의 1)만 계산해 softTex 에. ② 종이 결·필름 알갱이: 화소마다 필요하지만 값싸므로 화면 크기로 위에 얹음.
  // 예전에는 화소 200만~360만 개마다 ①까지 초당 24번 통째로 계산했음
  const fsrc = () => `#version 300 es
precision highp float; precision highp int;
#define NS ${NS}
${K.shimmer ? `#define NW ${WARM.length}\n` : ''}uniform vec2 uRes, uSz; uniform float uPx;
uniform sampler2D uT0, uT1, uOcc, uAir;
uniform mat3 uM0, uM1;
uniform vec2 uL0, uL1;                    // 세기, 부드럽게
uniform float uT, uDeep, uGrain, uSeed, uKeepHue, uCloud;
uniform vec2 uAirK, uAmb, uGM; uniform float uHem; uniform vec3 uDip, uPaper, uFilm; uniform ivec3 uGO;
uniform vec4 uShA[NS], uShB[NS]; uniform vec2 uShO[NS]; uniform int uShN;   // 보고서(A4) 종이들: 지금 놓인 자리·크기, 놓인 방향(역행렬), 결 그림에서의 자리. uShN < 0 이면 화면 전체가 종이
uniform vec3 uShadeK; uniform float uFlick;${K.dim ? ` uniform float uEye;${DUSK(K.dim, 'uT1')}` : ''}${K.leaf ? ' uniform vec4 uLf, uLfP; uniform vec2 uLfN; uniform vec3 uLfA;' : ''}${K.flare ? '\nuniform sampler2D uFlare; uniform float uFl; uniform int uFlN; uniform vec4 uFlB[4], uFlC[4];' : ''}
out vec4 o;
vec3 tap(sampler2D t, mat3 M, vec2 l, vec2 p, float blur){
  vec2 uv = (M * vec3(p, 1.)).xy;
  if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return vec3(0.);
  vec3 c = texture(t, uv, l.y + blur).rgb; return c * c * l.x;
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
${K.persp ? `const mat3 HA = ${quadTo(K.persp.a, FRAME.a)};${K.persp.b ? ` const mat3 HB = ${quadTo(K.persp.b, FRAME.b)};` : ''}
` : ''}${K.sway ? `uniform sampler2D uCloth, uVeil, uMove;                       // 진짜 천(cloth.ts): 천을 지난 빛, 천이 옮겨 간 거리
const float SLOPE = ${K.sway.slope.toFixed(3)}, CW = ${K.sway.w.toFixed(1)}, CH = ${K.sway.h.toFixed(1)}, MID = ${K.sway.mid.toFixed(3)};` : ''}
${K.shimmer ? `uniform vec2 uWarm[NW]; uniform float uBend;                                    // 물결마다 (박자, 세기)
const vec4 WV[NW] = vec4[NW](${WARM.map((w) => `vec4(${w.k.map((v) => v.toFixed(6)).join(', ')}, ${w.d.toFixed(2)}, ${w.f.toFixed(2)})`).join(', ')});   // 물결의 방향·촘촘함(px 당 라디안), 밀리는 거리(px), 모이는 정도의 배수
vec3 warm(vec2 p){
  vec2 u = vec2(0.); float z = 0.;
  vec2 q = p + 46. * vec2(sin(p.y * .0061 + uWarm[0].x * .5), sin(p.x * .0053 - uWarm[1].x * .5));   // 물결이 자로 그은 줄이 되지 않게 조금 휘게 함
  for (int i = 0; i < NW; i++) {
    float a = dot(WV[i].xy, q) - uWarm[i].x, m = WV[i].z * uWarm[i].y, k = length(WV[i].xy);
    u += WV[i].xy / k * m * cos(a); z += m * k * WV[i].w * sin(a);      // 빛이 굽은 만큼(기울기)과 그 때문에 모이고 풀리는 만큼(기울기의 기울기)은 같은 물결에서 나옴
  }
  float far = clamp(length(p - vec2(1640., -60.)) / 1300., 0., 1.);       // 창에서 멀수록 같은 굽음도 크게 어긋남
  return vec3(u * mix(.45, 1.15, far), clamp(z * uBend * mix(.7, 1.1, far), -.5, .7));
}` : ''}
void main(){
  vec2 dp = gl_FragCoord.xy * uRes / uSz; dp.y = uRes.y - dp.y; vec2 p = dp / uPx;   // 화면 픽셀 좌표, 방 좌표(px)
  float Tl = clamp(uT * 1.3 - .3 * ${K.side === 'top' ? `clamp(p.y / ${ROOM_H}., 0., 1.)` : K.side === 'right' ? `(1. - p.x / ${ROOM_W}.)` : `p.x / ${ROOM_W}.`}, 0., 1.);            // 창 쪽이 조금 먼저
  float Il = 1. - pow(1. - clamp(Tl * 2.5, 0., 1.), 2.);                 // 빛은 늘 방보다 앞섬
  float blur = 4. * pow(1. - Tl, 1.5);                                   // 번져 있다가 또렷해짐
  vec2 ruv = p / vec2(${ROOM_W}., ${ROOM_H}.);
  // 첫째 빛의 오른쪽 끝(2번). 그림에 굽지 않고 여기서 그림
  float hem = 1.;
  if (uHem > .5) {
    vec2 q = (uM0 * vec3(p, 1.)).xy * vec2(800., 1340.);
    float xe = 731. - .02 * (q.y - 200.) ;
    hem = smoothstep(0., 1., (xe - q.x) / (34. * (1. + 1.5 * blur)) + .5);
  }
  ${K.sway ? `
  ${K.persp ? `vec3 ha = HA * vec3(p, 1.); vec2 pa = ha.xy / ha.z${K.persp.b ? '; vec3 hb = HB * vec3(p, 1.); vec2 pb = hb.xy / hb.z' : ', pb = pa'};` : 'vec2 pa = p, pb = p;'}
  vec2 hw = vec2((pa.x - ${K.sway.x}.) / CW, 0.); hw.y = (pa.y - ${K.sway.top}. - SLOPE * (pa.x - ${K.sway.x}.)) / CH;
  vec2 wm = vec2(hw.x * CW, ${K.sway.rod === 'far' ? '(1. - hw.y)' : 'hw.y'} * CH) / 480.;                                    // 창에서의 자리(m): 왼쪽 기둥에서, 꼭대기에서
  vec2 veil = texture(uVeil, (wm - vec2(${VEIL.x0}, ${VEIL.y0})) / vec2(${VEIL.w}, ${VEIL.h})).rg; float cov = 1. - veil.g;
  vec4 mv = texture(uMove, wm * 480. / vec2(CW, CH)); float side = smoothstep(MID - .03, MID + .05, hw.x); vec2 mo = mix(mv.xy, mv.zw, side) * 480.;
  vec2 cq = pa - vec2(mo.x, SLOPE * mo.x ${K.sway.rod === 'far' ? '-' : '+'} mo.y) + side * ${K.sway.shift.toFixed(1)} * vec2(1., SLOPE);        // 구김과 올은 천에 붙어 천을 따라감. 창살 그림자는 창에 붙어 있으므로 안 움직임
  float cr = 2. * texture(uCloth, (uM0 * vec3(cq, 1.)).xy, uL0.y + blur${K.persp ? ' + .6 + 1.6 * clamp(hw.y, 0., 1.)' : ''}).r; cr = mix(1., cr, ${K.sway.weave.toFixed(2)} * cov);
  vec3 A = tap(uT0, uM0, uL0, pa, blur) * veil.r * cr * ${K.sway.bare ? `1.419 * mix(vec3(${K.sway.bare.map((v) => v.toFixed(3)).join(', ')}), vec3(1.), cov)` : '1.419'}, B = tap(uT1, uM1, uL1, pb, blur);
  A *= hem;
  ${K.fall ? `float fk = smoothstep(60., 940., p.y); vec3 fc = (1. - fk * vec3(0., .13, .26)) * smoothstep(24., 174., p.x) * (1. - smoothstep(930., 1075., p.y));
  A *= fc * mix(${K.fall[0].map((v) => v.toFixed(3)).join(', ')}, fk); B *= fc * mix(${K.fall[1].map((v) => v.toFixed(3)).join(', ')}, fk);` : ''}
  ` : K.shimmer ? `
  vec3 wa = warm(p);                                                     // 더운 공기에 굽은 만큼 옆자리의 빛이 와 닿고(xy), 모이면 밝고 풀리면 어두움(z)
  vec2 pw = clamp(p - wa.xy, vec2(1.), vec2(${ROOM_W - 1}., ${ROOM_H - 1}.));                    // 지도 밖을 읽으면 화면 맨 위에 어두운 틈이 생기므로 가장자리에서 멈춤
  vec3 A = tap(uT0, uM0, uL0, pw, blur) * (1. + .35 * wa.z), B = tap(uT1, uM1, uL1, pw, blur) * (1. + wa.z);
  ` : K.leaf ? `
  vec2 rs = vec2(${ROOM_W}., 1600.);                                    // 이 빛의 그림들은 방보다 아래로 더 김(유리 칸이 끝나는 데까지)
  vec3 S = texture(uT0, p / rs, blur).rgb; S *= S;                          // 위 칸의 창, 아래 칸의 유리, 그늘이 지는 자리 — 셋 다 창과 방에 붙어 있어 안 움직임
  // 잎: 가지째 천천히 흔들리고(uLf), 그 위에 자리마다 조금씩 다른 물결(rp)이 얹힘. 먼 잎과 가까운 잎이 따로 움직여서 틈이 저절로 열리고 닫힘
  vec2 rp = vec2(sin(p.y * .0071 + uLfP.x) + .6 * sin(p.x * .0113 - uLfP.y), .7 * sin(p.x * .0083 + uLfP.z) + .5 * sin(p.y * .0129 + uLfP.w));
  float big = texture(uT1, (p + uLf.xy + rp * uLfA.x) / rs, blur).r, fr = texture(uT1, (p + uLf.zw + rp.yx * uLfA.y) / rs, blur).b, nr = texture(uT1, (p + uLfN + rp * uLfA.z) / rs, blur).g;
  big *= big * 1.3; fr *= fr * 2.4; nr *= nr * 3.;
  float sun = S.r * big * (.32 + .38 * fr + .3 * nr);     // 창으로 든 햇빛 = 창 × 잎 사이
  float thru = S.r * ${K.leaf.thruK.toFixed(4)} * (1. - .6 * min(big, 1.)) * (.65 + .35 * fr);                  // 잎을 지나며 풀빛이 된 옅은 빛
  vec3 A = ${K.leaf.E.toFixed(3)} * (sun * vec3(${K.leaf.sun.map((v) => v.toFixed(3)).join(', ')}) + thru * vec3(${K.leaf.thru.map((v) => v.toFixed(3)).join(', ')})), B = ${K.leaf.E.toFixed(3)} * .8 * S.g * (.5 + .5 * fr) * mix(vec3(${K.leaf.glass.map((v) => v.toFixed(3)).join(', ')}), vec3(${K.leaf.glass2.map((v) => v.toFixed(3)).join(', ')}), smoothstep(.1, 2.3, fr));      // 유리빛: 바탕은 청록, 잎 틈으로 하늘이 비치는 데는 옅은 회청
  ${K.leaf.fill ? `float far = smoothstep(${K.leaf.fill.x[0].toFixed(1)}, ${K.leaf.fill.x[1].toFixed(1)}, p.x), away = max(far, smoothstep(${K.leaf.fill.y[0].toFixed(1)}, ${K.leaf.fill.y[1].toFixed(1)}, p.y)); float deepr = smoothstep(${(K.leaf.fill.u ?? [1000, 2100])[0].toFixed(1)}, ${(K.leaf.fill.u ?? [1000, 2100])[1].toFixed(1)}, p.x + .38 * p.y);      // far = 빛에서 먼 오른쪽 책상(왼쪽은 0 이라 그대로), away = 아래로 내렸을 때 나오는 왼쪽 아래까지
  ` : ''}
  ` : K.dim ? `
  vec3 A = vec3(0.), B = vec3(0.), dusk;
  {
    vec2 mq = p; mq.x += max(0., 1920. - uRes.x / uPx) * .5; vec3 bend = vec3(1.); vec2 dq = vec2(gl_FragCoord.x, uSz.y - gl_FragCoord.y) / uSz * uRes;
    for (int i = 0; i < NS; i++) {                                                                    // A4 종이의 약한 휨: 들린 자리는 낮은 노을 쪽을 봐서 아주 조금 밝고, 처진 자리는 조금 어두움
      if (i >= uShN) break;
      vec2 v = dq - uShA[i].xy, l = vec2(dot(uShB[i].xy, v), dot(uShB[i].zw, v)) / uShA[i].zw;
      if (l.x < 0. || l.y < 0. || l.x > 1. || l.y > 1.) continue;
      bend = 1. + ${K.dim.lift.toFixed(3)} * ((1. - smoothstep(0., .42, l.x)) * (.45 + .55 * l.y) + .35 * smoothstep(.55, 1., l.y) * (1. - .4 * l.x)) * vec3(1.3, .95, .8) - ${K.dim.dip.toFixed(3)} * smoothstep(.62, 1., l.x) * (1. - .5 * l.y);
    }
    ${K.dim.tail ? 'tailLight(uT0, mq, uRes.x / uPx + max(0., 1920. - uRes.x / uPx) * .5); ' : ''}dusk = onPaper(uT0, mq, bend * (1. - uEye));                                                      // 종이의 색. 책상 자리는 뒤쪽 층(dusk-desk.ts)이 더 가라앉힘
  }
  ` : 'vec3 A = tap(uT0, uM0, uL0, p, blur) * hem, B = tap(uT1, uM1, uL1, p, blur);'}
  vec3 air = texture(uAir, ${K.leaf ? 'p / rs' : 'ruv'}, blur * .7).rgb; air *= air;              // sqrt 로 담긴 값
  float occ = texture(uOcc, ruv).r;
  vec3 L0 = (A + B) * occ;
  float lit = clamp(max(L0.r, max(L0.g, L0.b)) * 2.5, 0., 1.);
  vec3 k = 1. - uDip * uCloud;                                           // 엷은 구름이 지날 때 빛마다 잦아드는 정도 (그늘은 그대로)
  vec3 L = (A * k.x${K.tint ? ` * vec3(${K.tint[0].map((v) => v.toFixed(3)).join(', ')})` : ''} + B * k.y${K.tint ? ` * vec3(${K.tint[1].map((v) => v.toFixed(3)).join(', ')})` : ''}) * occ;
  ${K.look ? `L *= vec3(${K.look.warm.map((v) => v.toFixed(3))});
  ` : ''}${K.halate ? `vec3 ha = texture(uAir, ${K.shimmer ? 'pw' : 'p'} / vec2(${ROOM_W}., ${ROOM_H}.), blur * .7).rgb;                     // 할레이션: 하얗게 날아간 빛이 필름 뒷면에서 되튀어 둘레로 붉게 번짐. 뭉친 빛과 함께 일렁이고 구름에 같이 잦아듦
  L += ha.g * ha.g * uAirK.y * vec3(${K.halate.map((v) => v.toFixed(3)).join(', ')}) * k.y${K.shimmer ? ' * (1. + wa.z)' : ''};
  ` : K.leaf ? `L += air.g * uAirK.y * vec3(${K.look.halo.map((v) => v.toFixed(3))}) * k.z;                              // 빛 둘레의 번짐
  ` : `L += air.g * uAirK.y * (1. - lit) * (1. - lit) * k.z${K.look ? ` * vec3(${K.look.halo.map((v) => v.toFixed(3))})` : ''};                  // 빛 둘레의 번짐 (빛이 든 곳은 그대로)
  `}L *= Il;
  float m = max(L.r, max(L.g, L.b));
  ${K.look && K.look.roll ? `L = (1. - exp(-${K.look.roll.toFixed(3)} * L)) / ${(1 - Math.exp(-K.look.roll)).toFixed(4)}; m = max(L.r, max(L.g, L.b));    // 필름처럼: 밝은 곳은 뚝 끊기지 않고 부드럽게 눕고, 중간 밝기는 조금 살아남
  ` : K.leaf ? `L = 1. - exp(-L);                                                      // 넘치는 빛은 뚝 끊기지 않고 하얗게 피어오름
  ` : ''}L = uKeepHue > .5 ? (m > 1. ? L / m : L) : min(L, vec3(1.));           // 넘치는 곳: 빛 색 유지 / 하얗게
  ${K.look && K.look.curve ? `L = pow(max(L, vec3(0.)), vec3(${K.look.curve.map((v) => v.toFixed(3)).join(', ')}));                                    // 색마다 다른 필름의 반응: 빛의 가장자리(반그림자)에 따뜻한 색이 돎
  ` : ''}  float d = uDeep * Tl * mix(uAmb.x, uAmb.y, smoothstep(0., 1., ${K.side === 'top' ? 'ruv.y * .75 + ruv.x * .25' : 'ruv.x * .85 + ruv.y * .15'}));   // 창에서 멀수록 그늘이 조금 깊음
  ${K.look ? `vec2 vc = (dp / vec2(uRes.x, min(uRes.y, uPx * ${ROOM_H}.)) - vec2(.5, .47)) * vec2(1.05, .95); d *= 1. + ${K.look.vig.toFixed(3)} * smoothstep(.3, .78, length(vc));   // 오래된 렌즈처럼 가장자리가 살짝 어두움` : ''}
  ${K.leaf ? `d *= mix(${K.leaf.fill ? `mix(${K.leaf.floor.toFixed(3)}, mix(${K.leaf.fill.k.toFixed(3)}, ${(K.leaf.fill.k2 ?? K.leaf.fill.k).toFixed(3)}, deepr), away)` : K.leaf.floor.toFixed(3)}, 1., S.b);                                   // 그늘은 빛 둘레에 가장 짙고, 먼 책상에는 옅게 이어짐(fill)
  ` : ''}vec3 sh = 1. - d * ${K.leaf && K.leaf.fill ? `mix(uShadeK, mix(vec3(${K.leaf.fill.shadeK.map((v) => v.toFixed(3)).join(', ')}), vec3(${(K.leaf.fill.shadeK2 ?? K.leaf.fill.shadeK).map((v) => v.toFixed(3)).join(', ')}), deepr), away * (1. - S.b))` : 'uShadeK'};
  vec3 c = ${K.dim ? 'mix(vec3(1.), dusk, Tl)' : 'sh + (1. - sh) * L'};
    ${K.flare ? `vec3 fsum = vec3(0.);                                                     // 렌즈에 비친 빛: 바탕보다 색마다 조금씩 더 밝게
  for (int i = 0; i < 4; i++) {
    if (i >= uFlN) break;
    vec2 fd = (p - uFlB[i].xy) / uFlB[i].z; float fa = uFlB[i].w, fc = cos(fa), fs = sin(fa); fd = vec2(fc * fd.x + fs * fd.y, fc * fd.y - fs * fd.x);
    if (abs(fd.x) < .5 && abs(fd.y) < .5) { vec3 fg = texture(uFlare, fd + .5, uFlC[i].w).rgb; fsum += fg * fg * uFlC[i].rgb; }
  }
  c *= 1. + uFl * .2 * fsum;
  ` : ''}${K.look ? 'c *= 1. + uFlick * Tl;                                                   // 장면마다 아주 조금 다른 노출' : ''}
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
  const TL = `clamp(uT * 1.3 - .3 * ${K.side === 'top' ? `clamp(p.y / ${ROOM_H}., 0., 1.)` : K.side === 'right' ? `(1. - p.x / ${ROOM_W}.)` : `p.x / ${ROOM_W}.`}, 0., 1.)`;
  // 종이 결은 종이에 붙어 있음: 이 화소가 어느 보고서 종이 위인지, 그 종이의 어디인지(l)를 구해서, 종이가 가만히 있을 때의 그 자리 결을 읽음.
  // 그래서 보고서가 들리고 기울어도(마우스를 올릴 때) 결이 종이와 함께 움직임. 가만히 있을 때는 화소 그대로(뭉개짐 없음). 종이가 움직일 때만 다시 계산해 bakeTex 에 담아 둠: r = 종이 결, g = 보고서 위인지, b = 제자리에 박힌 필름 알갱이
  const BAKE = `#version 300 es
precision highp float; precision highp int;
#define NS ${NS}
uniform vec2 uRes; uniform sampler2D uPap; uniform vec4 uShA[NS], uShB[NS]; uniform vec2 uShO[NS]; uniform int uShN, uGZ;
out vec4 o;
void main(){
  vec2 dp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float sm = uShN < 0 ? 1. : 0.; vec2 tq = dp;
  for (int i = 0; i < NS; i++) {
    if (i >= uShN) break;
    vec2 v = dp - uShA[i].xy, l = vec2(dot(uShB[i].xy, v), dot(uShB[i].zw, v));
    float m = clamp(min(min(l.x, uShA[i].z - l.x), min(l.y, uShA[i].w - l.y)) + .5, 0., 1.);
    if (m > sm) { sm = m; tq = l + uShO[i]; }
  }
  ivec2 ps = textureSize(uPap, 0);
  float tooth = texelFetch(uPap, clamp(ivec2(floor(vec2(tq.x, uRes.y - tq.y))), ivec2(0), ps - 1), 0).r - .50196;
  o = vec4(sm * tooth + .50196, sm, texelFetch(uPap, (ivec2(gl_FragCoord.xy) / uGZ) % ps, 0).b, 1.);
}`;
  const ffull = (withPaper) => `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes, uGM; uniform float uPx, uT, uDeep, uGrain, uSeed; uniform vec3 uPaper, uFilm; uniform ivec3 uGO;
uniform sampler2D uSoft, uBake, uPap;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uPx; float Tl = ${TL};
  ${withPaper ? `vec4 bk = texelFetch(uBake, ivec2(gl_FragCoord.xy), 0);
  vec3 c = texture(uSoft, gl_FragCoord.xy / uRes).rgb;
  c *= 1. + uPaper.x * Tl * (bk.r - .50196) * 16.;                         // 종이 결 (빛이 들수록 드러남)
  // 필름 그레인: 미리 계산해 둔 두 장을 uGM 비율로 섞고 uGO 만큼 밀어서 읽음(장면마다 다른 알갱이). 밝은 곳일수록 옅게, 보고서 위에서는 덜
  ivec2 gi = ivec2(gl_FragCoord.xy) / uGO.z + uGO.xy, gs = ivec2(uRes); gi -= gs * ivec2(greaterThanEqual(gi, gs));
  vec2 gg = texelFetch(uPap, gi, 0).ba - .50196;
  float fl = uFilm.x * Tl * (${K.filmHi ? `${K.filmHi.toFixed(2)} + ${(1 - K.filmHi).toFixed(2)}` : '.2 + .8'} * (1. - max(c.r, max(c.g, c.b)))) * mix(1., uFilm.y, bk.g);
  ${K.filmLive ? `c *= 1. + fl * 8. * (${Math.sqrt(1 - K.filmLive ** 2).toFixed(4)} * (bk.b - .50196) + ${K.filmLive.toFixed(4)} * dot(gg, uGM));      // 제자리에 박힌 알갱이 + 장면마다 바뀌는 알갱이` : 'c *= 1. + fl * 8. * dot(gg, uGM);'}` : 'vec3 c = texture(uSoft, gl_FragCoord.xy / uRes).rgb;'}
  if (uGrain > 0.) c += (hash(gl_FragCoord.xy) - .5) * uGrain * .05 * uDeep * Tl;
  o = vec4(clamp(c, 0., 1.), 1.);
}`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  // 그래픽 장치에 한꺼번에 맡겨 두고(begin) 다 될 때까지 기다렸다가 씀: 다음 빛을 준비하는 동안 지금 켜진 빛이 멈칫하지 않게
  const begun = new Map(), par = gl.getExtension('KHR_parallel_shader_compile');
  const begin = (fs) => {
    if (begun.has(fs)) return; const pr = gl.createProgram(), sh = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); gl.attachShader(pr, x); return x; });
    gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr); begun.set(fs, { pr, sh });
  };
  const build = (fs) => {
    begin(fs); const { pr, sh } = begun.get(fs);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(sh.map((x) => gl.getShaderInfoLog(x)).join('') || gl.getProgramInfoLog(pr));
    return pr;
  };
  // 종이 결은 한 번만 계산해서 캔버스 크기의 그림(paperTex)에 담아 두고, 그릴 때는 거기서 읽기만 함(창 크기가 바뀌면 다시 계산).
  // 그래서 빛이 드는 움직임이 결 때문에 무거워지지 않음. 결 계산을 못 하는 그래픽 장치에서는 결 없이(깨끗한 판처럼) 그림.
  let paperProg = null, paperKey = '', UP = {};
  const paperTex = gl.createTexture(), paperFbo = gl.createFramebuffer();
  const PAPER = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform vec3 uPaper;
out vec4 o;
${PAPER_GLSL}
void main(){                                                              // R = 종이 결, B·A = 필름 그레인 (어디가 보고서인지는 그릴 때 정함)
  vec2 dp = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float t = paper(dp);
  o = clamp(vec4(t / 16., 0., film / 8.) + .5, 0., 1.);
}`;
  for (const fs of [...(K.paper ? [PAPER, BAKE] : []), fsrc(), ffull(!!K.paper)]) begin(fs);
  if (par) while ([...begun.values()].some((x) => !gl.getProgramParameter(x.pr, par.COMPLETION_STATUS_KHR))) await new Promise((r) => setTimeout(r, 25));
  if (K.paper) try {
    paperProg = build(PAPER);
    UP = { uRes: gl.getUniformLocation(paperProg, 'uRes'), uPaper: gl.getUniformLocation(paperProg, 'uPaper') };
  } catch (e) { console.warn('종이 결 없이 그립니다:', e); paperProg = null; }
  let bakeProg = null, bakeKey = '';
  if (paperProg) try { bakeProg = build(BAKE); } catch (e) { console.warn('종이 결 없이 그립니다:', e); paperProg = null; }
  const prog = build(fsrc()), full = build(ffull(!!paperProg)), locs = (pr, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(pr, n)]));
  const UF = locs(full, ['uRes', 'uGM', 'uPx', 'uT', 'uDeep', 'uGrain', 'uSeed', 'uPaper', 'uFilm', 'uGO', 'uSoft', 'uBake', 'uPap']), UB = bakeProg ? locs(bakeProg, ['uRes', 'uPap', 'uShA', 'uShB', 'uShO', 'uShN', 'uGZ']) : {};
  // 성긴 빛 그림(색마다 10비트라 부드러운 빛에 층이 지지 않음)과, 종이 결·박힌 알갱이를 담아 두는 그림
  const softTex = gl.createTexture(), softFbo = gl.createFramebuffer(), bakeTex = gl.createTexture(), bakeFbo = gl.createFramebuffer(); let softW = 0, softH = 0, softSize = '';
  function sizeTargets() {
    const key = cv.width + 'x' + cv.height; if (key === softSize) return; softSize = key; bakeKey = '';
    const r = dpr >= 1.3 ? 0.4 : 0.5; softW = Math.ceil(cv.width * r); softH = Math.ceil(cv.height * r);
    for (const [t, f, unit, lin] of [[softTex, softFbo, 10, true], [bakeTex, bakeFbo, 11, false]]) {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      if (lin) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB10_A2, softW, softH, 0, gl.RGBA, gl.UNSIGNED_INT_2_10_10_10_REV, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const q of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, q, lin ? gl.LINEAR : gl.NEAREST); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ['uRes', 'uSz', 'uPx', 'uT0', 'uT1', 'uOcc', 'uM0', 'uM1', 'uL0', 'uL1', 'uT', 'uDeep', 'uGrain', 'uSeed', 'uKeepHue', 'uShadeK', 'uAir', 'uAirK', 'uAmb', 'uCloud', 'uHem', 'uDip', 'uPaper', 'uPap', 'uFilm', 'uGO', 'uGM', 'uShA', 'uShB', 'uShO', 'uShN', 'uCloth', 'uFlick', 'uWarm', 'uBend', 'uFlare', 'uFl', 'uFlB', 'uFlC', 'uFlN', 'uVeil', 'uMove', 'uLf', 'uLfN', 'uLfP', 'uLfA', 'uEye', 'uLit', 'uTail', 'uReach', 'uAge']) U[n] = gl.getUniformLocation(prog, n);

  // 진짜 천 (70·2번). 바람과 천을 초당 72번 계산하고, 그릴 때마다 천을 지난 빛을 새로 그림
  let veil = null, breeze = null, cloths = [];
  if (K.sway) {
    const C = K.sway.cloth; breeze = makeWind();
    cloths = C.panels.map((p) => makeCloth({ ...p, len: C.len, pitch: C.pitch, depth: C.depth, wind: C.wind }, breeze.W));
    veil = makeVeil(gl, (vs, fs) => { const pr = gl.createProgram(); gl.attachShader(pr, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); return pr; }, cloths, { sun: C.sun, ray: C.ray, depth: C.shade, blur: C.blur, win: [K.sway.w / 480, K.sway.h / 480], span: C.panels.map((p) => [p.x0, p.x1, -0.05, C.len]) });
    gl.useProgram(prog);
  }
  const stepCloth = (sec) => { const n = Math.max(1, Math.min(18, Math.round(sec * 72))), h = (Math.min(0.25, sec) * K.sway.cloth.slow) / n; for (let i = 0; i < n; i++) { breeze.step(h); for (const c of cloths) c.step(h); } for (const c of cloths) c.settle(); };
  // 잎 (14번). 바람(커튼과 같은 바람)이 가지를 밀면 가지는 용수철처럼 휘었다 돌아오며 제 박자로 흔들림. 무거운 가지는 느리게, 잔가지는 빠르게
  let leaf = null;
  if (K.leaf) {
    breeze = makeWind(); const P2 = 2 * Math.PI, spring = (hz, z) => ({ x: 0, v: 0, w: P2 * hz, z });
    leaf = { s: [spring(0.12, 0.42), spring(0.16, 0.4), spring(0.22, 0.38), spring(0.27, 0.36), spring(0.33, 0.34), spring(0.4, 0.34)], ph: [0.4, 1.9, 3.1, 5], amp: 0.4 };
  }
  const stepLeaf = (sec) => {
    const n = Math.max(1, Math.min(12, Math.round(sec * 48))), h = Math.min(0.25, sec) / n;
    for (let i = 0; i < n; i++) {
      breeze.step(h); const u = breeze.W.u;
      leaf.s.forEach((s, j) => { const push = breeze.W.at(0.35 * j, 0.2 * j) - 0.474; s.v += (s.w * s.w * (push - s.x) - 2 * s.z * s.w * s.v) * h; s.x += s.v * h; });      // 0.474 = 평소 바람에 이미 휘어 있는 만큼(한 시간 평균이 0 이 되는 값: 빛의 평균 자리가 한쪽으로 밀리지 않게)
      leaf.amp += (0.25 + 0.9 * u - leaf.amp) * h * 1.1; const f = [0.7, 0.55, 0.85, 0.62]; for (let j = 0; j < 4; j++) leaf.ph[j] = (leaf.ph[j] + h * f[j] * (0.35 + 1.3 * u)) % (2 * Math.PI);
    }
  };
  const desk = K.dim ? makeDesk(K.dim, BASE) : null;                                // 종이 뒤에 까는 책상 면
  let eveT = 0;                                                             // 저녁 하늘의 시계(초)
  let heard = false;                         // heard = 소리와 함께 켰는지(차 소리도 그때만)
  const s01 = (v) => { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); };
  // 후미등: c = 이 차의 시계(초, 0 에서 소리가 시작), a 세기, v 빠르기(소리의 높낮이도 아주 조금 바뀜 → 같은 녹음도 매번 조금 다르게)
  const TAIL = K.dim?.tail; let tail = null, bag = [], lastCar = '';
  const sounds = new Map(), getSound = (n) => { if (!sounds.has(n)) sounds.set(n, fetch(`${BASE}light/${n}.mp3`).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null)); return sounds.get(n); };      // 못 읽으면 소리만 빠짐
  function nextCar(first) {                             // 다섯 대가 섞인 차례로 한 번씩 다 지나간 뒤에 다시 섞음. 방금 지나간 차가 바로 또 오지 않게
    if (!bag.length) { bag = TAIL.cars.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((c) => c[1]); if (bag[0][0] === lastCar) bag.push(bag.shift()); }
    const [file, pass, len, a, v] = bag.shift(), near = first ? 1 : 0.72 + 0.33 * Math.random(), rate = 0.95 + 0.1 * Math.random(); lastCar = file; getSound(file);
    const wait = first ? TAIL.first - pass[0] / rate : Math.min(TAIL.gap[2], TAIL.gap[0] - TAIL.gap[1] * Math.log(1 - Math.random()));
    return { file, pass: pass.map((p) => p / rate), end: len / rate + 1, a: a * near, v: v * rate, rate, loud: TAIL.loud * (0.35 + 0.65 * near), c: -wait };
  }
  if (TAIL) { try { lastCar = sessionStorage.getItem('light-car') || ''; } catch {} }
  function stepTail(sec) {
    const was = tail.c; tail.c += sec;
    if (was < 0 && tail.c >= 0) { try { sessionStorage.setItem('light-car', tail.file); } catch {} if (heard) playCar(tail); }
    if (tail.c > tail.end) tail = nextCar(false);
  }
  // 111번: 녹음의 크기 → 불빛. env 를 부드럽게 이어 읽음
  const loudAt = (c) => { const e = TAIL.env[tail.file], f = Math.max(0, Math.min(e.length - 1.001, (c * tail.rate) / 0.25)), i = Math.floor(f), v = (j) => parseInt(e[Math.max(0, Math.min(e.length - 1, j))], 36) / 35, u = f - i, s = u * u * (3 - 2 * u); return v(i) + (v(i + 1) - v(i)) * s; };
  const ageNow = () => ageAt(K.dim, eveT, reduce.matches);                                // 이어지는 빛이 지금 어디쯤인지
  function passNow() {                                   // 지금 지나가는 차의 [붉은빛, 그 높이, 살구빛, 그 높이, 닿는 폭 둘]
    if (!tail || reduce.matches) return [0, 400, 0, 400, 300, 300];
    const E = tail.c > 0 && tail.c < tail.end - 1 ? loudAt(tail.c) ** 1.25 : 0, { k, headK, deep: [d0, d1] } = { k: between(K.dim, ageNow(), (l) => l.tail.k), headK: between(K.dim, ageNow(), (l) => l.tail.headK), deep: between(K.dim, ageNow(), (l) => l.tail.deep) }; let red = 0, amb = 0, ur = 9, ua = 9;
    for (const p of tail.pass) {
      const u = (tail.c - p) * tail.v, a = (1 - s01((u + 0.12) / 0.5)) * Math.exp(-((Math.min(0, u) / 3) ** 2)), r = s01((u + 0.2) / 0.6) * Math.exp(-((Math.max(0, u) / 3.4) ** 2));
      if (a > amb) { amb = a; ua = Math.max(0, -u); } if (r > red) { red = r; ur = Math.max(0, u); }
    }
    const near = (u, w) => 1 / (1 + (u / w) ** 2), dr = near(ur, 1.3), da = near(ua, 1.2);      // 창에 가까울수록 빛이 방 안으로 깊이 듦
    return [k * tail.a * E * red, 330 + 330 * dr, headK * tail.a * E * amb, 250 + 390 * da, d0 + (d1 - d0) * 0.55 * dr, d0 + (d1 - d0) * da];
  }
  let playing = null;
  async function playCar(car) {
    try {
      let b = await getSound(car.file); if (b instanceof ArrayBuffer) { b = await ac.decodeAudioData(b.slice(0)); sounds.set(car.file, Promise.resolve(b)); }
      if (!b || !isOpen || tail !== car) return;
      const t = ac.currentTime, s = ac.createBufferSource(), g = ac.createGain(), pan = ac.createStereoPanner(), at = car.pass[0] - car.c; s.buffer = b; s.playbackRate.value = car.rate; g.gain.value = car.loud;
      pan.pan.setValueAtTime(-0.05, t); pan.pan.linearRampToValueAtTime(0.2, t + Math.max(0.1, at)); pan.pan.linearRampToValueAtTime(0.45, t + Math.max(0.1, at) + 3);      // 붉은 쪽(오른쪽)으로 멀어짐
      s.connect(g).connect(pan).connect(master); s.start(t, Math.max(0, car.c * car.rate)); playing = g; s.onended = () => { if (playing === g) playing = null; };
    } catch {}
  }
  // 방 좌표 → 그림 좌표(0~1): 가운데·폭·각도·가로 늘이기 (열 우선 mat3)
  const mats = K.layers.map((l) => {
    const th = (l.rot * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
    const W = l.w * l.str, H = l.w * (l.h0 / l.w0);
    const a = c / W, b = s / W, d = -s / H, e = c / H;
    return new Float32Array([a, d, 0, b, e, 0, -(a * l.x + b * l.y) + 0.5, -(d * l.x + e * l.y) + 0.5, 1]);
  });

  const texs = [], occTex = gl.createTexture(), airTex = gl.createTexture();
  let ready = false, loading = null;
  function texParams(mip) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  }
  async function loadAir() {
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, airTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0])); texParams(false);
    if (!K.air) return;
    const img = new Image(); img.src = `${BASE}light/${K.air}.webp`;
    try { await img.decode(); } catch { return; }       // 이 그림이 없어도 빛 자체는 그대로 들어옴(더한 것만 빠짐)
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, airTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); texParams(true);
  }
  const clothTex = gl.createTexture();
  async function loadCloth() {                          // 천의 주름·올. 못 읽으면 결 없는 천으로(값 0.5 = 보통)
    if (!K.sway) return;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, clothTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128])); texParams(false);
    const img = new Image(); img.src = `${BASE}light/${K.sway.file}.webp`;
    try { await img.decode(); } catch { return; }
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, clothTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); texParams(true);
  }
  const flareTex = gl.createTexture();
  async function loadFlare() {                          // 푸른 반점. 못 읽으면 반점만 빠짐
    if (!K.flare) return;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, flareTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0])); texParams(false);
    const img = new Image(); img.src = `${BASE}light/${K.flare.file}.webp`;
    try { await img.decode(); } catch { return; }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, flareTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); texParams(true);
  }
  function load() {
    if (TAIL && !tail) tail = nextCar(true);              // 첫 차의 소리는 빛의 그림과 같이 미리 받아 둠(늦어도 빛은 기다리지 않음)
    if (!loading) loading = Promise.all([desk?.load(), loadAir(), loadCloth(), loadFlare(), ...K.layers.map(async (l, i) => {
      const img = new Image(); img.src = `${BASE}light/${l.file}.webp`; await img.decode();
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D); texParams(true);
      texs[i] = t;
    })]).then(() => { ready = true; buildOcclusion(); });
    return loading;
  }

  // 책상 위 물건이 빛을 가림 (기존 햇빛과 같게: 물건 자리 + 떠 있는 높이만큼 비켜 난 그림자)
  const LIFTED = [['.reports .report[data-mode="cover"] .report__pages', 5], ['.reports .book .book__lift', 18]];
  const SHDIR = K.side === 'top' ? [0.07, 0.7] : K.side === 'right' ? [-0.6, 0.38] : [0.6, 0.38];
  let scale = 1, dpr = 1;
  // 보고서(A4 종이)의 자리와 움직임. 종이 결을 종이에만, 종이에 붙여서 얹으려고 종이의 세 귀퉁이(왼쪽 위·오른쪽 위·왼쪽 아래)에
  // 보이지 않는 표식을 두고 그 자리를 읽음. 표식은 종이 안에 있어서 종이가 들리든 기울든 줄어들든 같이 움직임(크기 0, 배치에 영향 없음).
  const sheets = [];
  const shA = new Float32Array(NS * 4), shB = new Float32Array(NS * 4), shO = new Float32Array(NS * 2);
  let shN = 0, trackUntil = 0;
  function markSheets() {                               // 켤 때·창 크기가 바뀔 때: 어떤 종이들이 있는지
    sheets.length = 0;
    if (!paperProg || !K.sheetOnly) return;
    for (const el of document.querySelectorAll('.reports .report .sheet')) {
      if (sheets.length >= NS) break;
      if (!el.offsetWidth) continue;
      if (!el._lightMarks) el._lightMarks = [[0, 0], [1, 0], [0, 1]].map(([u, v]) => {
        const m = document.createElement('i'); m.setAttribute('aria-hidden', 'true');
        m.style.cssText = `position:absolute;left:${u * 100}%;top:${v * 100}%;width:0;height:0;margin:0;padding:0;border:0;pointer-events:none;visibility:hidden`;
        el.append(m); return m;
      });
      sheets.push({ marks: el._lightMarks, key: '', anchor: null });
    }
    trackSheets(true);
  }
  function trackSheets(reanchor) {                      // 종이들이 지금 어디에 어떻게 놓였는지. 달라졌으면 true
    let changed = false, n = 0;
    for (const s of sheets) {
      const p = s.marks.map((m) => { const r = m.getBoundingClientRect(); return [(r.left + scrollX) * dpr, (r.top + scrollY) * dpr]; });
      const key = p.map((q) => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join();
      if (key !== s.key || reanchor) { s.key = key; s.p = p; changed = true; }
      const [tl, tr, bl] = s.p;
      let ex = [tr[0] - tl[0], tr[1] - tl[1]], ey = [bl[0] - tl[0], bl[1] - tl[1]];
      const w = Math.hypot(ex[0], ex[1]), h = Math.hypot(ey[0], ey[1]);
      if (w < 1 || h < 1) continue;
      ex = [ex[0] / w, ex[1] / w]; ey = [ey[0] / h, ey[1] / h];
      const flat = Math.abs(ex[0] - 1) < 1e-4 && Math.abs(ex[1]) < 1e-4 && Math.abs(ey[0]) < 1e-4 && Math.abs(ey[1] - 1) < 1e-4;
      if (flat) { ex = [1, 0]; ey = [0, 1]; }
      // 결 그림에서 이 종이가 시작하는 자리(anchor): 처음 본 자리. 반듯이 놓여 있을 때는 화소가 정확히 맞도록 화소 한 칸 안에서만 다시 맞춤
      if (!s.anchor || reanchor) s.anchor = [tl[0], tl[1]];
      else if (flat) s.anchor = [tl[0] - Math.round(tl[0] - s.anchor[0]), tl[1] - Math.round(tl[1] - s.anchor[1])];
      const det = ex[0] * ey[1] - ey[0] * ex[1];
      shA.set([tl[0], tl[1], w, h], n * 4); shB.set([ey[1] / det, -ey[0] / det, -ex[1] / det, ex[0] / det], n * 4); shO.set(s.anchor, n * 2); n++;
    }
    if (n !== shN) { shN = n; changed = true; }
    return changed;
  }
  // 보고서에 마우스가 오르내릴 때(들리는 움직임이 시작될 때) 잠깐 동안 매 장면 종이 자리를 다시 읽음
  function watchSheets() { if (!sheets.length || T <= 0) return; trackUntil = performance.now() + 600; kick(); }
  if (K.sheetOnly) for (const ev of ['pointerover', 'pointerout', 'transitionrun', 'transitionend', 'transitioncancel']) document.addEventListener(ev, watchSheets, { passive: true });
  function buildOcclusion() {
    if (!ready) return; if (desk) { desk.shade(); dirty = true; kick(); return; }
    const CW = 960, CH = 540, c = document.createElement('canvas'); c.width = CW; c.height = CH;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, CW, CH);
    const k = 1 / (scale * 2), boxes = [];
    for (const [sel, lift] of LIFTED) document.querySelectorAll(sel).forEach((el) => {
      const r = el.getBoundingClientRect(); if (!r.width) return;
      const ds = r.width / (el.offsetWidth || r.width);
      boxes.push({ l: (r.left + scrollX) * k, t: (r.top + scrollY) * k, w: r.width * k, h: r.height * k, ox: SHDIR[0] * lift * ds * k, oy: SHDIR[1] * lift * ds * k });
    });
    x.fillStyle = '#000'; for (const b of boxes) x.fillRect(b.l + b.ox, b.t + b.oy, b.w, b.h);
    x.fillStyle = '#fff'; for (const b of boxes) x.fillRect(b.l, b.t, b.w, b.h);
    x.filter = 'blur(0.6px)'; x.drawImage(c, 0, 0); x.filter = 'none';
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, occTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c); texParams(false);
    dirty = true; kick();
  }

  let T = 0, isOpen = false, anims = [], dirty = true, running = false, cloud = 0, cloudAt = 0, openedAt = 0, frozen = false;
  // 필름 그레인: 영화 필름은 장면마다 알갱이가 다름. 미리 계산한 두 장을 매번 다른 비율로 섞고 다른 자리로 밀어서 새 알갱이를 만듦
  let gOff = [0, 0], gMix = K.filmLive ? [0, 1] : [1, 0], grainAt = 0;      // 박힌 알갱이(첫째 장)와 겹치지 않게, 멈춰 있을 때는 둘째 장을 읽음
  const filmOn = () => !!(paperProg && K.film);
  function newGrain() { const a = Math.random() * 2 * Math.PI; gOff = [(Math.random() * cv.width) | 0, (Math.random() * cv.height) | 0]; gMix = [Math.cos(a), Math.sin(a)]; }
  // 장면마다 조금 다른 노출: 떨지 않고 몇 초에 걸쳐 숨 쉬듯 (표준편차 약 1). 커튼과 바람은 cloth.ts
  let flick = 0;
  const breath = () => { flick = 0.985 * flick + 0.17 * (Math.random() + Math.random() + Math.random() - 1.5) * 2; };
  // 더운 공기의 시계. 물결마다 세기가 저마다 천천히 오르내려서(20~45초) 어떤 때는 거의 잔잔함
  let warmT = 0;
  const warmNow = () => WARM.flatMap((w, i) => {
    const t = warmT * K.shimmer[2], P = 2 * Math.PI, grow = Math.min(1, t / 4);      // 켠 뒤 4초에 걸쳐 서서히 일기 시작
    const g = 0.62 + 0.38 * Math.sin((P * t) / (19 + 5.3 * i) + 1.7 * i);
    return [(w.w * t + 2.4 * i * i + 0.7 * Math.sin((P * t) / (17 + 3.1 * i) + i)) % (P * 2), reduce.matches ? 0 : K.shimmer[0] * g * grow];
  });
  // 반점은 창빛이 렌즈에 비친 것이므로 창빛을 따라감: 빛이 다 들 무렵 떠오르고, 엷은 구름이 지나면 옅어지고, 더운 공기에 창빛이 일렁이면 같이 조금 밝아졌다 어두워짐
  const flareNow = () => {
    const u = Math.max(0, Math.min(1, (T - 0.55) / 0.45)), w = K.shimmer ? warmNow() : [];
    let z = 0; WARM.forEach((v, i) => { if (w.length) z += Math.sin(v.k[0] * 1612 + v.k[1] * 30 - w[2 * i]) * w[2 * i + 1]; });
    return u * u * (3 - 2 * u) * (1 - 0.6 * cloud) * (1 + 0.09 * z);
  };
  // 엷은 구름: 대부분은 0(맑음), 가끔 몇 초 동안 천천히 올랐다 내려옴. 켠 직후에는 맑게 시작
  function cloudNow(now) {
    const t = (now - openedAt) / 1000 + 146.5;   // 이 자리에서 시작: 켠 뒤 20초쯤은 맑다가 엷은 구름이 한 번(10초쯤) 지나감
    const n = 0.5 + 0.5 * (0.5 * Math.sin((2 * Math.PI * t) / 31 - 2.2) + 0.3 * Math.sin((2 * Math.PI * t) / 47 + 3.6) + 0.2 * Math.sin((2 * Math.PI * t) / 13.7 + 4.4));
    const u = Math.max(0, Math.min(1, (n - 0.64) / 0.3)); return u * u * (3 - 2 * u);
  }
  function renderPaper(key) {
    paperKey = key;
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, paperTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cv.width, cv.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, paperFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, paperTex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) {
      gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(paperProg);
      gl.uniform2f(UP.uRes, cv.width, cv.height); gl.uniform3fv(UP.uPaper, K.paper);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else { console.warn('종이 결 없이 그립니다 (framebuffer)'); paperProg = null; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(prog);
  }
  function draw(grainOnly = false) {                      // grainOnly: 빛은 그대로이고 필름 알갱이만 바뀐 장면
    if (!ready) return;
    cv.style.display = T > 0 ? 'block' : 'none';
    if (desk && !grainOnly) desk.draw(T, lit(K.dim, reduce.matches ? 0 : eveT), passNow(), ageNow());
    if (T <= 0) { dirty = false; return; }
    const fresh = softSize !== cv.width + 'x' + cv.height; sizeTargets(); const gz = dpr >= 1.75 ? 2 : 1;      // 화소가 아주 잔 화면에서는 알갱이를 두 화소 크기로
    if (paperProg) {
      const key = cv.width + 'x' + cv.height + '/' + K.paper[1] + '/' + K.paper[2];
      if (key !== paperKey) { renderPaper(key); bakeKey = ''; }
    }
    if (paperProg) {
      const n = K.sheetOnly ? shN : -1, key = n + '/' + gz + '/' + shA.join() + shB.join() + shO.join();
      if (key !== bakeKey) {
        bakeKey = key; gl.useProgram(bakeProg); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, paperTex); gl.uniform1i(UB.uPap, 6); gl.uniform2f(UB.uRes, cv.width, cv.height); gl.uniform1i(UB.uGZ, gz);
        gl.uniform4fv(UB.uShA, shA); gl.uniform4fv(UB.uShB, shB); gl.uniform2fv(UB.uShO, shO); gl.uniform1i(UB.uShN, n);
        gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFbo); gl.viewport(0, 0, cv.width, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }
    if (!grainOnly || fresh) drawSoft();
    const still = filmOn() && K.film[2] > 0 && reduce.matches;   // 움직임 줄이기: 알갱이를 멈추고, 멈춘 알갱이는 더 잘 보이니 세기도 멈춘 판만큼
    gl.useProgram(full); gl.viewport(0, 0, cv.width, cv.height);
    gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, softTex); gl.uniform1i(UF.uSoft, 10);
    if (paperProg) { gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, bakeTex); gl.uniform1i(UF.uBake, 11); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, paperTex); gl.uniform1i(UF.uPap, 6); }
    gl.uniform2f(UF.uRes, cv.width, cv.height); gl.uniform1f(UF.uPx, scale * dpr); gl.uniform1f(UF.uT, T); gl.uniform1f(UF.uDeep, K.deep); gl.uniform1f(UF.uGrain, filmOn() ? 0 : K.grain); gl.uniform1f(UF.uSeed, 3.7);      // 필름 그레인이 있으면 예전 입자는 뺌(둘이 겹치면 거칠어짐). 입자는 고정(빛이 숨 쉴 때 지글거리지 않게)
    gl.uniform3fv(UF.uPaper, paperProg ? K.paper : [0, 0, 1]);
    gl.uniform3fv(UF.uFilm, filmOn() ? [K.film[0] * (still && !K.filmLive ? FILM_STILL / FILM_LIVE : 1), K.film[1], K.film[2]] : [0, 0, 0]);
    gl.uniform3i(UF.uGO, gOff[0], gOff[1], gz); gl.uniform2f(UF.uGM, gMix[0], gMix[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    dirty = false;
  }
  function drawSoft() {                                 // ① 부드러운 빛·그늘·천
    if (veil) veil.render();
    gl.useProgram(prog); gl.bindFramebuffer(gl.FRAMEBUFFER, softFbo);
    if (veil) { gl.uniform1i(U.uVeil, 8); gl.uniform1i(U.uMove, 9); }
    gl.viewport(0, 0, softW, softH); gl.uniform2f(U.uSz, softW, softH);
    gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform1f(U.uPx, scale * dpr);
    K.layers.forEach((l, i) => {
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texs[i]); gl.uniform1i(U['uT' + i], i);
      gl.uniformMatrix3fv(U['uM' + i], false, mats[i]); gl.uniform2f(U['uL' + i], l.s, l.soft);
    });
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, occTex); gl.uniform1i(U.uOcc, 4);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, airTex); gl.uniform1i(U.uAir, 5);
    const ak = K.air ? K.airK : [0, 0], am = K.amb || [1, 1];
    gl.uniform2f(U.uAirK, ak[0] * AIR_UNIT, ak[1] * AIR_UNIT); gl.uniform2f(U.uAmb, am[0], am[1]); gl.uniform1f(U.uCloud, cloud);
    gl.uniform1f(U.uHem, K.layers[0].hem ? 1 : 0); gl.uniform3fv(U.uDip, K.dip || [0, 0, 0]);
    gl.uniform1f(U.uT, T); gl.uniform1f(U.uDeep, K.deep);
    gl.uniform1f(U.uKeepHue, K.keepHue ? 1 : 0);
    gl.uniform3fv(U.uShadeK, K.shadeK);
    if (K.sway) { gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, clothTex); gl.uniform1i(U.uCloth, 7); }
    if (leaf) {                                          // 바람은 창을 따라(화면 세로) 불고, 가지가 내려앉은 만큼은 빛이 뻗는 쪽(가로)으로 옮겨 감
      const s = leaf.s.map((q) => q.x), a = K.leaf.sway, m = reduce.matches ? 0 : 1;
      gl.uniform4f(U.uLf, m * a[0] * (0.9 * s[1] + 0.5 * s[0]), m * a[0] * 1.6 * s[0], m * a[1] * (1.1 * s[3] - 0.4 * s[0]), m * a[1] * 1.7 * s[2]); gl.uniform2f(U.uLfN, m * a[2] * (1.1 * s[5] + 0.6 * s[1]), m * a[2] * 1.7 * s[4]);
      gl.uniform4fv(U.uLfP, leaf.ph); gl.uniform3f(U.uLfA, 7 * leaf.amp, 8 * leaf.amp, 8 * leaf.amp);
    }
    if (TAIL) setTail(gl, U, passNow());
    if (K.dim) gl.uniform1f(U.uAge, ageNow());
    if (K.dim) { const t = Math.max(0, eveT - 1.2); gl.uniform4fv(U.uLit, lit(K.dim, reduce.matches ? 0 : eveT)); gl.uniform1f(U.uEye, reduce.matches ? 0 : K.dim.eye * (1 - Math.exp(-t / 1.1)) * Math.exp(-t / 5.5) * 1.6); gl.uniform4fv(U.uShA, shA); gl.uniform4fv(U.uShB, shB); gl.uniform1i(U.uShN, shN); }
    if (K.shimmer) { gl.uniform2fv(U.uWarm, warmNow()); gl.uniform1f(U.uBend, K.shimmer[1]); }
    if (K.flare) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, flareTex); gl.uniform1i(U.uFlare, 3); gl.uniform1f(U.uFl, flareNow()); const F = K.flare.spots; gl.uniform1i(U.uFlN, F.length); if (F.length) gl.uniform4fv(U.uFlB, F.flatMap((f) => [f[0], f[1], f[2], (f[7] * Math.PI) / 180])); if (F.length) gl.uniform4fv(U.uFlC, F.flatMap((f) => [f[3] * f[4], f[3] * f[5], f[3] * f[6], f[8]])); }
    if (K.look) gl.uniform1f(U.uFlick, reduce.matches ? 0 : K.look.flick * flick);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function fit() {
    if (!isOpen && T <= 0) return;                      // 꺼져 있을 땐 맞출 것이 없음. 켤 때(그리고 켜진 채 창 크기가 바뀔 때) 맞춤
    const de = document.documentElement, vw = de.clientWidth, vh = innerHeight;
    scale = Math.max(vw / ROOM_W, vh / ROOM_H);
    // 캔버스 크기 = 방 전체가 아니라 페이지에 실제로 있는 만큼. 방이 화면보다 넓어도(세로로 긴 화면) 가로 스크롤을 만들지 않고,
    // 페이지가 방보다 길어도 그늘이 중간에서 끊기지 않게. 캔버스를 잠깐 빼고 페이지 본래 크기를 잰다.
    const all = [...document.querySelectorAll('.light-cv')], was = all.map((c) => c.style.display); for (const c of all) c.style.display = 'none';
    const w = de.scrollWidth, h = Math.min(de.scrollHeight, 2 * ROOM_H * scale);
    all.forEach((c, i) => { c.style.display = was[i]; });
    dpr = Math.min(devicePixelRatio || 1, 2, 2560 / w);
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } desk?.fit(w, h, dpr, scale);
    buildOcclusion(); markSheets(); dirty = true; kick();
  }
  addEventListener('resize', fit);

  // ── 소리 (천 쓸림 + 바깥 공기) ──
  const noiseSrc = (t0, dur) => { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05); return s; };
  function swish(t0, dur, up) {
    const s = noiseSrc(t0, dur), bp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain();
    bp.type = 'bandpass'; bp.Q.value = 0.8; lp.type = 'lowpass'; lp.frequency.value = 5200;
    bp.frequency.setValueAtTime(up ? 650 : 1900, t0); bp.frequency.exponentialRampToValueAtTime(up ? 2100 : 700, t0 + dur);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.3, t0 + 0.12);
    for (let t = t0 + 0.15; t < t0 + dur - 0.15; t += 0.05) g.gain.linearRampToValueAtTime(0.16 + Math.random() * 0.16, t);
    g.gain.linearRampToValueAtTime(0, t0 + dur); s.connect(bp).connect(lp).connect(g).connect(master);
  }
  function air(t0, dur) {
    const s = noiseSrc(t0, dur), lp = ac.createBiquadFilter(), g = ac.createGain(); lp.type = 'lowpass'; lp.frequency.value = 380;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.16, t0 + dur * 0.4); g.gain.linearRampToValueAtTime(0, t0 + dur);
    s.connect(lp).connect(g).connect(master);
  }
  function rustle(t0, dur, loud) {                       // 잎 스치는 소리 (14번)
    const s = noiseSrc(t0, dur), hp = ac.createBiquadFilter(), bp = ac.createBiquadFilter(), g = ac.createGain();
    hp.type = 'highpass'; hp.frequency.value = 1600; bp.type = 'bandpass'; bp.frequency.value = 4200; bp.Q.value = 0.5;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.1 * loud, t0 + dur * 0.25);
    for (let t = t0 + dur * 0.25; t < t0 + dur * 0.8; t += 0.045) g.gain.linearRampToValueAtTime((0.05 + Math.random() * 0.1) * loud, t);
    g.gain.linearRampToValueAtTime(0, t0 + dur); s.connect(hp).connect(bp).connect(g).connect(master);
  }
  function bird(t0) {                                    // 먼 새소리 (14번)
    const notes = 2 + Math.floor(Math.random() * 2), base = 3400 + Math.random() * 900;
    for (let i = 0; i < notes; i++) {
      const t = t0 + i * (0.09 + Math.random() * 0.04), o = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 6500; o.type = 'sine'; o.frequency.setValueAtTime(base * (0.92 + Math.random() * 0.1), t); o.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.06);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.018, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      o.connect(lp).connect(g).connect(master); o.start(t); o.stop(t + 0.09);
    }
  }
  function playSound(opening) {
    try { wakeSound(); } catch { return; }
    const t = ac.currentTime + 0.02;
    if (K.leaf) { if (opening) { air(t + 0.1, 2); rustle(t, 2.6, 1); bird(t + 0.9); bird(t + 1.9); } else rustle(t, 1.2, 0.7); return; }      // 초여름은 천 소리 대신 잎 소리와 먼 새소리
    if (K.dim) { air(t, opening ? 3 : 1.6); return; }      // 저녁 공기만
    if (opening) { air(t + 0.25, 1.6); swish(t, 0.95, true); } else swish(t, 0.75, false);
  }

  // ── 열고 닫기 ──
  const ease = (u) => (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
  async function turn(on, sound = true) {               // 빛을 들이거나 거둠. 넘어가는 도중에 불러도 지금 밝기에서 이어 감
    if (on === isOpen) return;
    isOpen = on;
    heard = sound; if (sound) playSound(on);
    if (!on && playing) { try { playing.gain.setTargetAtTime(0, ac.currentTime, 0.35); } catch {} playing = null; }      // 불을 끄면 지나가던 차 소리도 잦아듦
    desk?.head(on);
    if (on) fit();
    await load();
    if (isOpen !== on) return;
    const now = performance.now();
    if (on && T === 0) { openedAt = now; if (K.dim) eveT = 0; if (TAIL) { if (!tail || tail.c > 0) tail = nextCar(true); tail.c = Math.min(-0.2, tail.pass[0] - TAIL.first); } }
    anims = [{ from: T, to: on ? 1 : 0, t0: now + (on ? 60 : 0), dur: reduce.matches ? 1 : on ? K.open || 2600 : 2800 }];
    kick();
  }
  function rest() {                                     // 다 거둬진 빛은 화면 크기의 그림들을 내려놓음(빛 여섯이 메모리를 다 쥐고 있지 않게). 다시 켜면 새로 만듦
    if (softSize === '') return; softSize = paperKey = bakeKey = ''; cv.width = cv.height = 1; desk?.rest();
    for (const [unit, t] of [[6, paperTex], [10, softTex], [11, bakeTex]]) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
  }
  let nap = 0;
  function kick() { if (nap) { clearTimeout(nap); nap = 0; requestAnimationFrame(tick); } else if (!running) { running = true; requestAnimationFrame(tick); } }
  function tick(now) {
    for (const a of anims) { const u = Math.max(0, Math.min(1, (now - a.t0) / a.dur)); T = a.from + (a.to - a.from) * ease(u); if (u >= 1) a.done = true; dirty = true; }
    anims = anims.filter((a) => !a.done);
    // 켜져 있는 동안 빛이 아주 천천히 숨 쉼 (초당 15번쯤만 다시 그림; 첫 화면을 지나 내려가 있거나 움직임 줄이기 설정이면 안 함)
    const alive = !!K.breathe && isOpen && !reduce.matches && !frozen && scrollY < ROOM_H * scale;
    if (!!K.breathe && isOpen && !alive && !anims.length && !frozen && !reduce.matches) { running = false; addEventListener('scroll', kick, { once: true, passive: true }); if (dirty) draw(); return; }
    if (alive && now - cloudAt > 62) {                  // 달라진 게 있을 때만 다시 그림 (맑은 동안 흐릿한 빛은 그대로 멈춰 있음)
      cloudAt = now; const c = cloudNow(now);
      if (c !== cloud) { cloud = c; dirty = true; }
    }
    // 보고서가 움직였으면(마우스를 올려 들릴 때) 종이 결도 따라가게 다시 그림
    const tracking = now < trackUntil;
    if (T > 0 && sheets.length && (alive || tracking || anims.length) && trackSheets()) dirty = true;
    // 필름 그레인은 빛이 보이는 동안 초당 K.film[2]번 새 알갱이로 (움직임 줄이기 설정이면 멈춘 채로)
    // 커튼도 같은 박자(초당 24장면)로 움직임 — 그레인을 멈춰 두어도 커튼은 움직임
    let regrain = false; const live = filmOn() ? K.film[2] : 0, fps = K.sway || K.shimmer || K.leaf || K.dim ? 24 : live;
    if (fps > 0 && T > 0 && !reduce.matches && !frozen && now - grainAt >= 1000 / fps - 1) {
      const prev = grainAt; grainAt = now - grainAt > 2000 / fps ? now : grainAt + 1000 / fps; if (K.sway || K.shimmer || K.leaf || K.dim) dirty = true; else regrain = !dirty;
      if (live > 0) newGrain();
      if (K.sway) stepCloth((grainAt - prev) / 1000);
      if (K.shimmer) warmT += Math.min(0.25, (grainAt - prev) / 1000);
      if (leaf) stepLeaf((grainAt - prev) / 1000);
      if (K.dim) eveT += Math.min(0.25, (grainAt - prev) / 1000);
      if (TAIL && T > 0) stepTail(Math.min(0.25, (grainAt - prev) / 1000));
      if (K.look) breath();
    }
    if (dirty) draw(); else if (regrain) draw(true);
    if (anims.length || tracking) requestAnimationFrame(tick);
    else if (alive) { const wait = fps > 0 ? grainAt + 1000 / fps - performance.now() - 9 : 62; if (wait > 4) nap = setTimeout(() => { nap = 0; requestAnimationFrame(tick); }, wait); else requestAnimationFrame(tick); }      // 다음 장면까지 쉼
    else { running = false; if (!isOpen && T <= 0) rest(); }
  }
  // 중간 장면을 멈춰 확인하는 손잡이 (light.ts 가 미리보기에서만 window.__light 로 내놓음)
  const test = { age: () => (K.dim ? ageNow() : null), tail(c, n = 0) { const [file, pass, len, a, v] = TAIL.cars[n]; tail = { file, pass, end: len + 1, a, v, rate: 1, loud: TAIL.loud, c }; dirty = true; draw(); return passNow(); }, eve(t, x, y, a) { eveT = t; if (x != null) { gOff = [x, y]; gMix = [Math.cos(a), Math.sin(a)]; } dirty = true; draw(); }, set(t, c = 0) { frozen = true; anims = []; isOpen = t > 0; T = t; desk?.head(t > 0); cloud = c; fit(); load().then(() => { dirty = true; draw(); }); }, paper(...v) { K.paper = v; dirty = true; draw(); }, flare(v) { K.flare.spots = v; dirty = true; draw(); }, warm(...v) { K.shimmer = v; dirty = true; draw(); }, film(...v) { K.film = v; dirty = true; draw(); }, grain(x = 0, y = 0, a = 0) { gOff = [x, y]; gMix = [Math.cos(a), Math.sin(a)]; dirty = true; draw(); }, wind(sec) { if (K.shimmer) warmT += sec; if (leaf) for (let i = 0; i < Math.round(sec * 24); i++) { stepLeaf(1 / 24); breath(); } if (K.sway) for (let i = 0; i < Math.round(sec * 24); i++) { stepCloth(1 / 24); breath(); } dirty = true; draw(); return breeze ? [breeze.W.u] : []; } };

  document.fonts?.ready.then(() => { buildOcclusion(); fit(); });   // 글꼴이 들어오며 자리가 조금 바뀔 수 있음
  return { kind, load, show: (sound) => turn(true, sound), hide: (sound) => turn(false, sound), test, get T() { return T; }, get size() { return cv.width; } };
}
