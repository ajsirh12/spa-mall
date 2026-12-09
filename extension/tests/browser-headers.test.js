import test from "node:test";
import assert from "node:assert/strict";
import { asBrowser } from "../scripts/browser-headers.mjs";

test("브라우저가 아니면 막는 사이트에는 브라우저 머리말을 붙인다", () => {
  const init = asBrowser("https://www.cos.com/ko-kr/pub/x", { headers: { accept: "application/json", "x-gb-app-id": "cos" } });

  assert.match(init.headers["user-agent"], /Chrome/);
  assert.equal(init.headers.referer, "https://www.cos.com/");
  assert.equal(init.headers["sec-fetch-site"], "same-origin");
  assert.equal(init.headers["x-gb-app-id"], "cos");
  assert.equal(init.headers.accept, "application/json");
});

test("아르켓과 마시모두띠에도 붙인다", () => {
  for (const site of ["https://www.arket.com", "https://www.massimodutti.com"]) {
    assert.equal(asBrowser(`${site}/x`, {}).headers.referer, `${site}/`);
  }
});

test("다른 사이트의 요청은 그대로 둔다", () => {
  const init = { headers: { accept: "application/json" } };

  assert.equal(asBrowser("https://www.zara.com/kr/ko/x", init), init);
  assert.equal(asBrowser("https://api.hm.com/x", undefined), undefined);
});

test("받은 요청 설정을 바꾸지 않는다", () => {
  const init = { method: "GET", headers: { accept: "application/json" } };

  const result = asBrowser("https://www.cos.com/x", init);

  assert.deepEqual(init, { method: "GET", headers: { accept: "application/json" } });
  assert.equal(result.method, "GET");
});
