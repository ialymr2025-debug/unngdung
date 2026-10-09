// Ca hôm nay của trưởng ca / trưởng kíp, lấy theo lịch làm việc từng người trong
// Bảng theo dõi cơm ca (app bangcomca): N ngày, C chiều, K khuya, O nghỉ, F nghỉ phép.
import type { Express } from 'express';
import { fetchWithTimeout } from '../http.js';
import { vnToday } from '../time.js';

const COMCA_URL = process.env.COMCA_URL || 'https://bangcomca-zvbe.vercel.app';
const CACHE_MS = 5 * 60_000;
const MAX_NAMES = 20;

type Employee = { id: number; name: string };
type Schedule = { days: { day: number; shift: string }[] };

const cache = new Map<string, { at: number; data: unknown }>();
async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data as T;
  const data = await load();
  cache.set(key, { at: Date.now(), data });
  return data;
}

async function getJson<T>(path: string): Promise<T> {
  const r = await fetchWithTimeout(`${COMCA_URL}${path}`, 15000, 1);
  if (!r.ok) throw new Error(`Bảng cơm ca trả lỗi ${r.status}`);
  return r.json() as Promise<T>;
}

const norm = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();

export function registerLeaderShiftRoutes(app: Express) {
  // GET /api/leader-shifts?names=A|B[&date=YYYY-MM-DD] → { date, shifts: { [name]: 'N'|'C'|'K'|'O'|'F'|null } }
  // null = không có tên / chưa có lịch tháng đó trong bảng cơm ca.
  app.get('/api/leader-shifts', async (req, res) => {
    const names = String(req.query.names || '').split('|').map((s) => s.trim()).filter(Boolean).slice(0, MAX_NAMES);
    const m = String(req.query.date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const t = vnToday();
    const y = m ? +m[1] : t.getFullYear(), mo = m ? +m[2] : t.getMonth() + 1, d = m ? +m[3] : t.getDate();
    try {
      const emps = await cached('employees', () => getJson<Employee[]>('/api/employees'));
      const idOf = new Map(emps.map((e) => [norm(e.name), e.id]));
      const shifts: Record<string, string | null> = {};
      await Promise.all(names.map(async (n) => {
        const id = idOf.get(norm(n));
        if (!id) { shifts[n] = null; return; }
        try {
          const s = await cached(`s-${id}-${y}-${mo}`, () => getJson<Schedule>(`/api/schedule?employeeId=${id}&month=${mo}&year=${y}`));
          const v = String(s.days?.find((x) => x.day === d)?.shift ?? '').trim().toUpperCase();
          shifts[n] = v || null;
        } catch { shifts[n] = null; }
      }));
      res.set('Cache-Control', 'no-store');
      res.json({ date: `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`, shifts });
    } catch (e) {
      res.status(502).json({ error: e instanceof Error ? e.message : 'Lỗi đọc bảng cơm ca' });
    }
  });
}
