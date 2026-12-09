// 브랜드 상품 목록 API의 항목을 상품 객체로 바꾸는 순수 함수들.

/**
 * @param {{ price: number, originalPrice: number | null }} product
 * @returns {number} 정가를 모르거나 할인이 없으면 0
 */
export function discountPercent(product) {
  const { price, originalPrice } = product;
  if (!originalPrice || originalPrice <= price) return 0;
  return Math.round((1 - price / originalPrice) * 100);
}

const UNIQLO_GENDERS = { MEN: "M", WOMEN: "W", UNISEX: "U" };

function parseUniqlo(item, ctx) {
  const base = item.prices?.base?.value ?? null;
  const price = item.prices?.promo?.value ?? base;
  // 가격을 내린 상품도 base가 이미 내린 가격이라, 인하 전 가격은 알 수 없는 경우가 많다.
  const originalPrice = base && price && base > price ? base : null;
  const color = item.representativeColorDisplayCode;
  const mainImages = item.images?.main ?? {};
  return {
    productNo: item.productId,
    name: item.name,
    price,
    originalPrice,
    onSale: originalPrice !== null || (item.representative?.flags?.priceFlags ?? []).length > 0,
    gender: UNIQLO_GENDERS[item.genderCategory] ?? ctx.gender,
    soldOut: null,
    imageUrl: (mainImages[color] ?? Object.values(mainImages)[0])?.image ?? "",
    url: `https://www.uniqlo.com/kr/ko/products/${item.productId}/${item.priceGroup ?? "00"}?colorDisplayCode=${color}`,
  };
}

const SPAO_GENDERS = { 우먼: "W", 맨: "M", 공용: "U" };
const SPAO_IMAGE_BASE = "https://spao-item.elandrs.com/";

function parseSpao(item, ctx) {
  const price = item.sellprice ?? null;
  const originalPrice = item.orgSellprice > price ? item.orgSellprice : null;
  const genderWord = (item.itemFlags ?? []).find((flag) => flag in SPAO_GENDERS);
  return {
    productNo: item.itemNo,
    name: item.itemName,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: SPAO_GENDERS[genderWord] ?? ctx.gender,
    soldOut: item.soldOutYn === "Y",
    imageUrl: item.representImagePath ? `${SPAO_IMAGE_BASE}${item.representImagePath}` : "",
    url: `https://www.spao.com/i/item?itemNo=${item.itemNo}&lowerVendNo=${item.lowerVendNo ?? ""}`,
  };
}

const TOPTEN_IMAGE_BASE = "https://img.goodwearmall.com";

function parseTopten(item, ctx) {
  const price = item.LAST_SALE_PRC ?? null;
  const originalPrice = item.CVR_PRC > price ? item.CVR_PRC : null;
  return {
    productNo: item.GOD_NO,
    // 목록에 색상마다 항목이 따로 오고, 같은 상품은 이름이 같다.
    colorGroup: item.GOD_NM,
    name: item.GOD_NM,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: ctx.gender,
    soldOut: item.SOLDOUT_YN === "Y",
    imageUrl: item.IMG_URL ? `${TOPTEN_IMAGE_BASE}${item.IMG_URL}` : "",
    url: `https://topten10.goodwearmall.com/product/${item.GOD_NO}/detail`,
  };
}

const ZARA_GENDERS = { WOMAN: "W", MAN: "M" };
const ZARA_IMAGE_WIDTH = "400";

function parseZara(item, ctx) {
  const price = item.price ?? null;
  const originalPrice = item.oldPrice > price ? item.oldPrice : null;
  const image = item.detail?.colors?.[0]?.xmedia?.find((media) => media.url)?.url;
  const seo = item.seo;
  return {
    productNo: item.id,
    // 같은 코드에 무늬가 다른 상품이 섞여 있어 이름까지 같아야 같은 상품이다.
    colorGroup: seo ? `${seo.seoProductId}|${item.name}` : undefined,
    name: item.name,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: ZARA_GENDERS[item.sectionName] ?? ctx.gender,
    soldOut: item.availability === "out_of_stock",
    imageUrl: image ? image.replace("{width}", ZARA_IMAGE_WIDTH) : "",
    url: seo ? `https://www.zara.com/kr/ko/${seo.keyword}-p${seo.seoProductId}.html?v1=${seo.discernProductId}` : "",
  };
}

// 상품 번호 10자리 중 앞 7자리가 상품, 뒤 3자리가 색상이다.
const HM_PRODUCT_DIGITS = 7;

function parseHm(item, ctx) {
  const amounts = (item.prices ?? []).map((entry) => entry.price).filter(Boolean);
  const price = amounts.length ? Math.min(...amounts) : null;
  const regular = item.prices?.find((entry) => entry.priceType === "whitePrice")?.price;
  const originalPrice = regular > price ? regular : null;
  const stockState = item.availability?.stockState;
  return {
    productNo: item.id,
    colorGroup: item.id ? String(item.id).slice(0, HM_PRODUCT_DIGITS) : undefined,
    name: item.productName,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: ctx.gender,
    soldOut: stockState ? stockState !== "Available" : null,
    imageUrl: item.modelImage ?? item.productImage ?? "",
    url: item.url ? `https://www2.hm.com${item.url}` : "",
  };
}

const MUSINSA_GENDERS = { 남성: "M", 여성: "W", 공용: "U" };
// 색상마다 상품이 따로 있고 이름 끝에 "[블랙]"처럼 색상이 붙는다.
const MUSINSA_COLOR_SUFFIX = /\s*\[[^\]]+\]$/;

function parseMusinsa(item, ctx) {
  const fullName = item.goodsName ?? "";
  const name = fullName.replace(MUSINSA_COLOR_SUFFIX, "") || fullName;
  const price = item.price ?? null;
  const originalPrice = item.normalPrice > price ? item.normalPrice : null;
  return {
    productNo: item.goodsNo,
    colorGroup: name || undefined,
    name,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: MUSINSA_GENDERS[item.displayGenderText] ?? ctx.gender,
    soldOut: item.isSoldOut === true,
    imageUrl: item.thumbnail ?? "",
    url: item.goodsLinkUrl ?? "",
  };
}

const GB_IMAGE_BASE = "https://image.thehyundai.com/";
const GB_IMAGE_SIZE = "?RS=400x600&AR=0&SF=webp";

// COS와 아르켓은 같은 플랫폼이라 항목 모양이 같다. 품번은 H&M처럼 앞 7자리가 상품, 뒤 3자리가 색상이다.
const parseGb = (site) => (item, ctx) => {
  const price = item.sellPrc ?? null;
  const originalPrice = item.csmPrc > price ? item.csmPrc : null;
  return {
    productNo: item.articleNum,
    colorGroup: item.articleNum ? String(item.articleNum).slice(0, HM_PRODUCT_DIGITS) : undefined,
    name: item.slitmNm,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: ctx.gender,
    soldOut: null,
    imageUrl: item.listMainImg ? `${GB_IMAGE_BASE}${item.listMainImg}${GB_IMAGE_SIZE}` : "",
    url: item.globalUrl ? `${site}${item.globalUrl}` : "",
  };
};

const MD_GENDERS = { WOMEN: "W", MEN: "M" };
const MD_IMAGE_WIDTH = "&w=400";
const MD_REFERENCE = /l\d+$/;
const amounts = (values) => values.map(Number).filter((value) => value > 0);

// fetch-items가 색상마다 한 항목으로 펼쳐 준 것을 받는다. 가격은 사이즈마다 글자로 들어 있다.
function parseMassimoDutti(item, ctx) {
  const prices = amounts(item.sizes.map((size) => size.price));
  const price = prices.length ? Math.min(...prices) : null;
  const regular = Math.max(0, ...amounts(item.sizes.map((size) => size.oldPrice)));
  const originalPrice = regular > price ? regular : null;
  // 같은 옷이 색상마다 다른 상품 번호로 올라와 있기도 해서, 주소 끝의 품번("l00904214")으로 묶는다.
  const reference = MD_REFERENCE.exec(item.productUrl ?? "")?.[0] ?? String(item.id);
  return {
    productNo: `${reference}-${item.colorId}`,
    colorGroup: reference,
    name: item.name,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: MD_GENDERS[item.section] ?? ctx.gender,
    soldOut: !item.sizes.some((size) => size.isBuyable),
    imageUrl: item.image ? `${item.image}${MD_IMAGE_WIDTH}` : "",
    url: `https://www.massimodutti.com/kr/${item.productUrl}?pelement=${item.id}`,
  };
}

// 색상마다 상품이 따로 있고 이름 끝에 "_Black"이나 " - Gray"처럼 색상이 붙는다.
const POTTERY_COLOR_SUFFIX = /(?:_| - )[^_-]+$/;

function parsePottery(item, ctx) {
  const fullName = item.name ?? "";
  const name = fullName.replace(POTTERY_COLOR_SUFFIX, "") || fullName;
  const price = item.price?.price ?? null;
  const originalPrice = item.price?.wishPrice > price ? item.price.wishPrice : null;
  return {
    productNo: item.code,
    // 남성관과 여성관에 이름이 같은 다른 상품이 있다.
    colorGroup: name ? `${ctx.gender}|${name}` : undefined,
    name,
    price,
    originalPrice,
    onSale: originalPrice !== null,
    gender: ctx.gender,
    soldOut: item.soldOutYn === "Y",
    imageUrl: item.representationImage ?? "",
    url: `https://www.kolonmall.com/Product/${item.code}`,
  };
}

const PARSERS = {
  uniqlo: parseUniqlo, spao: parseSpao, topten: parseTopten, zara: parseZara, hm: parseHm, musinsa: parseMusinsa,
  cos: parseGb("https://www.cos.com/ko-kr"), arket: parseGb("https://www.arket.com/ko-kr"),
  massimodutti: parseMassimoDutti, pottery: parsePottery,
};

// 같은 상품의 색상들을 카드 한 장으로 합친다. 대표는 살 수 있는 색상 중 가장 싼 것, 모두 품절이면 그중 가장 싼 것이다.
function mergeColors(colors) {
  const available = colors.filter((color) => color.soldOut !== true);
  const candidates = available.length ? available : colors;
  const cheapest = candidates.reduce((best, color) => (color.price < best.price ? color : best));
  return {
    ...cheapest,
    colorCount: colors.length,
    priceVaries: candidates.some((color) => color.price !== cheapest.price),
  };
}

/**
 * @param {string} brandKey
 * @param {object[]} items 브랜드 API가 돌려준 상품 항목
 * @param {{ gender: "M" | "W", category: string, now: number }} ctx
 * @returns {object[]} 이름·가격·상품 번호가 모두 있는 상품만, 중복 없이. 같은 상품의 색상들은 대표 색상 하나로 합친다.
 */
export function toProducts(brandKey, items, ctx) {
  const parse = PARSERS[brandKey];
  if (!parse) throw new Error(`알 수 없는 브랜드: ${brandKey}`);

  const groups = new Map();
  for (const item of items) {
    const { productNo, colorGroup = productNo, ...fields } = parse(item, ctx);
    if (!productNo || !fields.name || !fields.price) continue;
    // 대표 색상이 바뀌어도 같은 카드로 남도록 id는 색상이 아니라 상품 단위로 붙인다.
    const id = `${brandKey}:${colorGroup}`;
    const colors = groups.get(id) ?? new Map();
    if (!colors.has(productNo)) colors.set(productNo, { id, brand: brandKey, ...fields, category: ctx.category, collectedAt: ctx.now });
    groups.set(id, colors);
  }
  return [...groups.values()].map((byProductNo) => mergeColors([...byProductNo.values()]));
}
