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

// 아래 세 입력은 2026-12-01에 실제 브랜드 API 응답에서 본 모양이다(쓰는 항목만 남김).
const toptenItem = {
  GOD_NO: "MSG4TC2404BK",
  GOD_NM: "여성) 플러피플리스 하이넥 집업",
  CVR_PRC: 39900,
  LAST_SALE_PRC: 19900,
  SOLDOUT_YN: "N",
  IMG_URL: "/goods/MSG4TC/MSG4TC2404BK_M.jpg",
};
const zaraItem = {
  id: 561261123,
  type: "Product",
  name: "솔라 이클립스 티셔츠",
  price: 29900,
  oldPrice: 49900,
  sectionName: "WOMAN",
  availability: "in_stock",
  detail: { colors: [{ xmedia: [{ url: "https://static.zara.net/assets/a1/a1.jpg?ts=1&w={width}" }] }] },
  seo: { keyword: "%E1%84%90%E1%85%B5", seoProductId: "04805129", discernProductId: 561261123 },
};
const hmItem = {
  id: "1260556002",
  productName: "리브드 티셔츠",
  prices: [
    { price: 29900, priceType: "whitePrice" },
    { price: 24900, priceType: "yellowPrice" },
  ],
  availability: { comingSoon: false, stockState: "Available" },
  modelImage: "https://image.hm.com/assets/hm/model.jpg",
  productImage: "https://image.hm.com/assets/hm/product.jpg",
  url: "/ko_kr/productpage.1260556002.html",
};

test("탑텐 API 항목을 상품으로 바꾼다", () => {
  const [p] = toProducts("topten", [toptenItem], { ...ctx, gender: "W", category: "knit" });
  assert.equal(p.id, "topten:여성) 플러피플리스 하이넥 집업", "색상이 바뀌어도 같은 상품이도록 이름이 id다");
  assert.equal(p.name, "여성) 플러피플리스 하이넥 집업");
  assert.equal(p.price, 19900);
  assert.equal(p.originalPrice, 39900);
  assert.equal(p.onSale, true);
  assert.equal(p.gender, "W");
  assert.equal(p.soldOut, false);
  assert.equal(p.imageUrl, "https://img.goodwearmall.com/goods/MSG4TC/MSG4TC2404BK_M.jpg");
  assert.equal(p.url, "https://topten10.goodwearmall.com/product/MSG4TC2404BK/detail");
});

test("탑텐은 색상마다 항목이 따로 오므로 같은 이름은 하나만 남기되, 품절이 아닌 색상을 고른다", () => {
  const soldOutBlack = { ...toptenItem, SOLDOUT_YN: "Y" };
  const ivory = { ...toptenItem, GOD_NO: "MSG4TC2404IV" };
  const navy = { ...toptenItem, GOD_NO: "MSG4TC2404NV" };
  const other = { ...toptenItem, GOD_NO: "MSG4EC2410KGR", GOD_NM: "여성) 램스울 크루넥 가디건", CVR_PRC: 39900, LAST_SALE_PRC: 39900 };
  const products = toProducts("topten", [soldOutBlack, ivory, navy, other], ctx);
  assert.deepEqual(products.map((p) => p.id), ["topten:여성) 플러피플리스 하이넥 집업", "topten:여성) 램스울 크루넥 가디건"]);
  assert.match(products[0].url, /MSG4TC2404IV/);
  assert.equal(products[0].soldOut, false);
  assert.equal(products[1].originalPrice, null);
  assert.equal(products[1].onSale, false);

  assert.equal(products[0].colorCount, 3);
  assert.equal(products[0].priceVaries, false);
  assert.equal(products[1].colorCount, 1);

  const [allOut] = toProducts("topten", [soldOutBlack, { ...ivory, SOLDOUT_YN: "Y" }], ctx);
  assert.equal(allOut.soldOut, true, "모든 색상이 품절이면 품절이다");
});

test("색상마다 가격이 다르면 살 수 있는 색상 중 가장 싼 것을 대표로 삼는다", () => {
  const full = { ...toptenItem, LAST_SALE_PRC: 39900 };
  const cheapest = { ...toptenItem, GOD_NO: "MSG4TC2404IV", LAST_SALE_PRC: 14900, IMG_URL: "/goods/iv.jpg" };
  const cheaperButOut = { ...toptenItem, GOD_NO: "MSG4TC2404NV", LAST_SALE_PRC: 9900, SOLDOUT_YN: "Y" };
  const [p, ...rest] = toProducts("topten", [full, cheaperButOut, cheapest], ctx);
  assert.deepEqual(rest, []);
  assert.equal(p.id, "topten:여성) 플러피플리스 하이넥 집업");
  assert.equal(p.price, 14900);
  assert.equal(p.onSale, true, "한 색상만 할인해도 할인 중이다");
  assert.equal(p.soldOut, false);
  assert.equal(p.imageUrl, "https://img.goodwearmall.com/goods/iv.jpg");
  assert.equal(p.url, "https://topten10.goodwearmall.com/product/MSG4TC2404IV/detail");
  assert.equal(p.colorCount, 3);
  assert.equal(p.priceVaries, true);

  const [onlyOutDiffers] = toProducts("topten", [full, cheaperButOut], ctx);
  assert.equal(onlyOutDiffers.priceVaries, false, "품절 색상의 가격은 비교하지 않는다");

  const [allOut] = toProducts("topten", [{ ...full, SOLDOUT_YN: "Y" }, cheaperButOut], ctx);
  assert.match(allOut.url, /MSG4TC2404NV/, "모두 품절이면 그중 가장 싼 색상이다");
  assert.equal(allOut.soldOut, true);
});

test("자라는 상품 코드와 이름이 모두 같은 색상만 합친다", () => {
  const regular = { ...zaraItem, id: 561261124, price: 49900, oldPrice: undefined, seo: { ...zaraItem.seo, discernProductId: 561261124 } };
  const otherPattern = { ...zaraItem, id: 561261125, name: "솔라 스트라이프 티셔츠" };
  const products = toProducts("zara", [regular, zaraItem, otherPattern], ctx);
  assert.deepEqual(products.map((p) => p.id), ["zara:04805129|솔라 이클립스 티셔츠", "zara:04805129|솔라 스트라이프 티셔츠"]);
  assert.match(products[0].url, /v1=561261123$/);
  assert.equal(products[0].price, 29900);
  assert.equal(products[0].colorCount, 2);
  assert.equal(products[0].priceVaries, true);
  assert.equal(products[1].colorCount, 1);
});

test("H&M은 상품 번호 앞 7자리가 같은 색상을 합친다", () => {
  const beige = { ...hmItem, id: "1260556005", prices: [{ price: 29900, priceType: "whitePrice" }] };
  const other = { ...hmItem, id: "1260557001" };
  const products = toProducts("hm", [beige, hmItem, other], ctx);
  assert.deepEqual(products.map((p) => p.id), ["hm:1260556", "hm:1260557"]);
  assert.match(products[0].url, /1260556002/);
  assert.equal(products[0].colorCount, 2);
  assert.equal(products[0].priceVaries, true);
});

test("색상을 합치지 않는 브랜드의 상품은 한 색상으로 표시한다", () => {
  const [p] = toProducts("uniqlo", [uniqloItem], ctx);
  assert.equal(p.colorCount, 1);
  assert.equal(p.priceVaries, false);
});

test("자라 API 항목을 상품으로 바꾼다", () => {
  const [p] = toProducts("zara", [zaraItem], ctx);
  assert.equal(p.id, "zara:04805129|솔라 이클립스 티셔츠");
  assert.equal(p.name, "솔라 이클립스 티셔츠");
  assert.equal(p.price, 29900);
  assert.equal(p.originalPrice, 49900);
  assert.equal(p.onSale, true);
  assert.equal(p.gender, "W", "요청한 성별이 아니라 상품의 구분을 따른다");
  assert.equal(p.soldOut, false);
  assert.equal(p.imageUrl, "https://static.zara.net/assets/a1/a1.jpg?ts=1&w=400");
  assert.equal(p.url, "https://www.zara.com/kr/ko/%E1%84%90%E1%85%B5-p04805129.html?v1=561261123");
});

test("자라의 정가 판매, 품절, 구분·이미지가 없는 경우를 읽는다", () => {
  const item = { ...zaraItem, oldPrice: undefined, sectionName: undefined, availability: "out_of_stock", detail: { colors: [] } };
  const [p] = toProducts("zara", [item], ctx);
  assert.equal(p.originalPrice, null);
  assert.equal(p.onSale, false);
  assert.equal(p.gender, "M");
  assert.equal(p.soldOut, true);
  assert.equal(p.imageUrl, "");
});

test("자라의 첫 이미지에 주소가 없으면 주소가 있는 다음 이미지를 쓴다", () => {
  const xmedia = [{ path: "/assets/layered/" }, { url: "https://static.zara.net/assets/p/p.jpg?w={width}" }];
  const [p] = toProducts("zara", [{ ...zaraItem, detail: { colors: [{ xmedia }] } }], ctx);
  assert.equal(p.imageUrl, "https://static.zara.net/assets/p/p.jpg?w=400");
});

test("H&M API 항목을 상품으로 바꾼다", () => {
  const [p] = toProducts("hm", [hmItem], { ...ctx, gender: "W", category: "tee" });
  assert.equal(p.id, "hm:1260556");
  assert.equal(p.name, "리브드 티셔츠");
  assert.equal(p.price, 24900, "여러 가격 중 가장 낮은 값이 판매가다");
  assert.equal(p.originalPrice, 29900);
  assert.equal(p.onSale, true);
  assert.equal(p.gender, "W");
  assert.equal(p.soldOut, false);
  assert.equal(p.imageUrl, "https://image.hm.com/assets/hm/model.jpg");
  assert.equal(p.url, "https://www2.hm.com/ko_kr/productpage.1260556002.html");
});

test("H&M의 정가 판매와 재고 없음, 재고 정보가 없는 경우를 읽는다", () => {
  const regular = { ...hmItem, prices: [{ price: 9900, priceType: "whitePrice" }], modelImage: undefined };
  const [p] = toProducts("hm", [regular], ctx);
  assert.equal(p.price, 9900);
  assert.equal(p.originalPrice, null);
  assert.equal(p.onSale, false);
  assert.equal(p.imageUrl, "https://image.hm.com/assets/hm/product.jpg");

  const [out] = toProducts("hm", [{ ...hmItem, availability: { stockState: "Out of stock" } }], ctx);
  const [unknown] = toProducts("hm", [{ ...hmItem, availability: undefined }], ctx);
  assert.equal(out.soldOut, true);
  assert.equal(unknown.soldOut, null);
});

// 2026-12-02에 실제 무신사 API 응답에서 본 모양이다(쓰는 항목만 남김).
const musinsaItem = {
  goodsNo: 7515780,
  goodsName: "워셔블 수피마 코튼 크루 넥 니트 [블랙]",
  goodsLinkUrl: "https://www.musinsa.com/products/7515780",
  thumbnail: "https://image.msscdn.net/images/goods_img/20261014/7515780/7515780_500.jpg",
  displayGenderText: "남성",
  isSoldOut: false,
  normalPrice: 49900,
  price: 45890,
};

test("무신사 API 항목을 상품으로 바꾸고, 이름 끝의 색상 표기는 뗀다", () => {
  const [p] = toProducts("musinsa", [musinsaItem], ctx);
  assert.equal(p.id, "musinsa:워셔블 수피마 코튼 크루 넥 니트");
  assert.equal(p.name, "워셔블 수피마 코튼 크루 넥 니트");
  assert.equal(p.price, 45890);
  assert.equal(p.originalPrice, 49900);
  assert.equal(p.onSale, true);
  assert.equal(p.gender, "M");
  assert.equal(p.soldOut, false);
  assert.equal(p.imageUrl, "https://image.msscdn.net/images/goods_img/20261014/7515780/7515780_500.jpg");
  assert.equal(p.url, "https://www.musinsa.com/products/7515780");
});

test("무신사는 색상 표기만 다른 상품을 합치고, 공용·여성 구분과 품절을 읽는다", () => {
  const gray = { ...musinsaItem, goodsNo: 7515781, goodsName: "워셔블 수피마 코튼 크루 넥 니트 [그레이]", price: 39900, goodsLinkUrl: "https://www.musinsa.com/products/7515781" };
  const noColor = { ...musinsaItem, goodsNo: 1, goodsName: "[컬래버] 에센셜 크루 넥 니트 (10 colors)", displayGenderText: "공용", normalPrice: 29900, price: 29900 };
  const woman = { ...musinsaItem, goodsNo: 2, goodsName: "우먼즈 튜닉 니트 [버건디]", displayGenderText: "여성", isSoldOut: true };
  const [merged, unisex, w] = toProducts("musinsa", [musinsaItem, gray, noColor, woman], ctx);
  assert.equal(merged.colorCount, 2);
  assert.equal(merged.price, 39900);
  assert.equal(merged.url, "https://www.musinsa.com/products/7515781");
  assert.equal(unisex.name, "[컬래버] 에센셜 크루 넥 니트 (10 colors)", "앞의 대괄호와 색상이 아닌 끝 표기는 그대로 둔다");
  assert.equal(unisex.gender, "U");
  assert.equal(unisex.originalPrice, null);
  assert.equal(w.gender, "W");
  assert.equal(w.soldOut, true);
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

// 2026-12-09에 COS 목록 API 응답에서 본 모양이다(쓰는 항목만 남김). 아르켓도 같은 플랫폼이다.
const cosItem = {
  slitmNm: "메리노 울 집업 후디",
  sellPrc: 150000,
  csmPrc: 150000,
  listMainImg: "3/7/7/16/B2/hnm40B2167738_6.jpg",
  globalUrl: "/men/knitwear/product.merino-wool-zip-up-hoodie-black.1350231003.html",
  articleNum: "1350231003",
};

test("COS API 항목을 상품으로 바꾼다", () => {
  const [p] = toProducts("cos", [cosItem], { ...ctx, category: "knit" });
  assert.equal(p.id, "cos:1350231");
  assert.equal(p.name, "메리노 울 집업 후디");
  assert.equal(p.price, 150000);
  assert.equal(p.originalPrice, null);
  assert.equal(p.onSale, false);
  assert.equal(p.gender, "M");
  assert.equal(p.soldOut, null, "목록 API에 믿을 만한 품절 정보가 없다");
  assert.equal(p.imageUrl, "https://image.thehyundai.com/3/7/7/16/B2/hnm40B2167738_6.jpg?RS=400x600&AR=0&SF=webp");
  assert.equal(p.url, "https://www.cos.com/ko-kr/men/knitwear/product.merino-wool-zip-up-hoodie-black.1350231003.html");
});

test("COS는 품번 앞 7자리가 같은 색상을 합치고, 정가보다 싸면 할인으로 본다", () => {
  const navy = { ...cosItem, articleNum: "1350231005", sellPrc: 105000 };
  const products = toProducts("cos", [cosItem, navy], ctx);
  assert.equal(products.length, 1);
  assert.equal(products[0].colorCount, 2);
  assert.equal(products[0].price, 105000);
  assert.equal(products[0].originalPrice, 150000);
  assert.equal(products[0].onSale, true);
});

test("아르켓은 같은 모양의 항목을 아르켓 주소로 바꾼다", () => {
  const [p] = toProducts("arket", [{ ...cosItem, globalUrl: "/men/knitwear/product.a.1350231003.html" }], ctx);
  assert.equal(p.id, "arket:1350231");
  assert.equal(p.url, "https://www.arket.com/ko-kr/men/knitwear/product.a.1350231003.html");
});

const potteryItem = {
  code: "K1786283792282031NO01",
  name: "Comfort Shirt_Light Green",
  representationImage: "https://images.kolonmall.com/Prod_Img/a_LS1.jpg",
  soldOutYn: "N",
  price: { price: 159000, wishPrice: 159000, discountRate: 0 },
};

test("포터리 항목을 상품으로 바꾸고, 이름 끝의 색상 표기는 뗀다", () => {
  const [p] = toProducts("pottery", [potteryItem], { ...ctx, category: "shirt" });
  assert.equal(p.id, "pottery:M|Comfort Shirt", "남성관과 여성관에 같은 이름이 있어 성별을 함께 넣는다");
  assert.equal(p.name, "Comfort Shirt");
  assert.equal(p.price, 159000);
  assert.equal(p.originalPrice, null);
  assert.equal(p.gender, "M");
  assert.equal(p.soldOut, false);
  assert.equal(p.imageUrl, "https://images.kolonmall.com/Prod_Img/a_LS1.jpg");
  assert.equal(p.url, "https://www.kolonmall.com/Product/K1786283792282031NO01");
});

test("포터리는 색상만 다른 상품을 합치고, 할인과 품절을 읽는다", () => {
  const navy = { ...potteryItem, code: "K2", name: "Comfort Shirt_Navy", soldOutYn: "Y", price: { price: 111300, wishPrice: 159000 } };
  const [p, ...rest] = toProducts("pottery", [potteryItem, navy], ctx);
  assert.equal(rest.length, 0);
  assert.equal(p.colorCount, 2);
  assert.equal(p.price, 159000, "품절이 아닌 색상이 대표다");
  const [sale] = toProducts("pottery", [navy], ctx);
  assert.equal(sale.originalPrice, 159000);
  assert.equal(sale.soldOut, true);
});

// fetch-items가 flattenMassimoDutti로 펼쳐 준 모양
const mdItem = {
  id: 70854232, name: "코튼 블렌드 니트 집업 카디건", productUrl: "코튼-블렌드-니트-집업-카디건-l00904214", section: "MEN", colorId: "533",
  sizes: [{ price: "129000", oldPrice: null, isBuyable: false }, { price: "129000", oldPrice: null, isBuyable: true }],
  image: "https://static.massimodutti.net/a/533.jpg?ts=2",
};

test("마시모두띠 항목을 상품으로 바꾼다", () => {
  const [p] = toProducts("massimodutti", [mdItem], { ...ctx, gender: "W", category: "knit" });
  assert.equal(p.id, "massimodutti:l00904214");
  assert.equal(p.name, "코튼 블렌드 니트 집업 카디건");
  assert.equal(p.price, 129000);
  assert.equal(p.originalPrice, null);
  assert.equal(p.gender, "M", "요청한 성별이 아니라 상품의 구분을 따른다");
  assert.equal(p.soldOut, false, "살 수 있는 사이즈가 하나라도 있으면 품절이 아니다");
  assert.equal(p.imageUrl, "https://static.massimodutti.net/a/533.jpg?ts=2&w=400");
  assert.equal(p.url, "https://www.massimodutti.com/kr/코튼-블렌드-니트-집업-카디건-l00904214?pelement=70854232");
});

test("마시모두띠는 색상을 합치고, 할인과 품절을 읽는다", () => {
  const navy = { ...mdItem, colorId: "401", sizes: [{ price: "99000", oldPrice: "129000", isBuyable: false }], image: "" };
  const [p, ...rest] = toProducts("massimodutti", [mdItem, navy], ctx);
  assert.equal(rest.length, 0);
  assert.equal(p.colorCount, 2);
  // 같은 옷이 색상마다 다른 상품 번호로 올라와 있기도 하다.
  const sameClothes = toProducts("massimodutti", [mdItem, { ...mdItem, id: 63726069 }, { ...navy, id: 63726069 }], ctx);
  assert.equal(sameClothes.length, 1);
  assert.equal(sameClothes[0].colorCount, 2);
  const [sale] = toProducts("massimodutti", [navy], ctx);
  assert.equal(sale.price, 99000);
  assert.equal(sale.originalPrice, 129000);
  assert.equal(sale.soldOut, true);
  assert.equal(sale.imageUrl, "");
});

test("포터리 이름 끝에 색상이 \" - Gray\"처럼 붙은 경우도 뗀다", () => {
  const gray = { ...potteryItem, code: "K3", name: "Short Sleeve Basic T-Shirt - Gray" };
  const blue = { ...potteryItem, code: "K4", name: "Short Sleeve Basic T-Shirt - Blue" };
  const products = toProducts("pottery", [gray, blue], ctx);
  assert.deepEqual(products.map((p) => p.name), ["Short Sleeve Basic T-Shirt"]);
  assert.equal(products[0].colorCount, 2);
});
