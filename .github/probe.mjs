// GitHub 서버에서 자라가 어느 요청부터 막히는지 본다. 실제 수집과 같은 순서와 간격으로 요청한다. 원인을 찾은 뒤에는 지워도 된다.
import { BRANDS, CATEGORIES, GENDERS } from "../extension/src/brands.js";

const PAUSE_AFTER_LIST_MS = 300; // fetch-items.js와 같은 간격
const PAUSE_AFTER_SLOT_MS = 700; // snapshot.js와 같은 간격

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function check(target) {
  const url = `https://www.zara.com/kr/ko/category/${target.sale ?? target}/products?ajax=true`;
  try {
    const response = await fetch(url, { headers: { accept: "application/json" }, credentials: "include" });
    const body = (await response.text()).replace(/\s+/g, " ");
    const cache = response.headers.get("akamai-cache-status") ?? "-";
    return { status: response.status, detail: `${body.length}자 | 캐시 ${cache}${response.ok ? "" : ` | ${body.slice(0, 400)}`}` };
  } catch (error) {
    return { status: "예외", detail: `${error.message} ${error.cause?.code ?? ""}` };
  }
}

const results = [];
for (const { key: category } of CATEGORIES) {
  for (const { key: gender } of GENDERS) {
    for (const target of BRANDS.zara.queries[gender][category] ?? []) {
      const kind = target.sale ? "세일" : "일반";
      const { status, detail } = await check(target);
      results.push({ kind, status });
      console.log(`${results.length}번째 ${gender}:${category} ${kind} ${target.sale ?? target}: ${status} | ${detail}`);
      await sleep(PAUSE_AFTER_LIST_MS);
    }
    await sleep(PAUSE_AFTER_SLOT_MS);
  }
}

for (const kind of ["일반", "세일"]) {
  const ofKind = results.filter((result) => result.kind === kind);
  console.log(`${kind} 목록 ${ofKind.length}개 중 통과 ${ofKind.filter((result) => result.status === 200).length}개`);
}
