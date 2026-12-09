import { test } from "node:test";
import assert from "node:assert/strict";
import { slotKey, decideSlotUpdate, markMissingWishes } from "../src/slots.js";

const items = (n) => Array.from({ length: n }, (_, i) => ({ id: `uniqlo:${i}`, price: 1000 }));
const okSlot = (n) => ({ ok: true, count: n, items: items(n), at: 1, error: null });

test("slotKey는 브랜드·성별·카테고리를 이어 붙인다", () => {
  assert.equal(slotKey("uniqlo", "M", "knit"), "uniqlo:M:knit");
});

test("처음 수집한 결과는 그대로 받아들인다", () => {
  const next = decideSlotUpdate(undefined, items(30), 500);
  assert.equal(next.ok, true);
  assert.equal(next.count, 30);
  assert.equal(next.items.length, 30);
  assert.equal(next.at, 500);
  assert.equal(next.error, null);
});

test("0건이면 실패로 기록하고 이전 상품을 유지한다", () => {
  const prev = okSlot(30);
  const next = decideSlotUpdate(prev, [], 500);
  assert.equal(next.ok, false);
  assert.equal(next.items.length, 30);
  assert.equal(next.at, 1);
  assert.equal(next.failedAt, 500);
  assert.match(next.error, /0개/);
});

test("이전의 절반 미만으로 줄면 실패로 기록하고 이전 상품을 유지한다", () => {
  const next = decideSlotUpdate(okSlot(40), items(19), 500);
  assert.equal(next.ok, false);
  assert.equal(next.items.length, 40);
  assert.match(next.error, /40개.*19개/);
});

test("이전의 절반 이상이면 받아들인다", () => {
  const next = decideSlotUpdate(okSlot(40), items(20), 500);
  assert.equal(next.ok, true);
  assert.equal(next.count, 20);
});

test("이전 수집이 적었으면 급감 판단을 하지 않는다", () => {
  const next = decideSlotUpdate(okSlot(6), items(2), 500);
  assert.equal(next.ok, true);
});

test("이전 데이터 없이 0건이면 빈 실패 기록을 남긴다", () => {
  const next = decideSlotUpdate(undefined, [], 500);
  assert.equal(next.ok, false);
  assert.deepEqual(next.items, []);
});

test("수집 오류는 실패로 기록하고 이전 상품을 유지한다", () => {
  const next = decideSlotUpdate(okSlot(30), null, 500, "페이지를 열지 못했습니다");
  assert.equal(next.ok, false);
  assert.equal(next.items.length, 30);
  assert.equal(next.error, "페이지를 열지 못했습니다");
});

test("decideSlotUpdate는 이전 기록을 바꾸지 않는다", () => {
  const prev = okSlot(30);
  const copy = structuredClone(prev);
  decideSlotUpdate(prev, [], 500);
  assert.deepEqual(prev, copy);
});

test("찜한 상품이 성공한 수집 결과에 없으면 판매 종료 추정으로 표시한다", () => {
  const wishes = {
    "uniqlo:1": { id: "uniqlo:1", brand: "uniqlo", category: "knit", price: 1000 },
    "uniqlo:99": { id: "uniqlo:99", brand: "uniqlo", category: "knit", price: 1000 },
    "spao:5": { id: "spao:5", brand: "spao", category: "knit", price: 1000 },
  };
  const slots = {
    "uniqlo:M:knit": okSlot(3),
    "uniqlo:W:knit": okSlot(3),
    "spao:W:knit": { ...okSlot(0), ok: false, items: [] },
  };
  const marked = markMissingWishes(wishes, slots);
  assert.equal(marked["uniqlo:1"].missing, false);
  assert.equal(marked["uniqlo:99"].missing, true);
  assert.equal(marked["spao:5"].missing, false, "수집이 실패한 브랜드는 판단하지 않는다");
});

test("여성 페이지 수집이 실패했으면 여성 찜 상품을 판매 종료로 보지 않는다", () => {
  const wishes = { "uniqlo:77": { id: "uniqlo:77", brand: "uniqlo", category: "knit", gender: "W", price: 1000 } };
  const slots = { "uniqlo:M:knit": okSlot(3), "uniqlo:W:knit": { ...okSlot(3), ok: false } };
  assert.equal(markMissingWishes(wishes, slots)["uniqlo:77"].missing, false);
});

test("급감으로 실패한 뒤 다시 수집해도 같은 수면 받아들인다", () => {
  const rejected = decideSlotUpdate(okSlot(40), items(10), 500);
  const retried = decideSlotUpdate(rejected, items(10), 600);
  assert.equal(rejected.ok, false);
  assert.equal(retried.ok, true);
  assert.equal(retried.count, 10);
});

test("찜한 상품이 다시 수집되면 가격을 새 값으로 바꾼다", () => {
  const wishes = { "uniqlo:1": { id: "uniqlo:1", brand: "uniqlo", category: "knit", price: 9999 } };
  const marked = markMissingWishes(wishes, { "uniqlo:M:knit": okSlot(3) });
  assert.equal(marked["uniqlo:1"].price, 1000);
});

test("색상을 합쳐 카드 수가 줄어도 색상 수가 그대로면 급감이 아니다", () => {
  const merged = items(10).map((item) => ({ ...item, colorCount: 4 }));
  const next = decideSlotUpdate(okSlot(40), merged, 500);
  assert.equal(next.ok, true);
  assert.equal(next.count, 10);

  const shrunk = decideSlotUpdate(next, items(4).map((item) => ({ ...item, colorCount: 4 })), 600);
  assert.equal(shrunk.ok, false, "합친 뒤에도 색상 수가 절반 아래로 줄면 급감이다");
});

test("찜한 상품의 가격이 바뀌어도 찜했을 때 가격은 그대로 둔다", () => {
  const wishes = { "uniqlo:1": { id: "uniqlo:1", brand: "uniqlo", category: "knit", price: 9999, wishedPrice: 12000 } };
  const marked = markMissingWishes(wishes, { "uniqlo:M:knit": okSlot(3) });
  assert.equal(marked["uniqlo:1"].price, 1000);
  assert.equal(marked["uniqlo:1"].wishedPrice, 12000);
});

test("찜했을 때 가격이 없는 예전 찜은 지금 저장된 가격을 기준으로 삼는다", () => {
  const wishes = {
    "uniqlo:1": { id: "uniqlo:1", brand: "uniqlo", category: "knit", price: 9999 },
    "uniqlo:99": { id: "uniqlo:99", brand: "uniqlo", category: "knit", price: 5000 },
  };
  const marked = markMissingWishes(wishes, { "uniqlo:M:knit": okSlot(3) });
  assert.equal(marked["uniqlo:1"].wishedPrice, 9999);
  assert.equal(marked["uniqlo:99"].wishedPrice, 5000, "수집 결과에 없는 상품도 기준을 남긴다");
});
