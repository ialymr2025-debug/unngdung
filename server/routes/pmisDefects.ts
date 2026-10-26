// Khiếm khuyết thiết bị xuất từ PMIS: file "Khiếm khuyết Pmis.xlsx" trên OneDrive EVN (thư mục 41. Dung Chung VHIALY/…/thông số tự động).
// Cột: A Mã | B Mô tả | C Thời điểm xảy ra | D Trạng thái | E Người tạo | F Ngày phát hiện | G Cập nhật lần cuối | H Ngày hoàn thành.
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import path from 'path';
import { downloadOneDriveFile } from './onedrive.js';

const FILE = {
  name: 'Khiếm khuyết Pmis.xlsx',
  folderPath: '41. Dung Chung VHIALY/0. Thu muc App dung chung/1. Kỹ Thuật/1. Thông số, dữ liệu vận hành/thông số tự động',
  sourceDocId: '00000000-0000-0000-0000-000000000000', // chỉ dùng khi phải dò tìm; đọc chính theo đường dẫn
};
const CACHE_MS = 2 * 60_000;
const MAX_ROWS = 3000;

export type PmisDefect = {
  code: string; desc: string; unit: string; occurredAt: string | null; status: string;
  creator: string; detectedAt: string | null; updatedAt: string | null; doneAt: string | null;
};
let cache: { at: number; data: PmisDefect[] } | null = null;

const str = (v: unknown) => String(v ?? '').replace(/\s+/g, ' ').trim();

/** "05/08/2026 06:35:00" | "23/10/2026" | số ngày Excel -> ISO (giờ Việt Nam, không đổi múi). */
function toIso(v: unknown): string | null {
  if (typeof v === 'number' && v > 20000) {
    const t = new Date(Math.round((v - 25569) * 86400000));
    return t.toISOString().slice(0, 19);
  }
  const m = str(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!m) return null;
  const p = (x: string | undefined) => String(Number(x || 0)).padStart(2, '0');
  return `${m[3]}-${p(m[2])}-${p(m[1])}T${p(m[4])}:${p(m[5])}:${p(m[6])}`;
}

async function load(): Promise<PmisDefect[]> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.data;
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
  const data: PmisDefect[] = [];
  for (const r of rows.slice(1, MAX_ROWS)) {
    const code = str(r[0]);
    const desc = str(r[1]);
    if (!code && !desc) continue;
    // Thiết bị/khu vực ở đầu mô tả: "H6: …", "IMR: …", "OPY: …"
    const unit = desc.match(/^([^:]{1,14}):/)?.[1].trim() || 'Khác';
    data.push({
      code: code.slice(0, 40), desc: desc.slice(0, 1000), unit: unit.slice(0, 20),
      occurredAt: toIso(r[2]), status: str(r[3]).slice(0, 40) || 'Không rõ', creator: str(r[4]).slice(0, 60),
      detectedAt: toIso(r[5]), updatedAt: toIso(r[6]), doneAt: toIso(r[7]),
    });
  }
  cache = { at: Date.now(), data };
  return data;
}

export function registerPmisDefectRoutes(app: Express) {
  // GET /api/pmis-defects -> { items: PmisDefect[], updatedAt }
  app.get('/api/pmis-defects', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const items = await load();
      const updatedAt = items.reduce<string | null>((a, d) => (d.updatedAt && (!a || d.updatedAt > a) ? d.updatedAt : a), null);
      res.json({ items, updatedAt });
    } catch (e) {
      console.error('[pmis-defects]', e);
      res.status(502).json({ error: 'Không đọc được file khiếm khuyết PMIS: ' + (e instanceof Error ? e.message : '') });
    }
  });
}
