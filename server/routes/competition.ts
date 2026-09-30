// Thi đua cá nhân: gộp 2 nguồn hoạt động, mỗi dòng = +1 điểm trong tháng.
//  1) Sổ theo dõi phong trào diệt chuột — cột B thời gian, cột C họ tên.
//  2) Sổ tồn tại, điểm không phù hợp (4 sheet) — cột B thời gian, cột C người phát hiện.
//  3) Điểm trừ −5: Hậu kiểm P-LCT, tab "Báo cáo tháng" — người có tên trong Bảng 3
//     "Vi phạm PCT, LCT (PXVH)" của tháng đang chọn trên báo cáo; trừ 1 lần/tháng.
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { fetchWithTimeout } from '../http.js';

export function registerCompetitionRoutes(app: Express) {
  app.get("/api/competition-data", async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const v = Math.floor(Date.now() / 60000);
    const SOURCES = [
      { reason: 'Phong trào diệt chuột', url: `https://docs.google.com/spreadsheets/d/1CEhXovrkt7yW_5QDN5dVhh3Ua3vNYXYIuV0qNxqyFS4/gviz/tq?tqx=out:json&gid=1481368677&v=${v}` },
      ...['QUẢN LÝ HÀNH CHÍNH', 'THIẾT BỊ CÔNG TRÌNH', 'AN TOÀN VỆ SINH LAO ĐỘNG', 'TPM, KAIZEN'].map((cat) => ({
        reason: 'Phát hiện tồn tại, điểm không phù hợp',
        url: `https://docs.google.com/spreadsheets/d/1EVA37o8kSgi3Z86hwUQN5uyBtVwERDo3REO0xMtMqE0/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(cat)}&v=${v}`,
      })),
    ];
    try {
      const parts = await Promise.all(SOURCES.map(async (src) => {
        try {
          const resp = await fetchWithTimeout(src.url);
          if (!resp.ok) return { ok: false, items: [] as any[] };
          const text = await resp.text();
          const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
          const rows = match ? JSON.parse(match[1])?.table?.rows || [] : [];
          const items = rows
            .map((r: any) => ({
              time: String(r.c?.[1]?.v ?? ''),
              name: String(r.c?.[2]?.v ?? '').trim().slice(0, 80),
              reason: src.reason,
            }))
            .filter((x: any) => x.time.startsWith('Date(') && x.name);
          return { ok: true, items };
        } catch {
          return { ok: false, items: [] as any[] };
        }
      }));
      // Điểm trừ từ hậu kiểm P-LCT: chỉ những tên có trong Bảng 3 "Vi phạm PCT, LCT (PXVH)"
      // của tab "Báo cáo tháng" (tháng lấy ở ô "Tháng" của báo cáo).
      const penalty = await (async () => {
        try {
          const resp = await fetchWithTimeout(`https://docs.google.com/spreadsheets/d/1G-lCDwCpmT1UdmhiCNOb7o-ZneZdQja2iREI8k8ahQA/export?format=csv&gid=2060393276&v=${v}`);
          if (!resp.ok) return { ok: false, items: [] as any[] };
          const wb = XLSX.read(await resp.text(), { type: 'string', raw: true });
          const grid: string[][] = XLSX.utils.sheet_to_json<any[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' })
            .map((r) => r.map((c) => String(c ?? '').trim()));
          const year = Number(grid[0]?.[0]?.match(/(20\d{2})/)?.[1]) || new Date().getFullYear();
          const monthRow = grid.find((r) => r[1] === 'Tháng');
          const month = Number(monthRow?.[2]);
          if (!(month >= 1 && month <= 12)) return { ok: true, items: [] as any[] };
          const start = grid.findIndex((r) => r[0] === 'Stt' && /Người/i.test(r[1] || ''));
          const items: any[] = [];
          const seen = new Set<string>();
          for (let i = start + 1; start >= 0 && i < grid.length; i++) {
            const r = grid[i];
            if (/^Tổng/i.test(r[0] || '') || /^Bảng/i.test(r[0] || '')) break;
            for (const raw of (r[1] || '').split(/[\n,;]+/)) {
              const name = raw.replace(/\s+/g, ' ').trim().slice(0, 80);
              if (!name || name === '/' || name.startsWith('#') || !/\p{L}/u.test(name)) continue;
              if (seen.has(name.toLowerCase())) continue;
              seen.add(name.toLowerCase());
              items.push({ time: `Date(${year},${month - 1},1)`, name, reason: 'Vi phạm PCT, LCT (báo cáo tháng)', points: -5 });
            }
          }
          return { ok: true, items };
        } catch {
          return { ok: false, items: [] as any[] };
        }
      })();
      const all = [...parts, penalty];
      if (!all.some((p) => p.ok)) return res.status(502).json({ error: 'Không đọc được sheet thi đua' });
      res.json({ items: all.flatMap((p) => p.items).slice(0, 10000), partial: all.some((p) => !p.ok) });
    } catch (error) {
      console.error('Competition API Error:', error);
      res.status(500).json({ error: 'Không đọc được sheet thi đua' });
    }
  });
}
