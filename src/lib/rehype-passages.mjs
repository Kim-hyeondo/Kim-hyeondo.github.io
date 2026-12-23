// 독서 기록의 인덱스 소제목("### p. 37")을 쪽수가 붙은 소제목으로 바꿈.
// 책 옆면 띠의 인덱스를 누르면 이 소제목으로 감 (id = p-37).
// 독서 기록(type: reading)이 아닌 글은 건드리지 않음.
import { parsePassageHeading, passageIds, READING_FLAG } from './reading.mjs';

const text = (n) => (n.type === 'text' ? n.value : (n.children || []).map(text).join(''));

export default function rehypePassages() {
  return (tree, file) => {
    const fm = file?.data?.astro?.frontmatter;
    if (fm && fm.type !== 'reading') return;
    const id = passageIds();
    const walk = (node) => {
      for (const c of node.children || []) {
        if (c.type === 'element' && /^h[2-4]$/.test(c.tagName)) {
          const p = parsePassageHeading(text(c));
          if (!p) continue;
          c.properties = { ...c.properties, id: id(p.page), className: ['passage'], dataPage: String(p.page) };
          c.children = [
            { type: 'element', tagName: 'span', properties: { className: ['passage__flag', `flag--${READING_FLAG}`], ariaHidden: 'true' }, children: [] },
            { type: 'element', tagName: 'span', properties: { className: ['passage__page'] }, children: [{ type: 'text', value: `p. ${p.page}` }] },
            ...(p.note
              ? [{ type: 'element', tagName: 'span', properties: { className: ['passage__note'] }, children: [{ type: 'text', value: p.note }] }]
              : []),
          ];
        } else walk(c);
      }
    };
    walk(tree);
  };
}
