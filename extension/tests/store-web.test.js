// 확장 프로그램 밖(일반 웹 페이지)에서 여는 경우의 저장소 동작.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadAll, saveWishes, savePrefs } from "../src/store.js";

const SNAPSHOT = { collectedAt: 777, slots: { "uniqlo:M:knit": { ok: true, count: 1, items: [{ id: "uniqlo:1" }], at: 777, error: null } } };

function stubFetch(response) {
  const calls = [];
  globalThis.fetch = async (url) => { calls.push(url); return response; };
  return calls;
}

beforeEach(() => {
  const saved = new Map();
  globalThis.localStorage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  };
  delete globalThis.chrome;
});

test("웹에서는 수집 결과 파일에서 상품을 읽는다", async () => {
  const calls = stubFetch({ ok: true, json: async () => SNAPSHOT });
  const all = await loadAll();
  assert.deepEqual(calls, ["data.json"]);
  assert.deepEqual(all, { slots: SNAPSHOT.slots, collectedAt: 777, wishes: {}, prefs: {} });
});

test("웹에서는 찜과 설정을 이 기기에 저장하고 다시 읽는다", async () => {
  stubFetch({ ok: true, json: async () => SNAPSHOT });
  saveWishes({ "uniqlo:1": { id: "uniqlo:1", price: 1000 } });
  savePrefs({ category: "pants" });
  const all = await loadAll();
  assert.deepEqual(all.wishes, { "uniqlo:1": { id: "uniqlo:1", price: 1000 } });
  assert.deepEqual(all.prefs, { category: "pants" });
});

test("수집 결과 파일을 받지 못하면 이유를 알리는 오류를 던진다", async () => {
  stubFetch({ ok: false, status: 404 });
  await assert.rejects(loadAll(), /수집 결과를 불러오지 못했습니다.*404/);
});

test("확장 프로그램 안에서는 브라우저 저장소를 그대로 쓴다", async () => {
  const stored = { slots: { a: 1 }, wishes: {}, prefs: {} };
  globalThis.chrome = { storage: { local: { get: async () => stored } } };
  assert.equal(await loadAll(), stored);
});

test("저장된 찜이 깨져 있어도 상품은 읽는다", async () => {
  stubFetch({ ok: true, json: async () => SNAPSHOT });
  localStorage.setItem("wishes", "{깨진 값");
  localStorage.setItem("prefs", "null");
  const all = await loadAll();
  assert.deepEqual(all.slots, SNAPSHOT.slots);
  assert.deepEqual(all.wishes, {});
  assert.deepEqual(all.prefs, {});
});

test("수집 결과 파일에 상품 목록이 없으면 이유를 알리는 오류를 던진다", async () => {
  stubFetch({ ok: true, json: async () => ({ message: "not found" }) });
  await assert.rejects(loadAll(), /수집 결과 파일의 형식이 올바르지 않습니다/);
});
