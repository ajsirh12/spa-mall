// 모든 목록을 수집해 웹 화면이 읽는 파일로 저장한다.
// 사용법: node scripts/collect.mjs [저장할 파일]   (기본값: mall.html 옆의 data.json)
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { collectSlots } from "../src/snapshot.js";
import { asBrowser } from "./browser-headers.mjs";

// 수집 코드는 확장 프로그램과 함께 쓰므로, 여기서만 요청에 브라우저 머리말을 더한다.
const plainFetch = globalThis.fetch;
globalThis.fetch = (url, init) => plainFetch(url, asBrowser(url, init));

const outFile = process.argv[2] ?? fileURLToPath(new URL("../data.json", import.meta.url));

// 이전 결과가 있으면 읽어 두었다가, 실패한 목록은 이전 상품을 유지한다.
function readPrevious() {
  if (!existsSync(outFile)) return {};
  try {
    return JSON.parse(readFileSync(outFile, "utf8")).slots ?? {};
  } catch (error) {
    console.error(`이전 결과 파일을 읽지 못해 처음부터 수집합니다: ${error.message}`);
    return {};
  }
}

const previous = readPrevious();

const startedAt = Date.now();
const slots = await collectSlots(previous);
const all = Object.entries(slots);
const failed = all.filter(([, slot]) => !slot.ok);

for (const [key, slot] of failed) console.error(`실패 ${key}: ${slot.error}`);
if (failed.length === all.length) {
  console.error("모든 목록 수집에 실패해 파일을 바꾸지 않았습니다.");
  process.exit(1);
}

// 쓰다가 멈춰도 기존 파일이 깨지지 않게, 다른 이름으로 다 쓴 뒤에 바꿔치기한다.
writeFileSync(`${outFile}.tmp`, JSON.stringify({ collectedAt: startedAt, slots }));
renameSync(`${outFile}.tmp`, outFile);
const productCount = all.reduce((total, [, slot]) => total + slot.items.length, 0);
console.log(`목록 ${all.length}개 중 실패 ${failed.length}개, 상품 ${productCount}개, ${Math.round((Date.now() - startedAt) / 1000)}초 → ${outFile}`);
