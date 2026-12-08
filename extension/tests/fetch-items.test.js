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
