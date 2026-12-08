// 이름이 닮은 상품 찾기. 상품 이름은 띄어쓰기가 제각각이라 단어 대신 두 글자씩 잘라 비교한다.

const DEFAULT_LIMIT = 12;
// 이름이 똑같은 상품이 많은 브랜드가 결과를 독차지하지 않게 한다.
const PER_BRAND_LIMIT = 4;
// 이 값보다 덜 닮은 상품은 보여 주지 않는다. 실제 수집 데이터로 결과를 보며 정한 값이다.
// (0.2일 때 표본의 91%에서 결과가 하나 이상 나왔고, 더 낮추면 옷 종류가 다른 상품이 섞였다.)
const MIN_SCORE = 0.2;

// 옷의 생김새와 무관하게 이름에 붙는 것들
const PRODUCT_CODE = /_[a-z0-9]+$/; // 스파오 품번: "..._SPJPG4TC24"
const TAGS = /\[[^\]]*\]|\([^)]*\)/g; // "[한소희 PICK]", "(RE)", "(다리길이70~76cm)"
const LINE_NAMES = /zw 컬렉션|zw collection|100%|\bgu(?=[가-힣])|[ab]$/g; // 브랜드 안의 라인 이름, 끝에 붙는 A/B 구분
const AUDIENCE = /우먼즈|맨즈|여성|남성|남녀공용|공용|유니섹스|women|men|unisex/g;

/** @param {string} name @returns {Set<string>} 이름을 두 글자씩 자른 조각 */
function pieces(name) {
  const text = name.toLowerCase()
    .replace(PRODUCT_CODE, "").replace(TAGS, " ").trim()
    .replace(LINE_NAMES, " ").replace(AUDIENCE, "")
    .replace(/[^0-9a-z가-힣]/g, "");
  const found = new Set();
  for (let i = 0; i < text.length - 1; i += 1) found.add(text.slice(i, i + 2));
  return found;
}

const sameAudience = (a, b) => a.gender === b.gender || a.gender === "U" || b.gender === "U";

/**
 * 같은 카테고리의 다른 브랜드 상품 중에서 이름이 닮은 것을 닮은 순서로(똑같이 닮았으면 싼 순서로) 돌려준다.
 * "팬츠"처럼 어느 상품에나 있는 조각은 가볍게, 드문 조각은 무겁게 본다.
 * @param {object} target 기준 상품
 * @param {object[]} products 같은 카테고리의 상품들
 * @param {number} [limit]
 * @returns {object[]}
 */
export function findSimilar(target, products, limit = DEFAULT_LIMIT) {
  const candidates = products
    .filter((p) => p.brand !== target.brand && sameAudience(p, target))
    .map((product) => ({ product, set: pieces(product.name) }));
  const targetSet = pieces(target.name);

  const seenIn = new Map();
  for (const { set } of candidates) for (const piece of set) seenIn.set(piece, (seenIn.get(piece) ?? 0) + 1);
  const weight = (piece) => Math.log((candidates.length + 1) / ((seenIn.get(piece) ?? 0) + 1));
  const total = (set) => [...set].reduce((sum, piece) => sum + weight(piece), 0);

  const targetTotal = total(targetSet);
  if (targetTotal === 0) return [];
  const perBrand = new Map();
  return candidates
    .map(({ product, set }) => {
      const shared = [...set].filter((piece) => targetSet.has(piece));
      return { product, score: total(shared) / Math.sqrt(targetTotal * total(set)) };
    })
    .filter(({ score }) => score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.product.price - b.product.price)
    .filter(({ product }) => {
      const taken = perBrand.get(product.brand) ?? 0;
      perBrand.set(product.brand, taken + 1);
      return taken < PER_BRAND_LIMIT;
    })
    .slice(0, limit)
    .map(({ product }) => product);
}
