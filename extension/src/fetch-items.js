/**
 * 브랜드 사이트의 탭 안에서 실행된다. 사이트가 상품 목록을 그릴 때 쓰는 자체 API를 같은 방식으로 부른다.
 * chrome.scripting으로 주입되므로 바깥 변수나 import를 쓰지 않고 이 함수 하나로 완결되어야 한다.
 *
 * @param {"uniqlo" | "spao"} brand
 * @param {object | number} query 유니클로는 { genderIds, classIds, categoryIds? }, 스파오는 카테고리 번호
 * @returns {Promise<{ ok: true, items: object[] } | { ok: false, error: string }>}
 */
export async function fetchBrandItems(brand, query) {
  const PAGE_SIZE = 100;
  const MAX_PAGES = 20;
  const PAUSE_BETWEEN_PAGES_MS = 300;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const getJson = async (url, init) => {
    const response = await fetch(url, init);
    if (!response.ok) throw new Error(`사이트가 ${response.status} 응답을 돌려주었습니다`);
    return response.json();
  };

  // 한 쪽을 받아 { items, done }을 돌려준다. offset은 지금까지 받은 개수, page는 0부터.
  const fetchers = {
    uniqlo: async (offset) => {
      const json = await getJson("/kr/api/commerce/v5/ko/products/search?httpFailure=true", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json", "x-fr-clientid": "uq.kr.web-spa" },
        body: JSON.stringify({ ...query, offset, limit: PAGE_SIZE }),
      });
      const items = json.result?.items ?? [];
      return { items, done: offset + items.length >= (json.result?.pagination?.total ?? 0) };
    },
    spao: async (_offset, page) => {
      const json = await getJson(
        `/v1/search/leaf/cate/item/api?dispMctgNo=${query}&page=${page + 1}&size=${PAGE_SIZE}&infinity=true`,
        { headers: { accept: "application/json" } },
      );
      const items = json.data?.srchOutCome?.item?.list ?? [];
      return { items, done: items.length < PAGE_SIZE };
    },
  };

  try {
    const fetchPage = fetchers[brand];
    if (!fetchPage) throw new Error(`알 수 없는 브랜드: ${brand}`);

    const all = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const { items, done } = await fetchPage(all.length, page);
      all.push(...items);
      if (done || items.length === 0) break;
      await sleep(PAUSE_BETWEEN_PAGES_MS);
    }
    return { ok: true, items: all };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
