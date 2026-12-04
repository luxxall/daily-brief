export const DEFAULT_HTTP_TIMEOUT_MS = 8_000;
export const MAX_ITEM_CONTENT_CHARS = 8_000;

export const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  bdquo: "„",
  rdquo: "”",
  ldquo: "“",
  lsquo: "‘",
  rsquo: "’",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  sect: "§",
  bull: "•",
  middot: "·",
  oacute: "ó",
  Oacute: "Ó",
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (match, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const codePoint = Number.parseInt(entity.slice(2), 16);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }
    if (entity.startsWith("#")) {
      const codePoint = Number.parseInt(entity.slice(1), 10);
      return Number.isFinite(codePoint) ? String.fromCodePoint(codePoint) : match;
    }
    return NAMED_HTML_ENTITIES[entity] ?? match;
  });
}

export function normalizeWhitespace(text: string): string {
  return text
    .replace(/\u00a0/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function stripHtml(html: string): string {
  if (!html) return "";
  const withoutNoise = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|template)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/blockquote)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, " ");

  return normalizeWhitespace(decodeHtmlEntities(withoutNoise));
}

function findArticleBodyInJsonLd(node: unknown): string | null {
  if (!node || typeof node !== "object") return null;

  if (Array.isArray(node)) {
    for (const entry of node) {
      const found = findArticleBodyInJsonLd(entry);
      if (found) return found;
    }
    return null;
  }

  const record = node as Record<string, unknown>;
  if (typeof record.articleBody === "string" && record.articleBody.trim().length >= 200) {
    return record.articleBody;
  }
  if (Array.isArray(record["@graph"])) {
    const found = findArticleBodyInJsonLd(record["@graph"]);
    if (found) return found;
  }
  return null;
}

function extractJsonLdArticleBody(html: string): string | null {
  const scriptRegex =
    /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;

  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const rawJson = match[1]?.trim();
    if (!rawJson) continue;
    try {
      const parsed: unknown = JSON.parse(rawJson);
      const body = findArticleBodyInJsonLd(parsed);
      if (body) {
        return normalizeWhitespace(decodeHtmlEntities(body.replace(/<[^>]+>/g, " ")));
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  }
  return null;
}

export function extractArticleTextFromHtml(html: string): string {
  if (!html) return "";

  const jsonLdBody = extractJsonLdArticleBody(html);
  if (jsonLdBody && jsonLdBody.length >= 250) {
    return jsonLdBody;
  }

  const cleaned = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(
      /<(script|style|noscript|svg|iframe|template|nav|header|footer|aside|form|button)[^>]*>[\s\S]*?<\/\1>/gi,
      " "
    );

  const articleMatch = cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i);
  const mainMatch = cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const scopeHtml = articleMatch?.[1] ?? mainMatch?.[1] ?? cleaned;

  const paragraphs: string[] = [];
  const pRegex = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let match: RegExpExecArray | null;
  while ((match = pRegex.exec(scopeHtml)) !== null) {
    const text = stripHtml(match[1] ?? "");
    if (text.length >= 30) {
      paragraphs.push(text);
    }
  }

  if (paragraphs.length >= 2) {
    return normalizeWhitespace(paragraphs.join("\n\n"));
  }

  return stripHtml(scopeHtml);
}

export function truncateText(
  text: string,
  maxChars: number = MAX_ITEM_CONTENT_CHARS
): string {
  const normalized = normalizeWhitespace(text);
  if (normalized.length <= maxChars) {
    return normalized;
  }

  const suffix = "… [skrócono]";
  const budget = Math.max(0, maxChars - suffix.length);
  const slice = normalized.slice(0, budget);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > budget * 0.8 ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}${suffix}`;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = DEFAULT_HTTP_TIMEOUT_MS
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (!headers.has("User-Agent")) {
    headers.set("User-Agent", BROWSER_USER_AGENT);
  }

  return fetch(url, {
    ...init,
    headers,
    redirect: init.redirect ?? "follow",
    signal: AbortSignal.timeout(timeoutMs),
  });
}

export function decodeResponseBuffer(
  buffer: ArrayBuffer,
  contentTypeHeader: string | null
): string {
  const headerCharset = contentTypeHeader?.match(/charset=([^;\s]+)/i)?.[1]?.toLowerCase();
  const utf8Preview = new TextDecoder("utf-8", { fatal: false }).decode(buffer.slice(0, 1024));
  const xmlCharset =
    utf8Preview.match(/encoding=["']([^"']+)["']/i)?.[1]?.toLowerCase() ??
    utf8Preview.match(/<meta[^>]+charset=["']?([^"'\s/>]+)/i)?.[1]?.toLowerCase();

  const charset = headerCharset ?? xmlCharset ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(buffer);
  } catch {
    return new TextDecoder("utf-8").decode(buffer);
  }
}

export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  if (items.length === 0) return [];
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  const runner = async () => {
    while (nextIndex < items.length) {
      const current = nextIndex;
      nextIndex += 1;
      results[current] = await worker(items[current], current);
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => runner());
  await Promise.all(workers);
  return results;
}
