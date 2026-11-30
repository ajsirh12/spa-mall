// 브랜드와 카테고리 설정. 브랜드를 추가할 때는 이 파일과 parse.js의 PARSERS만 고친다.
// 주소와 선택자는 2026-11-30에 실제 브라우저로 확인한 값이다.

export const CATEGORIES = [
  { key: "outer", label: "아우터" },
  { key: "knit", label: "니트/가디건" },
  { key: "sweat", label: "맨투맨/후드" },
  { key: "tee", label: "티셔츠" },
  { key: "shirt", label: "셔츠" },
  { key: "pants", label: "팬츠" },
];

export const GENDERS = [
  { key: "M", label: "남성" },
  { key: "W", label: "여성" },
];

const UNIQLO = "https://www.uniqlo.com/kr/ko";
const SPAO = "https://www.spao.com/c/ctg?dispCategoryNo=";

export const BRANDS = {
  uniqlo: {
    name: "유니클로",
    home: `${UNIQLO}/`,
    // 카드 자체가 링크다. 정가와 품절은 목록에 나오지 않는다.
    selectors: { tile: "a.product-tile__link", link: null, name: null },
    hasSoldOut: false,
    pages: {
      M: {
        outer: `${UNIQLO}/men/outerwear`,
        knit: `${UNIQLO}/men/sweaters-and-knitwear`,
        sweat: `${UNIQLO}/men/tops/sweatshirts-and-hoodies`,
        tee: `${UNIQLO}/men/tops/t-shirts`,
        shirt: `${UNIQLO}/men/shirts-and-polo-shirts`,
        pants: `${UNIQLO}/men/bottoms`,
      },
      W: {
        outer: `${UNIQLO}/women/outerwear`,
        knit: `${UNIQLO}/women/sweaters-and-knitwear`,
        sweat: `${UNIQLO}/women/tops/sweatshirts-and-hoodies`,
        tee: `${UNIQLO}/women/tops/t-shirts`,
        shirt: `${UNIQLO}/women/shirts-and-blouses`,
        pants: `${UNIQLO}/women/bottoms`,
      },
    },
  },
  spao: {
    name: "스파오",
    home: "https://www.spao.com/",
    selectors: { tile: ".ui_item__inner", link: "a.ui_item__link", name: "p.name" },
    hasSoldOut: true,
    pages: {
      M: {
        outer: `${SPAO}2605000141`,
        knit: `${SPAO}2605000131`,
        sweat: `${SPAO}2605000136`,
        tee: `${SPAO}2605000102`,
        shirt: `${SPAO}2605000127`,
        pants: `${SPAO}2605000109`,
      },
      W: {
        outer: `${SPAO}2605000006`,
        knit: `${SPAO}2605000068`,
        sweat: `${SPAO}2605000073`,
        tee: `${SPAO}2605000015`,
        shirt: `${SPAO}2605000122`,
        pants: `${SPAO}2605000051`,
      },
    },
  },
};

export const BRAND_KEYS = Object.keys(BRANDS);
