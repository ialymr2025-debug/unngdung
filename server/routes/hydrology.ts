// Thủy văn hồ Ialy — đọc "Thủy văn.xlsx" (sheet Thuy_van_24h) trong thư mục "thông số tự động" trên OneDrive EVN,
// cùng chỗ với Sản lượng.xlsx. Mỗi dòng là một lần đo (thường 2 giờ/lần), mới nhất ở trên.
// Cột tìm theo tiêu đề dòng 1: Ngày đo, Giờ đo, Mực nước theo quy trình, Mực nước thượng/hạ lưu, Lưu lượng về hồ,
// chạy máy, nước xả, tổng ra, Số cửa xả mặt, Dung tích hữu ích (+ theo quy trình), Dòng chảy tối thiểu,
// Mực nước theo quy trình MIN/MAX.
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import path from 'path';
import { downloadOneDriveFile, oneDriveVersion, stillCurrent, type VersionedCache } from './onedrive.js';

const FILE = {
  name: 'Thủy văn.xlsx',
  folderPath: '41. Dung Chung VHIALY/0. Thu muc App dung chung/1. Kỹ Thuật/1. Thông số, dữ liệu vận hành/thông số tự động',
  sourceDocId: 'A0783927-B17B-4AC8-BF8C-3E55816A056C',
};
const MAX_DAYS = 400;

export type HydroRow = {
  t: string; // YYYY-MM-DDTHH:MM
  mntl: number | null; mnhl: number | null; mnqt: number | null; mnMin: number | null; mnMax: number | null;
  qve: number | null; qmay: number | null; qxa: number | null; qra: number | null; cua: number | null;
  dt: number | null; dtqt: number | null; dctt: number | null;
};

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]/g, '');
// Khoá → các tiêu đề chấp nhận (đã bỏ dấu, bỏ khoảng trắng); khớp theo "bắt đầu bằng".
const COLS: Record<Exclude<keyof HydroRow, 't'> | 'date' | 'time', string[]> = {
  date: ['ngaydo'], time: ['giodo'],
  mnqt: ['mucnuoctheoquytrinhm'], mnMin: ['mucnuoctheoquytrinhmin'], mnMax: ['mucnuoctheoquytrinhmax'],
  mntl: ['mucnuocthuongluu'], mnhl: ['mucnuochaluu'],
  qve: ['luuluongvaho', 'luuluongveho'], qmay: ['luuluongchaymay'], qxa: ['luuluongnuocxa'], qra: ['tongluuluongra'],
  cua: ['socuaxamat'], dt: ['dungtichhuuichtrm3'], dtqt: ['dungtichhuuichtheoquytrinh'], dctt: ['dongchaytoithieu'],
};

const num = (v: unknown) => {
  if (v === '' || v == null) return null;
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

let cache: (VersionedCache & { rows: HydroRow[] }) | null = null;

async function loadRows(): Promise<HydroRow[]> {
  if (cache && await stillCurrent(cache, FILE)) return cache.rows;
  // Lấy phiên bản trước khi tải: file đổi giữa chừng thì lần sau đọc lại
  const version = await oneDriveVersion(FILE.name, FILE.folderPath).catch(() => null);
  let buf: ArrayBuffer | Buffer;
  try {
    buf = await downloadOneDriveFile(FILE.name, FILE.sourceDocId, FILE.folderPath);
  } catch (e) {
    // Chạy thử trên máy: HYDRO_LOCAL_FILE hoặc bản đồng bộ trong "OneDrive - EVN".
    if (process.env.VERCEL) throw e;
    const p = process.env.HYDRO_LOCAL_FILE || path.join(process.env.USERPROFILE || '', 'OneDrive - EVN', ...FILE.folderPath.split('/'), FILE.name);
    buf = await readFile(p);
  }
  const wb = XLSX.read(buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf, { type: buf instanceof ArrayBuffer ? 'array' : 'buffer' });
  const sheet = wb.Sheets[wb.SheetNames.find((n) => norm(n).includes('thuyvan')) || wb.SheetNames[0]];
  const arr = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true });
  const head = (arr[0] || []).map(norm);
  // Khớp tiêu đề dài nhất trước để "…quy trình MIN" không bị nhận nhầm là "…quy trình".
  const used = new Set<number>();
  const idx = {} as Record<keyof typeof COLS, number>;
  for (const [k, names] of Object.entries(COLS).sort((a, b) => Math.max(...b[1].map((s) => s.length)) - Math.max(...a[1].map((s) => s.length)))) {
    const i = head.findIndex((h, j) => !used.has(j) && names.some((n) => h === n || h.startsWith(n)));
    idx[k as keyof typeof COLS] = i;
    if (i >= 0) used.add(i);
  }
  if (idx.date < 0 || idx.mntl < 0) throw new Error('Không thấy cột "Ngày đo" / "Mực nước thượng lưu" trong Thủy văn.xlsx');

  const byT = new Map<string, HydroRow>();
  for (const r of arr.slice(1, 20001)) {
    const dv = r[idx.date];
    let y = 0, m = 0, d = 0;
    if (typeof dv === 'number') { const t = new Date(Math.round((dv - 25569) * 86400000)); y = t.getUTCFullYear(); m = t.getUTCMonth() + 1; d = t.getUTCDate(); }
    else { const mt = String(dv).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); if (!mt) continue; d = +mt[1]; m = +mt[2]; y = +mt[3]; }
    const tv = idx.time >= 0 ? r[idx.time] : '';
    let hh = 0, mm = 0;
    if (typeof tv === 'number') { const mins = Math.round((tv % 1) * 1440); hh = Math.floor(mins / 60); mm = mins % 60; }
    else { const mt = String(tv).match(/(\d{1,2}):(\d{2})/); if (mt) { hh = +mt[1]; mm = +mt[2]; } }
    const t = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    const g = (k: keyof typeof COLS) => (idx[k] >= 0 ? num(r[idx[k]]) : null);
    if (byT.has(t)) continue; // dòng trên (mới cập nhật) được ưu tiên
    byT.set(t, {
      t, mntl: g('mntl'), mnhl: g('mnhl'), mnqt: g('mnqt'), mnMin: g('mnMin'), mnMax: g('mnMax'),
      qve: g('qve'), qmay: g('qmay'), qxa: g('qxa'), qra: g('qra'), cua: g('cua'), dt: g('dt'), dtqt: g('dtqt'), dctt: g('dctt'),
    });
  }
  const rows = [...byT.values()].sort((a, b) => a.t.localeCompare(b.t));
  cache = { at: Date.now(), version, rows };
  return rows;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function registerHydrologyRoutes(app: Express) {
  // GET /api/hydrology?from=YYYY-MM-DD&to=YYYY-MM-DD → { rows (các lần đo trong khoảng), latest, first, last }
  app.get('/api/hydrology', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const all = await loadRows();
      const last = all[all.length - 1]?.t.slice(0, 10) || null;
      let to = String(req.query.to || last || '');
      let from = String(req.query.from || to);
      if (!DATE_RE.test(from) || !DATE_RE.test(to)) return res.status(400).json({ error: 'Ngày không hợp lệ' });
      if (from > to) [from, to] = [to, from];
      const span = (Date.parse(to) - Date.parse(from)) / 86400000;
      if (span > MAX_DAYS) from = new Date(Date.parse(to) - MAX_DAYS * 86400000).toISOString().slice(0, 10);
      const rows = all.filter((r) => r.t.slice(0, 10) >= from && r.t.slice(0, 10) <= to);
      // Lần đo mới nhất + cùng giờ hôm trước (để so sánh tăng/giảm)
      const latest = all[all.length - 1] || null;
      let prevDay: HydroRow | null = null;
      if (latest) {
        const d = new Date(`${latest.t}:00Z`); d.setUTCDate(d.getUTCDate() - 1);
        const key = d.toISOString().slice(0, 16);
        prevDay = all.find((r) => r.t === key) || null;
      }
      res.json({ from, to, rows, latest, prevDay, first: all[0]?.t.slice(0, 10) || null, last });
    } catch (e) {
      console.error('[hydrology]', e);
      res.status(502).json({ error: 'Không đọc được file Thủy văn.xlsx trên OneDrive' });
    }
  });
}
