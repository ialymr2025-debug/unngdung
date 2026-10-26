// Bắt buộc đăng nhập cho API dữ liệu: kiểm tra access token Supabase (header Authorization: Bearer …).
// Kết quả kiểm tra được nhớ ngắn hạn theo token để mỗi lần tải trang không phải hỏi Supabase nhiều lần.
import type { NextFunction, Request, Response } from 'express';
import crypto from 'crypto';

const CACHE_MS = 60_000;
const MAX_CACHE = 2000;
const seen = new Map<string, number>(); // sha256(token) -> hết hạn (ms)

// Không cần đăng nhập: Microsoft gọi lại sau khi kết nối OneDrive; Google Apps Script báo sửa sheet.
const PUBLIC = new Set(['/onedrive/callback', '/notify-sheet-change']);

async function isValid(token: string): Promise<boolean> {
  const key = crypto.createHash('sha256').update(token).digest('hex');
  const now = Date.now();
  const exp = seen.get(key);
  if (exp && exp > now) return true;
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !anon) return false;
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } });
  if (!r.ok) return false;
  const u = (await r.json().catch(() => ({}))) as { id?: string };
  if (!u.id) return false;
  if (seen.size > MAX_CACHE) seen.clear();
  seen.set(key, now + CACHE_MS);
  return true;
}

/** Gắn vào app.use('/api', requireLogin) trước các route. */
export async function requireLogin(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'OPTIONS' || PUBLIC.has(req.path)) return next();
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return res.status(401).json({ error: 'Chưa đăng nhập' });
  try {
    if (await isValid(token)) return next();
    return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ' });
  } catch {
    return res.status(503).json({ error: 'Không kiểm tra được phiên đăng nhập' });
  }
}
