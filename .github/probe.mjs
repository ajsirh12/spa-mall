// GitHub 서버에서 403을 받을 때의 응답을 자세히 남긴다. 요청은 실제 수집과 똑같이 보낸다. 원인을 찾은 뒤에는 지워도 된다.
import { BRANDS } from "../extension/src/brands.js";
import { asBrowser } from "../extension/scripts/browser-headers.mjs";

const REQUESTS_PER_BRAND = 4; // 처음부터 막히는지, 몇 번 보낸 뒤에 막히는지 구분한다
const PAUSE_MS = 2000;
const SHOWN_HEADERS = ["server", "akamai-grn", "akamai-cache-status", "content-type", "retry-after"];

const gbUrl = (brand) => `https://www.${brand}.com/ko-kr/pub/ncp/gb/v1/dp/gbModule/sectId?globalUrl=${encodeURIComponent("/men/knitwear")}`;
const gbHeaders = (brand) => ({ accept: "application/json", "x-gb-app-id": brand, "x-device-type": "pc" });
const TARGETS = {
  zara: { url: `https://www.zara.com/kr/ko/category/${BRANDS.zara.queries.M.knit[0]}/products?ajax=true`, headers: { accept: "application/json" } },
  cos: { url: gbUrl("cos"), headers: gbHeaders("cos") },
  arket: { url: gbUrl("arket"), headers: gbHeaders("arket") },
  massimodutti: {
    url: `https://www.massimodutti.com/itxrest/3/catalog/store/35009516/30359499/category/${BRANDS.massimodutti.queries.M.knit[0]}/product?languageId=-9&appId=1&showProducts=false`,
    headers: { accept: "application/json" },
  },
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function report(order, url, headers) {
  try {
    const response = await fetch(url, asBrowser(url, { headers }));
    const body = (await response.text()).replace(/\s+/g, " ");
    const shown = SHOWN_HEADERS.filter((name) => response.headers.has(name)).map((name) => `${name}=${response.headers.get(name)}`);
    // 쿠키는 값 없이 이름만 남긴다.
    const cookies = response.headers.getSetCookie().map((cookie) => cookie.split("=")[0]);
    console.log(`  ${order}번째: ${response.status} | ${shown.join(" | ")} | 쿠키 ${cookies.join(",") || "없음"}`);
    console.log(`    본문 ${body.length}자: ${body.slice(0, response.ok ? 80 : 600)}`);
  } catch (error) {
    console.log(`  ${order}번째: 예외 ${error.message} ${error.cause?.code ?? ""}`);
  }
}

// 실행할 때마다 서버의 IP와 나라가 달라지는지 비교한다.
const trace = await (await fetch("https://www.cloudflare.com/cdn-cgi/trace")).text();
console.log(`${new Date().toISOString()} Node ${process.version} ${trace.split("\n").filter((line) => /^(ip|loc|colo)=/.test(line)).join(" ")}`);

for (const [brand, { url, headers }] of Object.entries(TARGETS)) {
  console.log(`\n${brand}`);
  for (let order = 1; order <= REQUESTS_PER_BRAND; order++) {
    await report(order, url, headers);
    await sleep(PAUSE_MS);
  }
}
