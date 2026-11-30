/**
 * 브랜드 카테고리 페이지 안에서 실행된다. chrome.scripting으로 주입되므로
 * 바깥 변수나 import를 쓰지 않고 이 함수 하나로 완결되어야 한다.
 * 두 브랜드 모두 스크롤해야 다음 상품을 불러오므로, 조금씩 내려가며 카드를 모은다.
 *
 * @param {{ tile: string, link: string | null, name: string | null }} selectors
 * @returns {Promise<Array<{href: string, label: string, text: string, name: string, imageAlt: string, image: string}>>}
 */
export async function extractPage(selectors) {
  // 화면 높이보다 크게 내리면 건너뛴 줄의 이미지와 다음 상품이 불러와지지 않는다.
  const SCROLL_STEP_PX = Math.round(window.innerHeight * 0.8);
  const SCROLL_PAUSE_MS = 500;
  const FIRST_TILE_TIMEOUT_MS = 15000;
  const IDLE_ROUNDS_AT_BOTTOM = 3;
  const MAX_SCROLL_STEPS = 400;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const clean = (text) => (text ?? "").replace(/\s+/g, " ").trim();

  const readTile = (tile) => {
    const link = selectors.link ? tile.querySelector(selectors.link) : tile;
    const images = [...tile.querySelectorAll("img")];
    // 아직 화면에 들어오지 않은 이미지는 src가 빈 그림이고 진짜 주소는 data-* 속성에 있다.
    const urlOf = (img) =>
      [img.dataset.srcset?.split(" ")[0], img.dataset.src, img.currentSrc, img.src].find(
        (url) => /^https:/.test(url ?? "") && !/blank\.gif/.test(url),
      ) ?? "";
    const image = images.find((img) => urlOf(img));
    return {
      href: link?.href ?? "",
      label: link?.getAttribute("aria-label") ?? "",
      text: clean(tile.innerText),
      name: selectors.name ? clean(tile.querySelector(selectors.name)?.textContent) : "",
      imageAlt: clean(images[0]?.alt),
      image: image ? urlOf(image) : "",
    };
  };

  const waitedUntil = Date.now() + FIRST_TILE_TIMEOUT_MS;
  while (!document.querySelector(selectors.tile) && Date.now() < waitedUntil) await sleep(300);

  const byHref = new Map();
  const collect = () => {
    for (const tile of document.querySelectorAll(selectors.tile)) {
      const raw = readTile(tile);
      if (raw.href) byHref.set(raw.href, raw);
    }
  };

  let scrollY = 0;
  let idleRounds = 0;
  let lastCount = 0;
  for (let step = 0; step < MAX_SCROLL_STEPS && idleRounds < IDLE_ROUNDS_AT_BOTTOM; step++) {
    collect();
    scrollY += SCROLL_STEP_PX;
    window.scrollTo(0, scrollY);
    await sleep(SCROLL_PAUSE_MS);

    const bottom = document.documentElement.scrollHeight - window.innerHeight;
    if (scrollY < bottom) continue;

    // 바닥에 닿았다. 더 늘지 않는지 확인하되, 같은 자리에 머물면 다음 상품을 불러오지 않으므로
    // 조금 올라갔다가 다시 내려오며 몇 번 더 확인한다.
    collect();
    idleRounds = byHref.size === lastCount ? idleRounds + 1 : 0;
    lastCount = byHref.size;
    scrollY = Math.max(0, bottom - window.innerHeight * 3);
  }
  collect();
  return [...byHref.values()];
}
