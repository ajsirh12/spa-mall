// 브라우저가 보낸 요청처럼 보이지 않으면 GitHub 서버의 요청을 403으로 막는 사이트들.
// 2026-12-09에 GitHub Actions에서 시험해, 브라우저 이름만으로는 부족하고 아래 머리말을 모두 붙여야 통과하는 것을 확인했다.
// 확장 프로그램에서는 브라우저가 이 머리말을 직접 붙이므로 수집 스크립트에서만 쓴다.
const GUARDED_HOSTS = new Set(["www.cos.com", "www.arket.com", "www.massimodutti.com"]);

const BROWSER_HEADERS = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "accept-language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
  "sec-ch-ua": '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
  "sec-ch-ua-mobile": "?0",
  "sec-ch-ua-platform": '"Windows"',
  "sec-fetch-dest": "empty",
  "sec-fetch-mode": "cors",
  "sec-fetch-site": "same-origin",
};

/**
 * 막는 사이트로 가는 요청이면 브라우저 머리말을 더한 새 설정을 돌려준다. 다른 사이트의 요청은 그대로 돌려준다.
 * @param {string} url
 * @param {RequestInit} [init]
 * @returns {RequestInit | undefined}
 */
export function asBrowser(url, init) {
  const { host, origin } = new URL(url);
  if (!GUARDED_HOSTS.has(host)) return init;
  return { ...init, headers: { ...BROWSER_HEADERS, referer: `${origin}/`, ...init?.headers } };
}
