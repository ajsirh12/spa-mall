// 찜 공유 링크. 내 PC와 휴대폰 사이에 찜을 옮기거나 다른 사람에게 보낼 때 쓴다.
// 링크에는 상품 id와 찜할 때 가격만 담고, 받는 쪽이 자기 수집 결과에서 상품 정보를 다시 채운다.
// 남이 만든 링크의 이름·주소·사진을 그대로 화면에 그리지 않기 위해서다.

const HASH_KEY = "#w=";
// 링크는 남이 보낸 것일 수 있어서, 크기를 제한해 이상한 입력에 매달리지 않는다.
const MAX_ENTRIES = 300;
const MAX_ID_LENGTH = 200;

/**
 * @param {Record<string, { price: number, wishedPrice?: number }>} wishes
 * @param {string} base 링크를 열 웹 페이지 주소
 * @returns {string}
 */
export function shareLink(wishes, base) {
  // 받는 쪽은 항목 하나라도 깨져 있으면 링크 전체를 버리므로, 가격을 모르는 찜은 빼고 최대 개수까지만 담는다.
  const entries = Object.entries(wishes)
    .map(([id, wish]) => [id, wish.wishedPrice ?? wish.price])
    .filter(([, price]) => Number.isFinite(price))
    .slice(0, MAX_ENTRIES);
  // encodeURIComponent가 남겨 두는 괄호 등도 바꾼다. 메신저가 링크를 ")" 앞에서 끊는 일이 있다.
  const payload = encodeURIComponent(JSON.stringify(entries)).replace(/[!'()*~]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`);
  return `${base}${HASH_KEY}${payload}`;
}

const isEntry = (entry) =>
  Array.isArray(entry) && entry.length === 2
  && typeof entry[0] === "string" && entry[0].length > 0 && entry[0].length <= MAX_ID_LENGTH
  && typeof entry[1] === "number" && Number.isFinite(entry[1]) && entry[1] >= 0;

/**
 * 공유 링크 전체나 "#w=…" 부분을 읽는다.
 * @param {string} text
 * @returns {{ id: string, wishedPrice: number }[] | null} 공유 링크가 아니거나 깨졌으면 null
 */
export function readShareLink(text) {
  const at = String(text ?? "").indexOf(HASH_KEY);
  if (at < 0) return null;
  try {
    // 메신저 문구째 붙여넣어도 되도록 링크 뒤의 글은 버린다. 링크 안의 공백은 %20으로 바뀌어 있다.
    const [payload] = text.slice(at + HASH_KEY.length).split(/\s/);
    const entries = JSON.parse(decodeURIComponent(payload));
    if (!Array.isArray(entries) || entries.length === 0 || entries.length > MAX_ENTRIES) return null;
    if (!entries.every(isEntry)) return null;
    return entries.map(([id, wishedPrice]) => ({ id, wishedPrice }));
  } catch {
    return null;
  }
}

/**
 * 공유받은 찜을 내 찜에 더한다. 이미 있는 찜은 그대로 두고, 수집 결과에 없는 상품은 건너뛴다.
 * 지금 보는 카테고리 밖의 상품도 있어서 모든 슬롯에서 찾는다.
 * @param {Record<string, object>} wishes
 * @param {{ id: string, wishedPrice: number }[]} entries
 * @param {Record<string, { items?: object[] }>} slots
 * @returns {{ wishes: Record<string, object>, added: number, skipped: number }}
 */
export function addShared(wishes, entries, slots) {
  // 같은 상품이 두 번 들어 있으면 하나만 쓴다.
  const fresh = [...new Map(entries.map((entry) => [entry.id, entry])).values()]
    .filter((entry) => !Object.hasOwn(wishes, entry.id));
  const wanted = new Set(fresh.map((entry) => entry.id));
  const found = new Map();
  for (const slot of Object.values(slots)) {
    for (const item of slot.items ?? []) {
      if (wanted.has(item.id) && !found.has(item.id)) found.set(item.id, item);
    }
  }
  const additions = Object.fromEntries(fresh
    .filter((entry) => found.has(entry.id))
    .map((entry) => [entry.id, { ...found.get(entry.id), wishedPrice: entry.wishedPrice }]));
  const added = Object.keys(additions).length;
  return { wishes: { ...wishes, ...additions }, added, skipped: fresh.length - added };
}
