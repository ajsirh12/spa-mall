import { test } from "node:test";
import assert from "node:assert/strict";
import { extractKolonProducts, flattenMassimoDutti } from "../src/extract.js";

// 코오롱몰 목록 페이지는 상품 자료를 스크립트 안에 넣어 보낸다. 같은 상품이 여러 번 들어 있고, JSON에 없는 undefined도 섞여 있다.
const product = (code, name) => `{"__typename":"productResult","code":"${code}","name":"${name}","price":{"__typename":"price","price":159000,"wishPrice":159000}}`;
const page = (products, total) => `<html><script>(window[Symbol.for("ApolloSSRDataTransport")] ??= []).push({"rehydrate":{"a":{"data":undefined},"b":{"data":{"productSearchCodes":{"results":[${products.join(",")}],"totalCount":${total}}}}}})</script>
<script>push({"again":[${products.join(",")}],"nextFetchPolicy":undefined})</script></html>`;

test("extractKolonProducts는 페이지에서 상품을 중복 없이 꺼내고 전체 개수를 읽는다", () => {
  const html = page([product("K1", "Comfort Shirt_White"), product("K2", "Wool Knit_Black")], 61);
  const { items, total } = extractKolonProducts(html);
  assert.deepEqual(items.map((item) => item.code), ["K1", "K2"]);
  assert.equal(items[0].price.price, 159000);
  assert.equal(total, 61);
});

test("extractKolonProducts는 이름에 중괄호나 따옴표가 있어도 상품의 끝을 제대로 찾는다", () => {
  const { items } = extractKolonProducts(page([product("K1", 'A {B} \\"C\\"_Black'), product("K2", "Next_Navy")], 2));
  assert.equal(items[0].name, 'A {B} "C"_Black');
  assert.equal(items.length, 2);
});

test("extractKolonProducts는 상품이 없는 페이지에서 빈 목록을 돌려주고, 전체 개수가 없으면 null을 돌려준다", () => {
  assert.deepEqual(extractKolonProducts(page([], 0)), { items: [], total: 0 });
  assert.deepEqual(extractKolonProducts("<html></html>"), { items: [], total: null });
});

test("extractKolonProducts는 상품 자료가 중간에 잘려 있으면 오류를 낸다", () => {
  assert.throws(() => extractKolonProducts('<script>[{"__typename":"productResult","code":"K1","name":"잘림'), /상품 자료를 읽지 못했습니다/);
});

// 2026-12-09에 마시모두띠 상세 API 응답에서 본 모양이다(쓰는 항목만 남김).
const mdProduct = {
  id: 70854232,
  name: "코튼 블렌드 니트 집업 카디건",
  productUrl: "코튼-블렌드-니트-집업-카디건-l00904214",
  sectionNameEN: "MEN",
  bundleProductSummaries: [{
    detail: {
      colors: [
        { id: "533", name: "카키", sizes: [{ price: "129000", oldPrice: null, isBuyable: true, weight: "485.0" }] },
        { id: "401", name: "네이비블루", sizes: [{ price: "99000", oldPrice: "129000", isBuyable: false }] },
      ],
      xmedia: [
        { colorCode: "401", xmediaItems: [{ medias: [{ extraInfo: {} }, { extraInfo: { deliveryUrl: "https://static.massimodutti.net/a/401.jpg?ts=1" } }] }] },
        // 이름이 -r로 끝나는 사진은 40px짜리 색상 견본이라 건너뛴다.
        { colorCode: "533", xmediaItems: [{ medias: [{ extraInfo: { deliveryUrl: "https://static.massimodutti.net/a/533-r.jpg?ts=2" } }] }, { medias: [{ extraInfo: { deliveryUrl: "https://static.massimodutti.net/a/533.jpg?ts=2" } }] }] },
      ],
    },
  }],
};

test("flattenMassimoDutti는 상품을 색상마다 한 항목으로, 쓰는 값만 남겨 펼친다", () => {
  assert.deepEqual(flattenMassimoDutti(mdProduct), [
    { id: 70854232, name: "코튼 블렌드 니트 집업 카디건", productUrl: "코튼-블렌드-니트-집업-카디건-l00904214", section: "MEN", colorId: "533",
      sizes: [{ price: "129000", oldPrice: null, isBuyable: true }], image: "https://static.massimodutti.net/a/533.jpg?ts=2" },
    { id: 70854232, name: "코튼 블렌드 니트 집업 카디건", productUrl: "코튼-블렌드-니트-집업-카디건-l00904214", section: "MEN", colorId: "401",
      sizes: [{ price: "99000", oldPrice: "129000", isBuyable: false }], image: "https://static.massimodutti.net/a/401.jpg?ts=1" },
  ]);
});

test("flattenMassimoDutti는 색상이나 사진이 없는 상품도 오류 없이 다룬다", () => {
  assert.deepEqual(flattenMassimoDutti({ id: 1, name: "x" }), []);
  const [only] = flattenMassimoDutti({ id: 1, name: "x", detail: { colors: [{ id: "800", sizes: [] }] } });
  assert.equal(only.image, "");
});
