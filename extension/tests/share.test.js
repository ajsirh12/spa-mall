import { test } from "node:test";
import assert from "node:assert/strict";
import { shareLink, readShareLink, addShared } from "../src/share.js";

const BASE = "https://example.github.io/spa-mall/";
const p = (over) => ({
  id: "uniqlo:1", brand: "uniqlo", name: "니트", price: 30000, gender: "M", category: "knit", ...over,
});
const slots = {
  "uniqlo:M:knit": { ok: true, items: [p({ id: "uniqlo:1" })] },
  "zara:W:outer": { ok: true, items: [p({ id: "zara:03918318|페이크 왁싱, 재킷", brand: "zara", gender: "W", category: "outer", price: 99000 })] },
};

test("shareLink로 만든 링크를 readShareLink로 읽으면 id와 찜할 때 가격이 그대로 나온다", () => {
  const wishes = {
    "uniqlo:1": p({ wishedPrice: 35000 }),
    "zara:03918318|페이크 왁싱, 재킷": p({ id: "zara:03918318|페이크 왁싱, 재킷", wishedPrice: 99000 }),
  };
  const link = shareLink(wishes, BASE);
  assert.ok(link.startsWith(`${BASE}#w=`));
  assert.deepEqual(readShareLink(link), [
    { id: "uniqlo:1", wishedPrice: 35000 },
    { id: "zara:03918318|페이크 왁싱, 재킷", wishedPrice: 99000 },
  ]);
});

test("찜할 때 가격이 없던 예전 찜은 현재 가격으로 링크에 담는다", () => {
  const link = shareLink({ "uniqlo:1": p({ price: 29000 }) }, BASE);
  assert.deepEqual(readShareLink(link), [{ id: "uniqlo:1", wishedPrice: 29000 }]);
});

test("readShareLink는 #w= 부분만 붙여넣어도 읽는다", () => {
  const hash = new URL(shareLink({ "uniqlo:1": p({ wishedPrice: 1 }) }, BASE)).hash;
  assert.deepEqual(readShareLink(hash), [{ id: "uniqlo:1", wishedPrice: 1 }]);
});

test("readShareLink는 공유 링크가 아니거나 깨진 입력이면 null을 돌려준다", () => {
  const bad = (payload) => `${BASE}#w=${encodeURIComponent(payload)}`;
  for (const input of [
    "", "아무 글", BASE, `${BASE}#w=%E0%A4%A`, bad("{나쁜json"), bad('{"a":1}'), bad("[]"),
    bad('[["uniqlo:1"]]'), bad('[[1, 100]]'), bad('[["uniqlo:1", -1]]'), bad('[["uniqlo:1", "100"]]'),
    bad(JSON.stringify([["x".repeat(201), 100]])),
    bad(JSON.stringify(Array.from({ length: 301 }, (_, i) => [`uniqlo:${i}`, 100]))),
  ]) {
    assert.equal(readShareLink(input), null, input.slice(0, 80));
  }
});

test("addShared는 새 상품만 수집 데이터로 채워 추가하고 링크의 가격을 찜할 때 가격으로 삼는다", () => {
  const { wishes, added, skipped } = addShared({}, [{ id: "zara:03918318|페이크 왁싱, 재킷", wishedPrice: 120000 }], slots);
  assert.equal(added, 1);
  assert.equal(skipped, 0);
  assert.equal(wishes["zara:03918318|페이크 왁싱, 재킷"].price, 99000);
  assert.equal(wishes["zara:03918318|페이크 왁싱, 재킷"].wishedPrice, 120000);
});

test("addShared는 이미 있는 찜을 건드리지 않는다", () => {
  const mine = { "uniqlo:1": p({ wishedPrice: 25000 }) };
  const { wishes, added } = addShared(mine, [{ id: "uniqlo:1", wishedPrice: 40000 }], slots);
  assert.equal(added, 0);
  assert.equal(wishes["uniqlo:1"].wishedPrice, 25000);
});

test("addShared는 수집 데이터에 없는 상품을 건너뛰고 그 수를 센다", () => {
  const { wishes, added, skipped } = addShared({}, [{ id: "uniqlo:없음", wishedPrice: 1 }, { id: "uniqlo:1", wishedPrice: 1 }], slots);
  assert.equal(added, 1);
  assert.equal(skipped, 1);
  assert.deepEqual(Object.keys(wishes), ["uniqlo:1"]);
});

test("addShared는 같은 링크를 두 번 가져와도 결과가 같고 원래 찜 객체를 바꾸지 않는다", () => {
  const mine = Object.freeze({});
  const entries = [{ id: "uniqlo:1", wishedPrice: 1 }];
  const once = addShared(mine, entries, slots).wishes;
  const twice = addShared(once, entries, slots);
  assert.deepEqual(twice.wishes, once);
  assert.equal(twice.added, 0);
  assert.deepEqual(mine, {});
});

test("addShared는 링크에 같은 상품이 두 번 있어도 한 번만 센다", () => {
  const { added, skipped } = addShared({}, [{ id: "uniqlo:1", wishedPrice: 1 }, { id: "uniqlo:1", wishedPrice: 2 }, { id: "x:1", wishedPrice: 1 }, { id: "x:1", wishedPrice: 1 }], slots);
  assert.equal(added, 1);
  assert.equal(skipped, 1);
});

test("shareLink는 메신저가 링크를 끊지 않도록 괄호도 바꿔 쓴다", () => {
  const id = "topten:공용) 파카 (블랙)";
  const link = shareLink({ [id]: p({ id, wishedPrice: 1 }) }, BASE);
  assert.doesNotMatch(link, /[()\s]/);
  assert.deepEqual(readShareLink(link), [{ id, wishedPrice: 1 }]);
});

test("readShareLink는 링크 뒤에 붙은 글은 무시한다", () => {
  const link = shareLink({ "uniqlo:1": p({ wishedPrice: 1 }) }, BASE);
  assert.deepEqual(readShareLink(`이거 봐 ${link} 어때?\n`), [{ id: "uniqlo:1", wishedPrice: 1 }]);
});

test("shareLink는 가격을 모르는 찜을 빼고 최대 개수까지만 담는다", () => {
  const many = Object.fromEntries(Array.from({ length: 305 }, (_, i) => [`uniqlo:${i}`, p({ id: `uniqlo:${i}`, wishedPrice: i })]));
  const wishes = { "uniqlo:깨짐": p({ id: "uniqlo:깨짐", price: undefined }), ...many };
  const entries = readShareLink(shareLink(wishes, BASE));
  assert.equal(entries.length, 300);
  assert.ok(!entries.some((e) => e.id === "uniqlo:깨짐"));
});

test("addShared는 Object 기본 속성 이름의 id도 이미 찜한 것으로 착각하지 않는다", () => {
  const { added, skipped } = addShared({}, [{ id: "constructor", wishedPrice: 1 }, { id: "__proto__", wishedPrice: 1 }], slots);
  assert.equal(added, 0);
  assert.equal(skipped, 2);
});
