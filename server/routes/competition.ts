// Thi đua cá nhân: gộp 2 nguồn hoạt động, mỗi dòng = +1 điểm trong tháng.
//  1) Sổ theo dõi phong trào diệt chuột — cột B thời gian, cột C họ tên.
//  2) Sổ tồn tại, điểm không phù hợp (4 sheet) — cột B thời gian, cột C người phát hiện.
//  3) Điểm trừ −5: Hậu kiểm P-LCT — người vi phạm của từng tháng (sheet "Dữ liệu", như biểu đồ
//     hậu kiểm); trừ 1 lần/người/tháng.
import type { Express } from 'express';
import { fetchWithTimeout } from '../http.js';
import { loadAuditBook, violationsOf } from './audit.js';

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
      // Điểm trừ −5 từ hậu kiểm P-LCT: người vi phạm của TỪNG tháng, tính từ sheet "Dữ liệu"
      // (cùng cách với biểu đồ hậu kiểm), trừ 1 lần/người/tháng.
      const penalty = await (async () => {
        try {
          const { sheetYear, records } = await loadAuditBook();
          const items: any[] = [];
          for (let m = 1; m <= 12; m++) {
            for (const v of violationsOf(records, m)) {
              items.push({ time: `Date(${sheetYear},${m - 1},1)`, name: v.name.slice(0, 80), reason: 'Vi phạm PCT, LCT (hậu kiểm)', points: -5 });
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
