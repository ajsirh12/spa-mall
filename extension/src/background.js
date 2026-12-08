// 수집 진행. 사용자가 "새로고침"을 누를 때만 실행한다.
// 브랜드마다 탭 하나를 뒤에서 열고, 그 안에서 사이트의 상품 목록 API를 불러 받은 뒤 닫는다.
import { BRANDS, BRAND_KEYS, CATEGORIES, GENDERS } from "./brands.js";
import { fetchBrandItems } from "./fetch-items.js";
import { toProducts } from "./parse.js";
import { slotKey, decideSlotUpdate, markMissingWishes } from "./slots.js";
import { loadAll, updateSlot, saveWishes } from "./store.js";

const PAGE_LOAD_TIMEOUT_MS = 30000;
const TAB_POLL_INTERVAL_MS = 300;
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

async function openBrandTab(url) {
  const tab = await chrome.tabs.create({ url, active: false });
  const deadline = Date.now() + PAGE_LOAD_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const current = await chrome.tabs.get(tab.id);
    if (current.status === "complete") return tab.id;
    await sleep(TAB_POLL_INTERVAL_MS);
  }
  await chrome.tabs.remove(tab.id).catch(() => {});
  throw new Error("브랜드 사이트가 30초 안에 열리지 않았습니다");
}

async function fetchProducts(tabId, brand, gender, category) {
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: fetchBrandItems,
    args: [brand, BRANDS[brand].queries[gender][category]],
  });
  const result = injection?.result;
  if (!result?.ok) throw new Error(result?.error ?? "응답을 받지 못했습니다");
  return toProducts(brand, result.items, { gender, category, now: Date.now() });
}

async function collectBrand(brand) {
  let tabId = null;
  let openError;
  try {
    tabId = await openBrandTab(BRANDS[brand].home);
  } catch (caught) {
    openError = messageOf(caught);
  }

  try {
    for (const { gender, category, label } of TARGETS) {
      if (job.stopRequested) break;
      job.current = `${BRANDS[brand].name} ${label}`;
      broadcast();

      let items = null;
      let error = openError;
      if (tabId !== null) {
        try {
          items = await fetchProducts(tabId, brand, gender, category);
        } catch (caught) {
          error = messageOf(caught);
        }
      }
      await updateSlot(slotKey(brand, gender, category), (prev) => decideSlotUpdate(prev, items, Date.now(), error));

      job.done += 1;
      broadcast();
      await sleep(DELAY_BETWEEN_REQUESTS_MS);
    }
  } finally {
    if (tabId !== null) await chrome.tabs.remove(tabId).catch(() => {});
  }
}

async function runCollection() {
  job = { done: 0, total: BRAND_KEYS.length * TARGETS.length, current: "", stopRequested: false };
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

// 임시 시험: 탭을 열지 않고 백그라운드에서 직접 요청해도 받아지는지 브랜드별로 남성 셔츠 목록 하나씩 받아 본다.
// 결과를 확인한 뒤 이 함수, "probe" 메시지, 화면의 시험 버튼을 지운다.
async function probeDirectFetch() {
  const results = [];
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), KEEP_ALIVE_INTERVAL_MS);
  try {
    for (const brand of BRAND_KEYS) {
      const result = await fetchBrandItems(brand, BRANDS[brand].queries.M.shirt, new URL(BRANDS[brand].home).origin);
      results.push({ brand, ok: result.ok, detail: result.ok ? `${result.items.length}개` : result.error });
    }
  } finally {
    clearInterval(keepAlive);
  }
  return results;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "probe") {
    probeDirectFetch().then(sendResponse, (error) => sendResponse([{ brand: "", ok: false, detail: messageOf(error) }]));
    return true; // 응답을 나중에 보낸다
  }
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
