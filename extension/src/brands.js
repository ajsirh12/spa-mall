// 브랜드와 카테고리 설정. 브랜드를 추가할 때는 이 파일, parse.js의 PARSERS, fetch-items.js의 fetchers를 고친다.
// 번호는 2026-11-30에 각 브랜드 사이트가 실제로 보내는 요청에서 확인한 값이다.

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

const UNIQLO_MEN = 57893;
const UNIQLO_WOMEN = 57892;
const uniqlo = (genderId, classId, categoryId) => ({
  genderIds: [genderId],
  classIds: [classId],
  ...(categoryId ? { categoryIds: [categoryId] } : {}),
});

export const BRANDS = {
  uniqlo: {
    name: "유니클로",
    home: "https://www.uniqlo.com/kr/ko/",
    // 목록 API가 품절 여부를 주지 않는다.
    hasSoldOut: false,
    // 상품 검색 API에 보내는 조건. 티셔츠와 맨투맨은 같은 분류(상의) 아래의 하위 카테고리다.
    queries: {
      M: {
        outer: uniqlo(UNIQLO_MEN, 57966),
        knit: uniqlo(UNIQLO_MEN, 95355),
        sweat: uniqlo(UNIQLO_MEN, 57967, 58040),
        tee: uniqlo(UNIQLO_MEN, 57967, 58039),
        shirt: uniqlo(UNIQLO_MEN, 95356),
        pants: uniqlo(UNIQLO_MEN, 57968),
      },
      W: {
        outer: uniqlo(UNIQLO_WOMEN, 57958),
        knit: uniqlo(UNIQLO_WOMEN, 95353),
        sweat: uniqlo(UNIQLO_WOMEN, 57959, 57997),
        tee: uniqlo(UNIQLO_WOMEN, 57959, 57995),
        shirt: uniqlo(UNIQLO_WOMEN, 95354),
        pants: uniqlo(UNIQLO_WOMEN, 57960),
      },
    },
  },
  spao: {
    name: "스파오",
    home: "https://www.spao.com/",
    hasSoldOut: true,
    // 카테고리 번호(dispMctgNo)
    queries: {
      M: { outer: 2605000141, knit: 2605000131, sweat: 2605000136, tee: 2605000102, shirt: 2605000127, pants: 2605000109 },
      W: { outer: 2605000006, knit: 2605000068, sweat: 2605000073, tee: 2605000015, shirt: 2605000122, pants: 2605000051 },
    },
  },
};

export const BRAND_KEYS = Object.keys(BRANDS);
