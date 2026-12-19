// Số giờ vận hành từng tổ máy: file "số giờ vận hành.xlsx" trên OneDrive EVN (cùng thư mục "thông số tự động" với Sản lượng.xlsx).
// Cột B: ngày (dd/mm/yyyy); C–N: H1..H6, mỗi tổ 2 cột "Giờ phát (h)" rồi "Giờ chạy bù (h)".
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import path from 'path';
import { downloadOneDriveFile, oneDriveVersion, stillCurrent, type VersionedCache } from './onedrive.js';

const FILE = {
  name: 'số giờ vận hành.xlsx',
  folderPath: '41. Dung Chung VHIALY/0. Thu muc App dung chung/1. Kỹ Thuật/1. Thông số, dữ liệu vận hành/thông số tự động',
  sourceDocId: '695B5BC5-B556-4887-91AE-045FB7E9BB62',
};

export type UnitHours = { gen: number; sync: number };
let cache: (VersionedCache & { byDate: Map<string, UnitHours[]> }) | null = null;

const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};

/** Giờ phát / giờ chạy bù của H1..H6 theo ngày "yyyy-mm-dd". */
// Nhiều API gọi cùng lúc (mở Dashboard) chỉ đọc file một lần.
let inflight: Promise<Map<string, UnitHours[]>> | null = null;
export function loadRunHours(): Promise<Map<string, UnitHours[]>> {
  return (inflight ||= read().finally(() => { inflight = null; }));
}

async function read(): Promise<Map<string, UnitHours[]>> {
  if (cache && await stillCurrent(cache, FILE)) return cache.byDate;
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
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }) as unknown[][];
  const byDate = new Map<string, UnitHours[]>();
  for (const r of rows.slice(1, 5000)) {
    const m = String(r[1] ?? '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) continue;
    const date = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    byDate.set(date, Array.from({ length: 6 }, (_, i) => ({ gen: num(r[2 + i * 2]), sync: num(r[3 + i * 2]) })));
  }
  cache = { at: Date.now(), version, byDate };
  return byDate;
}
