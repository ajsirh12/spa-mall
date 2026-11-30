// 수집 진행. 사용자가 "새로고침"을 누를 때만, 한 번에 한 페이지씩 연다.
import { BRANDS, BRAND_KEYS, GENDERS } from "./brands.js";
import { extractPage } from "./extract-page.js";
import { toProducts } from "./parse.js";
import { slotKey, decideSlotUpdate, markMissingWishes } from "./slots.js";
import { loadAll, updateSlot, saveWishes } from "./store.js";

const PAGE_LOAD_TIMEOUT_MS = 30000;
const DELAY_BETWEEN_PAGES_MS = 2000;
const KEEP_ALIVE_INTERVAL_MS = 20000;

let job = null; // 진행 중인 수집: { category, done, total, current, stopRequested }
let lastError = null; // 페이지 단위가 아닌, 수집 전체가 멈춘 오류

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const messageOf = (error) => (error instanceof Error ? error.message : String(error));

function status() {
  return job ? { running: true, category: job.category, done: job.done, total: job.total, current: job.current } : { running: false, error: lastError };
}

function broadcast() {
  // 화면이 닫혀 있으면 받을 곳이 없어 실패한다. 그 경우는 무시해도 된다.
  chrome.runtime.sendMessage({ type: "status", status: status() }).catch(() => {});
}

function pagesFor(category) {
  return BRAND_KEYS.flatMap((brand) =>
    GENDERS.map(({ key: gender, label }) => ({ brand, gender, label, url: BRANDS[brand].pages[gender]?.[category] })),
  ).filter((page) => page.url);
}

function openAndWait(tabId, url) {
  return new Promise((resolve, reject) => {
    const finish = (fn, value) => {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      fn(value);
    };
    // 이전 페이지(처음에는 about:blank)의 complete가 늦게 올 수 있어, 새 로딩이 시작된 뒤의 complete만 받는다.
    let loadingSeen = false;
    const onUpdated = (id, info) => {
      if (id !== tabId) return;
      if (info.status === "loading") loadingSeen = true;
      if (info.status === "complete" && loadingSeen) finish(resolve);
    };
    const timer = setTimeout(() => finish(reject, new Error("페이지가 30초 안에 열리지 않았습니다")), PAGE_LOAD_TIMEOUT_MS);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.update(tabId, { url }).catch((error) => finish(reject, error));
  });
}

async function collectPage(tabId, page, category) {
  await openAndWait(tabId, page.url);
  const [injection] = await chrome.scripting.executeScript({
    target: { tabId },
    func: extractPage,
    args: [BRANDS[page.brand].selectors],
  });
  return toProducts(page.brand, injection.result ?? [], { gender: page.gender, category, now: Date.now() });
}

async function runCollection(category) {
  const pages = pagesFor(category);
  job = { category, done: 0, total: pages.length, current: "", stopRequested: false };

  lastError = null;
  let win;
  // 한 페이지를 읽는 데 30초 넘게 걸릴 수 있다. 그동안 서비스 워커가 쉬는 것으로 판단되어 종료되지 않게 한다.
  const keepAlive = setInterval(() => chrome.runtime.getPlatformInfo(), KEEP_ALIVE_INTERVAL_MS);

  try {
    // 가려진 탭에서는 스크롤로 불러오기가 동작하지 않아, 보이는 창을 따로 연다.
    win = await chrome.windows.create({ url: "about:blank", focused: true, width: 1200, height: 900 });
    const tabId = win.tabs[0].id;

    for (const page of pages) {
      if (job.stopRequested) break;
      job.current = `${BRANDS[page.brand].name} ${page.label}`;
      broadcast();

      let items = null;
      let error;
      try {
        items = await collectPage(tabId, page, category);
      } catch (caught) {
        error = messageOf(caught);
      }
      await updateSlot(slotKey(page.brand, page.gender, category), (prev) => decideSlotUpdate(prev, items, Date.now(), error));

      job.done += 1;
      broadcast();
      if (job.done < pages.length && !job.stopRequested) await sleep(DELAY_BETWEEN_PAGES_MS);
    }

    const { wishes, slots } = await loadAll();
    await saveWishes(markMissingWishes(wishes, slots));
  } catch (caught) {
    lastError = `수집을 끝내지 못했습니다: ${messageOf(caught)}`;
  } finally {
    clearInterval(keepAlive);
    // 사용자가 수집 창을 직접 닫았으면 이미 없다.
    if (win) await chrome.windows.remove(win.id).catch(() => {});
    job = null;
    broadcast();
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "collect") {
    if (!job) runCollection(message.category); // 오류는 runCollection 안에서 lastError로 기록한다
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
