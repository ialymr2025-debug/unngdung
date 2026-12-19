// Khiếm khuyết thiết bị xuất từ PMIS: file "Khiếm khuyết Pmis.xlsx" trên OneDrive EVN (thư mục 41. Dung Chung VHIALY/…/thông số tự động).
// Cột tìm theo tên tiêu đề (Mã, Mô tả, Thời điểm xảy ra, Trạng thái, Người tạo, Ngày phát hiện, Cập nhật lần cuối,
// Ngày hoàn thành, Mức độ); thiếu tiêu đề thì dùng vị trí cũ A–H. Thêm/chèn cột trong file không làm lệch dữ liệu.
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import path from 'path';
import { downloadOneDriveFile, oneDriveVersion, stillCurrent, type VersionedCache } from './onedrive.js';

const FILE = {
  name: 'Khiếm khuyết Pmis.xlsx',
  folderPath: '41. Dung Chung VHIALY/0. Thu muc App dung chung/1. Kỹ Thuật/1. Thông số, dữ liệu vận hành/thông số tự động',
  sourceDocId: '00000000-0000-0000-0000-000000000000', // chỉ dùng khi phải dò tìm; đọc chính theo đường dẫn
};
const MAX_ROWS = 3000;

export type PmisDefect = {
  code: string; desc: string; unit: string; occurredAt: string | null; status: string;
  creator: string; detectedAt: string | null; updatedAt: string | null; doneAt: string | null;
  severity: string; // Mức độ: "Nghiêm trọng", "Đặc biệt nghiêm trọng"… (trống nếu file chưa có cột)
};

const COLS = {
  code: ['mã'], desc: ['mô tả'], occurred: ['thời điểm xảy ra'], status: ['trạng thái'], creator: ['người tạo'],
  detected: ['ngày phát hiện'], updated: ['cập nhật lần cuối'], done: ['ngày hoàn thành'], severity: ['mức độ', 'mức độ khiếm khuyết'],
} as const;
const FALLBACK: Record<keyof typeof COLS, number> = { code: 0, desc: 1, occurred: 2, status: 3, creator: 4, detected: 5, updated: 6, done: 7, severity: -1 };
const norm = (v: unknown) => String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
function columnIndex(header: unknown[]) {
  const h = header.map(norm);
  const out = {} as Record<keyof typeof COLS, number>;
  for (const k of Object.keys(COLS) as (keyof typeof COLS)[]) {
    let i = h.findIndex((x) => (COLS[k] as readonly string[]).includes(x));
    // "Mức độ" có thể ghi dài hơn (vd "Mức độ nghiêm trọng") — nhận tiêu đề có chứa cụm này.
    if (i < 0 && k === 'severity') i = h.findIndex((x) => x.includes('mức độ'));
    out[k] = i >= 0 ? i : FALLBACK[k];
  }
  return out;
}
let cache: (VersionedCache & { data: PmisDefect[] }) | null = null;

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
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }) as unknown[][];
  const data: PmisDefect[] = [];
  const c = columnIndex(rows[0] || []);
  const at = (r: unknown[], i: number) => (i >= 0 ? r[i] : '');
  for (const r of rows.slice(1, MAX_ROWS)) {
    const code = str(at(r, c.code));
    const desc = str(at(r, c.desc));
    if (!code && !desc) continue;
    const unit = unitOf(desc);
    data.push({
      code: code.slice(0, 40), desc: desc.slice(0, 1000), unit: unit.slice(0, 20),
      occurredAt: toIso(at(r, c.occurred)), status: str(at(r, c.status)).slice(0, 40) || 'Không rõ', creator: str(at(r, c.creator)).slice(0, 60),
      detectedAt: toIso(at(r, c.detected)), updatedAt: toIso(at(r, c.updated)), doneAt: toIso(at(r, c.done)),
      severity: str(at(r, c.severity)).slice(0, 40),
    });
  }
  cache = { at: Date.now(), version, data };
  return data;
}

// Thiết bị/khu vực ở đầu mô tả. Mã đã biết đứng đầu, sau là ":" "." "-" hoặc khoảng trắng: "H6: …", "IMR. …", "H2. …", "CNN MR: …".
// Không phải mã đã biết thì lấy phần trước dấu ":" nếu ngắn ("Kho vật tư: …"); không có thì xếp "Khác".
const KNOWN_RE = /^\s*(H[1-6]|GM|TTĐK|TCT|GBA|IMR|CNN|OPY)(\s+MR)?(?=\s*[:.,\-–]|\s|$)/i;
export function unitOf(desc: string) {
  const d = desc.normalize('NFC');
  const k = d.match(KNOWN_RE);
  if (k) return (k[1] + (k[2] ? ' MR' : '')).toUpperCase();
  return d.match(/^([^:]{1,14}):/)?.[1].trim() || 'Khác';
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
