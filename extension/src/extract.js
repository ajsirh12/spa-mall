// 사이트가 준 큰 응답에서 상품 자료만 꺼내는 순수 함수들.

const KOLON_PRODUCT_START = '{"__typename":"productResult"';

// start에서 여는 중괄호와 짝이 맞는 닫는 중괄호의 위치. 문자열 안의 중괄호는 세지 않는다. 짝이 없으면 -1.
function matchingBrace(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i += 1;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth += 1;
    else if (ch === "}" && --depth === 0) return i;
  }
  return -1;
}

/**
 * 코오롱몰 목록 페이지에서 상품을 꺼낸다. 페이지는 상품 자료를 스크립트 안에 넣어 보내는데,
 * 전체는 JSON이 아니지만(undefined가 섞여 있다) 상품 하나하나는 JSON이다. 같은 상품이 여러 번 들어 있다.
 * @param {string} html
 * @returns {{ items: object[], total: number | null }} total은 이 목록의 전체 상품 수. 페이지에 없으면 null
 */
export function extractKolonProducts(html) {
  const byCode = new Map();
  for (let at = html.indexOf(KOLON_PRODUCT_START); at !== -1; at = html.indexOf(KOLON_PRODUCT_START, at + 1)) {
    const end = matchingBrace(html, at);
    if (end === -1) throw new Error("상품 자료를 읽지 못했습니다. 사이트 구조가 바뀌었을 수 있습니다");
    const item = JSON.parse(html.slice(at, end + 1));
    byCode.set(item.code, item);
  }
  const total = html.match(/"totalCount":(\d+)/)?.[1];
  return { items: [...byCode.values()], total: total === undefined ? null : Number(total) };
}

// 파일 이름이 "-r"로 끝나는 사진은 40px짜리 색상 견본이다.
const MD_SWATCH = /-r\.\w+(?:\?|$)/;

function massimoDuttiImage(xmedia, colorId) {
  const medias = (xmedia ?? []).find((entry) => entry.colorCode === colorId)?.xmediaItems?.flatMap((item) => item.medias ?? []) ?? [];
  const urls = medias.map((media) => media.extraInfo?.deliveryUrl).filter(Boolean);
  return urls.find((url) => !MD_SWATCH.test(url)) ?? "";
}

/**
 * 마시모두띠 상세 응답의 상품 하나를 색상마다 한 항목으로 펼친다.
 * 원본은 상품 하나가 100KB를 넘어서, 쓰는 값만 남긴다.
 * @param {object} product
 * @returns {object[]}
 */
export function flattenMassimoDutti(product) {
  const detail = (product.bundleProductSummaries?.[0] ?? product).detail ?? {};
  return (detail.colors ?? []).map((color) => ({
    id: product.id,
    name: product.name,
    productUrl: product.productUrl,
    section: product.sectionNameEN,
    colorId: color.id,
    sizes: (color.sizes ?? []).map(({ price, oldPrice, isBuyable }) => ({ price, oldPrice, isBuyable })),
    image: massimoDuttiImage(detail.xmedia, color.id),
  }));
}
