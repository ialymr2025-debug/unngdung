// Trang Quản trị · Chỉ tiêu & ngưỡng cảnh báo: chỉ tiêu sản lượng năm, ngưỡng tỷ lệ tự dùng, ngưỡng nước thải.
import React, { useEffect, useState } from 'react';
import { Gauge, Loader2 } from 'lucide-react';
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

export function TargetsManager() {
  const [year, setYear] = useState(thisYear);
  const yearTarget = useYearTarget(year);
  const selfUse = useSelfUseLimit();
  const ww = useWastewaterLimits();

  return (
    <div className="ui-card p-6 mb-6">
      <div className="flex items-center gap-2.5 mb-1">
        <Gauge size={18} className="text-brand-600" />
        <h3 className="text-body font-semibold text-ink-800">Chỉ tiêu & ngưỡng cảnh báo</h3>
      </div>
      <p className="text-caption text-ink-400 mb-4">
        Các giá trị dùng cho Dashboard. Lưu xong mọi người thấy ngay, không cần tải lại trang.
      </p>

      <div className="flex flex-col gap-3">
        <Group
          title={`1. Chỉ tiêu sản lượng năm ${year}`}
          hint="Chỉ tiêu chung 2 nhà máy Ialy + Ialy MR — dùng cho biểu đồ “Sản lượng năm” (% hoàn thành, còn lại). Nhập trước được chỉ tiêu năm sau."
          fields={[{ key: 'total', label: 'Chỉ tiêu năm', unit: 'MWh', value: yearTarget, placeholder: 'vd 3.367.000' }]}
          onSave={(v) => saveSetting(`target-${year}`, { total: v.total })}
          extra={<div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-caption font-semibold text-ink-500">Năm:</span>
            {[thisYear, thisYear + 1].map((y) => (
              <button key={y} type="button" onClick={() => setYear(y)}
                className={cn('px-3 py-1 rounded-full border text-caption font-semibold transition',
                  year === y ? 'bg-brand-600 border-brand-600 text-white' : 'border-hairline text-ink-600 hover:bg-ink-50')}>
                {y}{y > thisYear ? ' (năm sau)' : ''}
              </button>
            ))}
          </div>}
        />

        <Group
          title="2. Ngưỡng tỷ lệ điện tự dùng"
          hint="Tỷ lệ tự dùng 2 nhà máy = tổng tự dùng ÷ tổng sản lượng. Ngày mới nhất vượt ngưỡng thì Dashboard cảnh báo đỏ."
          fields={[{ key: 'pct', label: 'Ngưỡng tỷ lệ tự dùng', unit: '%', value: selfUse, placeholder: 'vd 1,01' }]}
          onSave={(v) => saveSetting('threshold-self-use', { pct: v.pct })}
        />

        <Group
          title="3. Ngưỡng lưu lượng hệ thống xử lý nước thải"
          hint="Giới hạn xả thải cho phép mỗi ngày. Ngày nào vượt thì cột tô đỏ và hiện cảnh báo."
          fields={([
            ['production', 'Nước thải sản xuất Ialy', 'vd 600'],
            ['productionMR', 'Nước thải sản xuất Ialy MR', 'vd 270'],
            ['domestic', 'Nước thải sinh hoạt Ialy MR', 'vd 3'],
          ] as [keyof WastewaterLimits, string, string][]).map(([key, label, placeholder]) => ({ key, label, unit: 'm³/ngày', value: ww[key], placeholder }))}
          onSave={(v) => saveSetting('threshold-wastewater', { production: v.production, productionMR: v.productionMR, domestic: v.domestic })}
        />
      </div>
    </div>
  );
}
