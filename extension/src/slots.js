// 수집 결과(슬롯)를 저장해도 되는지 판단하는 순수 함수들.
// 슬롯 하나는 브랜드·성별·카테고리 한 페이지의 수집 결과다.

// 이전 수집이 이 개수 이상일 때만 급감 판단을 한다. 상품이 적은 카테고리는 변동이 커서 제외한다.
const MIN_BASELINE_COUNT = 10;
const MIN_KEEP_RATIO = 0.5;

/**
 * @param {string} brand
 * @param {string} gender
 * @param {string} category
 * @returns {string}
 */
export function slotKey(brand, gender, category) {
  return `${brand}:${gender}:${category}`;
}

// 카드 한 장에 여러 색상이 합쳐져 있으므로, 사이트가 보내 준 양은 색상 수로 비교한다.
const colorTotal = (items) => items.reduce((total, item) => total + (item.colorCount ?? 1), 0);

function failed(prev, now, error) {
  return {
    ok: false,
    count: prev?.count ?? 0,
    items: prev?.items ?? [],
    at: prev?.at ?? null,
    failedAt: now,
    error,
  };
}

/**
 * 새 수집 결과를 받아들일지 정한다. 0건이거나 급감하면 실패로 기록하고 이전 상품을 유지한다.
 * @param {object | undefined} prev 이전 슬롯
 * @param {object[] | null} items 새로 수집한 상품. 수집 자체가 실패했으면 null
 * @param {number} now
 * @param {string} [error] 수집 중 발생한 오류 메시지
 * @returns {{ ok: boolean, count: number, items: object[], at: number | null, failedAt?: number, error: string | null }}
 */
export function decideSlotUpdate(prev, items, now, error) {
  if (error || !items) return failed(prev, now, error ?? "수집하지 못했습니다");
  if (items.length === 0) return failed(prev, now, "상품이 0개 수집되었습니다. 사이트 구조가 바뀌었을 수 있습니다");

  // 직전 수집이 실패였으면 급감 판단을 하지 않는다. 실제로 상품이 줄어든 경우 한 번 더 새로고침하면 받아들이기 위해서다.
  const before = prev?.ok ? colorTotal(prev.items) : 0;
  const dropped = before >= MIN_BASELINE_COUNT && colorTotal(items) < before * MIN_KEEP_RATIO;
  if (dropped) {
    return failed(prev, now, `이전 ${prev.count}개에서 ${items.length}개로 급감했습니다. 사이트 구조가 바뀌었을 수 있습니다`);
  }
  return { ok: true, count: items.length, items, at: now, error: null };
}

/**
 * 찜한 상품을 최신 수집 결과와 맞춘다. 다시 수집된 상품은 새 값으로 바꾸되 찜했을 때 가격(wishedPrice)은 남기고,
 * 수집에 성공한 페이지에 없는 상품은 지우지 않고 missing으로 표시한다.
 * @param {Record<string, object>} wishes
 * @param {Record<string, { ok: boolean, items: object[] }>} slots
 * @returns {Record<string, object>}
 */
export function markMissingWishes(wishes, slots) {
  const marked = {};
  for (const [id, wish] of Object.entries(wishes)) {
    // 남성 상품은 남성 페이지에서만, 여성 상품은 여성 페이지에서만 찾는다. 공용은 어느 쪽이든 본다.
    const genders = wish.gender === "M" || wish.gender === "W" ? [wish.gender] : ["M", "W"];
    const okSlots = genders.map((gender) => slots[slotKey(wish.brand, gender, wish.category)]).filter((slot) => slot?.ok);
    const fresh = okSlots.flatMap((slot) => slot.items).find((item) => item.id === id);
    // 찜했을 때 가격을 저장하기 전에 찜한 상품은, 새 값으로 바꾸기 전의 가격을 기준으로 삼는다.
    const wishedPrice = wish.wishedPrice ?? wish.price;
    marked[id] = fresh ? { ...wish, ...fresh, wishedPrice, missing: false } : { ...wish, wishedPrice, missing: okSlots.length > 0 };
  }
  return marked;
}
