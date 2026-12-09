// GitHub 서버에서 403을 받는 브랜드가 요청 머리말을 바꾸면 통과하는지 본다. 원인을 찾은 뒤에는 지워도 된다.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const browserLike = (site) => ({
  "user-agent": UA,
  "accept-language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
  "sec-ch-ua": '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
  referer: `${site}/`,
});

const gb = (brand) => ({
  site: `https://www.${brand}.com`,
  url: `https://www.${brand}.com/ko-kr/pub/ncp/gb/v1/dp/gbModule/sectId?globalUrl=%2Fmen%2Fknitwear`,
  base: { accept: "application/json", "x-gb-app-id": brand, "x-device-type": "pc" },
});
const TARGETS = {
  cos: gb("cos"),
  arket: gb("arket"),
  massimodutti: {
    site: "https://www.massimodutti.com",
    url: "https://www.massimodutti.com/itxrest/3/catalog/store/35009516/30359499/category/1150001/product?languageId=-9&appId=1&showProducts=false",
    base: { accept: "application/json" },
  },
  // 비교용: GitHub에서도 받아지는 곳
  zara: { site: "https://www.zara.com", url: "https://www.zara.com/kr/ko/category/2432265/products?ajax=true", base: { accept: "application/json" } },
};

async function attempt(label, url, headers) {
  try {
    const response = await fetch(url, { headers });
    const body = (await response.text()).replace(/\s+/g, " ").slice(0, 160);
    const guard = ["server", "x-akamai-transformed", "cf-ray", "x-cache", "x-amz-cf-id"].map((name) => (response.headers.get(name) ? `${name}=${response.headers.get(name)}` : "")).filter(Boolean).join(" ");
    console.log(`  ${label}: ${response.status} | ${guard} | ${body}`);
  } catch (error) {
    console.log(`  ${label}: 예외 ${error.message} ${error.cause?.code ?? ""}`);
  }
}

for (const [name, { site, url, base }] of Object.entries(TARGETS)) {
  console.log(name);
  await attempt("지금 방식", url, base);
  await attempt("브라우저 이름만", url, { ...base, "user-agent": UA });
  await attempt("브라우저처럼", url, { ...base, ...browserLike(site) });
}
