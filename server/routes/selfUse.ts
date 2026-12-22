// Điện tự dùng Ialy / Ialy MR, đọc file "Sản lượng.xlsx" trên OneDrive EVN (thư mục 41. Dung Chung VHIALY/…/thông số tự động).
// Cột B: ngày (dd/mm/yyyy), cột H: Ialy – tổng tự dùng, cột L: IaMR – tổng tự dùng (MWh/ngày).
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import path from 'path';
import { downloadOneDriveFile, oneDriveVersion, stillCurrent, type VersionedCache } from './onedrive.js';
import { vnToday } from '../time.js';

const FILE = {
  name: 'Sản lượng.xlsx',
  folderPath: '41. Dung Chung VHIALY/0. Thu muc App dung chung/1. Kỹ Thuật/1. Thông số, dữ liệu vận hành/thông số tự động',
  sourceDocId: '00000000-0000-0000-0000-000000000000', // chỉ dùng khi phải dò tìm; đọc chính theo đường dẫn
};
const COL_DATE = 1, COL_IALY = 7, COL_MR = 11; // B, H, L
const COL_GEN_IALY = 6, COL_GEN_MR = 10; // G, K: sản lượng phát cả nhà máy

// units: sản lượng phát từng tổ máy H1..H6 (cột C–F, I–J)
// recv*: điện nhận từ lưới 500kV (kWh) — 575M kWhNhan (N); SL Ialy = C51 + C52 kWhNhan (R + V); Tổng SL kWhNhan (Z); null = ô trống.
export type Day = { date: string; ialy: number; ialyMR: number; genIaly: number; genMR: number; units: number[];
  recv575: number | null; recvIaly: number | null; recvTotal: number | null };
// Tìm cột theo tiêu đề (dòng 1); không thấy thì dùng vị trí mặc định N, R, V, Z.
const RECV_COLS = [
  { key: 'recv575', re: /^575M\s*kWh\s*Nhan$/i, def: 13 },
  // SL Ialy = C51 kWhNhan (cột R) + C52 kWhNhan (cột V)
  { key: 'recvC51', re: /^C51\s*kWh\s*Nhan$/i, def: 17 },
  { key: 'recvC52', re: /^C52\s*kWh\s*Nhan$/i, def: 21 },
  { key: 'recvTotal', re: /^T[ổo]ng\s*SL\s*kWh\s*Nhan$/i, def: 25 },
] as const;
const COL_UNITS = [2, 3, 4, 5, 8, 9];
let cache: (VersionedCache & { days: Day[] }) | null = null;

const numOrNull = (v: unknown) => {
  if (v === '' || v == null) return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
/** Cộng các ô có số; cả hai trống thì null (chưa có số liệu). */
const sumOrNull = (...vs: (number | null)[]) => (vs.every((v) => v == null) ? null : vs.reduce<number>((t, v) => t + (v || 0), 0));
const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

function parseDate(v: unknown): { y: number; m: number; d: number } | null {
  if (v instanceof Date) return { y: v.getUTCFullYear(), m: v.getUTCMonth() + 1, d: v.getUTCDate() };
  if (typeof v === 'number') {
    const t = new Date(Math.round((v - 25569) * 86400000));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
  }
  const mt = String(v ?? '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return mt ? { y: +mt[3], m: +mt[2], d: +mt[1] } : null;
}

/** Số liệu từng ngày trong file Sản lượng.xlsx (dùng chung cho /api/production-data). */
// Nhiều API gọi cùng lúc (mở Dashboard) chỉ đọc file một lần.
let inflight: Promise<Day[]> | null = null;
export function loadDays(): Promise<Day[]> {
  return (inflight ||= read().finally(() => { inflight = null; }));
}

async function read(): Promise<Day[]> {
  if (cache && await stillCurrent(cache, FILE)) return cache.days;
  // Lấy phiên bản trước khi tải: file đổi giữa chừng thì lần sau đọc lại
  const version = await oneDriveVersion(FILE.name, FILE.folderPath).catch(() => null);
  let buf: ArrayBuffer | Buffer;
  try {
    buf = await downloadOneDriveFile(FILE.name, FILE.sourceDocId, FILE.folderPath);
  } catch (e) {
    // Chạy thử trên máy (không có kết nối OneDrive): đọc bản đồng bộ trong thư mục "OneDrive - EVN".
    if (process.env.VERCEL || !process.env.USERPROFILE) throw e;
    buf = await readFile(path.join(process.env.USERPROFILE, 'OneDrive - EVN', ...FILE.folderPath.split('/'), FILE.name));
  }
  const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }) as unknown[][];
  const head = (rows[0] || []).map((h) => String(h ?? '').replace(/\s+/g, ' ').trim());
  const col = Object.fromEntries(RECV_COLS.map((c) => {
    const i = head.findIndex((h) => c.re.test(h));
    return [c.key, i >= 0 ? i : c.def];
  })) as Record<(typeof RECV_COLS)[number]['key'], number>;
  const byDate = new Map<string, Day>();
  const t = vnToday();
  const todayStr = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  for (const r of rows.slice(1, 5000)) {
    const p = parseDate(r[COL_DATE]);
    if (!p) continue;
    const date = `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
    // Ngày chưa tới (gõ nhầm năm, đảo ngày/tháng) thì bỏ qua để tháng/ngày mới nhất không bị lệch.
    if (date > todayStr) { console.warn('[self-use] bỏ qua dòng có ngày chưa tới:', date); continue; }
    byDate.set(date, { date, ialy: num(r[COL_IALY]), ialyMR: num(r[COL_MR]), genIaly: num(r[COL_GEN_IALY]), genMR: num(r[COL_GEN_MR]), units: COL_UNITS.map((c) => num(r[c])),
      recv575: numOrNull(r[col.recv575]), recvIaly: sumOrNull(numOrNull(r[col.recvC51]), numOrNull(r[col.recvC52])), recvTotal: numOrNull(r[col.recvTotal]) }); // dòng sau ghi đè (bản cập nhật mới hơn)
  }
  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  cache = { at: Date.now(), version, days };
  return days;
}

const r1 = (v: number) => Math.round(v * 100) / 100;

export function registerSelfUseRoutes(app: Express) {
  // GET /api/self-use?year=2026&month=10 → { year, month, monthly[12], daily[], latestDate }
  app.get('/api/self-use', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const t = vnToday();
      const year = parseInt(String(req.query.year)) || t.getFullYear();
      const days = await loadDays();
      const inYear = days.filter((d) => d.date.startsWith(`${year}-`));
      const latest = inYear[inYear.length - 1]?.date || null;
      const month = parseInt(String(req.query.month)) || (latest ? +latest.slice(5, 7) : t.getMonth() + 1);
      const monthly = Array.from({ length: 12 }, (_, i) => {
        const ds = inYear.filter((d) => +d.date.slice(5, 7) === i + 1);
        return { month: i + 1, ialy: r1(ds.reduce((a, d) => a + d.ialy, 0)), ialyMR: r1(ds.reduce((a, d) => a + d.ialyMR, 0)),
          genIaly: r1(ds.reduce((a, d) => a + d.genIaly, 0)), genMR: r1(ds.reduce((a, d) => a + d.genMR, 0)) };
      });
      const daily = inYear.filter((d) => +d.date.slice(5, 7) === month)
        .map((d) => ({ day: +d.date.slice(8, 10), ialy: r1(d.ialy), ialyMR: r1(d.ialyMR), genIaly: r1(d.genIaly), genMR: r1(d.genMR) }));
      res.json({ year, month, monthly, daily, latestDate: latest });
    } catch (e) {
      console.error('[self-use]', e);
      res.status(502).json({ error: 'Không đọc được file điện tự dùng: ' + (e instanceof Error ? e.message : '') });
    }
  });

  // GET /api/self-use-range?from=YYYY-MM-DD&to=YYYY-MM-DD → tổng tự dùng + sản lượng phát 2 nhà máy trong khoảng
  app.get('/api/self-use-range', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const RE = /^\d{4}-\d{2}-\d{2}$/;
    let from = String(req.query.from || ''), to = String(req.query.to || '');
    if (!RE.test(from) || !RE.test(to)) return res.status(400).json({ error: 'Ngày không hợp lệ' });
    if (from > to) [from, to] = [to, from];
    try {
      const ds = (await loadDays()).filter((d) => d.date >= from && d.date <= to);
      const s = (k: 'ialy' | 'ialyMR' | 'genIaly' | 'genMR') => r1(ds.reduce((a, d) => a + d[k], 0));
      res.json({
        from, to, days: ds.length,
        total: ds.length ? { ialy: s('ialy'), ialyMR: s('ialyMR'), genIaly: s('genIaly'), genMR: s('genMR') } : null,
        daily: ds.slice(-400).map((d) => ({ date: d.date, ialy: r1(d.ialy), ialyMR: r1(d.ialyMR), genIaly: r1(d.genIaly), genMR: r1(d.genMR) })),
      });
    } catch (e) {
      console.error('[self-use-range]', e);
      res.status(502).json({ error: 'Không đọc được file điện tự dùng' });
    }
  });

  // GET /api/grid-import?month=2026-10 → điện nhận từ lưới 500kV (kWh): từng ngày của tháng + tổng từng tháng
  app.get('/api/grid-import', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const has = (d: Day) => d.recv575 != null || d.recvIaly != null || d.recvTotal != null;
      const days = (await loadDays()).filter(has);
      const months = [...new Set(days.map((d) => d.date.slice(0, 7)))];
      const want = String(req.query.month || '');
      const month = months.includes(want) ? want : (months[months.length - 1] || null);
      const sum = (ds: Day[], k: 'recv575' | 'recvIaly' | 'recvTotal') => ds.reduce((a, d) => a + (d[k] || 0), 0);
      res.json({
        month, months,
        daily: days.filter((d) => month && d.date.startsWith(month))
          .map((d) => ({ day: +d.date.slice(8, 10), n575: d.recv575, ialy: d.recvIaly, total: d.recvTotal })),
        monthly: months.slice(-13).map((m) => {
          const ds = days.filter((d) => d.date.startsWith(m));
          return { month: m, n575: sum(ds, 'recv575'), ialy: sum(ds, 'recvIaly'), total: sum(ds, 'recvTotal'), days: ds.length,
            // Số ngày có số liệu của từng bên, để chia trung bình ngày cho đúng
            daysIaly: ds.filter((d) => d.recvIaly != null).length, days575: ds.filter((d) => d.recv575 != null).length };
        }),
        // Tuỳ chọn (?from&to): từng ngày trong khoảng
        range: (() => {
          const RE = /^\d{4}-\d{2}-\d{2}$/;
          let from = String(req.query.from || ''), to = String(req.query.to || '');
          if (!RE.test(from) || !RE.test(to)) return undefined;
          if (from > to) [from, to] = [to, from];
          return days.filter((d) => d.date >= from && d.date <= to).slice(-400)
            .map((d) => ({ date: d.date, n575: d.recv575, ialy: d.recvIaly, total: d.recvTotal }));
        })(),
      });
    } catch (e) {
      console.error('[grid-import]', e);
      res.status(502).json({ error: 'Không đọc được file Sản lượng.xlsx' });
    }
  });

  // GET /api/production-month?month=2026-10 → sản lượng phát từng ngày của tháng (mặc định: tháng có số liệu mới nhất)
  app.get('/api/production-month', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const days = await loadDays();
      const want = String(req.query.month || '');
      const month = /^\d{4}-\d{2}$/.test(want) ? want : (days[days.length - 1]?.date.slice(0, 7) || vnToday().toISOString().slice(0, 7));
      const inMonth = days.filter((d) => d.date.startsWith(month));
      res.json({
        month,
        months: [...new Set(days.map((d) => d.date.slice(0, 7)))],
        days: inMonth.map((d) => ({ day: +d.date.slice(8, 10), ialy: r1(d.genIaly), mr: r1(d.genMR) })),
        latestDay: inMonth.length ? +inMonth[inMonth.length - 1].date.slice(8, 10) : 0,
      });
    } catch (e) {
      console.error('[production-month]', e);
      res.status(502).json({ error: 'Không đọc được file Sản lượng.xlsx' });
    }
  });
}
