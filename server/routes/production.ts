// Sản lượng Ialy / Ialy mở rộng: chỉ đọc file "Sản lượng.xlsx" và "số giờ vận hành.xlsx" trên OneDrive EVN.
import type { Express } from 'express';
import { vnYesterday } from '../time.js';
import { loadDays } from './selfUse.js';
import { loadRunHours } from './runHours.js';

export function registerProductionRoutes(app: Express) {
  // GET /api/machines-range?from=YYYY-MM-DD&to=YYYY-MM-DD → sản lượng + số giờ phát/chạy bù từng tổ máy cộng dồn trong khoảng
  app.get('/api/machines-range', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const RE = /^\d{4}-\d{2}-\d{2}$/;
    let from = String(req.query.from || ''), to = String(req.query.to || '');
    if (!RE.test(from) || !RE.test(to)) return res.status(400).json({ error: 'Ngày không hợp lệ' });
    if (from > to) [from, to] = [to, from];
    try {
      const r1 = (v: number) => Math.round(v * 10) / 10;
      const rows = [1, 2, 3, 4, 5, 6].map((n) => ({ name: `Tổ máy ${n}`, value: 0, genHours: 0, syncHours: 0 }));
      const days = await loadDays().catch(() => []);
      let lastDay = '';
      for (const d of days) if (d.date >= from && d.date <= to) { d.units.forEach((u, i) => { rows[i].value += u; }); if (d.date > lastDay) lastDay = d.date; }
      const hours = await loadRunHours().catch(() => new Map());
      for (const [date, hs] of hours) if (date >= from && date <= to) hs.forEach((h: { gen: number; sync: number }, i: number) => { rows[i].genHours += h.gen; rows[i].syncHours += h.sync; });
      res.json({ from, to, lastDay: lastDay || null, machines: rows.map((r) => ({ ...r, value: r1(r.value), genHours: r1(r.genHours), syncHours: r1(r.syncHours) })) });
    } catch (e) {
      console.error('[machines-range]', e);
      res.status(502).json({ error: 'Không đọc được số liệu tổ máy' });
    }
  });

  // GET /api/production-data[?date=YYYY-MM-DD] — chỉ đọc "Sản lượng.xlsx" (OneDrive EVN, xuất từ PMIS) + "số giờ vận hành.xlsx".
  // Cột G = Ialy cả NM, K = IaMR cả NM, C–F = H1–H4, I–J = H5–H6. File chỉ đọc lại khi đổi (xem stillCurrent).
  app.get("/api/production-data", async (req, res) => {
    res.set('Cache-Control', 'no-store');
    let targetDate = vnYesterday(); // mặc định: hôm qua theo giờ Việt Nam
    const q = String(req.query.date || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(q)) { const [y, m, d] = q.split('-').map(Number); targetDate = new Date(y, m - 1, d); }
    const yearIndex = targetDate.getFullYear(), monthIndex = targetDate.getMonth(), dayOfMonth = targetDate.getDate();
    const key = `${yearIndex}-${String(monthIndex + 1).padStart(2, '0')}-${String(dayOfMonth).padStart(2, '0')}`;
    const round1 = (v: number) => Math.round(v * 10) / 10;
    try {
      const all = await loadDays();
      const days = all.filter((d) => d.date.startsWith(`${yearIndex}-`));
      const sumBy = (ds: typeof days, f: (d: (typeof days)[number]) => number) => round1(ds.reduce((a, d) => a + f(d), 0));
      const actualValueIaly = sumBy(days, (d) => d.genIaly);
      const actualValueIalyMR = sumBy(days, (d) => d.genMR);
      const monthlyIaly = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, value: sumBy(days.filter((d) => +d.date.slice(5, 7) === i + 1), (d) => d.genIaly) }));
      const monthlyMR = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, value: sumBy(days.filter((d) => +d.date.slice(5, 7) === i + 1), (d) => d.genMR) }));
      const plantMonthlyData = monthlyIaly.map((m, i) => ({ name: `Tháng ${m.month}`, Ialy: m.value, IalyMR: monthlyMR[i].value }));

      const day = days.find((d) => d.date === key);
      const dailyMachines: { name: string; value: number; genHours?: number; syncHours?: number }[] =
        [1, 2, 3, 4, 5, 6].map((n, i) => ({ name: `Tổ máy ${n}`, value: day ? round1(day.units[i]) : 0 }));
      const dailyPlants = { ialy: day ? round1(day.genIaly) : 0, ialyMR: day ? round1(day.genMR) : 0 };

      // Số giờ phát / chạy bù từng tổ máy (lỗi đọc file thì bỏ qua)
      const hours = await loadRunHours().catch((e) => { console.warn('Production API: không đọc được số giờ vận hành.xlsx.', e); return new Map(); });
      const h = hours.get(key);
      if (h) dailyMachines.forEach((m, i) => { m.genHours = h[i].gen; m.syncHours = h[i].sync; });

      // Lũy kế từng tổ máy từ đầu tháng / đầu năm đến ngày đang chọn (sản lượng + số giờ)
      const sumMachines = (from: string) => {
        const rows = dailyMachines.map((m) => ({ name: m.name, value: 0, genHours: 0, syncHours: 0 }));
        for (const d of days) if (d.date >= from && d.date <= key) d.units.forEach((u, i) => { rows[i].value += u; });
        for (const [date, hs] of hours) if (date >= from && date <= key) hs.forEach((x: { gen: number; sync: number }, i: number) => { rows[i].genHours += x.gen; rows[i].syncHours += x.sync; });
        return rows.map((r) => ({ ...r, value: round1(r.value), genHours: round1(r.genHours), syncHours: round1(r.syncHours) }));
      };

      const PLAN_TOTAL_IALY = 2244667;
      const PLAN_TOTAL_IALY_MR = 1122334;
      const pct = (a: number, p: number) => parseFloat(((a / p) * 100).toFixed(2));
      res.json({
        plan: PLAN_TOTAL_IALY,
        actual: actualValueIaly,
        completedPercent: pct(actualValueIaly, PLAN_TOTAL_IALY),
        remainingPercent: parseFloat((100 - pct(actualValueIaly, PLAN_TOTAL_IALY)).toFixed(2)),
        ialyMR: {
          plan: PLAN_TOTAL_IALY_MR,
          actual: actualValueIalyMR,
          completedPercent: pct(actualValueIalyMR, PLAN_TOTAL_IALY_MR),
          remainingPercent: parseFloat((100 - pct(actualValueIalyMR, PLAN_TOTAL_IALY_MR)).toFixed(2)),
        },
        monthly: monthlyIaly,
        monthlyMR,
        plantMonthly: plantMonthlyData,
        dailyMachines,
        monthMachines: sumMachines(key.slice(0, 8) + '01'),
        yearMachines: sumMachines(key.slice(0, 5) + '01-01'),
        dailyPlants,
        dailyDate: `${dayOfMonth}/${monthIndex + 1}/${yearIndex}`,
      });
    } catch (error) {
      console.error('Production Data API Error:', error);
      const errorMessage = error instanceof Error ? error.message : String(error);
      res.status(502).json({ error: 'Không đọc được file Sản lượng.xlsx trên OneDrive', message: errorMessage });
    }
  });
}
