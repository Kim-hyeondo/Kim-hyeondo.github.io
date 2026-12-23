// ─────────────────────────────────────────────────────────────
// 독서 기록: 본문 왼쪽의 책 옆면 막대에서, 지금 읽고 있는 구절의 인덱스를 길게 하고 그 장의 목차를 진하게, 막대 아래에 쪽수.
// "지금 읽는 구절" = 화면 위에서 35% 높이보다 위로 지나간 마지막 인덱스 소제목.
// ─────────────────────────────────────────────────────────────
function setup() {
  const rail = document.querySelector<HTMLElement>('.book-rail');
  if (!rail) return;
  const links = Array.from(rail.querySelectorAll<HTMLAnchorElement>('a[data-page]'));
  const now = rail.querySelector<HTMLElement>('.book-rail__now');
  const chapters = Array.from(rail.querySelectorAll<HTMLElement>('.book-rail__chapter'));
  // 목차 제목끼리 겹치면 아래로 밀어 냄 (장이 몇 쪽 간격으로 붙어 있을 때)
  const unclash = () => {
    let floor = -Infinity;
    for (const c of chapters) {
      c.style.setProperty('--push', '0px');
      const top = c.offsetTop;
      const push = Math.max(0, floor - top);
      c.style.setProperty('--push', `${push}px`);
      floor = top + push + c.offsetHeight + 2;
    }
  };
  let last = -2;
  const update = () => {
    const line = window.innerHeight * 0.35;
    let cur = -1;
    links.forEach((a, i) => {
      const h = document.getElementById(decodeURIComponent(a.hash.slice(1)));
      if (h && h.getBoundingClientRect().top < line) cur = i;
    });
    if (cur === last) return;
    last = cur;
    links.forEach((a, i) => a.classList.toggle('is-on', i === cur));
    const page = cur < 0 ? 0 : Number(links[cur].dataset.page);
    let ch = -1;
    chapters.forEach((c, i) => { if (Number(c.dataset.page) <= page) ch = i; });
    chapters.forEach((c, i) => c.classList.toggle('is-on', cur >= 0 && i === ch));
    if (!now) return;
    if (cur < 0) {
      now.textContent = '';
      return;
    }
    now.textContent = `지금 p. ${page} · ${cur + 1} / ${links.length}`;
  };
  let raf = 0;
  window.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(update);
  }, { passive: true });
  window.addEventListener('desk:paginated', () => { last = -2; unclash(); update(); });
  window.addEventListener('resize', unclash);
  unclash();
  update();
}
setup();
