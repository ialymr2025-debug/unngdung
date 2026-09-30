// Tổng hợp sổ "Tồn tại, điểm không phù hợp" (4 sheet) cho tab Dashboard.
import type { Express } from 'express';
import { fetchWithTimeout } from '../http.js';

export function registerDashboardSummaryRoutes(app: Express) {
  app.get("/api/dashboard-summary", async (req, res) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const sheetId = '1EVA37o8kSgi3Z86hwUQN5uyBtVwERDo3REO0xMtMqE0';
    const categories = ['QUẢN LÝ HÀNH CHÍNH', 'THIẾT BỊ CÔNG TRÌNH', 'AN TOÀN VỆ SINH LAO ĐỘNG', 'TPM, KAIZEN'];
    
    try {
      const results = await Promise.all(categories.map(async (cat) => {
        const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json&sheet=${encodeURIComponent(cat)}&v=${Math.floor(Date.now() / 60000)}`;
        const resp = await fetchWithTimeout(url);
        if (!resp.ok) return { name: cat, error: true, activities: [] };
        
        const text = await resp.text();
        const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/);
        if (match) {
          const json = JSON.parse(match[1]);
          if (json.table && json.table.rows) {
            const rows = json.table.rows;
            const detected = rows.length;
            const processed = rows.filter((r: any) => r.c && r.c[11] && r.c[11].v).length;
            const processing = rows.filter((r: any) => r.c && (r.c[12] && r.c[12].v) && !(r.c[11] && r.c[11].v)).length;
            const pending = rows.filter((r: any) => r.c && !(r.c[12] && r.c[12].v) && !(r.c[11] && r.c[11].v)).length;
            
            const activities = rows.map((r: any, idx: number) => ({
              time: r.c && r.c[1] ? (r.c[1].f || String(r.c[1].v || 'N/A')) : 'N/A',
              rawTime: r.c && r.c[1] ? r.c[1].v : '',
              title: String(r.c && r.c[5] ? r.c[5].v : 'Không rõ'),
              location: String(r.c && r.c[6] ? r.c[6].v : 'N/A'),
              category: cat,
              row: idx + 2,
              isDone: !!(r.c && r.c[11] && r.c[11].v)
            }));

            return {
              name: cat,
              detected,
              processed,
              processing,
              pending,
              activities
            };
          }
        }
        return { name: cat, detected: 0, processed: 0, processing: 0, pending: 0, activities: [] };
      }));

      res.json(results);
    } catch (error) {
      console.error('Dashboard Summary API Error:', error);
      res.status(500).json({ error: "Failed to fetch summary data" });
    }
  });
}
