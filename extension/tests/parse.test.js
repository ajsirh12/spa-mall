import { test } from "node:test";
import assert from "node:assert/strict";
import { discountPercent, toProducts } from "../src/parse.js";

const ctx = { gender: "M", category: "outer", now: 1000 };

// 아래 입력은 2026-11-30에 실제 브랜드 API 응답에서 본 모양이다(쓰는 항목만 남김).
const uniqloItem = {
  productId: "E492561-000",
  priceGroup: "00",
  name: "심리스다운재킷",
  genderCategory: "MEN",
  prices: { base: { value: 149000 }, promo: { value: 149000 } },
  representativeColorDisplayCode: "56",
  images: { main: { "19": { image: "https://image.uniqlo.com/a_19.jpg" }, "56": { image: "https://image.uniqlo.com/a_56.jpg" } } },
  representative: { flags: { priceFlags: [{ code: "discount" }], productFlags: [] }, sales: true },
};
const spaoItem = {
  itemNo: "2605001357",
  lowerVendNo: "LV26000002",
  itemName: "[소프트얀] 여성 라운드넥 카디건_SPCKG23W01",
  orgSellprice: 35900,
  sellprice: 17900,
  representImagePath: "r/image/item/2026-05-15/6a60ebbb.jpg",
  itemFlags: ["우먼", "S-XL"],
  soldOutYn: "N",
};

test("discountPercent는 정가가 있을 때만 할인율을 계산한다", () => {
  assert.equal(discountPercent({ price: 17900, originalPrice: 35900 }), 50);
  assert.equal(discountPercent({ price: 29900, originalPrice: null }), 0);
  assert.equal(discountPercent({ price: 29900, originalPrice: 29900 }), 0);
});

test("유니클로 API 항목을 상품으로 바꾼다", () => {
  const [p] = toProducts("uniqlo", [uniqloItem], ctx);
  assert.equal(p.id, "uniqlo:E492561-000");
  assert.equal(p.name, "심리스다운재킷");
  assert.equal(p.price, 149000);
  assert.equal(p.originalPrice, null, "유니클로는 인하 전 가격을 주지 않는다");
  assert.equal(p.onSale, true, "가격 표시(priceFlags)가 있으면 할인 중이다");
  assert.equal(p.gender, "M");
  assert.equal(p.soldOut, null);
  assert.equal(p.imageUrl, "https://image.uniqlo.com/a_56.jpg", "대표 색상 이미지를 쓴다");
  assert.equal(p.url, "https://www.uniqlo.com/kr/ko/products/E492561-000/00?colorDisplayCode=56");
  assert.equal(p.category, "outer");
  assert.equal(p.collectedAt, 1000);
});

test("유니클로 promo가 없으면 base 가격을 쓰고, 표시가 없으면 정가 판매다", () => {
  const item = { ...uniqloItem, prices: { base: { value: 49900 }, promo: null }, representative: { flags: { priceFlags: [] } } };
  const [p] = toProducts("uniqlo", [item], ctx);
  assert.equal(p.price, 49900);
  assert.equal(p.onSale, false);
});

test("유니클로 promo가 base보다 낮으면 base를 정가로 본다", () => {
  const item = { ...uniqloItem, prices: { base: { value: 49900 }, promo: { value: 39900 } }, representative: { flags: { priceFlags: [] } } };
  const [p] = toProducts("uniqlo", [item], ctx);
  assert.equal(p.price, 39900);
  assert.equal(p.originalPrice, 49900);
  assert.equal(p.onSale, true);
});

test("유니클로 UNISEX는 공용, 모르는 성별은 요청한 성별로 본다", () => {
  const [u] = toProducts("uniqlo", [{ ...uniqloItem, genderCategory: "UNISEX" }], ctx);
  const [w] = toProducts("uniqlo", [{ ...uniqloItem, genderCategory: "WOMEN" }], ctx);
  const [x] = toProducts("uniqlo", [{ ...uniqloItem, genderCategory: undefined }], ctx);
  assert.deepEqual([u.gender, w.gender, x.gender], ["U", "W", "M"]);
});

test("유니클로 대표 색상 이미지가 없으면 첫 이미지를 쓴다", () => {
  const [p] = toProducts("uniqlo", [{ ...uniqloItem, representativeColorDisplayCode: "99" }], ctx);
  assert.equal(p.imageUrl, "https://image.uniqlo.com/a_19.jpg");
});

test("스파오 API 항목을 상품으로 바꾼다", () => {
  const [p] = toProducts("spao", [spaoItem], { ...ctx, gender: "W", category: "knit" });
  assert.equal(p.id, "spao:2605001357");
  assert.equal(p.name, "[소프트얀] 여성 라운드넥 카디건_SPCKG23W01");
  assert.equal(p.price, 17900);
  assert.equal(p.originalPrice, 35900);
  assert.equal(p.onSale, true);
  assert.equal(p.gender, "W");
  assert.equal(p.soldOut, false);
  assert.equal(p.imageUrl, "https://spao-item.elandrs.com/r/image/item/2026-05-15/6a60ebbb.jpg");
  assert.equal(p.url, "https://www.spao.com/i/item?itemNo=2605001357&lowerVendNo=LV26000002");
});

test("스파오의 공용·맨 표시와 품절을 읽고, 할인이 없으면 정가를 비운다", () => {
  const unisex = { ...spaoItem, orgSellprice: 29900, sellprice: 29900, itemFlags: ["공용", "S-XL"], soldOutYn: "Y" };
  const men = { ...spaoItem, itemFlags: ["맨", "M-XL"] };
  const none = { ...spaoItem, itemFlags: [] };
  const [u] = toProducts("spao", [unisex], { ...ctx, gender: "W" });
  const [m] = toProducts("spao", [men], { ...ctx, gender: "W" });
  const [n] = toProducts("spao", [none], { ...ctx, gender: "W" });
  assert.equal(u.gender, "U");
  assert.equal(u.soldOut, true);
  assert.equal(u.originalPrice, null);
  assert.equal(u.onSale, false);
  assert.equal(m.gender, "M");
  assert.equal(n.gender, "W", "표시가 없으면 요청한 성별로 본다");
});

test("이름, 가격, 상품 번호 중 하나라도 없으면 버린다", () => {
  const noPrice = { ...uniqloItem, prices: {} };
  const noId = { ...uniqloItem, productId: undefined };
  const noName = { ...spaoItem, itemName: "" };
  assert.deepEqual(toProducts("uniqlo", [noPrice, noId], ctx), []);
  assert.deepEqual(toProducts("spao", [noName], ctx), []);
});

test("같은 상품이 두 번 오면 하나만 남긴다", () => {
  assert.equal(toProducts("uniqlo", [uniqloItem, uniqloItem], ctx).length, 1);
});

test("모르는 브랜드는 오류를 낸다", () => {
  assert.throws(() => toProducts("nobrand", [uniqloItem], ctx), /nobrand/);
});
