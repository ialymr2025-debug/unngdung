// Gọi HTTP ra ngoài (chủ yếu Google Sheets) có hẹn giờ và thử lại khi lỗi tạm thời.
import type { Request as ExReq, Response as ExRes } from 'express';

const BROWSER_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7',
  'Accept-Language': 'en-US,en;q=0.9,vi;q=0.8',
  'Cache-Control': 'no-cache',
  'Pragma': 'no-cache',
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Bọc handler GET: nhớ tạm câu trả lời JSON thành công theo đúng URL (kể cả tham số) trong `ttlMs`.
 * Mọi người dùng chung số liệu nên không cần tải và đọc lại file mỗi lần mở trang.
 */
export function cachedJson(ttlMs: number, handler: (req: ExReq, res: ExRes) => unknown) {
  const store = new Map<string, { at: number; body: unknown }>();
  return async (req: ExReq, res: ExRes) => {
    const key = req.originalUrl;
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < ttlMs) return res.json(hit.body);
    const orig = res.json.bind(res);
    res.json = (body: unknown) => {
      if (res.statusCode < 400) {
        store.set(key, { at: Date.now(), body });
        if (store.size > 200) store.delete(store.keys().next().value as string);
      }
      return orig(body);
    };
    return handler(req, res);
  };
}

const isRetryable = (err: unknown) =>
  err instanceof Error && (
    err.name === 'AbortError' ||
    err.message.includes('terminated') ||
    err.message.includes('reset') ||
    err.message.includes('timeout')
  );

/**
 * fetch có timeout. Thử lại khi máy chủ trả 5xx hoặc kết nối đứt/quá giờ.
 * Các mã lỗi khác (4xx…) trả về nguyên response để nơi gọi tự xử lý.
 */
export async function fetchWithTimeout(url: string, timeout = 60000, maxRetries = 3): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i <= maxRetries; i++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      if (i > 0) console.log(`Retry ${i} for ${url}...`);
      const response = await fetch(url, { signal: controller.signal, headers: BROWSER_HEADERS });
      clearTimeout(timer);
      if (response.ok) return response;
      if (response.status >= 500 && i < maxRetries) {
        console.warn(`Fetch returned ${response.status} for ${url}. Retrying...`);
        await sleep(1000 * (i + 1));
        continue;
      }
      return response;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (!isRetryable(err) || i === maxRetries) break;
      await sleep(1500 * (i + 1));
    }
  }
  console.error(`Fetch failed after retries for ${url}:`, lastError);
  throw lastError ?? new Error(`Fetch failed for ${url}`);
}
