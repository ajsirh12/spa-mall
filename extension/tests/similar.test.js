import { test } from "node:test";
import assert from "node:assert/strict";
import { findSimilar } from "../src/similar.js";

const product = (id, name, extra = {}) => ({ id, brand: id.split(":")[0], name, category: "pants", gender: "M", price: 10000, ...extra });

const POOL = [
  product("spao:1", "와이드 데님 팬츠"),
  product("topten:1", "와이드핏 데님팬츠"),
  product("zara:1", "슬림 핏 치노 팬츠"),
  product("hm:1", "코튼 조거 팬츠"),
  product("musinsa:1", "와이드 데님 팬츠 [블랙]"),
  product("uniqlo:2", "와이드 데님 팬츠 롱"),
];
const TARGET = product("uniqlo:1", "와이드 데님 팬츠");

test("이름이 닮은 상품을 닮은 순서로 돌려준다", () => {
  const ids = findSimilar(TARGET, POOL).map((p) => p.id);
  assert.deepEqual(ids.slice(0, 2).sort(), ["musinsa:1", "spao:1"]);
  assert.ok(ids.includes("topten:1"), "띄어쓰기가 달라도 찾는다");
  assert.ok(!ids.includes("hm:1"), "카테고리 이름만 겹치는 상품은 빼야 한다");
});

test("같은 브랜드 상품과 자기 자신은 제외한다", () => {
  const ids = findSimilar(TARGET, [TARGET, ...POOL]).map((p) => p.id);
  assert.ok(!ids.includes("uniqlo:1"));
  assert.ok(!ids.includes("uniqlo:2"));
});

test("성별이 반대인 상품은 제외하고 공용은 포함한다", () => {
  const pool = [
    product("spao:1", "와이드 데님 팬츠", { gender: "W" }),
    product("topten:1", "와이드 데님 팬츠", { gender: "U" }),
    product("zara:1", "와이드 데님 팬츠"),
    product("hm:1", "코튼 조거 팬츠"),
  ];
  assert.deepEqual(findSimilar(TARGET, pool).map((p) => p.id).sort(), ["topten:1", "zara:1"]);
});

test("성별을 나타내는 말은 닮음 판단에서 뺀다", () => {
  const pool = [product("musinsa:1", "우먼즈 코튼 조거 팬츠"), product("musinsa:2", "우먼즈 와이드 데님 팬츠"), product("hm:1", "슬림 치노 팬츠")];
  const target = product("uniqlo:1", "우먼즈 슬림 치노 팬츠");
  assert.deepEqual(findSimilar(target, pool).map((p) => p.id), ["hm:1"]);
});

test("개수 제한을 지킨다", () => {
  const pool = ["spao", "zara", "hm"].flatMap((brand) => Array.from({ length: 4 }, (_, i) => product(`${brand}:${i}`, "와이드 데님 팬츠")));
  assert.equal(findSimilar(TARGET, [...pool, product("topten:1", "코튼 조거 팬츠")], 5).length, 5);
});

test("닮은 상품이 없으면 빈 목록을 돌려준다", () => {
  assert.deepEqual(findSimilar(TARGET, [product("hm:1", "코튼 조거 쇼츠")]), []);
});

test("한 브랜드가 결과를 독차지하지 않게 브랜드당 4개까지만 담는다", () => {
  const zara = Array.from({ length: 10 }, (_, i) => product(`zara:${i}`, "와이드 데님 팬츠"));
  const pool = [...zara, product("hm:1", "와이드 데님 팬츠", { price: 99000 }), product("hm:2", "코튼 조거 팬츠")];
  const ids = findSimilar(TARGET, pool).map((p) => p.id);
  assert.equal(ids.filter((id) => id.startsWith("zara:")).length, 4);
  assert.ok(ids.includes("hm:1"));
});

test("똑같이 닮았으면 싼 상품을 먼저 돌려준다", () => {
  const pool = [
    product("zara:1", "와이드 데님 팬츠", { price: 59900 }),
    product("hm:1", "와이드 데님 팬츠", { price: 29900 }),
    product("spao:1", "코튼 조거 팬츠"),
  ];
  assert.deepEqual(findSimilar(TARGET, pool).map((p) => p.id), ["hm:1", "zara:1"]);
});

test("품번·꼬리표·라인 이름은 닮음 판단에서 뺀다", () => {
  const pool = [
    product("spao:1", "[WARM] 와이드 데님 팬츠 (RE)_SPTJG4VG61"),
    product("musinsa:1", "[한소희 PICK] 우먼즈 와이드 데님 팬츠"),
    product("zara:1", "ZW 컬렉션 와이드 데님 팬츠"),
    product("hm:1", "코튼 조거 팬츠"),
    product("hm:2", "슬림 치노 팬츠"),
  ];
  assert.deepEqual(findSimilar(TARGET, pool).map((p) => p.id).sort(), ["musinsa:1", "spao:1", "zara:1"]);
});

test("드문 꾸밈말이 붙어 있어도 옷 종류가 같으면 찾는다", () => {
  const filler = Array.from({ length: 20 }, (_, i) => product(`zara:${i}`, `코튼 조거 팬츠 ${i}`));
  const pool = [...filler, product("hm:1", "큐롯 팬츠"), product("hm:2", "와이드 큐롯 팬츠")];
  const ids = findSimilar(product("uniqlo:1", "헤링본 큐롯 팬츠"), pool).map((p) => p.id);
  assert.deepEqual(ids, ["hm:1", "hm:2"]);
});
