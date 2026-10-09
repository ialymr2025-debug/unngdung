// Ca hôm nay của trưởng ca / trưởng kíp, lấy theo Bảng theo dõi cơm ca (app bangcomca).
// Bảng cơm ca chỉ ghi N (ca ngày) và C (ca chiều); ô trống là ca khuya HOẶC nghỉ —
// phía client phân biệt bằng lịch kíp. Máy chủ chỉ chuyển tiếp ô của những tên được hỏi.
import type { Express } from 'express';
import { fetchWithTimeout } from '../http.js';
import { vnToday } from '../time.js';

const COMCA_URL = process.env.COMCA_URL || 'https://bangcomca-zvbe.vercel.app';
const CACHE_MS = 5 * 60_000;
const MAX_NAMES = 20;

type Summary = { rows: { name: string; cells: string[] }[] };
const cache = new Map<string, { at: number; data: Summary }>();

const norm = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

async function loadMonth(month: number, year: number): Promise<Summary> {
  const key = `${year}-${month}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  const r = await fetchWithTimeout(`${COMCA_URL}/api/summary?month=${month}&year=${year}`, 15000, 1);
  if (!r.ok) throw new Error(`Bảng cơm ca trả lỗi ${r.status}`);
  const data = await r.json() as Summary;
  if (!Array.isArray(data?.rows)) throw new Error('Dữ liệu bảng cơm ca không hợp lệ');
  cache.set(key, { at: Date.now(), data });
  return data;
}

export function registerLeaderShiftRoutes(app: Express) {
  // GET /api/leader-shifts?names=A|B|C[&date=YYYY-MM-DD] → { date, shifts: { [name]: 'N'|'C'|''|null } }
  // null = không có tên trong bảng cơm ca.
  app.get('/api/leader-shifts', async (req, res) => {
    const names = String(req.query.names || '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, MAX_NAMES);
    const m = String(req.query.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const t = vnToday();
    const y = m ? +m[1] : t.getFullYear(), mo = m ? +m[2] : t.getMonth() + 1, d = m ? +m[3] : t.getDate();
    try {
      const data = await loadMonth(mo, y);
      const byName = new Map(data.rows.map((r) => [norm(r.name), r.cells]));
      const shifts: Record<string, string | null> = {};
      for (const n of names) {
        const cells = byName.get(norm(n));
        const v = cells ? String(cells[d - 1] ?? '').trim().toUpperCase() : null;
        shifts[n] = v === null ? null : v === 'N' || v === 'C' ? v : '';
      }
      res.set('Cache-Control', 'no-store');
      res.json({ date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, shifts });
    } catch (e) {
      res.status(502).json({ error: e instanceof Error ? e.message : 'Lỗi đọc bảng cơm ca' });
    }
  });
}
