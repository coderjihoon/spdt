import { normalizeNaverUrl, validateDetailItems, type DetailItem } from "@/lib/naver-collection";

const ACTOR = "zen-studio~naver-product-detail-scraper";
const BLOCK = /^(?:address|article|blockquote|br|div|figcaption|figure|h[1-6]|hr|li|ol|p|section|table|td|th|tr|ul)$/;
const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decode(value: string) {
  return value.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (raw, hex, dec, name) => {
    if (name) return NAMED[name.toLowerCase()] ?? raw;
    const code = parseInt(hex ?? dec, hex ? 16 : 10);
    return code <= 0x10ffff ? String.fromCodePoint(code) : raw;
  });
}

function attribute(tag: string, name: string) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  return match ? decode(match[1] ?? match[2]).trim() : "";
}

function httpsUrl(value: string) {
  try {
    const url = new URL(value, "https://smartstore.naver.com");
    if (url.protocol === "http:") url.protocol = "https:";
    return url.protocol === "https:" && !url.username && !url.password && url.href.length < 2048 ? url.href : "";
  } catch { return ""; }
}

/** Seller detail HTML to text and images in display order. */
// ponytail: 태그 단위 정규식이라 CSS로 숨긴 요소는 구분하지 못한다. 문제가 되면 HTML 파서로 교체한다.
export function detailItemsFromHtml(html: string): DetailItem[] {
  const clean = html.replace(/<!--[\s\S]*?-->|<(script|style|noscript|button|svg)\b[\s\S]*?<\/\1\s*>/gi, "");
  const items: DetailItem[] = [];
  let text = "";
  let link: string | null = null;
  const flush = () => {
    const value = text.replace(/[^\S\n]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim();
    for (let at = 0; at < value.length; at += 12000) {
      const part = value.slice(at, at + 12000).trim();
      if (part) items.push({ type: "text", text: part });
    }
    text = "";
  };
  for (const [token] of clean.matchAll(/<\/?[a-z](?:"[^"]*"|'[^']*'|[^'">])*>|[^<]+|</gi)) {
    const tag = token.match(/^<(\/?)([a-z][a-z0-9]*)/i);
    if (!tag) { text += decode(token).replace(/[\s\u200b]+/g, " "); continue; }
    const name = tag[2].toLowerCase();
    if (name === "a") link = tag[1] ? null : attribute(token, "href") || null;
    else if (name === "img") {
      const source = attribute(token, "data-src") || attribute(token, "data-original") || attribute(token, "data-lazy-src") || attribute(token, "src");
      const url = source && httpsUrl(source);
      if (url) { flush(); items.push({ type: "image", url, link }); }
    } else if (BLOCK.test(name)) text += "\n";
  }
  flush();
  return items;
}

export function detailItemsFromApify(item: unknown, productUrl: string): DetailItem[] {
  const row = (item ?? {}) as Record<string, unknown>;
  const productId = new URL(normalizeNaverUrl(productUrl)).pathname.match(/\/products\/(\d+)/)?.[1];
  if (String(row.channelProductId ?? "") !== productId) throw new Error("수집한 상품이 신청한 상품과 다릅니다.");
  // 대표 이미지나 상품 메타데이터만 온 결과로는 진단하지 않는다.
  const items = typeof row.detailContentHtml === "string" ? detailItemsFromHtml(row.detailContentHtml) : [];
  if (!items.length) throw new Error("상세 본문이 수집되지 않았습니다.");
  const title = typeof row.productName === "string" ? row.productName.trim().slice(0, 500) : "";
  // 판매가는 본문이 아니라 플랫폼 영역에 표시되므로 따로 전달한다.
  const price = typeof row.discountedSalePrice === "number" ? row.discountedSalePrice : row.salePrice;
  return validateDetailItems([
    ...(title ? [{ type: "text", text: `상품 페이지 제목: ${title}` }] : []),
    ...(typeof price === "number" && price > 0 ? [{ type: "text", text: `상품 페이지에 표시된 판매가: ${price.toLocaleString("en-US")}원` }] : []),
    ...items,
  ]);
}

/** Each call is billable, so it is never retried here. */
export async function collectNaverWithApify(productUrl: string): Promise<DetailItem[]> {
  const url = normalizeNaverUrl(productUrl);
  const response = await fetch(`https://api.apify.com/v2/acts/${ACTOR}/run-sync-get-dataset-items?timeout=140&maxItems=1&maxTotalChargeUsd=0.05`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.APIFY_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ productUrls: [url], includeDetailContent: true, includeDetailHtml: true, includeReviewStats: false }),
    signal: AbortSignal.timeout(150_000),
  });
  if (!response.ok) throw new Error(`Apify 수집에 실패했습니다 (${response.status}).`);
  const rows = await response.json() as unknown;
  return detailItemsFromApify(Array.isArray(rows) ? rows[0] : null, url);
}
