// Hộp tải file lên thư mục OneDrive của một mục trong Cổng thông tin.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, CloudUpload, ExternalLink, FileText, Loader2, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';
import { uploadToOneDrive } from '../../services/onedriveUpload';

type Job = { key: string; file: File; progress: number; state: 'waiting' | 'uploading' | 'done' | 'error'; savedAs?: string; error?: string };

const fmtSize = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

type Props = { itemId: string; folderHref: string; label: string; maxBytes?: number; onClose: () => void };

export function UploadDialog({ itemId, folderHref, label, maxBytes, onClose }: Props) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef(new AbortController());
  const runningRef = useRef(false);
  const busy = jobs.some((j) => j.state === 'uploading' || j.state === 'waiting');

  useEffect(() => () => abortRef.current.abort(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const patch = (key: string, p: Partial<Job>) => setJobs((all) => all.map((j) => (j.key === key ? { ...j, ...p } : j)));

  // Tải lần lượt từng file (đỡ nghẽn mạng, tiến độ dễ theo dõi).
  const runQueue = async (queue: Job[]) => {
    if (runningRef.current) return;
    runningRef.current = true;
    try {
      for (let job = queue.shift(); job; job = queue.shift()) {
        const key = job.key;
        patch(key, { state: 'uploading' });
        try {
          const savedAs = await uploadToOneDrive(job.file, itemId, folderHref, (f) => patch(key, { progress: f }), abortRef.current.signal);
          patch(key, { state: 'done', progress: 1, savedAs });
        } catch (e) {
          if (abortRef.current.signal.aborted) return;
          patch(key, { state: 'error', error: e instanceof Error ? e.message : 'Lỗi tải lên' });
        }
      }
    } finally {
      runningRef.current = false;
    }
  };

  const pendingRef = useRef<Job[]>([]);
  const addFiles = (list: FileList | null) => {
    if (!list?.length) return;
    const added: Job[] = Array.from(list).map((file, i) => {
      const key = `${Date.now()}-${i}-${file.name}`;
      if (maxBytes && file.size > maxBytes) return { key, file, progress: 0, state: 'error', error: `Quá ${fmtSize(maxBytes)}` };
      if (!file.size) return { key, file, progress: 0, state: 'error', error: 'Tệp rỗng' };
      return { key, file, progress: 0, state: 'waiting' };
    });
    setJobs((all) => [...all, ...added]);
    pendingRef.current.push(...added.filter((j) => j.state === 'waiting'));
    void runQueue(pendingRef.current);
  };

  const doneCount = jobs.filter((j) => j.state === 'done').length;

  return createPortal(
    <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Tải lên: ${label}`}
        className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-3xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-6 py-5 border-b border-slate-100">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-ink-900">Tải lên OneDrive</h3>
            <p className="mt-0.5 text-[13px] text-slate-500 truncate" title={label}>Thư mục: {label}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="p-2 -m-1 rounded-full hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Đóng"
            title={busy ? 'Đang tải lên…' : 'Đóng'}
          >
            <X size={18} className="text-slate-500" />
          </button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
            className={cn(
              'w-full flex flex-col items-center gap-2 px-4 py-8 rounded-2xl border-2 border-dashed transition-colors',
              dragging ? 'border-brand-500 bg-brand-50' : 'border-ink-200 hover:border-brand-400 hover:bg-brand-50/50',
            )}
          >
            <CloudUpload size={32} className="text-brand-500" />
            <span className="text-[14px] font-semibold text-ink-800">Chọn tệp hoặc kéo thả vào đây</span>
            <span className="text-[12px] text-slate-500">
              Word, Excel, PDF, ảnh, bản vẽ, nén…{maxBytes ? ` · tối đa ${fmtSize(maxBytes)} mỗi tệp` : ''}
            </span>
          </button>
          <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />

          {jobs.length > 0 && (
            <ul className="space-y-2">
              {jobs.map((j) => (
                <li key={j.key} className="px-3 py-2.5 rounded-xl border border-ink-100 bg-ink-50/50">
                  <div className="flex items-center gap-2.5">
                    {j.state === 'done' ? <CheckCircle2 size={18} className="shrink-0 text-emerald-600" />
                      : j.state === 'error' ? <XCircle size={18} className="shrink-0 text-rose-600" />
                      : j.state === 'uploading' ? <Loader2 size={18} className="shrink-0 text-brand-500 animate-spin" />
                      : <FileText size={18} className="shrink-0 text-slate-400" />}
                    <span className="flex-1 min-w-0 text-[13px] text-ink-800 truncate" title={j.file.name}>{j.file.name}</span>
                    <span className="shrink-0 text-[12px] text-slate-500">
                      {j.state === 'uploading' ? `${Math.round(j.progress * 100)}%` : fmtSize(j.file.size)}
                    </span>
                  </div>
                  {(j.state === 'uploading' || j.state === 'waiting') && (
                    <div className="mt-2 h-1.5 rounded-full bg-ink-100 overflow-hidden">
                      <div className="h-full bg-brand-500 transition-[width] duration-300" style={{ width: `${j.progress * 100}%` }} />
                    </div>
                  )}
                  {j.state === 'error' && <p className="mt-1 text-[12px] text-rose-600">{j.error}</p>}
                  {j.state === 'done' && j.savedAs && j.savedAs !== j.file.name && (
                    <p className="mt-1 text-[12px] text-slate-500">Đã có tệp trùng tên, lưu thành “{j.savedAs}”.</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/60">
          <span className="text-[13px] text-slate-600">
            {busy ? 'Đang tải lên, đừng đóng trang…' : doneCount ? `Đã lưu ${doneCount} tệp vào OneDrive.` : 'Tệp được lưu vào thư mục OneDrive của mục này.'}
          </span>
          <a
            href={folderHref}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-700 hover:underline"
          >
            Mở thư mục <ExternalLink size={13} />
          </a>
        </div>
      </div>
    </div>,
    document.body,
  );
}
