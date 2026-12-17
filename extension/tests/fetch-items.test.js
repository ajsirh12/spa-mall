import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { fetchBrandItems } from "../src/fetch-items.js";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(body) {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    return { ok: true, json: async () => body };
  };
  return urls;
}

test("origin을 주면 사이트 안 주소 앞에 붙여 요청한다", async () => {
  const urls = stubFetch({ data: { srchOutCome: { item: { list: [] } } } });

  const result = await fetchBrandItems("spao", 123, "https://www.spao.com");

  assert.equal(result.ok, true);
  assert.ok(urls[0].startsWith("https://www.spao.com/v1/search/"), urls[0]);
});

test("사이트 안 주소는 탭 밖에서도 쿠키를 함께 보낸다", async () => {
  const inits = [];
  globalThis.fetch = async (_url, init) => {
    inits.push(init);
    return { ok: true, json: async () => ({ data: { srchOutCome: { item: { list: [] } } } }) };
  };

  await fetchBrandItems("spao", 123, "https://www.spao.com");

  assert.equal(inits[0].credentials, "include");
});

test("origin을 주지 않으면 사이트 안 주소를 그대로 요청한다", async () => {
  const urls = stubFetch({ data: { srchOutCome: { item: { list: [] } } } });

  await fetchBrandItems("spao", 123);

  assert.ok(urls[0].startsWith("/v1/search/"), urls[0]);
});

test("전체 주소를 쓰는 브랜드는 origin을 주어도 주소가 바뀌지 않는다", async () => {
  const urls = stubFetch({ plpList: { productList: [] } });

  await fetchBrandItems("hm", ["/men/shirts"], "https://www2.hm.com");

  assert.ok(urls[0].startsWith("https://api.hm.com/"), urls[0]);
});

test("COS는 카테고리 경로로 번호를 찾은 뒤 그 번호로 목록을 끝까지 받는다", async () => {
  const calls = [];
  const item = { slitmNm: "니트" };
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (url.includes("/sectId?")) return { ok: true, json: async () => ({ data: { sectId: "251711" } }) };
    const first = url.includes("pageNum=1&");
    return { ok: true, json: async () => ({ data: { totalCount: 101, itemList: first ? Array(100).fill(item) : [item] } }) };
  };

  const result = await fetchBrandItems("cos", ["/men/knitwear"], "https://www.cos.com");

  assert.equal(result.ok, true);
  assert.equal(result.items.length, 101);
  assert.equal(calls.length, 3, "카테고리 번호는 한 번만 찾는다");
  assert.ok(calls[0].url.startsWith("https://www.cos.com/ko-kr/pub/ncp/gb/v1/dp/gbModule/sectId?globalUrl=%2Fmen%2Fknitwear"), calls[0].url);
  assert.match(calls[1].url, /categoryProductList\?sectId=251711&pageSize=100&pageNum=1&/);
  assert.match(calls[2].url, /sectId=251711&pageSize=100&pageNum=2&/);
  assert.equal(calls[1].init.headers["x-gb-app-id"], "cos");
});

test("아르켓은 같은 방식에 브랜드 이름만 바꿔 요청한다", async () => {
  const inits = [];
  globalThis.fetch = async (url, init) => {
    inits.push(init);
    return { ok: true, json: async () => (url.includes("/sectId?") ? { data: { sectId: "1" } } : { data: { totalCount: 0, itemList: [] } }) };
  };

  await fetchBrandItems("arket", ["/men/knitwear"], "https://www.arket.com");

  assert.equal(inits[0].headers["x-gb-app-id"], "arket");
});

test("COS 카테고리 경로가 사라졌으면 실패로 돌려준다", async () => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ data: null }) });

  const result = await fetchBrandItems("cos", ["/men/gone"], "https://www.cos.com");

  assert.deepEqual(result, { ok: false, error: "카테고리를 찾지 못했습니다: /men/gone" });
});

test("COS 응답에 전체 개수가 없으면 일부만 받고 끝내지 않고 실패로 돌려준다", async () => {
  globalThis.fetch = async (url) => ({
    ok: true,
    json: async () => (url.includes("/sectId?") ? { data: { sectId: "1" } } : { data: { itemList: Array(100).fill({ slitmNm: "니트" }) } }),
  });

  const result = await fetchBrandItems("cos", ["/men/knitwear"], "https://www.cos.com");

  assert.deepEqual(result, { ok: false, error: "전체 개수를 알 수 없습니다: /men/knitwear" });
});

const kolonPage = (codes, total) => `<script>push({"results":[${codes.map((code) => `{"__typename":"productResult","code":"${code}","name":"${code.startsWith("S") ? "Relaxed Sweat Shirt" : "Classic T-shirt"}_Black"}`).join(",")}],"totalCount":${total}})</script>`;

test("포터리는 코오롱몰 목록 페이지를 쪽마다 받아 상품을 꺼낸다", async () => {
  const urls = [];
  globalThis.fetch = async (url) => {
    urls.push(url);
    const second = url.endsWith("page=2");
    return { ok: true, text: async () => kolonPage(second ? ["T61"] : Array.from({ length: 60 }, (_, i) => `T${i}`), 61) };
  };

  const result = await fetchBrandItems("pottery", ["pottery/List/133020000274"], "https://www.kolonmall.com");

  assert.equal(result.ok, true);
  assert.equal(result.items.length, 61);
  assert.deepEqual(urls, ["https://www.kolonmall.com/Brands/pottery/List/133020000274?page=1", "https://www.kolonmall.com/Brands/pottery/List/133020000274?page=2"]);
});

test("포터리의 섞인 목록은 이름으로 골라내되, 고른 것이 없는 쪽이 있어도 끝까지 받는다", async () => {
  let calls = 0;
  globalThis.fetch = async (url) => {
    calls += 1;
    const second = url.endsWith("page=2");
    return { ok: true, text: async () => kolonPage(second ? ["S1", "T61"] : Array.from({ length: 60 }, (_, i) => `T${i}`), 62) };
  };

  const result = await fetchBrandItems("pottery", [{ list: "pottery/List/133020000274", namePattern: "Sweat|Hood" }], "https://www.kolonmall.com");

  assert.equal(calls, 2);
  assert.deepEqual(result.items.map((item) => item.code), ["S1"]);
});

test("포터리 페이지에 전체 개수가 없으면 실패로 돌려준다", async () => {
  globalThis.fetch = async () => ({ ok: true, text: async () => "<html>점검 중</html>" });

  const result = await fetchBrandItems("pottery", ["pottery/List/1"], "https://www.kolonmall.com");

  assert.deepEqual(result, { ok: false, error: "전체 개수를 알 수 없습니다: pottery/List/1" });
});

test("마시모두띠는 상품 번호를 받은 뒤 30개씩 묶어 상세를 받는다", async () => {
  const urls = [];
  const ids = Array.from({ length: 31 }, (_, i) => 1000 + i);
  globalThis.fetch = async (url) => {
    urls.push(url);
    if (url.includes("/category/")) return { ok: true, json: async () => ({ productIds: ids }) };
    const asked = new URL(url).searchParams.get("productIds").split(",");
    return { ok: true, json: async () => ({ products: asked.map((id) => ({ id: Number(id), name: "코트", detail: { colors: [{ id: "800", sizes: [] }, { id: "401", sizes: [] }] } })) }) };
  };

  const result = await fetchBrandItems("massimodutti", [1150001], "https://www.massimodutti.com");

  assert.equal(result.ok, true);
  assert.equal(result.items.length, 62, "색상마다 한 항목");
  assert.equal(urls.length, 3);
  assert.ok(urls[0].startsWith("https://www.massimodutti.com/itxrest/3/catalog/store/35009516/30359499/category/1150001/product?"), urls[0]);
  assert.equal(new URL(urls[1]).searchParams.get("productIds").split(",").length, 30);
  assert.equal(new URL(urls[2]).searchParams.get("productIds"), "1030");
});

test("마시모두띠가 상품 번호 목록을 주지 않으면 실패로 돌려준다", async () => {
  globalThis.fetch = async () => ({ ok: true, json: async () => ({}) });

  const result = await fetchBrandItems("massimodutti", [1], "https://www.massimodutti.com");

  assert.deepEqual(result, { ok: false, error: "상품 번호 목록을 받지 못했습니다: 1" });
});

test("마시모두띠 상세 응답에 상품 목록이 없으면 일부만 받은 채 성공으로 끝내지 않는다", async () => {
  globalThis.fetch = async (url) => ({ ok: true, json: async () => (url.includes("/category/") ? { productIds: [1, 2] } : {}) });

  const result = await fetchBrandItems("massimodutti", [7], "https://www.massimodutti.com");

  assert.deepEqual(result, { ok: false, error: "상품 상세를 받지 못했습니다: 7" });
});

// 주소에 든 카테고리 번호로 응답을 고른다. 숫자를 주면 그 상태 코드로 실패한다.
function stubZara(byCategory) {
  globalThis.fetch = async (url) => {
    const answer = byCategory[url.match(/category\/(\d+)\//)[1]];
    if (typeof answer === "number") return { ok: false, status: answer };
    return { ok: true, json: async () => ({ productGroups: [{ elements: [{ commercialComponents: answer }] }] }) };
  };
}
const zaraProduct = (id) => ({ type: "Product", id });

test("자라는 일반 목록과 세일 목록을 합친다", async () => {
  stubZara({ 10: [zaraProduct(1)], 20: [zaraProduct(2)] });
  const result = await fetchBrandItems("zara", [10, { sale: 20 }], "https://www.zara.com");
  assert.deepEqual(result.items?.map((item) => item.id), [1, 2]);
});

test("자라 세일이 끝나 세일 목록이 없어져도 일반 목록은 받는다", async () => {
  stubZara({ 10: [zaraProduct(1)], 20: 404 });
  const result = await fetchBrandItems("zara", [10, { sale: 20 }], "https://www.zara.com");
  assert.deepEqual(result.items?.map((item) => item.id), [1]);
});

test("자라 세일 목록이 막히거나 일반 목록이 없어지면 실패로 알린다", async () => {
  stubZara({ 10: [zaraProduct(1)], 20: 403 });
  assert.match((await fetchBrandItems("zara", [10, { sale: 20 }], "https://www.zara.com")).error, /403/);
  stubZara({ 10: 404, 20: [zaraProduct(2)] });
  assert.match((await fetchBrandItems("zara", [10, { sale: 20 }], "https://www.zara.com")).error, /404/);
});

// 마시모두띠는 카테고리의 상품 번호를 받은 뒤 상세를 따로 받는다.
function stubMassimoDutti(byCategory) {
  globalThis.fetch = async (url) => {
    const category = url.match(/category\/(\d+)\/product/)?.[1];
    if (!category) return { ok: true, json: async () => ({ products: [] }) };
    const answer = byCategory[category];
    if (typeof answer === "number") return { ok: false, status: answer };
    return { ok: true, json: async () => ({ productIds: answer }) };
  };
}

test("마시모두띠 세일 목록은 없어져도 되지만, 막히거나 일반 목록이 없어지면 실패로 알린다", async () => {
  const run = () => fetchBrandItems("massimodutti", [10, { sale: 20 }], "https://www.massimodutti.com");
  stubMassimoDutti({ 10: [1], 20: 404 });
  assert.equal((await run()).ok, true);
  stubMassimoDutti({ 10: [1], 20: 403 });
  assert.match((await run()).error, /403/);
  stubMassimoDutti({ 10: 404, 20: [1] });
  assert.match((await run()).error, /404/);
});
