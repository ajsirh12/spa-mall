import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePrice, discountPercent, toProducts } from "../src/parse.js";

const ctx = { gender: "M", category: "knit", now: 1000 };

// 아래 입력은 2026-11-30에 실제 브랜드 페이지에서 본 글자다.
const uniqloRaw = {
  href: "https://www.uniqlo.com/kr/ko/products/E450543-000/00?colorDisplayCode=09",
  label: "캐시미어크루넥스웨터, 99,900원, 기간한정가격, UNISEX, 일부매장제품",
  text: "MEN, S-4XL 캐시미어크루넥스웨터 99,900원 기간한정가격 UNISEX, 일부매장제품 4.5 (245)",
  name: "",
  imageAlt: "캐시미어크루넥스웨터",
  image: "https://image.uniqlo.com/UQ/ST3/kr/imagesgoods/450543/item/krgoods_09_450543_3x4.jpg?width=304",
};
const spaoRaw = {
  href: "https://www.spao.com/i/item?itemNo=2605001357&lowerVendNo=LV26000002",
  label: "",
  text: "관심 [소프트얀] 여성 라운드넥 카디건_SPCKG23W01 출시가 35,900 원 할인율 50 % 판매가 17,900 원 화이트 그레이 우먼 S-XL 별점 4.8(894) 개의 상품평",
  name: "[소프트얀] 여성 라운드넥 카디건_SPCKG23W01",
  imageAlt: "[소프트얀] 여성 라운드넥 카디건_SPCKG23W01",
  image: "https://spao-item.elandrs.com/r/image/item/2026-05-15/6a60ebbb.jpg",
};

test("parsePrice는 쉼표와 원을 떼고 숫자로 바꾼다", () => {
  assert.equal(parsePrice("99,900원"), 99900);
  assert.equal(parsePrice(" 17,900 원"), 17900);
});

test("parsePrice는 숫자가 없으면 null을 돌려준다", () => {
  assert.equal(parsePrice(""), null);
  assert.equal(parsePrice("품절"), null);
  assert.equal(parsePrice(undefined), null);
});

test("discountPercent는 정가가 있을 때만 할인율을 계산한다", () => {
  assert.equal(discountPercent({ price: 17900, originalPrice: 35900 }), 50);
  assert.equal(discountPercent({ price: 29900, originalPrice: null }), 0);
  assert.equal(discountPercent({ price: 29900, originalPrice: 29900 }), 0);
});

test("유니클로 카드를 상품으로 바꾼다", () => {
  const [p] = toProducts("uniqlo", [uniqloRaw], ctx);
  assert.equal(p.id, "uniqlo:E450543-000");
  assert.equal(p.name, "캐시미어크루넥스웨터");
  assert.equal(p.price, 99900);
  assert.equal(p.originalPrice, null);
  assert.equal(p.onSale, true);
  assert.equal(p.gender, "U");
  assert.equal(p.soldOut, null);
  assert.equal(p.category, "knit");
  assert.equal(p.url, uniqloRaw.href);
  assert.equal(p.imageUrl, uniqloRaw.image);
  assert.equal(p.collectedAt, 1000);
});

test("유니클로 카드에 할인 표시와 UNISEX가 없으면 정가 판매, 페이지 성별로 본다", () => {
  const raw = { ...uniqloRaw, label: "메리노V넥스웨터, 49,900원" };
  const [p] = toProducts("uniqlo", [raw], ctx);
  assert.equal(p.onSale, false);
  assert.equal(p.gender, "M");
});

test("스파오 카드를 상품으로 바꾼다", () => {
  const [p] = toProducts("spao", [spaoRaw], { ...ctx, gender: "W" });
  assert.equal(p.id, "spao:2605001357");
  assert.equal(p.name, "[소프트얀] 여성 라운드넥 카디건_SPCKG23W01");
  assert.equal(p.price, 17900);
  assert.equal(p.originalPrice, 35900);
  assert.equal(p.onSale, true);
  assert.equal(p.gender, "W");
  assert.equal(p.soldOut, false);
});

test("스파오 카드의 공용·맨 표시와 품절을 읽는다", () => {
  const unisex = { ...spaoRaw, text: "관심 소프트얀 딥 브이넥 니트 판매가 29,900 원 그레이 공용 S-XL 품절" };
  const men = { ...spaoRaw, text: "관심 헤비 맨투맨 판매가 19,900 원 네이비 맨 M-XL" };
  const [u] = toProducts("spao", [unisex], { ...ctx, gender: "W" });
  const [m] = toProducts("spao", [men], { ...ctx, gender: "W" });
  assert.equal(u.gender, "U");
  assert.equal(u.soldOut, true);
  assert.equal(u.originalPrice, null);
  assert.equal(u.onSale, false);
  assert.equal(m.gender, "M");
});

test("이름, 가격, 상품 번호 중 하나라도 없으면 버린다", () => {
  const noPrice = { ...uniqloRaw, label: "캐시미어크루넥스웨터" , text: "" };
  const noId = { ...uniqloRaw, href: "https://www.uniqlo.com/kr/ko/men" };
  const noName = { ...spaoRaw, name: "", imageAlt: "" };
  assert.deepEqual(toProducts("uniqlo", [noPrice, noId], ctx), []);
  assert.deepEqual(toProducts("spao", [noName], ctx), []);
});

test("같은 상품이 한 페이지에 두 번 나오면 하나만 남긴다", () => {
  assert.equal(toProducts("uniqlo", [uniqloRaw, uniqloRaw], ctx).length, 1);
});

test("모르는 브랜드는 오류를 낸다", () => {
  assert.throws(() => toProducts("nobrand", [uniqloRaw], ctx), /nobrand/);
});
