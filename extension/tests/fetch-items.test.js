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
