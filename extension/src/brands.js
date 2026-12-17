// 브랜드와 카테고리 설정. 브랜드를 추가할 때는 이 파일, parse.js의 PARSERS, fetch-items.js의 fetchers를 고치고,
// logos/에 로고 파일을, mall.css에 브랜드 색(--b-이름)을 넣는다. 로고는 각 브랜드 공식 사이트의 머리글에서 가져왔다.
// 유니클로·스파오 번호는 2026-11-30에 각 브랜드 사이트가 실제로 보내는 요청에서 확인한 값이다.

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

const musinsa = (brand, ...categories) => categories.map((category) => `brand=${brand}&category=${category}`);
const MUSINSA_MEN = "musinsastandard";
const MUSINSA_WOMEN = "musinsastandardwoman";
// 남성 바지는 2,000개가 넘어 한 목록으로 다 받지 못하므로 하위 분류로 나눈다.
const MUSINSA_PANTS = ["003002", "003004", "003008", "003007", "003006", "003009"];

// H&M 세일 전체 목록에서 한 종류만 고른다. 재킷처럼 세일 하위 목록이 따로 없는 종류에 쓴다.
const hmSale = (section, type) => `/${section}/sale/view-all&facets=productTypes:${encodeURIComponent(type)}`;

const pottery = (number) => `pottery/List/133020000${number}`;
const potteryWomen = (number) => `potterywomen/List/133020000${number}`;
const POTTERY_SWEAT = "Sweat|Hood";

export const BRANDS = {
  uniqlo: {
    group: "spa",
    logo: "logos/uniqlo.svg",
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
    group: "spa",
    logo: "logos/spao.svg",
    name: "스파오",
    home: "https://www.spao.com/",
    hasSoldOut: true,
    // 카테고리 번호(dispMctgNo)
    queries: {
      M: { outer: 2605000141, knit: 2605000131, sweat: 2605000136, tee: 2605000102, shirt: 2605000127, pants: 2605000109 },
      W: { outer: 2605000006, knit: 2605000068, sweat: 2605000073, tee: 2605000015, shirt: 2605000122, pants: 2605000051 },
    },
  },
  // 아래 세 브랜드의 번호는 2026-12-01에 확인했다. 한 카테고리에 사이트의 목록 여러 개를 합친다.
  topten: {
    group: "spa",
    logo: "logos/topten.svg",
    name: "탑텐",
    home: "https://display-topten10.goodwearmall.com/category/main/SSMA41",
    hasSoldOut: true,
    // 카테고리 코드(categoryCd). SSMA42가 남성, SSMA41이 여성이다.
    queries: {
      M: {
        outer: ["SSMA42A05", "SSMA42A06"],
        knit: ["SSMA42A02"],
        sweat: ["SSMA42A01A04", "SSMA42A01A05"],
        tee: ["SSMA42A01A01", "SSMA42A01A02", "SSMA42A01A03"],
        shirt: ["SSMA42A04"],
        pants: ["SSMA42A07", "SSMA42A13A03", "SSMA42A24"],
      },
      W: {
        outer: ["SSMA41A04"],
        knit: ["SSMA41A02"],
        sweat: ["SSMA41A01A04", "SSMA41A01A05"],
        tee: ["SSMA41A01A01", "SSMA41A01A02", "SSMA41A01A03"],
        shirt: ["SSMA41A03"],
        pants: ["SSMA41A06", "SSMA41A13A03", "SSMA41A24"],
      },
    },
  },
  zara: {
    group: "spa",
    logo: "logos/zara.svg",
    name: "자라",
    home: "https://www.zara.com/kr/",
    hasSoldOut: true,
    // 카테고리 번호. 각 카테고리의 "모두 보기" 목록이다.
    // 세일 때는 할인 상품이 일반 목록에서 빠지고 SALE 메뉴의 목록에만 나와서 둘 다 받는다(2026-12-17 확인).
    queries: {
      M: {
        outer: [2536906, 2618122, 2606109, 2436311, { sale: 2636796 }],
        knit: [2432265, { sale: 2416830 }],
        sweat: [2731450, { sale: 2416797 }],
        tee: [2432042, 2436920, { sale: 2415607 }, { sale: 2415614 }],
        shirt: [2431994, { sale: 2415560 }],
        pants: [2432096, 2432131, { sale: 2415660 }, { sale: 2415695 }],
      },
      W: {
        outer: [2417772, 2419032, 2419045, 2420942, { sale: 2850498 }, { sale: 2580132 }, { sale: 2580164 }],
        knit: [2420306, { sale: 2580512 }],
        sweat: [2467842, { sale: 2581746 }],
        tee: [2420417, { sale: 2580457 }],
        shirt: [2420369, { sale: 2580407 }],
        pants: [2420795, 2419185, { sale: 2581636 }, { sale: 2581708 }],
      },
    },
  },
  hm: {
    group: "spa",
    logo: "logos/hm.svg",
    name: "H&M",
    home: "https://www2.hm.com/ko_kr/index.html",
    hasSoldOut: true,
    // 목록 페이지 경로(pageId). 할인 상품은 일반 목록에 없고 세일 목록에만 있어 둘 다 받는다(2026-12-17 확인).
    queries: {
      M: {
        outer: ["/men/shop-by-product/jackets-and-coats", "/men/shop-by-product/blazers-and-suits", "/men/sale/blazers-suits", hmSale("men", "재킷"), hmSale("men", "코트")],
        knit: ["/men/shop-by-product/cardigans-and-jumpers", "/men/sale/cardigans-jumpers"],
        sweat: ["/men/shop-by-product/hoodies-and-sweatshirts", "/men/sale/sweatshirts-hoodies"],
        tee: ["/men/shop-by-product/t-shirts-and-tanks", "/men/sale/tops-tshirts"],
        shirt: ["/men/shop-by-product/shirts", "/men/sale/shirts"],
        pants: ["/men/shop-by-product/trousers", "/men/shop-by-product/jeans", "/men/sale/trousers", "/men/sale/jeans"],
      },
      W: {
        outer: ["/ladies/shop-by-product/jackets-and-coats", "/ladies/shop-by-product/blazers-and-waistcoats", "/ladies/sale/blazers-waistcoats", hmSale("ladies", "재킷"), hmSale("ladies", "코트")],
        knit: ["/ladies/shop-by-product/cardigans-and-jumpers", "/ladies/sale/cardigans-jumpers"],
        sweat: ["/ladies/shop-by-product/hoodies-sweatshirts", "/ladies/sale/sweatshirts-hoodies"],
        tee: ["/ladies/shop-by-product/tops/t-shirts", hmSale("ladies", "티셔츠")],
        shirt: ["/ladies/shop-by-product/shirts-and-blouses", "/ladies/sale/shirts-blouses"],
        pants: ["/ladies/shop-by-product/trousers", "/ladies/shop-by-product/jeans", "/ladies/sale/trousers-leggings", "/ladies/sale/jeans"],
      },
    },
  },
  // 2026-12-02에 확인했다. 여성 상품은 "무신사 스탠다드 우먼"이라는 별도 브랜드다.
  musinsa: {
    group: "spa",
    logo: "logos/musinsa.png",
    name: "무신사 스탠다드",
    home: "https://www.musinsa.com/brand/musinsastandard",
    hasSoldOut: true,
    // 브랜드와 카테고리 코드. 002 아우터, 002020 카디건, 001006 니트, 001005 맨투맨, 001004 후드,
    // 001001 반소매·001010 긴소매·001003 피케·001011 민소매 티셔츠, 001002 셔츠, 003 바지.
    queries: {
      M: {
        outer: musinsa(MUSINSA_MEN, "002"),
        knit: musinsa(MUSINSA_MEN, "001006", "002020"),
        sweat: musinsa(MUSINSA_MEN, "001005", "001004"),
        tee: musinsa(MUSINSA_MEN, "001001", "001010", "001003", "001011"),
        shirt: musinsa(MUSINSA_MEN, "001002"),
        pants: musinsa(MUSINSA_MEN, ...MUSINSA_PANTS),
      },
      W: {
        outer: musinsa(MUSINSA_WOMEN, "002"),
        knit: musinsa(MUSINSA_WOMEN, "001006", "002020"),
        sweat: musinsa(MUSINSA_WOMEN, "001005", "001004"),
        tee: musinsa(MUSINSA_WOMEN, "001001", "001010", "001003", "001011"),
        shirt: musinsa(MUSINSA_WOMEN, "001002"),
        pants: musinsa(MUSINSA_WOMEN, "003"),
      },
    },
  },
  // 아래 두 브랜드는 2026-12-09에 확인했다. 같은 플랫폼을 쓰고, 사이트 메뉴의 목록 경로로 찾는다.
  // 두 곳 모두 여성 맨투맨/후드 목록이 없고, 목록 API에 믿을 만한 품절 정보가 없다.
  cos: {
    group: "premium",
    logo: "logos/cos.svg",
    name: "COS",
    home: "https://www.cos.com/ko-kr/",
    hasSoldOut: false,
    queries: {
      M: {
        outer: ["/men/coats-jackets"],
        knit: ["/men/knitwear"],
        sweat: ["/men/sweatshirts"],
        tee: ["/men/t-shirts", "/men/polo-shirts"],
        shirt: ["/men/shirts"],
        pants: ["/men/trousers", "/men/jeans"],
      },
      W: {
        outer: ["/women/coats-jackets"],
        knit: ["/women/knitwear"],
        tee: ["/women/t-shirts"],
        shirt: ["/women/shirts"],
        pants: ["/women/trousers", "/women/jeans"],
      },
    },
  },
  arket: {
    group: "premium",
    logo: "logos/arket.svg",
    name: "아르켓",
    home: "https://www.arket.com/ko-kr/",
    hasSoldOut: false,
    queries: {
      M: {
        outer: ["/men/coats-jackets"],
        knit: ["/men/knitwear"],
        sweat: ["/men/sweatshirts-and-hoodies"],
        tee: ["/men/t-shirts"],
        shirt: ["/men/shirts"],
        pants: ["/men/trousers", "/men/jeans"],
      },
      W: {
        outer: ["/women/coats-jackets"],
        knit: ["/women/knitwear"],
        tee: ["/women/tops/t-shirts"],
        shirt: ["/women/shirts-blouses"],
        pants: ["/women/trousers", "/women/jeans"],
      },
    },
  },
  // 아래 두 브랜드는 2026-12-09에 확인했다.
  massimodutti: {
    group: "premium",
    logo: "logos/massimodutti.svg",
    name: "마시모두띠",
    home: "https://www.massimodutti.com/kr/",
    hasSoldOut: true,
    // 메뉴의 카테고리 번호. 남녀 모두 맨투맨/후드 목록이 없다.
    // 자라처럼 할인 상품은 세일 메뉴의 목록에만 있다(2026-12-17 확인).
    queries: {
      M: {
        outer: [1791015, 2211472, 1976067, { sale: 1887063 }, { sale: 2188441 }],
        knit: [2163881, { sale: 2187944 }],
        tee: [2309649, { sale: 1748196 }, { sale: 2188438 }],
        shirt: [2164385, { sale: 2187942 }],
        pants: [2164384, 2163890, { sale: 2188440 }, { sale: 1823621 }],
      },
      W: {
        outer: [2088777, 2163376, 2225484, { sale: 2247522 }, { sale: 2092773 }],
        knit: [911189, { sale: 1736940 }],
        tee: [2163898, { sale: 2130828 }],
        shirt: [1739723, { sale: 2211465 }],
        pants: [2029027, { sale: 2187945 }, { sale: 1736771 }],
      },
    },
  },
  pottery: {
    group: "premium",
    logo: "logos/pottery.svg",
    name: "포터리",
    home: "https://www.kolonmall.com/Brands/pottery",
    hasSoldOut: true,
    // 코오롱몰 브랜드관의 목록 경로. 남성관(pottery)과 여성관(potterywomen)이 따로 있다.
    // 니트·맨투맨·바지만 따로 모은 목록이 없는 곳은 섞인 목록에서 이름으로 고른다.
    queries: {
      M: {
        outer: [pottery(268)],
        knit: [pottery(272)],
        sweat: [{ list: pottery(274), namePattern: POTTERY_SWEAT }],
        tee: [{ list: pottery(274), namePattern: "T-?shirt" }],
        shirt: [pottery(273)],
        pants: [pottery(270)],
      },
      W: {
        outer: [potteryWomen(344)],
        knit: [potteryWomen(350), { list: potteryWomen(345), namePattern: "Knit" }],
        sweat: [{ list: potteryWomen(345), namePattern: POTTERY_SWEAT }],
        tee: [potteryWomen(352)],
        shirt: [potteryWomen(351)],
        pants: [{ list: potteryWomen(346), namePattern: "Pants|Trouser|Denim|Jean|Slacks|Shorts" }],
      },
    },
  },
};

// 가격대가 비슷한 브랜드끼리의 묶음. 필터에서 묶음 단위로 켜고 끈다.
export const BRAND_GROUPS = [
  { key: "spa", label: "SPA" },
  { key: "premium", label: "프리미엄" },
];

export const BRAND_KEYS = Object.keys(BRANDS);

/**
 * @param {string} brand
 * @param {string} gender
 * @param {string} category
 * @returns {boolean} 브랜드 사이트에 이 성별·카테고리의 목록이 있는가
 */
export function hasList(brand, gender, category) {
  return Boolean(BRANDS[brand].queries[gender][category]);
}
