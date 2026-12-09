// 수집 진행. 사용자가 "새로고침"을 누를 때만 실행한다.
// 탭을 열지 않고 백그라운드에서 각 브랜드의 상품 목록 API를 직접 부른다.
import { BRANDS, BRAND_KEYS, CATEGORIES, GENDERS, hasList } from "./brands.js";
import { fetchBrandItems } from "./fetch-items.js";
import { toProducts } from "./parse.js";
import { slotKey, decideSlotUpdate, markMissingWishes } from "./slots.js";
import { loadAll, updateSlot, saveWishes } from "./store.js";

const DELAY_BETWEEN_REQUESTS_MS = 700;
const KEEP_ALIVE_INTERVAL_MS = 20000;

// 새로고침 한 번에 브랜드마다 받는 목록: 모든 카테고리 × 남성·여성
const TARGETS = CATEGORIES.flatMap((category) =>
  GENDERS.map((gender) => ({ gender: gender.key, category: category.key, label: `${category.label} ${gender.label}` })),
);

let job = null; // 진행 중인 수집: { done, total, current, stopRequested }
let lastError = null; // 브랜드 단위가 아닌, 수집 전체가 멈춘 오류

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const messageOf = (error) => (error instanceof Error ? error.message : String(error));

function status() {
  return job ? { running: true, done: job.done, total: job.total, current: job.current } : { running: false, error: lastError };
}

function broadcast() {
  // 화면이 닫혀 있으면 받을 곳이 없어 실패한다. 그 경우는 무시해도 된다.
  chrome.runtime.sendMessage({ type: "status", status: status() }).catch(() => {});
}

async function fetchProducts(brand, gender, category) {
  const origin = new URL(BRANDS[brand].home).origin;
  const result = await fetchBrandItems(brand, BRANDS[brand].queries[gender][category], origin);
  if (!result.ok) throw new Error(result.error);
  return toProducts(brand, result.items, { gender, category, now: Date.now() });
}

async function collectBrand(brand) {
  for (const { gender, category, label } of TARGETS) {
    if (job.stopRequested) break;
    if (!hasList(brand, gender, category)) continue;
    job.current = `${BRANDS[brand].name} ${label}`;
    broadcast();

    let items = null;
    let error;
    try {
      items = await fetchProducts(brand, gender, category);
    } catch (caught) {
      error = messageOf(caught);
    }
    await updateSlot(slotKey(brand, gender, category), (prev) => decideSlotUpdate(prev, items, Date.now(), error));

    job.done += 1;
    broadcast();
    await sleep(DELAY_BETWEEN_REQUESTS_MS);
  }
}

async function runCollection() {
  job = { done: 0, total: BRAND_KEYS.flatMap((brand) => TARGETS.filter((t) => hasList(brand, t.gender, t.category))).length, current: "", stopRequested: false };
  lastError = null;
  // 수집 중에 서비스 워커가 쉬는 것으로 판단되어 종료되지 않게 한다.
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), KEEP_ALIVE_INTERVAL_MS);

  try {
    for (const brand of BRAND_KEYS) {
      if (job.stopRequested) break;
      await collectBrand(brand);
    }
    const { wishes, slots } = await loadAll();
    await saveWishes(markMissingWishes(wishes, slots));
  } catch (caught) {
    lastError = `수집을 끝내지 못했습니다: ${messageOf(caught)}`;
  } finally {
    clearInterval(keepAlive);
    job = null;
    broadcast();
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "collect") {
    if (!job) runCollection(); // 오류는 runCollection 안에서 lastError로 기록한다
    sendResponse(status());
  } else if (message.type === "stop") {
    if (job) job.stopRequested = true;
    sendResponse(status());
  } else if (message.type === "getStatus") {
    sendResponse(status());
  }
});

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: chrome.runtime.getURL("mall.html") });
});
