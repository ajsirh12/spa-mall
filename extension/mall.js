import { BRANDS, BRAND_GROUPS, BRAND_KEYS, CATEGORIES, GENDERS, hasList } from "./src/brands.js";
import { flattenCategory, filterProducts, sortProducts, countByBrand, groupWishlist, priceChange, productLink, brandPreset, hiddenForPreset } from "./src/catalog.js";
import { discountPercent } from "./src/parse.js";
import { findSimilar } from "./src/similar.js";
import { slotKey, markMissingWishes } from "./src/slots.js";
import { loadAll, saveWishes, savePrefs } from "./src/store.js";
import { shareLink, readShareLink, addShared } from "./src/share.js";

const DEFAULT_PREFS = {
  gender: "all", category: "knit", hiddenBrands: [], sort: "low",
  hideSoldOut: false, onlySale: false, minPrice: null, maxPrice: null,
};
// 확장 프로그램이 아닌 일반 웹 페이지로 열면 수집은 못 하고, 미리 수집해 둔 결과만 본다.
const IN_EXTENSION = Boolean(globalThis.chrome?.runtime?.id);
// 찜 공유 링크는 PC 확장 프로그램에서 만들어도 휴대폰에서 열리도록 언제나 웹 페이지 주소로 만든다.
const PAGES_URL = "https://ajsirh12.github.io/spa-mall/";
// 켠 브랜드를 저장하던 때에 있던 브랜드들
const LEGACY_BRANDS = ["uniqlo", "spao", "topten", "zara", "hm", "musinsa"];
const GENDER_LABELS = { M: "남성", W: "여성", U: "공용" };
// 한 번에 그리는 카드 수. 나머지는 스크롤이 끝에 가까워지면 이어서 그린다.
const PAGE_SIZE = 60;
// "더 보기" 버튼이 화면 아래 이만큼 안으로 들어오면 미리 다음 묶음을 그린다.
const AUTO_LOAD_MARGIN = "800px";
// 이 너비 아래에서는 수집 상태를 접고, 찜 목록을 아래에서 올라오는 패널로 보여 준다. mall.css의 기준과 같아야 한다.
const NARROW = matchMedia("(max-width: 860px)");

// query(이름 검색어)와 shown(지금 그린 카드 수)은 저장하지 않는다.
const state = { slots: {}, wishes: {}, prefs: DEFAULT_PREFS, run: { running: false }, query: "", shown: PAGE_SIZE, collectedAt: null };

const $ = (id) => document.getElementById(id);
const won = (n) => `${n.toLocaleString("ko-KR")}원`;
const when = (at) => new Date(at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
const GROUPED_BRANDS = BRAND_KEYS.map((key) => ({ key, group: BRANDS[key].group }));
const brandDot = (key) => `<span class="dot" style="--c:var(--b-${key})"></span>`;

// 수집한 글자는 브랜드 사이트에서 온 것이라 그대로 HTML에 넣지 않는다.
const ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
const safeUrl = (url) => (/^https:\/\//.test(url ?? "") ? esc(url) : "#");
const PHONE = /Android/.test(navigator.userAgent) ? "android" : /iPhone|iPad/.test(navigator.userAgent) ? "ios" : null;
// 상품 주소가 https일 때만 링크를 건다. 앱을 여는 주소는 https가 아니어서 바꾸기 전의 주소로 검사한다.
const linkHref = (product) => (safeUrl(product.url) === "#" ? "#" : esc(productLink(product, PHONE)));

// 백그라운드가 응답하지 못해도 이미 저장된 상품은 볼 수 있어야 한다.
function askBackground(message) {
  if (!IN_EXTENSION) return Promise.resolve({ running: false });
  return chrome.runtime.sendMessage(message).catch(() => ({ running: false, error: "수집 기능에 연결하지 못했습니다. 확장 프로그램을 다시 불러와 주세요." }));
}

function setPrefs(patch) {
  state.prefs = { ...state.prefs, ...patch };
  state.shown = PAGE_SIZE;
  savePrefs(state.prefs);
}

const shownBrands = () => BRAND_KEYS.filter((key) => !state.prefs.hiddenBrands.includes(key));
const currentFilter = () => ({ ...state.prefs, brands: shownBrands(), query: state.query });

function categoryProducts(category = state.prefs.category) {
  return flattenCategory(state.slots, category);
}

function renderGender() {
  for (const button of $("gender").children) button.setAttribute("aria-pressed", button.dataset.v === state.prefs.gender);
}

function renderCats() {
  const anyBrand = { ...currentFilter(), brands: BRAND_KEYS, minPrice: null, maxPrice: null, onlySale: false, hideSoldOut: false };
  $("cats").innerHTML = CATEGORIES.map(({ key, label }) => {
    const count = filterProducts(categoryProducts(key), anyBrand).length;
    return `<button type="button" data-v="${key}" aria-pressed="${state.prefs.category === key}">${label}<span class="n">${count}</span></button>`;
  }).join("");
}

function slotSummary(brandKey, gender) {
  if (!hasList(brandKey, gender.key, state.prefs.category)) return `${gender.label} 목록 없음`;
  const slot = state.slots[slotKey(brandKey, gender.key, state.prefs.category)];
  if (!slot) return `${gender.label} 수집 전`;
  if (!slot.ok) return `<span class="fail">${gender.label} 실패: ${esc(slot.error)} (이전 ${slot.items.length}개 유지)</span>`;
  return `${gender.label} ${slot.count}개 · ${when(slot.at)}`;
}

function renderStatus() {
  const failed = Object.values(state.slots).filter((slot) => !slot.ok).length;
  $("statusSummary").innerHTML = `수집 상태${failed ? ` <span class="fail">실패 ${failed}개</span>` : ""}`;
  $("status").innerHTML = BRAND_KEYS.map((key) => {
    const parts = GENDERS.map((gender) => slotSummary(key, gender)).join(" / ");
    const note = BRANDS[key].hasSoldOut ? "" : " / 품절 정보 없음";
    return `<li>${brandDot(key)}<b>${BRANDS[key].name}</b> ${parts}${note}</li>`;
  }).join("");
}

function brandTileHtml(key, count) {
  const { name, logo } = BRANDS[key];
  return `<button type="button" class="tile" data-v="${key}" aria-pressed="${!state.prefs.hiddenBrands.includes(key)}" aria-label="${esc(name)} ${count}개" title="${esc(name)}">
    <img src="${logo}" alt="" data-brand="${key}"><span class="n">${count.toLocaleString("ko-KR")}</span></button>`;
}

function renderBrands() {
  const counts = countByBrand(filterProducts(categoryProducts(), { ...currentFilter(), brands: BRAND_KEYS }));
  const { hiddenBrands } = state.prefs;
  const preset = brandPreset(hiddenBrands, GROUPED_BRANDS);
  $("brandGroups").innerHTML = [{ key: "all", label: "전체" }, ...BRAND_GROUPS].map(({ key, label }) =>
    `<button type="button" data-v="${key}" aria-pressed="${preset === key}">${label}</button>`,
  ).join("");
  $("brands").innerHTML = BRAND_GROUPS.map((group) => {
    const keys = BRAND_KEYS.filter((key) => BRANDS[key].group === group.key);
    const on = keys.filter((key) => !hiddenBrands.includes(key)).length;
    return `<div class="lane"><span class="lane__name">${group.label}<span class="n">${on}/${keys.length}</span></span>
      <div class="rail">${keys.map((key) => brandTileHtml(key, counts[key] ?? 0)).join("")}</div></div>`;
  }).join("");
}

// 좁은 화면에서는 가격·할인·품절 조건이 "필터" 버튼 뒤에 접혀 있어서, 켜 둔 조건 수를 버튼에 보여 준다.
function renderFilterCount() {
  const { minPrice, maxPrice, onlySale, hideSoldOut } = state.prefs;
  const active = [minPrice !== null, maxPrice !== null, onlySale, hideSoldOut].filter(Boolean).length;
  $("filterCount").textContent = active || "";
}

function cardHtml(p) {
  const percent = discountPercent(p);
  const badge = percent > 0 ? `-${percent}%` : p.onSale ? "할인" : "";
  const wished = Boolean(state.wishes[p.id]);
  return `
    <li class="item${p.soldOut ? " item--out" : ""}">
      <div class="thumb">
        <img src="${safeUrl(p.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">
        ${badge ? `<span class="thumb__off">${badge}</span>` : ""}
        <span class="thumb__tag">${GENDER_LABELS[p.gender] ?? ""}</span>
        <button type="button" class="thumb__sim" data-similar="${esc(p.id)}">비슷한 상품</button>
        <button type="button" class="heart" data-wish="${esc(p.id)}" aria-pressed="${wished}" aria-label="${esc(p.name)} 찜하기">${wished ? "♥" : "♡"}</button>
      </div>
      <div class="brand">${brandDot(p.brand)}${BRANDS[p.brand].name}</div>
      <p class="name"><a href="${linkHref(p)}" target="_blank" rel="noopener noreferrer">${esc(p.name)}</a></p>
      <div class="price"><b>${won(p.price)}${p.priceVaries ? "~" : ""}</b>${percent > 0 ? `<s>${won(p.originalPrice)}</s>` : ""}${p.colorCount > 1 ? `<span class="colors">${p.colorCount}색</span>` : ""}</div>
      ${p.soldOut ? `<div class="out">품절</div>` : ""}
    </li>`;
}

function emptyMessage() {
  if (Object.keys(state.slots).length === 0) return "아직 수집한 상품이 없습니다. 오른쪽 위 새로고침을 누르면 브랜드별로 모든 카테고리의 상품을 모읍니다.";
  if (categoryProducts().length === 0) return "이 카테고리에는 수집된 상품이 없습니다. 위의 브랜드별 수집 상태를 확인하고 새로고침을 눌러 주세요.";
  return "조건에 맞는 상품이 없습니다. 검색어를 줄이거나, 브랜드 선택을 늘리거나, 가격 범위를 넓히거나, 할인 중만·품절 제외를 꺼 보세요.";
}

const visibleProducts = () => sortProducts(filterProducts(categoryProducts(), currentFilter()), state.prefs.sort);

// "더 보기" 버튼이 화면 근처에 오면 다음 묶음을 그린다.
const autoLoader = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) showMore(); }, { rootMargin: AUTO_LOAD_MARGIN });

function renderMore(total) {
  const rest = Math.max(total - state.shown, 0);
  $("more").hidden = rest === 0;
  $("more").textContent = `더 보기 (남은 ${rest}개)`;
  // 버튼이 계속 화면 근처에 머물러 있으면 알림이 다시 오지 않으므로, 그릴 때마다 새로 지켜본다.
  autoLoader.unobserve($("more"));
  autoLoader.observe($("more"));
}

function renderGrid() {
  const list = visibleProducts();
  const label = CATEGORIES.find((c) => c.key === state.prefs.category).label;
  $("count").textContent = `${label} · 상품 ${list.length}개`;
  $("grid").innerHTML = list.length ? list.slice(0, state.shown).map(cardHtml).join("") : `<li class="empty">${emptyMessage()}</li>`;
  renderMore(list.length);
}

// 이미 그린 카드는 그대로 두고 다음 묶음만 뒤에 붙인다.
function showMore() {
  const list = visibleProducts();
  $("grid").insertAdjacentHTML("beforeend", list.slice(state.shown, state.shown + PAGE_SIZE).map(cardHtml).join(""));
  state.shown += PAGE_SIZE;
  renderMore(list.length);
}

// 찜을 바꿀 때 카드를 전부 다시 그리지 않고 해당 하트만 바꾼다.
function renderHearts() {
  for (const heart of document.querySelectorAll("[data-wish]")) {
    const wished = Boolean(state.wishes[heart.dataset.wish]);
    heart.setAttribute("aria-pressed", wished);
    heart.textContent = wished ? "♥" : "♡";
  }
}

// 찜했을 때와 가격이 달라졌으면 그때 가격과 차액. 색상마다 가격이 다른 상품은 대표 색상이 바뀐 것일 수 있어 "~"를 붙인다.
function priceChangeHtml(item) {
  const change = priceChange(item);
  if (!change) return "";
  const down = change.diff < 0;
  return `<span class="chg${down ? " chg--down" : ""}"><s>${won(change.from)}</s> ${down ? "▼" : "▲"}${won(Math.abs(change.diff))}${item.priceVaries ? "~" : ""}</span>`;
}

function wishRowHtml(item) {
  return `<div class="wrow">
    ${item.imageUrl ? `<img class="wrow__img" src="${safeUrl(item.imageUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}
    <a href="${linkHref(item)}" target="_blank" rel="noopener noreferrer">${esc(item.name)}</a>
    ${item.missing ? `<span class="gone">판매 종료 추정</span>` : ""}
    <span class="won">${won(item.price)}${priceChangeHtml(item)}</span>
    <button type="button" data-unwish="${esc(item.id)}" aria-label="${esc(item.name)} 찜 해제">×</button>
  </div>`;
}

function renderWish() {
  const items = Object.values(state.wishes);
  const { groups, total } = groupWishlist(items, BRAND_KEYS);
  const head = `<h2>찜한 상품 <span>${items.length}개</span><button type="button" class="wish__close" data-close>닫기</button></h2>`;
  $("wishCount").textContent = items.length;
  const tools = `<div class="wish__tools">${items.length ? `<button type="button" data-share>공유 링크</button>` : ""}<button type="button" data-import>링크로 가져오기</button></div>`;
  $("wishOpen").classList.toggle("fab--down", items.some((item) => (priceChange(item)?.diff ?? 0) < 0));
  if (!items.length) {
    $("wish").innerHTML = `${head}${tools}<p class="wish__hint">상품의 ♡를 누르면 여기에 브랜드별로 모입니다. 결제는 각 브랜드 사이트에서 합니다.</p>`;
    return;
  }
  const body = groups.map(({ brand, items: groupItems, subtotal }) => `
    <div class="wgroup">
      <div class="wgroup__head">${brandDot(brand)}${BRANDS[brand].name}<span class="wgroup__sum">${won(subtotal)}</span></div>
      ${groupItems.map(wishRowHtml).join("")}
      <a href="${BRANDS[brand].home}" target="_blank" rel="noopener noreferrer">${BRANDS[brand].name} 사이트로 가기 →</a>
    </div>`).join("");
  $("wish").innerHTML = `${head}${tools}${body}<div class="wish__total"><span>합계</span><span>${won(total)}</span></div>`;
}

function renderSync() {
  const { run } = state;
  if (!IN_EXTENSION) {
    $("refresh").hidden = true;
    $("syncText").textContent = run.error ?? (state.collectedAt ? `마지막 수집 ${when(state.collectedAt)}` : "");
    return;
  }
  $("refresh").disabled = run.running;
  $("stop").hidden = !run.running;
  if (run.running) {
    $("syncText").textContent = `수집 중 ${run.done}/${run.total}${run.current ? ` · ${run.current}` : ""}`;
  } else {
    $("syncText").textContent = run.error ?? "새로고침은 모든 카테고리를 한 번에 수집합니다";
  }
}

function render() {
  renderGender(); renderCats(); renderStatus(); renderBrands(); renderFilterCount(); renderGrid(); renderWish(); renderSync();
}

function setWishOpen(open) {
  document.body.classList.toggle("wish-open", open);
  $("wishOpen").setAttribute("aria-expanded", open);
}

// 같은 카테고리의 다른 브랜드에서 이름이 닮은 상품을 창으로 보여 준다.
function openSimilar(id) {
  const list = categoryProducts();
  const target = list.find((p) => p.id === id);
  if (!target) return;
  const found = findSimilar(target, list);
  $("similarTitle").textContent = target.name;
  $("similarNote").textContent = found.length
    ? `${BRANDS[target.brand].name} ${won(target.price)} · 다른 브랜드에서 이름이 닮은 상품 ${found.length}개`
    : "다른 브랜드에서 이름이 닮은 상품을 찾지 못했습니다.";
  $("similarGrid").innerHTML = found.map(cardHtml).join("");
  if (!$("similar").open) $("similar").showModal();
  $("similar").scrollTop = 0;
}

function onCardClick(event) {
  const heart = event.target.closest("[data-wish]");
  if (heart) toggleWish(heart.dataset.wish);
  const similar = event.target.closest("[data-similar]");
  if (similar) openSimilar(similar.dataset.similar);
}

function toggleWish(id) {
  const { [id]: existing, ...rest } = state.wishes;
  const product = categoryProducts().find((p) => p.id === id);
  state.wishes = existing ? rest : product ? { ...state.wishes, [id]: { ...product, wishedPrice: product.price } } : state.wishes;
  saveWishes(state.wishes);
  renderHearts(); renderWish();
}

// 휴대폰에서는 공유 창(카카오톡·메모 등)을 띄우고, PC에서는 링크를 복사한다.
async function shareWishes() {
  const url = shareLink(state.wishes, IN_EXTENSION ? PAGES_URL : `${location.origin}${location.pathname}`);
  try {
    if (PHONE && navigator.share) {
      await navigator.share({ title: "찜한 상품", url });
    } else {
      await navigator.clipboard.writeText(url);
      alert("찜 공유 링크를 복사했습니다. 다른 기기나 사람에게 보내 주세요.");
    }
  } catch (error) {
    // 공유 창을 그냥 닫은 것은 실패가 아니다.
    if (error?.name !== "AbortError") alert(`공유하지 못했습니다: ${error instanceof Error ? error.message : error}`);
  }
}

// 이미 찜한 상품은 그대로 두고 새 상품만 더한다. 지운 찜이 다른 기기에서 되살아날 수 있는 대신 내 찜을 잃지 않는다.
// 가져왔으면 true. 수집 결과를 못 읽어 상품을 찾을 수 없을 때는 false를 돌려 링크를 남겨 둔다.
function importShared(entries) {
  if (!entries) {
    alert("찜 공유 링크가 아니거나 링크가 잘렸습니다. 링크 전체를 붙여넣어 주세요.");
    return true;
  }
  if (!Object.keys(state.slots).length) {
    alert("수집 결과를 불러오지 못해 찜을 가져올 수 없습니다. 잠시 뒤 다시 열어 주세요.");
    return false;
  }
  const result = addShared(state.wishes, entries, state.slots);
  const note = result.skipped ? `\n판매가 끝났거나 찾을 수 없는 ${result.skipped}개는 뺍니다.` : "";
  if (!result.added) {
    alert(`새로 추가할 상품이 없습니다.${note}`);
    return true;
  }
  if (!confirm(`찜에 ${result.added}개를 추가할까요?${note}`)) return true;
  state.wishes = result.wishes;
  saveWishes(state.wishes);
  renderHearts(); renderWish();
  return true;
}

// 홈 화면에 추가한 앱이나 PC 확장 프로그램은 링크를 눌러도 열리지 않아서, 붙여넣어 가져온다.
function importFromPaste() {
  const text = prompt("공유받은 찜 링크를 붙여넣어 주세요");
  if (text) importShared(readShareLink(text));
}

// 공유 링크로 웹 페이지를 열었을 때. 새로고침할 때마다 다시 묻지 않도록 다 처리한 링크는 주소에서 지운다.
function importFromAddress() {
  if (!location.hash.startsWith("#w=")) return;
  if (importShared(readShareLink(location.hash))) history.replaceState(null, "", `${location.pathname}${location.search}`);
}

function priceOf(input) {
  const value = input.value === "" ? NaN : Number(input.value);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function bindEvents() {
  const onPick = (id, handler) => $(id).addEventListener("click", (event) => {
    const button = event.target.closest("button[data-v]");
    if (button) { handler(button.dataset.v); render(); }
  });
  onPick("gender", (gender) => setPrefs({ gender }));
  onPick("cats", (category) => setPrefs({ category }));
  onPick("brandGroups", (preset) => setPrefs({ hiddenBrands: hiddenForPreset(preset, GROUPED_BRANDS) }));
  onPick("brands", (key) => {
    const { hiddenBrands } = state.prefs;
    setPrefs({ hiddenBrands: hiddenBrands.includes(key) ? hiddenBrands.filter((b) => b !== key) : [...hiddenBrands, key] });
  });
  $("sort").addEventListener("change", (e) => { setPrefs({ sort: e.target.value }); renderGrid(); });
  $("onlySale").addEventListener("change", (e) => { setPrefs({ onlySale: e.target.checked }); renderBrands(); renderFilterCount(); renderGrid(); });
  $("hideSoldOut").addEventListener("change", (e) => { setPrefs({ hideSoldOut: e.target.checked }); renderBrands(); renderFilterCount(); renderGrid(); });
  $("minPrice").addEventListener("input", (e) => { setPrefs({ minPrice: priceOf(e.target) }); renderBrands(); renderFilterCount(); renderGrid(); });
  $("maxPrice").addEventListener("input", (e) => { setPrefs({ maxPrice: priceOf(e.target) }); renderBrands(); renderFilterCount(); renderGrid(); });
  $("query").addEventListener("input", (e) => { state.query = e.target.value; state.shown = PAGE_SIZE; renderCats(); renderBrands(); renderGrid(); });
  $("more").addEventListener("click", showMore);
  $("grid").addEventListener("click", onCardClick);
  $("similarGrid").addEventListener("click", onCardClick);
  $("similarClose").addEventListener("click", () => $("similar").close());
  // 창 바깥(어두운 부분)을 누르면 닫는다.
  $("similar").addEventListener("click", (e) => { if (e.target === $("similar")) $("similar").close(); });
  $("wish").addEventListener("click", (e) => {
    const remove = e.target.closest("[data-unwish]");
    if (remove) toggleWish(remove.dataset.unwish);
    if (e.target.closest("[data-close]")) setWishOpen(false);
    if (e.target.closest("[data-share]")) shareWishes();
    if (e.target.closest("[data-import]")) importFromPaste();
  });
  $("filterToggle").addEventListener("click", () => {
    const open = $("filters").classList.toggle("is-open");
    $("filterToggle").setAttribute("aria-expanded", open);
  });
  $("wishOpen").addEventListener("click", () => setWishOpen(true));
  $("scrim").addEventListener("click", () => setWishOpen(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setWishOpen(false); });
  $("refresh").addEventListener("click", async () => {
    state.run = await askBackground({ type: "collect" });
    renderSync();
  });
  $("stop").addEventListener("click", () => chrome.runtime.sendMessage({ type: "stop" }));
}

function syncInputs() {
  const { prefs } = state;
  $("sort").value = prefs.sort;
  $("onlySale").checked = prefs.onlySale;
  $("hideSoldOut").checked = prefs.hideSoldOut;
  $("minPrice").value = prefs.minPrice ?? "";
  $("maxPrice").value = prefs.maxPrice ?? "";
}

async function init() {
  if (IN_EXTENSION) await initExtension();
  else await initWeb();

  bindEvents();
  syncInputs();
  $("statusBox").open = !NARROW.matches;
  // 넓은 화면에는 펼치는 줄이 없어서, 창을 넓히면 직접 펼쳐 줘야 한다.
  NARROW.addEventListener("change", () => { $("statusBox").open = !NARROW.matches; });
  // 좁은 화면에서 스크롤하면 카테고리 줄만 위에 남도록, 그 윗줄의 높이를 스타일에 알려 준다.
  new ResizeObserver(([entry]) => document.documentElement.style.setProperty("--top-row", `${entry.target.offsetHeight}px`)).observe($("topRow"));
  render();
  if (!IN_EXTENSION) {
    importFromAddress();
    // 열어 둔 탭의 주소창에 공유 링크를 붙여넣으면 새로 읽지 않고 # 뒤만 바뀐다.
    addEventListener("hashchange", importFromAddress);
  }
}

function applyStored(stored) {
  state.slots = stored.slots;
  state.wishes = stored.wishes;
  // 예전에는 켠 브랜드(brands)를 저장했다. 그러면 새로 추가한 브랜드가 꺼진 채로 나타나서, 끈 브랜드를 저장하도록 바꿨다.
  const { brands, ...prefs } = stored.prefs;
  const hiddenBrands = prefs.hiddenBrands ?? (brands ? LEGACY_BRANDS.filter((key) => !brands.includes(key)) : []);
  state.prefs = { ...DEFAULT_PREFS, ...prefs, hiddenBrands };
}

async function initWeb() {
  try {
    const stored = await loadAll();
    applyStored(stored);
    state.collectedAt = stored.collectedAt ?? null;
    // 확장 프로그램에서는 수집이 끝날 때 하는 일을, 웹에서는 새 수집 결과를 읽을 때 한다.
    state.wishes = markMissingWishes(stored.wishes, stored.slots);
    saveWishes(state.wishes);
  } catch (error) {
    state.run = { running: false, error: error instanceof Error ? error.message : String(error) };
  }
}

async function initExtension() {
  applyStored(await loadAll());
  state.run = await askBackground({ type: "getStatus" });

  chrome.storage.onChanged.addListener((changes) => {
    if (changes.slots) state.slots = changes.slots.newValue ?? {};
    if (changes.wishes) state.wishes = changes.wishes.newValue ?? {};
    if (changes.slots) render();
    else if (changes.wishes) { renderHearts(); renderWish(); }
  });
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "status") { state.run = message.status; renderSync(); }
  });
}

init();
