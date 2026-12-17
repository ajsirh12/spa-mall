import { extractKolonProducts, flattenMassimoDutti } from "./extract.js";

/**
 * 백그라운드에서 실행된다. 사이트가 상품 목록을 그릴 때 쓰는 자체 API를 같은 방식으로 부른다.
 * 2026-12-08에 탭 없이도 여섯 브랜드 모두 받아지는 것을 확인해, 브랜드 탭에 주입하던 방식에서 바꿨다.
 *
 * @param {"uniqlo" | "spao" | "topten" | "zara" | "hm" | "musinsa" | "cos" | "arket" | "massimodutti" | "pottery"} brand
 * @param {object | number | Array<string | number>} query 유니클로는 { genderIds, classIds, categoryIds? },
 *   스파오는 카테고리 번호, 탑텐·자라·H&M·무신사는 카테고리 코드 목록(여러 목록을 합쳐 한 카테고리로 본다),
 *   COS·아르켓은 사이트의 목록 경로("/men/knitwear") 목록, 마시모두띠는 카테고리 번호 목록,
 *   자라와 마시모두띠는 세일 목록을 { sale: 번호 }로 섞어 적는다(세일이 끝나 없어져도 실패로 보지 않는다),
 *   포터리는 코오롱몰 목록 경로 또는 { list, namePattern }(이름이 맞는 상품만 고른다) 목록
 * @param {string} [origin] "/"로 시작하는 사이트 안 주소 앞에 붙일 출처
 * @returns {Promise<{ ok: true, items: object[] } | { ok: false, error: string }>}
 */
export async function fetchBrandItems(brand, query, origin = "") {
  const PAGE_SIZE = 100;
  const HM_PAGE_SIZE = 72; // H&M API가 허용하는 최대값
  const MAX_PAGES = 20;
  const MUSINSA_API = "https://api.musinsa.com";
  const PAUSE_BETWEEN_PAGES_MS = 300;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const get = async (url, init) => {
    // 사이트 안 주소는 사이트가 직접 부를 때처럼 쿠키를 함께 보낸다.
    const sameSite = url.startsWith("/");
    const response = await fetch(sameSite ? `${origin}${url}` : url, sameSite ? { ...init, credentials: "include" } : init);
    if (!response.ok) throw Object.assign(new Error(`사이트가 ${response.status} 응답을 돌려주었습니다`), { status: response.status });
    return response;
  };
  const getJson = async (url, init) => (await get(url, init)).json();

  // 세일 기간이 아니면 세일 목록({ sale: 번호 })이 없을 수 있다. 일반 목록이 없는 것은 실패다.
  const emptyIfSaleEnded = (target, empty) => (error) => {
    if (target.sale && error.status === 404) return empty;
    throw error;
  };

  // COS와 아르켓이 함께 쓰는 플랫폼. 목록 경로로 카테고리 번호를 찾고, 그 번호를 next로 넘겨 다음 쪽에서 다시 쓴다.
  const GB_API = "/ko-kr/pub/ncp/gb/v1/dp/gbModule";
  const gbPlatform = (appId) => async (target, offset, page, next) => {
    // 브랜드 이름 헤더가 없으면 422로 거절한다.
    const init = { headers: { accept: "application/json", "x-gb-app-id": appId, "x-device-type": "pc" } };
    const sectId = next ?? (await getJson(`${GB_API}/sectId?globalUrl=${encodeURIComponent(target)}`, init)).data?.sectId;
    if (!sectId) throw new Error(`카테고리를 찾지 못했습니다: ${target}`);
    const json = await getJson(
      `${GB_API}/categoryProductList?sectId=${sectId}&pageSize=${PAGE_SIZE}&pageNum=${page + 1}&sectDispGbcd=10&sectDispSiteCd=&preview=false&searchSort=disp_prty&isFilterYn=0`,
      init,
    );
    const items = json.data?.itemList ?? [];
    const total = json.data?.totalCount;
    // 전체 개수를 모르면 첫 쪽만 받고도 다 받은 것으로 보게 된다.
    if (typeof total !== "number") throw new Error(`전체 개수를 알 수 없습니다: ${target}`);
    return { items, done: offset + items.length >= total, next: sectId };
  };

  // 마시모두띠는 카테고리의 상품 번호를 먼저 받고, 번호를 묶어 상세를 받는다. 아직 받지 않은 번호를 next로 넘긴다.
  const MD_API = "/itxrest/3/catalog/store/35009516/30359499";
  const MD_BATCH = 30; // 상세 응답이 상품 하나에 100KB를 넘는다
  const massimodutti = async (target, _offset, _page, next) => {
    const init = { headers: { accept: "application/json" } };
    const category = target.sale ?? target;
    const listIds = () => getJson(`${MD_API}/category/${category}/product?languageId=-9&appId=1&showProducts=false`, init)
      .catch(emptyIfSaleEnded(target, { productIds: [] }));
    const ids = next ?? (await listIds()).productIds;
    if (!Array.isArray(ids)) throw new Error(`상품 번호 목록을 받지 못했습니다: ${category}`);
    const batch = ids.slice(0, MD_BATCH);
    const rest = ids.slice(MD_BATCH);
    if (batch.length === 0) return { items: [], done: true };
    const json = await getJson(`${MD_API}/productsArray?languageId=-9&appId=1&productIds=${batch.join("%2C")}`, init);
    if (!Array.isArray(json.products)) throw new Error(`상품 상세를 받지 못했습니다: ${category}`);
    return { items: json.products.flatMap(flattenMassimoDutti), done: rest.length === 0, next: rest, received: batch.length };
  };

  // 포터리는 코오롱몰의 브랜드관에 있다. 목록 API가 따로 없어 목록 페이지에 들어 있는 상품 자료를 읽는다.
  const KOLON_PAGE_SIZE = 60;
  const pottery = async (target, _offset, page) => {
    const { list, namePattern } = typeof target === "string" ? { list: target } : target;
    const html = await (await get(`/Brands/${list}?page=${page + 1}`, { headers: { accept: "text/html" } })).text();
    const { items, total } = extractKolonProducts(html);
    if (total === null) throw new Error(`전체 개수를 알 수 없습니다: ${list}`);
    const wanted = namePattern ? new RegExp(namePattern, "i") : null;
    return {
      items: wanted ? items.filter((item) => wanted.test(item.name ?? "")) : items,
      done: (page + 1) * KOLON_PAGE_SIZE >= total,
      received: items.length,
    };
  };

  // 목록 하나의 한 쪽을 받아 { items, done, next?, received? }를 돌려준다. offset은 그 목록에서 지금까지 받은 개수, page는 0부터,
  // next는 직전 쪽이 돌려준 값이다. received는 사이트가 준 개수로, items와 다를 때만 돌려준다.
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
      const json = await getJson(`/kr/ko/category/${target.sale ?? target}/products?ajax=true`, { headers: { accept: "application/json" } })
        .catch(emptyIfSaleEnded(target, { productGroups: [] }));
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
    cos: gbPlatform("cos"),
    arket: gbPlatform("arket"),
    massimodutti,
    pottery,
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
        const { items, done, next: following, received: count = items.length } = await fetchPage(target, received, page, next);
        next = following;
        all.push(...items);
        received += count;
        finished = done || count === 0;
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
