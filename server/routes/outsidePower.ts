// Tự dùng 35kV mua ngoài (trạm tự dùng Ialy MR, F4): file "Tự dùng mua ngoài.xlsx" trên OneDrive EVN (thư mục "thông số tự động").
// Sheet Theo_ngay: B ngày | E trong ngày | F lũy kế tháng (về 0 đầu mỗi tháng) | G/H/I lũy kế biểu BT/CĐ/TĐ (kWh).
// Sheet Theo_thang: B tháng (mm/yyyy) | C điện tiêu thụ theo hoá đơn (kWh) | D tiền điện (đồng).
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import path from 'path';
import { downloadOneDriveFile, oneDriveVersion, stillCurrent, type VersionedCache } from './onedrive.js';
import { vnToday } from '../time.js';

const FILE = {
  name: 'Tự dùng mua ngoài.xlsx',
  folderPath: '41. Dung Chung VHIALY/0. Thu muc App dung chung/1. Kỹ Thuật/1. Thông số, dữ liệu vận hành/thông số tự động',
  sourceDocId: '754E57C2-79C7-47C5-A556-69C0F7A9E1C1',
};

// kwh = điện trong ngày (ô trống thì tính từ lũy kế). from = có ngày thiếu số liệu ngay trước: kwh gộp từ ngày `from` tới ngày này.
export type OutsideDay = { date: string; day: number; kwh: number | null; cum: number; bt: number; cd: number; td: number; from?: number };
export type OutsideMonth = { month: string; kwh: number; cost: number };
type Data = { daily: OutsideDay[]; monthly: OutsideMonth[]; ignored: string[] };
let cache: (VersionedCache & { data: Data }) | null = null;

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
// Ô trống -> null (khác với ghi số 0)
const numOrNull = (v: unknown) => (v === '' || v == null ? null : Number.isFinite(typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, ''))) ? num(v) : null);
// raw: true — ô ngày có thể là số ngày Excel hoặc chuỗi tuỳ bản file (bản online và bản đồng bộ có lúc khác nhau).
const sheetRows = (wb: XLSX.WorkBook, name: string, i: number) =>
  XLSX.utils.sheet_to_json(wb.Sheets[name] || wb.Sheets[wb.SheetNames[i]], { header: 1, defval: '', raw: true }) as unknown[][];
const pad = (n: number) => String(n).padStart(2, '0');

/** Số ngày Excel | "dd/mm/yyyy" | "yyyy-mm-dd" → "yyyy-mm-dd". */
function toDate(v: unknown): string | null {
  if (typeof v === 'number' && v > 20000) {
    const t = new Date(Math.round((v - 25569) * 86400000));
    return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
  }
  const t = String(v ?? '').trim();
  let m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return m ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : null;
}

/** Số ngày Excel | "mm/yyyy" | "yyyy-mm" → "yyyy-mm". */
function toMonth(v: unknown): string | null {
  if (typeof v === 'number') return toDate(v)?.slice(0, 7) ?? null;
  const t = String(v ?? '').trim();
  let m = t.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[2]}-${pad(+m[1])}`;
  m = t.match(/^(\d{4})-(\d{1,2})/);
  return m ? `${m[1]}-${pad(+m[2])}` : toDate(v)?.slice(0, 7) ?? null;
}

async function load(): Promise<Data> {
  if (cache && await stillCurrent(cache, FILE)) return cache.data;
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
  const byDate = new Map<string, OutsideDay>();
  // Ngày chưa tới (gõ nhầm năm, đảo ngày/tháng…) thì bỏ qua, nếu không tháng mặc định sẽ nhảy sang tháng đó.
  const t = vnToday();
  const todayStr = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`;
  const ignored: string[] = [];
  sheetRows(wb, 'Theo_ngay', 0).slice(1, 2000).forEach((r, i) => {
    const date = toDate(r[1]);
    if (!date) return;
    if (date > todayStr) { ignored.push(`ngày ${+date.slice(8, 10)}/${+date.slice(5, 7)}/${date.slice(0, 4)} (dòng ${i + 2})`); return; }
    byDate.set(date, { date, day: +date.slice(8, 10), kwh: numOrNull(r[4]), cum: num(r[5]), bt: num(r[6]), cd: num(r[7]), td: num(r[8]) });
  });
  // Ô "trong ngày" trống (chương trình lấy số chỉ tính được khi có lũy kế hôm trước): tự tính từ lũy kế tháng.
  //  - Ngày 1: bằng lũy kế (công tơ về 0 đầu tháng).
  //  - Có hôm qua: lũy kế hôm nay − lũy kế hôm qua.
  //  - Hôm qua thiếu: lũy kế hôm nay − lũy kế ngày có số liệu gần nhất trước đó trong tháng (gộp các ngày thiếu, ghi from).
  const sorted = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  sorted.forEach((d, i) => {
    const before = sorted[i - 1] && sorted[i - 1].date.slice(0, 7) === d.date.slice(0, 7) ? sorted[i - 1] : null;
    const from = before ? before.day + 1 : 1; // ngày đầu của khoảng mà lũy kế hôm nay bao trùm
    if (d.kwh !== null) return; // file đã có số trong ngày (chương trình lấy số đọc thẳng lũy kế hôm trước) -> giữ nguyên
    d.kwh = Math.max(0, d.cum - (before ? before.cum : 0));
    if (from < d.day) d.from = from;
  });
  const byMonth = new Map<string, OutsideMonth>();
  for (const r of sheetRows(wb, 'Theo_thang', 1).slice(1, 500)) {
    const month = toMonth(r[1]);
    if (!month || month > todayStr.slice(0, 7)) continue;
    byMonth.set(month, { month, kwh: num(r[2]), cost: num(r[3]) });
  }
  const data = {
    daily: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    monthly: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)),
    ignored,
  };
  cache = { at: Date.now(), version, data };
  return data;
}

export function registerOutsidePowerRoutes(app: Express) {
  // GET /api/outside-power?month=2026-10 → { month, months[], daily[] (tháng đó), monthly[] (13 tháng gần nhất) }
  app.get('/api/outside-power', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const { daily, monthly, ignored } = await load();
      const months = [...new Set(daily.map((d) => d.date.slice(0, 7)))];
      const want = String(req.query.month || '');
      const month = months.includes(want) ? want : months[months.length - 1] || null;
      // Tuỳ chọn (?from=YYYY-MM-DD&to=YYYY-MM-DD): từng ngày trong khoảng
      const RE = /^\d{4}-\d{2}-\d{2}$/;
      let from = String(req.query.from || ''), to = String(req.query.to || '');
      if (from > to) [from, to] = [to, from];
      const range = RE.test(from) && RE.test(to) ? daily.filter((d) => d.date >= from && d.date <= to).slice(-400) : undefined;
      res.json({ month, months, daily: month ? daily.filter((d) => d.date.startsWith(month)) : [], monthly: monthly.slice(-13), ignored, range });
    } catch (e) {
      console.error('[outside-power]', e);
      res.status(502).json({ error: 'Không đọc được file Tự dùng mua ngoài' });
    }
  });
}
