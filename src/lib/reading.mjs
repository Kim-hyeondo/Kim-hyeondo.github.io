// ─────────────────────────────────────────────────────────────
// 독서 기록: 책에 붙인 인덱스 하나 = 원고의 소제목 하나 (Word에서는 제목 2나 3 스타일)
//
//   ### p. 37
//   > 책에서 옮긴 구절
//   **그때** 왜 붙였나
//   **지금** 다시 읽으니
//
// "p. 37" 이 쪽수. 뒤에 "· 코나투스" 처럼 짧은 말을 붙이면 소제목 옆에 작게 나옴 (안 써도 됨).
// 첫 화면 책 옆으로 삐져나온 인덱스와, 글 페이지 위쪽 책 옆면 띠가 모두 여기서 만들어짐.
// ─────────────────────────────────────────────────────────────

/** 인덱스 색 (모든 책 같은 색). yellow pink blue green orange 중 하나 = public/scan/flag-*.webp */
export const READING_FLAG = 'yellow';

const HEAD = /^p\.?\s*(\d+)\s*(?:[·•|:\-–—]\s*(.*))?$/i;

/** 소제목 글자 → { page, note } (인덱스 소제목이 아니면 null) */
export function parsePassageHeading(text) {
  const m = HEAD.exec(String(text).replace(/\s+/g, ' ').trim());
  if (!m) return null;
  return { page: Number(m[1]), note: (m[2] || '').trim() };
}

/** 같은 쪽에 두 번 붙였으면 p-37, p-37-2 … (본문 소제목과 옆면 띠가 같은 순서로 같은 이름을 씀) */
export function passageIds() {
  const seen = new Map();
  return (page) => {
    const n = (seen.get(page) || 0) + 1;
    seen.set(page, n);
    return n === 1 ? `p-${page}` : `p-${page}-${n}`;
  };
}

/** 마크다운 원문에서 인덱스 목록 (원고에 적은 순서 그대로) */
export function parsePassages(markdown) {
  const id = passageIds();
  const out = [];
  for (const line of String(markdown || '').split(/\r?\n/)) {
    const m = /^#{2,4}\s+(.+?)\s*#*\s*$/.exec(line); // Word 제목 1~3 → ##~####
    if (!m) continue;
    const p = parsePassageHeading(m[1].replace(/[*_`]/g, ''));
    if (p) out.push({ ...p, id: id(p.page) });
  }
  return out;
}

export function hashOf(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** 책 크기 mm → px (96dpi). 안 쓰면 문고판에 가까운 135×215 */
export function bookPx(size) {
  const [w, h] = size ?? [135, 215];
  const MM = 96 / 25.4;
  return { w: Math.round(w * MM), h: Math.round(h * MM) };
}
