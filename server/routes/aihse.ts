// Giám sát HSE bằng AI (camera Xsense VMS): đọc thư mục AIHSE trên OneDrive EVN do ứng dụng AIHSE trên máy trạm
// xuất ra (xem AIHSE-SCHEMA.md trong thư mục đó). Cấu trúc:
//   manifest.json                          danh sách file, events_by_date: ngày -> đường dẫn
//   stats/daily_stats.csv                  ngày × nhóm: events, cameras (toàn bộ lịch sử)
//   stats/cameras.csv                      danh mục camera
//   <YYYY-MM-DD>/events-<YYYY-MM-DD>.csv   sự kiện thô của ngày (ghi đè 07:00 / 13:00 / 19:00)
import type { Express } from 'express';
import * as XLSX from 'xlsx';
import { readFile } from 'fs/promises';
import path from 'path';
import { downloadOneDriveFile } from './onedrive.js';
import { vnToday } from '../time.js';

const ROOT = '41. Dung Chung VHIALY/0. Thu muc App dung chung/1. Kỹ Thuật/1. Thông số, dữ liệu vận hành/AIHSE';
const SHORT_TTL = 10 * 60_000;  // manifest, stats, file của hôm nay (ghi đè 07:00 / 13:00 / 19:00)
const LONG_TTL = 30 * 60_000;   // file các ngày đã qua (không đổi nữa)
const MAX_RANGE_DAYS = 400;
const EVENT_FILE_DAYS = 92;     // khoảng ≤ 92 ngày: tính từ file sự kiện (chính xác, đếm camera khác nhau thật)

export const AIHSE_TYPES = ['camera-status', 'camera-tamper', 'uniform', 'area-safety', 'smoke-alarm', 'fall-detection', 'fence', 'crowd', 'area'] as const;
type TypeId = (typeof AIHSE_TYPES)[number];

type Row = Record<string, string>;
type EventRow = {
  time: string; type: string; label: string; state: string; level: number; status: number;
  deviceId: string; device: string; host: string; title: string; reason: string; code: string; id: string;
};

const cache = new Map<string, { at: number; ttl: number; data: unknown }>();
async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.data as T;
  const data = await load();
  cache.set(key, { at: Date.now(), ttl, data });
  if (cache.size > 500) cache.delete(cache.keys().next().value as string);
  return data;
}

/** Đọc một file trong thư mục AIHSE. Chạy thử trên máy (không có OneDrive): AIHSE_LOCAL_DIR hoặc thư mục "OneDrive - EVN". */
async function readAihse(rel: string): Promise<Buffer | ArrayBuffer> {
  const parts = rel.split('/');
  const name = parts.pop()!;
  const folder = [ROOT, ...parts].join('/');
  try {
    return await downloadOneDriveFile(name, `aihse:${rel}`, folder);
  } catch (e) {
    if (process.env.VERCEL) throw e;
    const base = process.env.AIHSE_LOCAL_DIR || path.join(process.env.USERPROFILE || '', 'OneDrive - EVN', ...ROOT.split('/'));
    return readFile(path.join(base, ...rel.split('/')));
  }
}

const text = (buf: Buffer | ArrayBuffer) => new TextDecoder('utf-8').decode(buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf).replace(/^﻿/, '');
function csvRows(buf: Buffer | ArrayBuffer): Row[] {
  const wb = XLSX.read(text(buf), { type: 'string', raw: true });
  return XLSX.utils.sheet_to_json<Row>(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
}

type Manifest = { generated_at?: string; events_by_date?: Record<string, string> };
const loadManifest = () => cached('manifest', SHORT_TTL, async () => JSON.parse(text(await readAihse('manifest.json'))) as Manifest);
const loadDaily = () => cached('daily', SHORT_TTL, async () => csvRows(await readAihse('stats/daily_stats.csv')));
const loadCameras = () => cached('cameras', SHORT_TTL, async () => csvRows(await readAihse('stats/cameras.csv')));

function loadEvents(date: string, rel: string, today: string): Promise<EventRow[]> {
  return cached(`ev:${date}`, date >= today ? SHORT_TTL : LONG_TTL, async () =>
    csvRows(await readAihse(rel)).slice(0, 20000).map((r) => ({
      time: r.time_local || r.event_time || '', type: r.type || '', label: r.label || '', state: r.state_text || '',
      level: Number(r.level) || 0, status: Number(r.status) || 0, deviceId: r.device_id || '', device: r.device_name || '',
      host: r.device_host || '', title: r.title || '', reason: r.reason || '', code: r.code || '', id: r.event_id || '',
    })));
}

/** Chạy hàm cho từng phần tử, tối đa `n` việc cùng lúc. */
async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

export function registerAihseRoutes(app: Express) {
  // GET /api/aihse?from=YYYY-MM-DD&to=YYYY-MM-DD → số sự kiện / camera theo nhóm, theo ngày
  app.get('/api/aihse', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const today = ymd(vnToday());
      let to = String(req.query.to || today);
      let from = String(req.query.from || to);
      if (!DATE_RE.test(from) || !DATE_RE.test(to)) return res.status(400).json({ error: 'Ngày không hợp lệ' });
      if (from > to) [from, to] = [to, from];
      if (daysBetween(from, to) > MAX_RANGE_DAYS) from = ymd(new Date(Date.parse(`${to}T00:00:00Z`) - MAX_RANGE_DAYS * 86400000));

      const manifest = await loadManifest();
      const files = Object.entries(manifest.events_by_date || {}).filter(([d]) => d >= from && d <= to).sort(([a], [b]) => a.localeCompare(b));
      const kpi: Record<string, { events: number; cameras: number }> = Object.fromEntries(AIHSE_TYPES.map((t) => [t, { events: 0, cameras: 0 }]));
      const days = new Map<string, Record<string, number>>();
      const addDay = (d: string, t: string, n: number) => { const o = days.get(d) || {}; o[t] = (o[t] || 0) + n; days.set(d, o); };
      let camerasAffected = 0;
      let approx = false;

      if (files.length <= EVENT_FILE_DAYS) {
        // Chính xác: gộp file sự kiện từng ngày, đếm camera khác nhau trong cả khoảng.
        const perDay = await pool(files, 6, ([d, rel]) => loadEvents(d, rel, today).catch(() => [] as EventRow[]));
        const camByType = new Map<string, Set<string>>();
        const allCams = new Set<string>();
        files.forEach(([d], i) => {
          for (const e of perDay[i]) {
            if (!kpi[e.type]) kpi[e.type] = { events: 0, cameras: 0 };
            kpi[e.type].events++;
            addDay(d, e.type, 1);
            const cam = e.deviceId || e.device;
            if (cam) { allCams.add(cam); if (!camByType.has(e.type)) camByType.set(e.type, new Set()); camByType.get(e.type)!.add(cam); }
          }
        });
        for (const [t, s] of camByType) kpi[t].cameras = s.size;
        camerasAffected = allCams.size;
      } else {
        // Khoảng dài: bảng daily_stats (camera = số lớn nhất trong một ngày, ghi là "ít nhất"); hôm nay lấy từ file sự kiện.
        approx = true;
        const daily = await loadDaily();
        for (const r of daily) {
          if (r.date < from || r.date > to || r.date === today) continue;
          const n = Number(r.events) || 0;
          if (!kpi[r.type]) kpi[r.type] = { events: 0, cameras: 0 };
          kpi[r.type].events += n;
          kpi[r.type].cameras = Math.max(kpi[r.type].cameras, Number(r.cameras) || 0);
          addDay(r.date, r.type, n);
        }
        const todayRel = manifest.events_by_date?.[today];
        if (todayRel && today >= from && today <= to) {
          for (const e of await loadEvents(today, todayRel, today).catch(() => [] as EventRow[])) {
            if (!kpi[e.type]) kpi[e.type] = { events: 0, cameras: 0 };
            kpi[e.type].events++;
            addDay(today, e.type, 1);
          }
        }
        const cams = await loadCameras().catch(() => [] as Row[]);
        camerasAffected = cams.filter((c) => (c.last_event || '').slice(0, 10) >= from).length;
      }

      res.json({
        from, to, generatedAt: manifest.generated_at || null, approx, camerasAffected,
        total: Object.values(kpi).reduce((a, k) => a + k.events, 0),
        kpi,
        days: [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, byType]) => ({ date, byType })),
        availableFrom: Object.keys(manifest.events_by_date || {}).sort()[0] || null,
      });
    } catch (e) {
      console.error('[aihse]', e);
      res.status(502).json({ error: 'Không đọc được dữ liệu AIHSE trên OneDrive' });
    }
  });

  // GET /api/aihse/day?date=YYYY-MM-DD[&type=] → danh sách sự kiện của ngày (mới nhất trước)
  app.get('/api/aihse/day', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      const date = String(req.query.date || '');
      const type = String(req.query.type || '');
      if (!DATE_RE.test(date)) return res.status(400).json({ error: 'Ngày không hợp lệ' });
      const manifest = await loadManifest();
      const rel = manifest.events_by_date?.[date];
      if (!rel) return res.json({ date, events: [] });
      const events = (await loadEvents(date, rel, ymd(vnToday())))
        .filter((e) => !type || e.type === type)
        .sort((a, b) => b.time.localeCompare(a.time));
      res.json({ date, events: events.slice(0, 3000), truncated: events.length > 3000 });
    } catch (e) {
      console.error('[aihse/day]', e);
      res.status(502).json({ error: 'Không đọc được sự kiện của ngày này' });
    }
  });
}

export type { TypeId };
