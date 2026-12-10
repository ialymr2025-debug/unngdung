// Trang Quản trị · Chỉ tiêu & ngưỡng cảnh báo: chỉ tiêu sản lượng năm, ngưỡng tỷ lệ tự dùng, ngưỡng nước thải.
import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Gauge, Loader2, Pencil, Plus } from 'lucide-react';
import { cn } from '../lib/utils';
import {
  parseVN, saveSetting, useSelfUseLimit, useWastewaterLimits, useYearTarget, WastewaterLimits,
} from '../lib/thresholds';

const fmt = (v: number) => (v ? v.toLocaleString('vi-VN', { maximumFractionDigits: 3 }) : '');
const thisYear = new Date().getFullYear();

type Field = { key: string; label: string; unit: string; value: number; placeholder: string };

/** Một nhóm ô nhập + nút Lưu riêng. Ô bỏ trống hoặc ≤ 0 thì không cho lưu. */
function Group({ title, hint, fields, onSave, extra }: {
  title: string; hint: string; fields: Field[]; onSave: (v: Record<string, number>) => Promise<unknown>; extra?: React.ReactNode;
}) {
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const saved = fields.map((f) => `${f.key}=${f.value}`).join('|');
  // Giá trị đã lưu đổi (tải xong / admin khác sửa) thì nạp lại vào ô.
  useEffect(() => { setDraft(Object.fromEntries(fields.map((f) => [f.key, fmt(f.value)]))); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const out: Record<string, number> = {};
    for (const f of fields) {
      const v = parseVN(draft[f.key] || '');
      if (!v) { setMsg({ text: `Nhập ${f.label.toLowerCase()} lớn hơn 0.`, ok: false }); return; }
      out[f.key] = v;
    }
    setBusy(true);
    try {
      await onSave(out);
      setMsg({ text: 'Đã lưu.', ok: true });
    } catch (err) {
      setMsg({ text: 'Không lưu được: ' + (err instanceof Error ? err.message : ''), ok: false });
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 3500);
    }
  };

  return (
    <form onSubmit={save} className="rounded-xl border border-ink-100 bg-white p-4">
      <p className="text-body-sm font-semibold text-ink-800">{title}</p>
      <p className="text-caption text-ink-400 mt-0.5 mb-3">{hint}</p>
      {extra}
      <div className="flex flex-wrap items-end gap-3">
        {fields.map((f) => (
          <label key={f.key} className="flex flex-col gap-1 text-caption font-semibold text-ink-500">
            {f.label}
            <span className="flex items-center rounded-lg border border-hairline bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
              <input inputMode="decimal" value={draft[f.key] ?? ''} placeholder={f.placeholder}
                onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))}
                className="w-36 px-3 py-2 rounded-lg bg-transparent text-body-sm text-ink-black outline-none tabular-nums" />
              <span className="pr-3 text-caption text-ink-400">{f.unit}</span>
            </span>
          </label>
        ))}
        <button type="submit" disabled={busy} className="steep-pill steep-pill-filled px-5 py-2 justify-center disabled:opacity-60 text-body-sm">
          {busy ? <Loader2 size={15} className="animate-spin" /> : null} Lưu
        </button>
        {msg && <span className={cn('text-caption', msg.ok ? 'text-success-700' : 'text-danger-700')}>{msg.text}</span>}
      </div>
    </form>
  );
}

/** Một dòng chỉ tiêu năm: năm | ô nhập (MWh) | Lưu. Năm đã qua chỉ xem, bấm "Sửa" mới mở ô nhập. */
function YearRow({ year }: { key?: number; year: number }) {
  const value = useYearTarget(year);
  const past = year < thisYear;
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(!past);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  useEffect(() => { setDraft(fmt(value)); }, [value]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = parseVN(draft);
    if (!v) { setMsg({ text: 'Nhập chỉ tiêu lớn hơn 0.', ok: false }); return; }
    setBusy(true);
    try {
      await saveSetting(`target-${year}`, { total: v });
      setMsg({ text: 'Đã lưu.', ok: true });
      if (past) setEditing(false);
    } catch (err) {
      setMsg({ text: 'Không lưu được: ' + (err instanceof Error ? err.message : ''), ok: false });
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(null), 3500);
    }
  };

  return (
    <form onSubmit={save} className="grid grid-cols-[92px_1fr] sm:grid-cols-[120px_minmax(0,280px)_auto_1fr] items-center gap-x-3 gap-y-2 px-4 py-3">
      <span className="text-body-sm font-semibold text-ink-800 flex items-center gap-1.5">
        {year}
        {year === thisYear && <span className="px-1.5 py-0.5 rounded-full bg-brand-50 text-brand-700 text-[10.5px] font-bold">Năm nay</span>}
      </span>
      {editing ? (
        <span className="flex items-center rounded-lg border border-hairline bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
          <input inputMode="decimal" value={draft} placeholder="Chưa nhập, vd 3.367.000" aria-label={`Chỉ tiêu năm ${year}`}
            onChange={(e) => setDraft(e.target.value)}
            className="w-full min-w-0 px-3 py-2 rounded-lg bg-transparent text-body-sm text-ink-black outline-none tabular-nums" />
          <span className="pr-3 text-caption text-ink-400">MWh</span>
        </span>
      ) : (
        <span className="text-body-sm tabular-nums text-ink-700">{value ? `${fmt(value)} MWh` : <span className="text-ink-400">Chưa nhập</span>}</span>
      )}
      <span className="col-start-2 sm:col-start-auto flex items-center gap-2">
        {editing ? (
          <button type="submit" disabled={busy} className="steep-pill steep-pill-filled px-4 py-1.5 justify-center disabled:opacity-60 text-caption">
            {busy ? <Loader2 size={14} className="animate-spin" /> : null} Lưu
          </button>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-hairline text-caption font-semibold text-ink-600 hover:bg-ink-50">
            <Pencil size={12} /> Sửa
          </button>
        )}
        {msg && <span className={cn('text-caption', msg.ok ? 'text-success-700' : 'text-danger-700')}>{msg.text}</span>}
      </span>
    </form>
  );
}

/** Mục con thu gọn được: tiêu đề + tóm tắt giá trị hiện tại; bấm để mở. */
function Section({ title, summary, open, onToggle, children }: {
  title: string; summary: React.ReactNode; open: boolean; onToggle: () => void; children: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-ink-100 bg-white overflow-hidden">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-ink-50/60">
        <ChevronRight size={16} className={cn('text-ink-400 transition-transform shrink-0', open && 'rotate-90')} />
        <span className="text-body-sm font-semibold text-ink-800">{title}</span>
        <span className="ml-auto text-caption text-ink-500 text-right truncate">{summary}</span>
      </button>
      {open && <div className="border-t border-ink-100">{children}</div>}
    </div>
  );
}

export function TargetsManager() {
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<string | null>(null);
  const toggle = (k: string) => setSection((s) => (s === k ? null : k));
  const curTarget = useYearTarget(thisYear);
  const selfUse = useSelfUseLimit();
  const ww = useWastewaterLimits();
  // Năm trước, năm nay, năm sau; bấm "Thêm năm" để nhập trước các năm tiếp theo (tối đa +10 năm).
  const [lastYear, setLastYear] = useState(thisYear + 1);
  const years = Array.from({ length: lastYear - thisYear + 2 }, (_, i) => lastYear - i);

  return (
    <div className="ui-card mb-6 overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className="w-full flex flex-wrap items-center gap-x-3 gap-y-1 px-6 py-4 text-left hover:bg-ink-50/50">
        <Gauge size={18} className="text-brand-600 shrink-0" />
        <span className="text-body font-semibold text-ink-800">Chỉ tiêu & ngưỡng cảnh báo</span>
        {!open && (
          <span className="flex flex-wrap gap-1.5 text-[11.5px]">
            <span className="px-2 py-0.5 rounded-full bg-ink-50 text-ink-600">Chỉ tiêu {thisYear}: {curTarget ? `${fmt(curTarget)} MWh` : 'chưa nhập'}</span>
            <span className="px-2 py-0.5 rounded-full bg-ink-50 text-ink-600">Tự dùng ≤ {fmt(selfUse)}%</span>
            <span className="px-2 py-0.5 rounded-full bg-ink-50 text-ink-600">Nước thải {fmt(ww.production)} / {fmt(ww.productionMR)} / {fmt(ww.domestic)} m³</span>
          </span>
        )}
        <ChevronDown size={18} className={cn('ml-auto text-ink-400 transition-transform shrink-0', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="px-6 pb-6">
          <p className="text-caption text-ink-400 mb-4">
            Các giá trị dùng cho Dashboard. Lưu xong mọi người thấy ngay, không cần tải lại trang. Bấm từng mục để mở.
          </p>
          <div className="flex flex-col gap-3">
            <Section title="1. Chỉ tiêu sản lượng năm" open={section === 'year'} onToggle={() => toggle('year')}
              summary={`${thisYear}: ${curTarget ? `${fmt(curTarget)} MWh` : 'chưa nhập'}`}>
              <p className="px-4 pt-3 text-caption text-ink-400">
                Chỉ tiêu chung 2 nhà máy Ialy + Ialy MR, dùng cho biểu đồ “Sản lượng năm” (% hoàn thành, còn lại). Nhập trước được các năm tiếp theo.
              </p>
              <div className="divide-y divide-ink-100">
                {years.map((y) => <YearRow key={y} year={y} />)}
              </div>
              <div className="px-4 py-3 border-t border-ink-100">
                <button type="button" onClick={() => setLastYear((y) => Math.min(y + 1, thisYear + 10))} disabled={lastYear >= thisYear + 10}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-dashed border-ink-300 text-caption font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-40">
                  <Plus size={13} /> Thêm năm {lastYear + 1}
                </button>
              </div>
            </Section>

            <Section title="2. Ngưỡng tỷ lệ điện tự dùng" open={section === 'self'} onToggle={() => toggle('self')} summary={`≤ ${fmt(selfUse)}%`}>
              <div className="[&>form]:border-0 [&>form]:rounded-none">
                <Group
                  title="Ngưỡng tỷ lệ tự dùng 2 nhà máy"
                  hint="Tỷ lệ tự dùng 2 nhà máy = tổng tự dùng ÷ tổng sản lượng. Ngày mới nhất vượt ngưỡng thì Dashboard cảnh báo đỏ."
                  fields={[{ key: 'pct', label: 'Ngưỡng tỷ lệ tự dùng', unit: '%', value: selfUse, placeholder: 'vd 1,01' }]}
                  onSave={(v) => saveSetting('threshold-self-use', { pct: v.pct })}
                />
              </div>
            </Section>

            <Section title="3. Ngưỡng lưu lượng hệ thống xử lý nước thải" open={section === 'ww'} onToggle={() => toggle('ww')}
              summary={`${fmt(ww.production)} / ${fmt(ww.productionMR)} / ${fmt(ww.domestic)} m³/ngày`}>
              <div className="[&>form]:border-0 [&>form]:rounded-none">
                <Group
                  title="Giới hạn xả thải cho phép mỗi ngày"
                  hint="Ngày nào vượt thì cột tô đỏ và hiện cảnh báo."
                  fields={([
                    ['production', 'Nước thải sản xuất Ialy', 'vd 600'],
                    ['productionMR', 'Nước thải sản xuất Ialy MR', 'vd 270'],
                    ['domestic', 'Nước thải sinh hoạt Ialy MR', 'vd 3'],
                  ] as [keyof WastewaterLimits, string, string][]).map(([key, label, placeholder]) => ({ key, label, unit: 'm³/ngày', value: ww[key], placeholder }))}
                  onSave={(v) => saveSetting('threshold-wastewater', { production: v.production, productionMR: v.productionMR, domestic: v.domestic })}
                />
              </div>
            </Section>
          </div>
        </div>
      )}
    </div>
  );
}
