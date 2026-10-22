// Hậu kiểm phiếu công tác / lệnh công tác (P-LCT).
// Tính lại đúng như công thức của sheet "Báo cáo tháng" nhưng cho THÁNG BẤT KỲ
// (sheet chỉ hiện tháng đang chọn ở ô C2), đọc thẳng từ sheet "Dữ liệu":
//  - Bảng 1 (hàng 5–16): Tháng | PCT đã cấp số | PCT không thực hiện | LCT đã cấp số | LCT không thực hiện
//  - Bảng 2 (từ hàng 22): Stt | Tháng | Phiếu/lệnh | Số | Loại | Mô tả | Người VHIALY | Người PXSC | Lý do
//  Không phù hợp = số dòng Bảng 2 của tháng có cột Số; Đạt = Đã cấp số − Không thực hiện − Không phù hợp.
//  Người vi phạm = cột G (VHIALY), bỏ dòng có "/" ở cột G hoặc "KQ" ở cột I.
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { fetchWithTimeout } from '../http.js';

const SHEET_ID = '1G-lCDwCpmT1UdmhiCNOb7o-ZneZdQja2iREI8k8ahQA';
const DATA_SHEET = 'Dữ liệu';
const TABLE1_FIRST_ROW = 4; // hàng 5 (đếm từ 0)
const TABLE2_FIRST_ROW = 21; // hàng 22
const MAX_ROWS = 2000;

type Stat = { total: number; notDone: number; pass: number; fail: number };
type Row = unknown[];

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
const text = (v: unknown) => String(v ?? '').trim();
const filled = (v: unknown) => text(v) !== '';

function makeStat(total: number, notDone: number, fail: number): Stat {
  return { total, notDone, fail, pass: Math.max(0, total - notDone - fail) };
}

/** Đọc sheet "Dữ liệu": năm của sổ, Bảng 1 (đã cấp số theo tháng), Bảng 2 (danh sách không phù hợp). */
export async function loadAuditBook() {
  const resp = await fetchWithTimeout(
    `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=xlsx&t=${Math.floor(Date.now() / 60000)}`,
  );
  if (!resp.ok) throw new Error(`Không tải được sheet hậu kiểm (${resp.status})`);
  const workbook = XLSX.read(new Uint8Array(await resp.arrayBuffer()), { type: 'array' });
  const sheet = workbook.Sheets[DATA_SHEET];
  if (!sheet) throw new Error(`Không thấy sheet "${DATA_SHEET}"`);
  const rows = (XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' }) as Row[]).slice(0, MAX_ROWS);

  // Năm của sổ lấy từ tiêu đề "… năm 2026".
  const yearMatch = text(rows[0]?.[0]).match(/năm\s+(\d{4})/i);
  const sheetYear = yearMatch ? parseInt(yearMatch[1]) : new Date().getFullYear();

  // Bảng 1: số đã cấp / không thực hiện theo tháng.
  const issued = new Map<number, { pct: number; pctNo: number; lct: number; lctNo: number }>();
  for (let r = TABLE1_FIRST_ROW; r < TABLE1_FIRST_ROW + 12; r++) {
    const row = rows[r] || [];
    const m = num(row[0]);
    if (m < 1 || m > 12) continue;
    if (![1, 2, 3, 4].some((c) => filled(row[c]))) continue;
    issued.set(m, { pct: num(row[1]), pctNo: num(row[2]), lct: num(row[3]), lctNo: num(row[4]) });
  }

  // Bảng 2: danh sách không phù hợp.
  const records = rows.slice(TABLE2_FIRST_ROW).filter((row) => num(row[1]) >= 1 && num(row[1]) <= 12);
  return { sheetYear, issued, records };
}

const kindOf = (row: Row) => text(row[2]).toUpperCase();

/** Người vi phạm PCT/LCT của một tháng (cột G), bỏ dòng có "/" ở cột G hoặc "KQ" ở cột I. */
export function violationsOf(records: Row[], month: number) {
  const byName = new Map<string, { pct: number; lct: number }>();
  for (const row of records) {
    if (num(row[1]) !== month) continue;
    const name = text(row[6]).replace(/\s+/g, ' ');
    if (!name || name.includes('/') || /KQ/.test(text(row[8]))) continue;
    const k = kindOf(row);
    if (k !== 'PCT' && k !== 'LCT') continue;
    const v = byName.get(name) || { pct: 0, lct: 0 };
    if (k === 'PCT') v.pct++; else if (filled(row[3])) v.lct++;
    byName.set(name, v);
  }
  return [...byName].map(([name, v]) => ({ name, ...v }))
    .filter((v) => v.pct + v.lct > 0)
    .sort((a, b) => (b.pct + b.lct) - (a.pct + a.lct) || a.name.localeCompare(b.name, 'vi'));
}

export function registerAuditRoutes(app: Express) {
  app.get('/api/audit-data', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const { sheetYear, issued, records } = await loadAuditBook();

      const months = [...issued.keys()].sort((a, b) => a - b);
      const latestMonth = months.length ? months[months.length - 1] : new Date().getMonth() + 1;
      const qMonth = parseInt(String(req.query.month));
      const qYear = parseInt(String(req.query.year));
      const month = qMonth >= 1 && qMonth <= 12 ? qMonth : latestMonth;
      const year = Number.isFinite(qYear) ? qYear : sheetYear;

      const empty = makeStat(0, 0, 0);
      let auditStats = { pct: empty, lct: empty, plct: empty };
      let violations: { name: string; pct: number; lct: number }[] = [];

      if (year === sheetYear) {
        const base = issued.get(month) || { pct: 0, pctNo: 0, lct: 0, lctNo: 0 };
        const ofMonth = records.filter((row) => num(row[1]) === month);
        const pctFail = ofMonth.filter((row) => kindOf(row) === 'PCT' && filled(row[3])).length;
        const lctFail = ofMonth.filter((row) => kindOf(row) === 'LCT' && filled(row[3])).length;
        const pct = makeStat(base.pct, base.pctNo, pctFail);
        const lct = makeStat(base.lct, base.lctNo, lctFail);
        auditStats = { pct, lct, plct: makeStat(pct.total + lct.total, pct.notDone + lct.notDone, pctFail + lctFail) };
        violations = violationsOf(records, month);
      }

      res.json({ auditStats, violations, meta: { month, year, sheetYear, months } });
    } catch (error) {
      console.error('Audit Data API Error:', error);
      res.status(500).json({ error: 'Lỗi tải dữ liệu hậu kiểm: ' + (error instanceof Error ? error.message : '') });
    }
  });
}
