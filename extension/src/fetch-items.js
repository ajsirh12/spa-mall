/**
 * 브랜드 사이트의 탭 안에서 실행된다. 사이트가 상품 목록을 그릴 때 쓰는 자체 API를 같은 방식으로 부른다.
 * chrome.scripting으로 주입되므로 바깥 변수나 import를 쓰지 않고 이 함수 하나로 완결되어야 한다.
 *
 * @param {"uniqlo" | "spao" | "topten" | "zara" | "hm" | "musinsa"} brand
 * @param {object | number | Array<string | number>} query 유니클로는 { genderIds, classIds, categoryIds? },
 *   스파오는 카테고리 번호, 탑텐·자라·H&M·무신사는 카테고리 코드 목록(여러 목록을 합쳐 한 카테고리로 본다)
 * @param {string} [origin] 탭 밖(백그라운드)에서 부를 때 사이트 안 주소 앞에 붙일 출처. 탭 안에서는 비워 둔다.
 * @returns {Promise<{ ok: true, items: object[] } | { ok: false, error: string }>}
 */
export async function fetchBrandItems(brand, query, origin = "") {
  const PAGE_SIZE = 100;
  const HM_PAGE_SIZE = 72; // H&M API가 허용하는 최대값
  const MAX_PAGES = 20;
  const MUSINSA_API = "https://api.musinsa.com";
  const PAUSE_BETWEEN_PAGES_MS = 300;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const getJson = async (url, init) => {
    // 사이트 안 주소는 탭 안에서 쿠키가 함께 가므로, 탭 밖에서 부를 때도 같게 맞춘다.
    const sameSite = url.startsWith("/");
    const response = await fetch(sameSite ? `${origin}${url}` : url, sameSite ? { ...init, credentials: "include" } : init);
    if (!response.ok) throw new Error(`사이트가 ${response.status} 응답을 돌려주었습니다`);
    return response.json();
  };

  // 목록 하나의 한 쪽을 받아 { items, done, next? }를 돌려준다. offset은 그 목록에서 지금까지 받은 개수, page는 0부터,
  // next는 직전 쪽이 돌려준 값이다.
  const fetchers = {
    uniqlo: async (target, offset) => {
      const json = await getJson("/kr/api/commerce/v5/ko/products/search?httpFailure=true", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json", "x-fr-clientid": "uq.kr.web-spa" },
        body: JSON.stringify({ ...target, offset, limit: PAGE_SIZE }),
      });
      const items = json.result?.items ?? [];
      return { items, done: offset + items.length >= (json.result?.pagination?.total ?? 0) };
    },
    spao: async (target, _offset, page) => {
      const json = await getJson(
        `/v1/search/leaf/cate/item/api?dispMctgNo=${target}&page=${page + 1}&size=${PAGE_SIZE}&infinity=true`,
        { headers: { accept: "application/json" } },
      );
      const items = json.data?.srchOutCome?.item?.list ?? [];
      return { items, done: items.length < PAGE_SIZE };
    },
    topten: async (target, offset, page) => {
      const json = await getJson(
        `/api/category/products?categoryCd=${target}&categoryType=GENERAL&godDspUnitCd=GOD_COLOR&outlet=false&pageNo=${page + 1}&polhamShop=false&selectShop=false&sort=BST&strategy=false`,
        { headers: { accept: "application/json" } },
      );
      const items = json.documents ?? [];
      return { items, done: offset + items.length >= (json.totalSize ?? 0) };
    },
    // 자라는 카테고리 전체를 한 번에 준다.
    zara: async (target) => {
      const json = await getJson(`/kr/ko/category/${target}/products?ajax=true`, { headers: { accept: "application/json" } });
      const items = (json.productGroups ?? [])
        .flatMap((group) => group.elements ?? [])
        .flatMap((element) => element.commercialComponents ?? [])
        .filter((component) => component.type === "Product");
      return { items, done: true };
    },
    hm: async (target, _offset, page) => {
      const json = await getJson(
        `https://api.hm.com/search-services/v1/ko_kr/listing/resultpage?pageSource=PLP&sort=RELEVANCE&touchPoint=DESKTOP&skipStockCheck=false&categoryId=x&pageId=${target}&page=${page + 1}&page-size=${HM_PAGE_SIZE}`,
        { headers: { accept: "application/json" } },
      );
      const items = json.plpList?.productList ?? [];
      return { items, done: page + 1 >= (json.pagination?.totalPages ?? 0) };
    },
    // 2쪽부터는 직전 응답이 알려 주는 주소(서명 포함)로만 받을 수 있다.
    musinsa: async (target, _offset, _page, next) => {
      const first = `${MUSINSA_API}/api2/dp/v2/plp/goods?gf=A&sortCode=POPULAR&${target}&page=1&size=${PAGE_SIZE}&caller=FLAGSHIP`;
      const json = await getJson(next ?? first, { headers: { accept: "application/json" }, credentials: "include" });
      const { hasNext, nextPageUrl } = json.data?.pagination ?? {};
      if (hasNext && !String(nextPageUrl).startsWith(`${MUSINSA_API}/`)) throw new Error("다음 쪽 주소가 예상한 형식이 아닙니다");
      return { items: json.data?.list ?? [], done: !hasNext, next: nextPageUrl };
    },
  };

  try {
    const fetchPage = fetchers[brand];
    if (!fetchPage) throw new Error(`알 수 없는 브랜드: ${brand}`);

    const all = [];
    for (const target of Array.isArray(query) ? query : [query]) {
      let received = 0;
      let next;
      let finished = false;
      for (let page = 0; page < MAX_PAGES && !finished; page++) {
        const { items, done, next: following } = await fetchPage(target, received, page, next);
        next = following;
        all.push(...items);
        received += items.length;
        finished = done || items.length === 0;
        if (!finished) await sleep(PAUSE_BETWEEN_PAGES_MS);
      }
      // 일부만 받은 목록을 전체인 것처럼 저장하지 않는다.
      if (!finished) throw new Error(`목록이 ${MAX_PAGES}쪽을 넘어 다 받지 못했습니다`);
      await sleep(PAUSE_BETWEEN_PAGES_MS);
    }
    return { ok: true, items: all };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}
