// Danh mục thiết bị sửa chữa (SCL/SCTX) Ialy & Ialy MR — đọc file "thiet_bi_Ialy_IMR.xlsx" trên OneDrive (người chia sẻ: phongdt).
// Sheet "Chi tiet" (không có thì sheet đầu), dòng 1 là tiêu đề: Nam, NhaMay, Nhom, STT, DanhMuc, HinhThuc, GhiChu, Nguon
// (chấp nhận cả tiêu đề tiếng Việt có dấu: Năm, Nhà máy, Nhóm, Danh mục, Hình thức, Ghi chú, Nguồn).
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import { downloadOneDriveFile, downloadSharedFile } from './onedrive.js';

const FILE_NAME = 'thiet_bi_Ialy_IMR.xlsx';
const SOURCE_DOC = '212C50B2-BD71-4070-A7ED-5BFAB5632C1F';
const SHARE_URL_DOC = 'https://cmsihn-my.sharepoint.com/:x:/r/personal/phongdt_ialy_evn_com_vn/_layouts/15/Doc.aspx?sourcedoc=%7B212C50B2-BD71-4070-A7ED-5BFAB5632C1F%7D&file=thiet_bi_Ialy_IMR.xlsx&action=default&mobileredirect=true&share=cQqyUCwhcb1wQKftW_q1YywfEgUD4Wc7YYo_e54H8NnIhziDBw';
const CACHE_MS = 30 * 60_000; // file cập nhật theo ngày; nhớ tạm lâu để đỡ tốn CPU máy chủ
const MAX_ROWS = 3000;

export type RepairRow = { nam: string; nhaMay: string; nhom: string; stt: string; danhMuc: string; hinhThuc: string; ghiChu: string; nguon: string };
const FIELDS: Record<keyof RepairRow, string[]> = {
  nam: ['nam'], nhaMay: ['nhamay'], nhom: ['nhom'], stt: ['stt', 'tt'], danhMuc: ['danhmuc', 'thietbi', 'noidung'],
  hinhThuc: ['hinhthuc'], ghiChu: ['ghichu', 'cancu', 'ghichucancu'], nguon: ['nguon'],
};
const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
const cell = (v: unknown) => String(v ?? '').trim().slice(0, 1000);

let cache: { at: number; rows: RepairRow[]; source: string } | null = null;

async function loadFile(): Promise<{ buf: ArrayBuffer | Buffer; source: string }> {
  const errs: string[] = [];
  // 1. File nằm trong OneDrive của tài khoản đã kết nối (tìm theo mã sourcedoc)
  try { return { buf: await downloadOneDriveFile(FILE_NAME, SOURCE_DOC), source: 'onedrive' }; } catch (e) { errs.push(e instanceof Error ? e.message : String(e)); }
  // 2. Qua link chia sẻ
  try { return { buf: await downloadSharedFile(SHARE_URL_DOC), source: 'share' }; } catch (e) { errs.push(e instanceof Error ? e.message : String(e)); }
  // 3. Chạy thử trên máy: EQUIPMENT_REPAIR_FILE trỏ tới bản tải về
  if (!process.env.VERCEL && process.env.EQUIPMENT_REPAIR_FILE) return { buf: await readFile(process.env.EQUIPMENT_REPAIR_FILE), source: 'local' };
  throw new Error(errs.join(' | '));
}

async function loadRows() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache;
  const { buf, source } = await loadFile();
  const wb = XLSX.read(buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf, { type: buf instanceof ArrayBuffer ? 'array' : 'buffer' });
  const name = wb.SheetNames.find((n) => norm(n) === 'chitiet') || wb.SheetNames[0];
  const arr = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: '', raw: false });
  // Dòng tiêu đề: dòng đầu tiên có cột "Danh mục"
  const hi = arr.findIndex((r) => r.some((c) => FIELDS.danhMuc.includes(norm(c))));
  if (hi < 0) throw new Error('Không thấy cột "DanhMuc" (Danh mục) trong file');
  const head = arr[hi].map(norm);
  const idx = Object.fromEntries(Object.entries(FIELDS).map(([k, names]) => [k, head.findIndex((h) => names.includes(h))])) as Record<keyof RepairRow, number>;
  const rows = arr.slice(hi + 1, hi + 1 + MAX_ROWS)
    .map((r) => Object.fromEntries(Object.entries(idx).map(([k, i]) => [k, i >= 0 ? cell(r[i]) : ''])) as RepairRow)
    .filter((r) => r.danhMuc);
  cache = { at: Date.now(), rows, source };
  return cache;
}

export function registerEquipmentRepairRoutes(app: Express) {
  // GET /api/equipment-repair[?fresh=1] → { rows, updatedAt }
  app.get('/api/equipment-repair', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      // Tải lại: bỏ bộ nhớ đệm (tối đa 1 lần / 10 giây)
      if (req.query.fresh && cache && Date.now() - cache.at > 10_000) cache = null;
      const c = await loadRows();
      res.json({ rows: c.rows, updatedAt: new Date(c.at).toISOString() });
    } catch (e) {
      console.error('[equipment-repair]', e);
      res.status(502).json({ error: 'Không đọc được file thiet_bi_Ialy_IMR.xlsx trên OneDrive' });
    }
  });
}
