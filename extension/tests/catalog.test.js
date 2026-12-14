import { test } from "node:test";
import assert from "node:assert/strict";
import { flattenCategory, filterProducts, sortProducts, countByBrand, groupWishlist, priceChange, brandPreset, hiddenForPreset, productLink } from "../src/catalog.js";

const p = (over) => ({
  id: "uniqlo:1", brand: "uniqlo", name: "니트", price: 30000, originalPrice: null, onSale: false,
  gender: "M", category: "knit", soldOut: null, ...over,
});
const all = { gender: "all", brands: ["uniqlo", "spao"], minPrice: null, maxPrice: null, onlySale: false, hideSoldOut: false };

test("flattenCategory는 해당 카테고리 슬롯만 모으고 같은 상품은 하나로 합친다", () => {
  const slots = {
    "uniqlo:M:knit": { items: [p({ id: "uniqlo:1", gender: "U" }), p({ id: "uniqlo:2" })] },
    "uniqlo:W:knit": { items: [p({ id: "uniqlo:1", gender: "U" })] },
    "spao:W:knit": { items: [p({ id: "spao:9", brand: "spao", gender: "W" })] },
    "spao:W:pants": { items: [p({ id: "spao:7", brand: "spao", category: "pants" })] },
  };
  const ids = flattenCategory(slots, "knit").map((x) => x.id).sort();
  assert.deepEqual(ids, ["spao:9", "uniqlo:1", "uniqlo:2"]);
});

test("성별 필터에서 공용 상품은 남성·여성 모두에 나온다", () => {
  const list = [p({ id: "a", gender: "M" }), p({ id: "b", gender: "W" }), p({ id: "c", gender: "U" })];
  assert.deepEqual(filterProducts(list, { ...all, gender: "M" }).map((x) => x.id), ["a", "c"]);
  assert.deepEqual(filterProducts(list, { ...all, gender: "W" }).map((x) => x.id), ["b", "c"]);
  assert.equal(filterProducts(list, all).length, 3);
});

test("브랜드 필터는 선택한 브랜드만 남긴다", () => {
  const list = [p({ id: "a" }), p({ id: "b", brand: "spao" })];
  assert.deepEqual(filterProducts(list, { ...all, brands: ["spao"] }).map((x) => x.id), ["b"]);
});

test("가격 범위는 한쪽만 있어도 동작하고 경계값을 포함한다", () => {
  const list = [p({ id: "a", price: 10000 }), p({ id: "b", price: 30000 }), p({ id: "c", price: 50000 })];
  assert.deepEqual(filterProducts(list, { ...all, maxPrice: 30000 }).map((x) => x.id), ["a", "b"]);
  assert.deepEqual(filterProducts(list, { ...all, minPrice: 30000 }).map((x) => x.id), ["b", "c"]);
  assert.deepEqual(filterProducts(list, { ...all, minPrice: 20000, maxPrice: 40000 }).map((x) => x.id), ["b"]);
});

test("할인 중만은 onSale인 상품만 남긴다", () => {
  const list = [p({ id: "a" }), p({ id: "b", onSale: true })];
  assert.deepEqual(filterProducts(list, { ...all, onlySale: true }).map((x) => x.id), ["b"]);
});

test("품절 제외는 품절이 확인된 상품만 빼고, 품절 정보가 없는 상품은 남긴다", () => {
  const list = [p({ id: "a", soldOut: true }), p({ id: "b", soldOut: false }), p({ id: "c", soldOut: null })];
  assert.deepEqual(filterProducts(list, { ...all, hideSoldOut: true }).map((x) => x.id), ["b", "c"]);
});

test("정렬은 원본을 바꾸지 않고 새 배열을 돌려준다", () => {
  const list = [p({ id: "a", price: 30000 }), p({ id: "b", price: 10000 })];
  const sorted = sortProducts(list, "low");
  assert.deepEqual(sorted.map((x) => x.id), ["b", "a"]);
  assert.deepEqual(list.map((x) => x.id), ["a", "b"]);
  assert.deepEqual(sortProducts(list, "high").map((x) => x.id), ["a", "b"]);
});

test("할인율순은 할인율이 큰 순이고, 정가를 모르는 상품은 뒤로 간다", () => {
  const list = [
    p({ id: "none", price: 10000 }),
    p({ id: "half", price: 10000, originalPrice: 20000, onSale: true }),
    p({ id: "tenth", price: 18000, originalPrice: 20000, onSale: true }),
  ];
  assert.deepEqual(sortProducts(list, "off").map((x) => x.id), ["half", "tenth", "none"]);
});

test("countByBrand는 브랜드별 개수를 센다", () => {
  const list = [p({ id: "a" }), p({ id: "b" }), p({ id: "c", brand: "spao" })];
  assert.deepEqual(countByBrand(list), { uniqlo: 2, spao: 1 });
});

test("groupWishlist는 브랜드 순서대로 묶고 소계와 합계를 낸다", () => {
  const wish = [p({ id: "a", price: 10000 }), p({ id: "b", brand: "spao", price: 5000 }), p({ id: "c", price: 20000 })];
  const result = groupWishlist(wish, ["uniqlo", "spao", "topten"]);
  assert.deepEqual(result.groups.map((g) => [g.brand, g.subtotal, g.items.length]), [["uniqlo", 30000, 2], ["spao", 5000, 1]]);
  assert.equal(result.total, 35000);
});

test("검색어는 이름에 모든 단어가 들어 있는 상품만 남기고, 대소문자와 앞뒤 공백을 무시한다", () => {
  const list = [p({ id: "a", name: "와이드 Denim 팬츠" }), p({ id: "b", name: "와이드 슬랙스" }), p({ id: "c", name: "데님 셔츠" })];
  const ids = (query) => filterProducts(list, { ...all, query }).map((x) => x.id);
  assert.deepEqual(ids("와이드"), ["a", "b"]);
  assert.deepEqual(ids("  denim 와이드 "), ["a"]);
  assert.deepEqual(ids("   "), ["a", "b", "c"]);
  assert.deepEqual(filterProducts(list, all).length, 3, "검색어가 없으면 거르지 않는다");
});

const GROUPED = [
  { key: "uniqlo", group: "spa" }, { key: "zara", group: "spa" },
  { key: "cos", group: "premium" }, { key: "arket", group: "premium" },
];

test("brandPreset은 끈 브랜드가 없으면 전체, 한 묶음만 켜져 있으면 그 묶음을 돌려준다", () => {
  assert.equal(brandPreset([], GROUPED), "all");
  assert.equal(brandPreset(["cos", "arket"], GROUPED), "spa");
  assert.equal(brandPreset(["zara", "uniqlo"], GROUPED), "premium");
});

test("brandPreset은 묶음과 딱 맞지 않는 선택이면 null을 돌려준다", () => {
  assert.equal(brandPreset(["zara"], GROUPED), null);
  assert.equal(brandPreset(["zara", "cos", "arket"], GROUPED), null);
  assert.equal(brandPreset(["uniqlo", "zara", "cos", "arket"], GROUPED), null);
});

test("brandPreset은 지금은 없는 브랜드가 끈 목록에 남아 있어도 무시한다", () => {
  assert.equal(brandPreset(["gone"], GROUPED), "all");
});

test("hiddenForPreset은 전체면 아무것도 끄지 않고, 묶음이면 다른 묶음의 브랜드를 끈다", () => {
  assert.deepEqual(hiddenForPreset("all", GROUPED), []);
  assert.deepEqual(hiddenForPreset("premium", GROUPED), ["uniqlo", "zara"]);
  assert.equal(brandPreset(hiddenForPreset("spa", GROUPED), GROUPED), "spa");
});

test("priceChange는 찜했을 때보다 내렸으면 음수, 올랐으면 양수 차액을 돌려준다", () => {
  assert.deepEqual(priceChange(p({ price: 49900, wishedPrice: 59900 })), { from: 59900, diff: -10000 });
  assert.deepEqual(priceChange(p({ price: 35000, wishedPrice: 30000 })), { from: 30000, diff: 5000 });
});

test("priceChange는 가격이 그대로이거나 찜했을 때 가격을 모르면 null을 돌려준다", () => {
  assert.equal(priceChange(p({ price: 30000, wishedPrice: 30000 })), null);
  assert.equal(priceChange(p({ price: 30000 })), null);
});

const MUSINSA = { brand: "musinsa", url: "https://www.musinsa.com/products/7515780" };

test("안드로이드에서는 무신사 상품을 앱을 직접 여는 주소로 바꾸고, 앱이 없으면 웹 페이지로 가게 한다", () => {
  assert.equal(
    productLink(MUSINSA, "android"),
    "intent://web?link=https%3A%2F%2Fwww.musinsa.com%2Fproducts%2F7515780#Intent;scheme=musinsaad;package=com.musinsa.store;S.browser_fallback_url=https%3A%2F%2Fwww.musinsa.com%2Fproducts%2F7515780;end",
  );
});

test("아이폰에서는 무신사 상품을 앱 연결 주소로 바꾸고, 앱이 없으면 웹 페이지로 가게 한다", () => {
  const link = new URL(productLink(MUSINSA, "ios"));
  assert.equal(link.origin + link.pathname, "https://musinsa.onelink.me/PvkC/");
  assert.equal(link.searchParams.get("af_dp"), "musinsaad://web?link=https%3A%2F%2Fwww.musinsa.com%2Fproducts%2F7515780");
  assert.equal(link.searchParams.get("deep_link_value"), link.searchParams.get("af_dp"));
  assert.equal(link.searchParams.get("af_ios_url"), MUSINSA.url);
});

test("PC이거나 다른 브랜드면 상품 주소를 그대로 쓴다", () => {
  const zara = { brand: "zara", url: "https://www.zara.com/kr/ko/p1.html" };
  assert.equal(productLink(MUSINSA, null), MUSINSA.url);
  assert.equal(productLink(zara, "android"), zara.url);
  assert.equal(productLink(zara, "ios"), zara.url);
});
