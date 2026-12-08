import { test } from "node:test";
import assert from "node:assert/strict";
import { collectSlots } from "../src/snapshot.js";
import { BRAND_KEYS, CATEGORIES, GENDERS } from "../src/brands.js";

const items = (n) => Array.from({ length: n }, (_, i) => ({ id: `x:${i}`, price: 1000 }));
const SLOT_COUNT = BRAND_KEYS.length * CATEGORIES.length * GENDERS.length;

test("모든 브랜드·성별·카테고리를 한 번씩 수집한다", async () => {
  const calls = [];
  const slots = await collectSlots({}, async (brand, gender, category) => {
    calls.push(`${brand}:${gender}:${category}`);
    return items(3);
  }, { now: () => 500, delayMs: 0 });

  assert.equal(calls.length, SLOT_COUNT);
  assert.equal(new Set(calls).size, SLOT_COUNT);
  assert.deepEqual(Object.keys(slots).sort(), [...calls].sort());
  assert.deepEqual(slots["uniqlo:M:knit"], { ok: true, count: 3, items: items(3), at: 500, error: null });
});

test("수집에 실패한 목록은 이전 상품을 유지하고 나머지는 계속 수집한다", async () => {
  const previous = { "zara:W:pants": { ok: true, count: 30, items: items(30), at: 1, error: null } };
  const slots = await collectSlots(previous, async (brand) => {
    if (brand === "zara") throw new Error("사이트가 403 응답을 돌려주었습니다");
    return items(3);
  }, { now: () => 500, delayMs: 0 });

  assert.equal(slots["zara:W:pants"].ok, false);
  assert.equal(slots["zara:W:pants"].items.length, 30);
  assert.equal(slots["zara:W:pants"].error, "사이트가 403 응답을 돌려주었습니다");
  assert.equal(slots["zara:M:knit"].ok, false);
  assert.deepEqual(slots["zara:M:knit"].items, []);
  assert.equal(slots["hm:W:pants"].ok, true);
});

test("이전 수집 결과를 바꾸지 않는다", async () => {
  const previous = { "uniqlo:M:knit": { ok: true, count: 3, items: items(3), at: 1, error: null } };
  const copy = structuredClone(previous);
  await collectSlots(previous, async () => items(4), { now: () => 500, delayMs: 0 });
  assert.deepEqual(previous, copy);
});
