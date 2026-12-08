import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  where,
  limit,
  doc,
  serverTimestamp,
  Timestamp,
  db,
} from '../lib/fireshim';
import { saveAs } from 'file-saver';
import ExcelJS from 'exceljs';
import {
  BarChart3,
  Plus,
  X,
  Send,
  Trash2,
  Lock,
  CheckCircle2,
  Download,
  ListChecks,
  Circle,
  Loader2,
  Users,
  Pencil,
  ChevronLeft,
} from 'lucide-react';
import { cn } from '../lib/utils';

/* ------------------------------ Kiểu dữ liệu ------------------------------ */
type QType = 'yesno' | 'text' | 'choice';
interface QOption {
  id: string;
  text: string;
}
interface Question {
  id: string;
  text: string;
  type: QType;
  options?: QOption[]; // câu chọn đáp án
  multi?: boolean;     // cho chọn nhiều đáp án
  other?: boolean;     // có lựa chọn "Khác (ghi rõ)"
}
interface Survey {
  id: string;
  title: string;
  description?: string;
  footer?: string; // mô tả cuối phiếu
  questions: Question[];
  status: 'open' | 'closed';
  createdBy: string;
  createdByName?: string;
  createdAt?: any;
  closedAt?: any;
}
interface SurveyResponse {
  id: string;
  surveyId: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  answers: Record<string, string>; // { [questionId]: 'yes'|'no'|'<text>' }
  createdAt?: any;
  updatedAt?: any;
}

/* ------------------------------ Tiện ích ------------------------------ */
function tsToDate(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Timestamp) return v.toDate();
  if (typeof v?.toDate === 'function') return v.toDate();
  if (typeof v === 'string') return new Date(v);
  return null;
}
function fmtDateTime(v: any): string {
  const d = tsToDate(v);
  if (!d) return '';
  return d.toLocaleString('vi-VN', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}
function initials(s: string): string {
  return (s || '?').trim()[0]?.toUpperCase() || '?';
}
const uid = () => (crypto?.randomUUID ? crypto.randomUUID() : 'q' + Math.random().toString(36).slice(2));
const oid = () => 'o' + Math.random().toString(36).slice(2, 10);

/** Đáp án câu chọn lưu dạng "idA,idB" → danh sách id đã chọn. */
const OTHER = '__other';
/** Nội dung ghi rõ của lựa chọn "Khác" lưu ở khoá riêng trong answers. */
const otherKey = (qid: string) => `${qid}${OTHER}`;
const picked = (v?: string) => (v ? v.split(',').filter(Boolean) : []);
/** Câu bắt buộc: Có/Không và chọn đáp án; câu tự do không bắt buộc. */
const isRequired = (q: Question) => q.type === 'yesno' || q.type === 'choice';
/** Hiển thị đáp án dạng chữ (bảng, Excel). */
function answerText(q: Question, v?: string, ans?: Record<string, string>): string {
  if (!v) return '';
  if (q.type === 'yesno') return v === 'yes' ? 'Có' : v === 'no' ? 'Không' : '';
  if (q.type === 'choice') return picked(v).map((id) => id === OTHER
    ? `Khác: ${ans?.[otherKey(q.id)] || ''}`.trim()
    : q.options?.find((o) => o.id === id)?.text).filter(Boolean).join('; ');
  return v;
}

/* ============================ Thành phần chính ============================ */
export function SurveyBoard({
  user,
  isAdmin,
  logActivity,
}: {
  user: any;
  isAdmin: boolean;
  logActivity?: (action: string, details: string) => void;
}) {
  const [surveys, setSurveys] = useState<Survey[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Survey | null>(null);

  useEffect(() => {
    const q = query(collection(db, 'surveys'), orderBy('createdAt', 'desc'), limit(100));
    return onSnapshot(
      q,
      (snap) => setSurveys(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))),
      (err) => console.error('Survey listen error:', err)
    );
  }, []);

  const selected = surveys.find((s) => s.id === selectedId) || null;
  // Trên điện thoại chỉ hiện MỘT khung: danh sách, hoặc chi tiết (kèm nút quay lại).
  const showDetail = (creating && isAdmin) || !!editing || !!selected;

  return (
    <div className="h-full flex flex-col lg:flex-row min-h-0">
      {/* Danh sách khảo sát */}
      <aside className={cn(
        'w-full lg:w-[360px] h-full lg:border-r border-hairline bg-white flex-col lg:shrink-0',
        showDetail ? 'hidden lg:flex' : 'flex'
      )}>
        <div className="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
          <div>
            <h2 className="ui-heading text-[20px] text-ink-800 leading-none">Khảo sát</h2>
            <p className="text-caption text-ink-400 mt-1">Lấy ý kiến toàn phân xưởng</p>
          </div>
          {isAdmin && (
            <button
              onClick={() => { setCreating(true); setSelectedId(null); setEditing(null); }}
              className="ui-btn ui-btn-primary h-10 px-3.5"
            >
              <Plus size={16} /> Tạo
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {surveys.length === 0 ? (
            <div className="p-8 text-center">
              <BarChart3 size={28} className="mx-auto text-ink-300 mb-2" strokeWidth={1.5} />
              <p className="text-body-sm text-ink-500">Chưa có khảo sát nào.</p>
            </div>
          ) : (
            surveys.map((s) => {
              const closed = s.status === 'closed';
              return (
                <button
                  key={s.id}
                  onClick={() => { setSelectedId(s.id); setCreating(false); setEditing(null); }}
                  className={cn(
                    'w-full text-left px-5 py-4 border-b border-hairline transition-colors relative',
                    selectedId === s.id ? 'bg-brand-50' : 'hover:bg-fog-white'
                  )}
                >
                  {selectedId === s.id && <div className="absolute left-0 inset-y-0 w-[2px] bg-brand-600" />}
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold',
                      closed ? 'bg-ink-100 text-ink-500' : 'bg-brand-50 text-brand-700'
                    )}>
                      {closed ? <Circle size={12} /> : <CheckCircle2 size={12} />}
                      {closed ? 'Đã đóng' : 'Đang mở'}
                    </span>
                    <span className="text-[11px] text-ink-400">{fmtDateTime(s.createdAt).slice(0, 10)}</span>
                  </div>
                  <div className="text-body-sm font-medium text-ink-800 truncate">{s.title}</div>
                  <div className="text-caption text-ink-400 truncate mt-0.5">
                    {(s.questions?.length || 0)} câu hỏi · {s.createdByName || 'Admin'}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Chi tiết / Tạo mới */}
      <main className={cn('flex-1 min-h-0 bg-fog-white flex-col', showDetail ? 'flex' : 'hidden lg:flex')}>
        {/* Nút quay lại danh sách — chỉ trên điện thoại */}
        {showDetail && (
          <button
            onClick={() => { setCreating(false); setSelectedId(null); setEditing(null); }}
            className="lg:hidden shrink-0 flex items-center gap-1.5 px-4 py-3 border-b border-hairline bg-white text-body-sm font-medium text-ink-600"
          >
            <ChevronLeft size={18} /> Danh sách khảo sát
          </button>
        )}
        <div className="flex-1 min-h-0">
        {editing ? (
          <SurveyCreate
            key={editing.id}
            user={user}
            initial={editing}
            onDone={() => setEditing(null)}
            onCancel={() => setEditing(null)}
            logActivity={logActivity}
          />
        ) : creating && isAdmin ? (
          <SurveyCreate
            user={user}
            onDone={(id) => { setCreating(false); if (id) setSelectedId(id); }}
            onCancel={() => setCreating(false)}
            logActivity={logActivity}
          />
        ) : selected ? (
          <SurveyDetail survey={selected} user={user} isAdmin={isAdmin} logActivity={logActivity} onEdit={() => setEditing(selected)} />
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <BarChart3 size={40} className="text-ink-300 mb-3" strokeWidth={1.25} />
            <p className="text-body text-ink-600 font-medium">Chọn một khảo sát để tham gia hoặc xem kết quả</p>
            {isAdmin && <p className="text-body-sm text-ink-400 mt-1">hoặc bấm “Tạo” để lập khảo sát mới.</p>}
          </div>
        )}
        </div>
      </main>
    </div>
  );
}

/* ============================ Tạo khảo sát (admin) ============================ */
function SurveyCreate({
  user,
  initial,
  onDone,
  onCancel,
  logActivity,
}: {
  user: any;
  key?: string;
  initial?: Survey; // có = sửa khảo sát (chỉ người tạo)
  onDone: (id?: string) => void;
  onCancel: () => void;
  logActivity?: (action: string, details: string) => void;
}) {
  const [title, setTitle] = useState(initial?.title || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [footer, setFooter] = useState(initial?.footer || '');
  const [questions, setQuestions] = useState<Question[]>(() =>
    initial?.questions?.length
      ? initial.questions.map((q) => ({ ...q, options: q.options?.map((o) => ({ ...o })) }))
      : [{ id: uid(), text: '', type: 'yesno' }]);
  const [saving, setSaving] = useState(false);

  const newOptions = () => [{ id: oid(), text: '' }, { id: oid(), text: '' }];
  const addQuestion = (type: QType) =>
    setQuestions((qs) => [...qs, { id: uid(), text: '', type, ...(type === 'choice' ? { options: newOptions() } : {}) }]);
  const updateQuestion = (id: string, patch: Partial<Question>) =>
    setQuestions((qs) => qs.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  const removeQuestion = (id: string) =>
    setQuestions((qs) => qs.filter((q) => q.id !== id));

  const filledOptions = (q: Question) => (q.options || []).filter((o) => o.text.trim());
  const validQuestions = questions.filter((q) => q.text.trim());
  // Câu chọn đáp án cần ít nhất 2 đáp án có nội dung
  const badChoice = validQuestions.some((q) => q.type === 'choice' && filledOptions(q).length < 2);
  const canSave = title.trim() && validQuestions.length > 0 && !badChoice && !saving;

  const submit = async () => {
    if (!canSave) return;
    setSaving(true);
    try {
      const content = {
        title: title.trim().slice(0, 200),
        description: description.trim().slice(0, 2000),
        ...(footer.trim() || initial?.footer ? { footer: footer.trim().slice(0, 2000) || null } : {}),
        questions: validQuestions.map((q) => ({
          id: q.id, text: q.text.trim().slice(0, 500), type: q.type,
          ...(q.type === 'choice' ? {
            options: filledOptions(q).slice(0, 20).map((o) => ({ id: o.id, text: o.text.trim().slice(0, 200) })),
            multi: !!q.multi,
            other: !!q.other,
          } : {}),
        })),
      };
      if (initial) {
        // Giữ nguyên id câu hỏi/đáp án nên câu trả lời đã gửi vẫn khớp
        await updateDoc(doc(db, 'surveys', initial.id), { ...content, updatedAt: serverTimestamp() });
        logActivity?.('Sửa khảo sát', `"${title.trim().slice(0, 80)}"`);
        onDone(initial.id);
        return;
      }
      const ref = await addDoc(collection(db, 'surveys'), {
        ...content,
        status: 'open',
        createdBy: user.uid,
        createdByName: user.displayName || user.email?.split('@')[0] || 'Admin',
        createdAt: serverTimestamp(),
      });
      logActivity?.('Tạo khảo sát', `"${title.trim().slice(0, 80)}"`);
      onDone(ref.id);
    } catch (e) {
      console.error('Save survey failed:', e);
      alert('Không lưu được khảo sát' + (initial ? ' (chỉ người tạo khảo sát mới được sửa)' : '') + '.');
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto custom-scrollbar p-6 lg:p-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <p className="overline mb-2">{initial ? 'Sửa khảo sát' : 'Khảo sát mới'}</p>
            <h2 className="ui-heading text-h3 text-ink-800">{initial ? 'Sửa nội dung khảo sát' : 'Tạo cuộc khảo sát'}</h2>
          </div>
          <button onClick={onCancel} className="w-9 h-9 flex items-center justify-center rounded-md text-ink-400 hover:bg-ink-50 hover:text-ink-800 transition-colors">
            <X size={18} />
          </button>
        </div>

        <div className="ui-card p-6 space-y-5">
          <div>
            <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Tiêu đề khảo sát</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={200}
              placeholder="VD: Khảo sát điều kiện làm việc ca đêm…"
              className="w-full h-12 px-4 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
          </div>
          <div>
            <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Mô tả (tuỳ chọn)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={2000}
              rows={2}
              placeholder="Giới thiệu ngắn về mục đích khảo sát…"
              className="w-full px-4 py-3 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none resize-y focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
          </div>

          <div>
            <label className="text-body-sm font-medium text-ink-700 mb-2 block">Câu hỏi ({validQuestions.length})</label>
            <div className="space-y-3">
              {questions.map((q, i) => (
                <div key={q.id} className="p-3 rounded-md border border-ink-200 bg-fog-white">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 text-[12px] font-semibold flex items-center justify-center shrink-0">{i + 1}</span>
                    <select
                      value={q.type}
                      onChange={(e) => {
                        const type = e.target.value as QType;
                        updateQuestion(q.id, { type, ...(type === 'choice' && !q.options?.length ? { options: newOptions() } : {}) });
                      }}
                      className="h-9 px-2 rounded-md bg-white border border-ink-200 text-caption text-ink-700 outline-none focus:border-brand-500"
                    >
                      <option value="yesno">Có / Không</option>
                      <option value="choice">Chọn đáp án</option>
                      <option value="text">Trả lời tự do</option>
                    </select>
                    <span className="text-[11px] text-ink-400 flex items-center gap-1">
                      {q.type === 'text' ? <><Pencil size={12} /> văn bản</> : <><ListChecks size={12} /> tính tỷ lệ %</>}
                    </span>
                    <button
                      onClick={() => removeQuestion(q.id)}
                      disabled={questions.length <= 1}
                      className="ml-auto w-8 h-8 flex items-center justify-center rounded-md text-ink-300 hover:text-danger hover:bg-danger/5 disabled:opacity-30 disabled:hover:bg-transparent"
                      title="Xoá câu hỏi"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <textarea
                    value={q.text}
                    onChange={(e) => updateQuestion(q.id, { text: e.target.value })}
                    maxLength={500}
                    placeholder={`Nội dung câu hỏi ${i + 1}…`}
                    rows={2} className="w-full min-h-[44px] px-3 py-2.5 resize-y leading-snug rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
                  />
                  {q.type === 'choice' && (
                    <div className="mt-2 pl-2 space-y-2">
                      {(q.options || []).map((o, k) => (
                        <div key={o.id} className="flex items-center gap-2">
                          <span className={cn('w-4 h-4 border-2 border-ink-300 shrink-0', q.multi ? 'rounded' : 'rounded-full')} />
                          <input
                            value={o.text}
                            onChange={(e) => updateQuestion(q.id, { options: q.options!.map((x) => (x.id === o.id ? { ...x, text: e.target.value } : x)) })}
                            maxLength={200}
                            placeholder={`Đáp án ${k + 1}`}
                            className="flex-1 h-10 px-3 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500"
                          />
                          <button
                            onClick={() => updateQuestion(q.id, { options: q.options!.filter((x) => x.id !== o.id) })}
                            disabled={(q.options?.length || 0) <= 2}
                            className="w-8 h-8 flex items-center justify-center rounded-md text-ink-300 hover:text-danger disabled:opacity-30"
                            title="Xoá đáp án"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => updateQuestion(q.id, { options: [...(q.options || []), { id: oid(), text: '' }] })}
                          disabled={(q.options?.length || 0) >= 20}
                          className="ui-btn ui-btn-ghost h-8 px-2.5 text-caption disabled:opacity-40"
                        >
                          <Plus size={13} /> Thêm đáp án
                        </button>
                        <label className="inline-flex items-center gap-1.5 text-caption text-ink-600 cursor-pointer">
                          <input type="checkbox" checked={!!q.multi} onChange={(e) => updateQuestion(q.id, { multi: e.target.checked })} />
                          Cho chọn nhiều đáp án
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-caption text-ink-600 cursor-pointer">
                          <input type="checkbox" checked={!!q.other} onChange={(e) => updateQuestion(q.id, { other: e.target.checked })} />
                          Thêm lựa chọn "Khác (ghi rõ)"
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={() => addQuestion('yesno')} className="ui-btn ui-btn-ghost h-9 px-3 text-caption">
                <Plus size={14} /> Câu Có/Không
              </button>
              <button onClick={() => addQuestion('choice')} className="ui-btn ui-btn-ghost h-9 px-3 text-caption">
                <Plus size={14} /> Câu chọn đáp án
              </button>
              <button onClick={() => addQuestion('text')} className="ui-btn ui-btn-ghost h-9 px-3 text-caption">
                <Plus size={14} /> Câu trả lời
              </button>
            </div>
          </div>

          <div>
            <label className="text-body-sm font-medium text-ink-700 mb-1.5 block">Mô tả cuối phiếu (tuỳ chọn)</label>
            <textarea
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              maxLength={2000}
              rows={2}
              placeholder="VD: Xin chân thành cảm ơn anh/chị đã tham gia khảo sát…"
              className="w-full px-4 py-3 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none resize-y focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15"
            />
          </div>

          {badChoice && <p className="text-caption text-danger">Câu chọn đáp án cần ít nhất 2 đáp án.</p>}
          <div className="flex gap-3 pt-1 border-t border-hairline">
            <button onClick={submit} disabled={!canSave} className="ui-btn ui-btn-primary disabled:opacity-40 disabled:cursor-not-allowed mt-4">
              <Send size={16} /> {saving ? 'Đang lưu…' : initial ? 'Lưu thay đổi' : 'Tạo & mở khảo sát'}
            </button>
            <button onClick={onCancel} className="ui-btn ui-btn-ghost mt-4">Huỷ</button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================ Chi tiết khảo sát ============================ */
function SurveyDetail({
  survey,
  user,
  isAdmin,
  logActivity,
  onEdit,
}: {
  survey: Survey;
  user: any;
  isAdmin: boolean;
  logActivity?: (action: string, details: string) => void;
  onEdit?: () => void;
}) {
  const [responses, setResponses] = useState<SurveyResponse[]>([]);
  const closed = survey.status === 'closed';

  // Realtime: admin thấy tất cả phiếu; người dùng chỉ thấy phiếu của mình (RLS)
  useEffect(() => {
    const q = query(collection(db, 'survey_responses'), where('surveyId', '==', survey.id), limit(1000));
    return onSnapshot(
      q,
      (snap) => setResponses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) }))),
      (err) => console.error('Responses listen error:', err)
    );
  }, [survey.id]);

  const myResponse = responses.find((r) => r.userId === user.uid) || null;

  return (
    <div className="h-full overflow-y-auto custom-scrollbar">
      <SurveyHeader survey={survey} isAdmin={isAdmin} onEdit={isAdmin && survey.createdBy === user.uid ? onEdit : undefined} responseCount={responses.length} logActivity={logActivity} responses={responses} />
      <div className="max-w-3xl mx-auto px-6 lg:px-8 py-6 space-y-6">
        {/* Khu vực trả lời cho mọi người dùng đã đăng nhập */}
        <AnswerForm survey={survey} user={user} myResponse={myResponse} closed={closed} logActivity={logActivity} />

        {/* Kết quả tổng hợp — chỉ admin */}
        {isAdmin && <ResultsPanel survey={survey} responses={responses} />}
      </div>
    </div>
  );
}

function SurveyHeader({
  survey,
  isAdmin,
  responseCount,
  responses,
  logActivity,
  onEdit,
}: {
  survey: Survey;
  isAdmin: boolean;
  responseCount: number;
  responses: SurveyResponse[];
  logActivity?: (action: string, details: string) => void;
  onEdit?: () => void; // chỉ có khi người xem là người tạo khảo sát
}) {
  const closed = survey.status === 'closed';
  const [busy, setBusy] = useState(false);

  const setStatus = async (status: 'open' | 'closed') => {
    setBusy(true);
    try {
      await updateDoc(doc(db, 'surveys', survey.id), {
        status,
        updatedAt: serverTimestamp(),
        ...(status === 'closed' ? { closedAt: serverTimestamp() } : {}),
      });
      logActivity?.(status === 'closed' ? 'Đóng khảo sát' : 'Mở lại khảo sát', `"${(survey.title || '').slice(0, 80)}"`);
    } catch (e) {
      console.error('Update survey status failed:', e);
    } finally {
      setBusy(false);
    }
  };

  const removeSurvey = async () => {
    if (!window.confirm('Xoá vĩnh viễn khảo sát này và toàn bộ câu trả lời?')) return;
    setBusy(true);
    try {
      await deleteDoc(doc(db, 'surveys', survey.id));
      logActivity?.('Xoá khảo sát', `"${(survey.title || '').slice(0, 80)}"`);
    } catch (e) {
      console.error('Delete survey failed:', e);
      setBusy(false);
    }
  };

  const exportCsv = () => { exportSurveyXlsx(survey, responses).catch((e) => console.error('Export xlsx failed:', e)); };

  return (
    <div className="shrink-0 px-4 sm:px-6 lg:px-8 pt-4 lg:pt-6 pb-4 border-b border-hairline bg-white">
      <div className="flex flex-col items-start gap-3">
        <div className="min-w-0 w-full">
          <span className={cn(
            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold mb-2',
            closed ? 'bg-ink-100 text-ink-500' : 'bg-brand-50 text-brand-700'
          )}>
            {closed ? <Circle size={12} /> : <CheckCircle2 size={12} />} {closed ? 'Đã đóng' : 'Đang mở'}
          </span>
          <h2 className="ui-heading text-h3 text-ink-800 leading-tight break-words">{survey.title}</h2>
          {survey.description && <p className="text-body-sm text-ink-500 mt-1.5 whitespace-pre-wrap break-words">{survey.description}</p>}
          <p className="text-caption text-ink-400 mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{survey.questions?.length || 0} câu hỏi</span>
            {isAdmin && <span className="inline-flex items-center gap-1"><Users size={13} /> {responseCount} người tham gia</span>}
            <span>· {survey.createdByName || 'Admin'} · {fmtDateTime(survey.createdAt)}</span>
          </p>
        </div>
        {isAdmin && (
          <div className="w-full flex items-center gap-1.5 flex-wrap justify-start">
            {onEdit && (
              <button
                onClick={() => {
                  if (responseCount && !window.confirm(`Đã có ${responseCount} người trả lời. Sửa câu hỏi/đáp án có thể làm lệch kết quả đã thu. Tiếp tục sửa?`)) return;
                  onEdit();
                }}
                className="ui-btn ui-btn-quiet h-9 px-3 text-caption"
                title="Chỉ người tạo khảo sát được sửa"
              >
                <Pencil size={15} /> Sửa
              </button>
            )}
            <button onClick={exportCsv} className="ui-btn ui-btn-quiet h-9 px-3 text-caption" title="Xuất file tổng hợp (Excel/CSV)">
              <Download size={15} /> Xuất Excel
            </button>
            {!closed ? (
              <button onClick={() => setStatus('closed')} disabled={busy} className="ui-btn ui-btn-quiet h-9 px-3 text-caption">
                {busy ? <Loader2 size={14} className="animate-spin" /> : null} Kết thúc
              </button>
            ) : (
              <button onClick={() => setStatus('open')} disabled={busy} className="ui-btn ui-btn-quiet h-9 px-3 text-caption">Mở lại</button>
            )}
            <button onClick={removeSurvey} disabled={busy} className="w-9 h-9 flex items-center justify-center rounded-md text-ink-400 hover:text-danger hover:bg-danger/5" title="Xoá khảo sát">
              <Trash2 size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------------------------- Phiếu trả lời ---------------------------- */
function AnswerForm({
  survey,
  user,
  myResponse,
  closed,
  logActivity,
}: {
  survey: Survey;
  user: any;
  myResponse: SurveyResponse | null;
  closed: boolean;
  logActivity?: (action: string, details: string) => void;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  // Nạp đáp án đã lưu khi mở / khi phiếu thay đổi
  useEffect(() => {
    setAnswers(myResponse?.answers || {});
    setEditing(false);
  }, [myResponse?.id]);

  const answered = !!myResponse;
  const showForm = !answered || editing;

  const setAns = (qid: string, v: string) => setAnswers((a) => ({ ...a, [qid]: v }));

  // Bắt buộc trả lời hết câu Có/Không và câu chọn đáp án; câu tự do không bắt buộc
  const missingYesNo = survey.questions.some((q) => isRequired(q) && !answers[q.id]);
  // Chọn "Khác" thì phải ghi rõ
  const missingOther = survey.questions.some((q) => q.type === 'choice' && picked(answers[q.id]).includes(OTHER) && !(answers[otherKey(q.id)] || '').trim());
  const toggleOpt = (q: Question, id: string) => {
    if (!q.multi) return setAns(q.id, id);
    const cur = picked(answers[q.id]);
    setAns(q.id, (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]).join(','));
  };
  const canSubmit = !missingYesNo && !missingOther && !saving;

  const submit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    // Chỉ giữ đáp án của các câu hiện có
    const clean: Record<string, string> = {};
    for (const q of survey.questions) {
      const v = answers[q.id];
      if (v == null || String(v).trim() === '') continue;
      if (q.type === 'choice') {
        const ok = picked(v).filter((id) => (id === OTHER && q.other) || q.options?.some((o) => o.id === id));
        const keep = q.multi ? ok : ok.slice(0, 1);
        if (keep.length) clean[q.id] = keep.join(',');
        if (keep.includes(OTHER)) clean[otherKey(q.id)] = String(answers[otherKey(q.id)] || '').trim().slice(0, 500);
      } else clean[q.id] = q.type === 'text' ? String(v).slice(0, 2000) : v;
    }
    try {
      if (myResponse) {
        await updateDoc(doc(db, 'survey_responses', myResponse.id), { answers: clean, updatedAt: serverTimestamp() });
      } else {
        await addDoc(collection(db, 'survey_responses'), {
          surveyId: survey.id,
          userId: user.uid,
          userName: user.displayName || user.email?.split('@')[0] || 'Ẩn danh',
          userEmail: user.email || '',
          answers: clean,
          createdAt: serverTimestamp(),
        });
        logActivity?.('Trả lời khảo sát', `"${(survey.title || '').slice(0, 80)}"`);
      }
      setEditing(false);
    } catch (e) {
      console.error('Submit response failed:', e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ui-card p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-body font-semibold text-ink-800 flex items-center gap-2">
          <ListChecks size={17} className="text-brand-600" /> Phiếu trả lời của bạn
        </h3>
        {answered && (
          <span className="inline-flex items-center gap-1 text-caption text-brand-700 bg-brand-50 px-2 py-0.5 rounded-full">
            <CheckCircle2 size={13} /> Đã trả lời
          </span>
        )}
      </div>

      {closed && !answered ? (
        <p className="text-body-sm text-ink-400 py-2">Khảo sát đã kết thúc, bạn không tham gia phiếu này.</p>
      ) : !showForm ? (
        /* Đã trả lời: chỉ báo đã tham gia; câu trả lời chỉ hiện khi bấm "Sửa câu trả lời" */
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-md bg-success-50 border border-success-500/30">
          <p className="text-body-sm text-success-700 font-medium flex items-center gap-2">
            <CheckCircle2 size={17} className="shrink-0" /> Bạn đã tham gia khảo sát này. Cảm ơn bạn!
          </p>
          {!closed && (
            <button onClick={() => setEditing(true)} className="ui-btn ui-btn-ghost self-start sm:self-auto bg-white">
              <Pencil size={15} /> Sửa câu trả lời
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {survey.questions.map((q, i) => (
            <div key={q.id}>
              <p className="text-body-sm font-medium text-ink-800 mb-2 whitespace-pre-wrap break-words">
                <span className="text-ink-400 mr-1">{i + 1}.</span> {q.text}
                {isRequired(q) && <span className="text-danger ml-1">*</span>}
                {q.type === 'choice' && q.multi && <span className="text-caption text-ink-400 ml-2">(chọn một hoặc nhiều)</span>}
              </p>
              {q.type === 'choice' ? (
                <div className="space-y-2">
                  {(q.options || []).map((o) => {
                    const active = picked(answers[q.id]).includes(o.id);
                    return (
                      <button
                        key={o.id}
                        onClick={() => toggleOpt(q, o.id)}
                        className={cn(
                          'w-full flex items-center gap-3 px-4 py-2.5 rounded-lg border text-left text-body-sm transition-colors',
                          active ? 'bg-brand-50 border-brand-500 text-brand-800 font-medium' : 'bg-white border-ink-200 text-ink-700 hover:border-ink-300'
                        )}
                      >
                        <span className={cn(
                          'w-[18px] h-[18px] border-2 shrink-0 flex items-center justify-center',
                          q.multi ? 'rounded' : 'rounded-full',
                          active ? 'border-brand-600 bg-brand-600' : 'border-ink-300'
                        )}>
                          {active && (q.multi ? <span className="text-white text-[11px] leading-none">✓</span> : <span className="w-2 h-2 rounded-full bg-white" />)}
                        </span>
                        {o.text}
                      </button>
                    );
                  })}
                  {q.other && (() => {
                    const active = picked(answers[q.id]).includes(OTHER);
                    return (
                      <div className={cn('rounded-lg border transition-colors', active ? 'bg-brand-50 border-brand-500' : 'bg-white border-ink-200 hover:border-ink-300')}>
                        <button onClick={() => toggleOpt(q, OTHER)} className={cn('w-full flex items-center gap-3 px-4 py-2.5 text-left text-body-sm', active ? 'text-brand-800 font-medium' : 'text-ink-700')}>
                          <span className={cn('w-[18px] h-[18px] border-2 shrink-0 flex items-center justify-center', q.multi ? 'rounded' : 'rounded-full', active ? 'border-brand-600 bg-brand-600' : 'border-ink-300')}>
                            {active && (q.multi ? <span className="text-white text-[11px] leading-none">✓</span> : <span className="w-2 h-2 rounded-full bg-white" />)}
                          </span>
                          Khác (ghi rõ)
                        </button>
                        {active && (
                          <div className="px-4 pb-3">
                            <input
                              autoFocus
                              value={answers[otherKey(q.id)] || ''}
                              onChange={(e) => setAns(otherKey(q.id), e.target.value)}
                              maxLength={500}
                              placeholder="Ghi rõ…"
                              className="w-full h-10 px-3 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none focus:border-brand-500"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              ) : q.type === 'yesno' ? (
                <div className="flex gap-2">
                  {(['yes', 'no'] as const).map((val) => {
                    const active = answers[q.id] === val;
                    const label = val === 'yes' ? 'Có' : 'Không';
                    return (
                      <button
                        key={val}
                        disabled={!showForm}
                        onClick={() => setAns(q.id, val)}
                        className={cn(
                          'px-5 py-2 rounded-lg text-body-sm font-medium border transition-colors disabled:cursor-not-allowed',
                          active
                            ? (val === 'yes' ? 'bg-success-50 border-success-500 text-success-700' : 'bg-danger-50 border-danger-500 text-danger-700')
                            : 'bg-white border-ink-200 text-ink-600 hover:border-ink-300 disabled:opacity-60'
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <textarea
                  value={answers[q.id] || ''}
                  disabled={!showForm}
                  onChange={(e) => setAns(q.id, e.target.value)}
                  maxLength={2000}
                  rows={2}
                  placeholder="Nhập câu trả lời…"
                  className="w-full px-3 py-2 rounded-md bg-white border border-ink-200 text-body-sm text-ink-800 outline-none resize-y focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15 disabled:bg-fog-white disabled:text-ink-500"
                />
              )}
            </div>
          ))}

          {survey.footer && (
            <p className="text-body-sm text-ink-500 whitespace-pre-wrap break-words border-t border-hairline pt-4">{survey.footer}</p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
              <button onClick={submit} disabled={!canSubmit} className="ui-btn ui-btn-primary disabled:opacity-40 disabled:cursor-not-allowed">
                <Send size={16} /> {saving ? 'Đang gửi…' : answered ? 'Cập nhật câu trả lời' : 'Gửi câu trả lời'}
              </button>
              {answered && editing && (
                <button onClick={() => { setAnswers(myResponse?.answers || {}); setEditing(false); }} className="ui-btn ui-btn-ghost">Huỷ</button>
              )}
              {missingYesNo ? <span className="text-caption text-ink-400">Vui lòng trả lời hết các câu có dấu (*)</span>
                : missingOther ? <span className="text-caption text-ink-400">Vui lòng ghi rõ nội dung ở lựa chọn "Khác"</span> : null}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------- Kết quả tổng hợp (admin) ---------------------------- */
function ResultsPanel({ survey, responses }: { survey: Survey; responses: SurveyResponse[] }) {
  const total = responses.length;

  const stats = useMemo(() => {
    return survey.questions.map((q) => {
      if (q.type === 'yesno') {
        let yes = 0, no = 0;
        for (const r of responses) {
          const v = r.answers?.[q.id];
          if (v === 'yes') yes++;
          else if (v === 'no') no++;
        }
        const answeredN = yes + no;
        return { q, yes, no, answeredN, pctYes: answeredN ? (yes / answeredN) * 100 : 0, pctNo: answeredN ? (no / answeredN) * 100 : 0 };
      }
      if (q.type === 'choice') {
        const counts = new Map<string, number>();
        let answeredN = 0;
        for (const r of responses) {
          const ids = picked(r.answers?.[q.id]);
          if (ids.length) answeredN++;
          for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
        }
        const all = [...(q.options || []), ...(q.other ? [{ id: OTHER, text: 'Khác (ghi rõ)' }] : [])];
        const others = responses
          .filter((r) => picked(r.answers?.[q.id]).includes(OTHER))
          .map((r) => ({ name: r.userName || r.userEmail || 'Ẩn danh', text: (r.answers?.[otherKey(q.id)] || '').trim() }))
          .filter((x) => x.text);
        const opts = all.map((o) => {
          const n = counts.get(o.id) || 0;
          return { ...o, n, pct: answeredN ? (n / answeredN) * 100 : 0 };
        });
        return { q, opts, answeredN, others };
      }
      const texts = responses
        .map((r) => ({ name: r.userName || r.userEmail || 'Ẩn danh', text: (r.answers?.[q.id] || '').trim() }))
        .filter((x) => x.text);
      return { q, texts };
    });
  }, [survey.questions, responses]);

  return (
    <div className="ui-card p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-body font-semibold text-ink-800 flex items-center gap-2">
          <BarChart3 size={17} className="text-brand-600" /> Kết quả tổng hợp
        </h3>
        <span className="inline-flex items-center gap-1 text-caption text-ink-500 bg-ink-50 px-2.5 py-1 rounded-full">
          <Users size={13} /> {total} người tham gia
        </span>
      </div>

      {total === 0 ? (
        <p className="text-body-sm text-ink-400 py-2">Chưa có ai trả lời.</p>
      ) : (
        <div className="space-y-6">
          {stats.map((st: any, i) => (
            <div key={st.q.id}>
              <p className="text-body-sm font-medium text-ink-800 mb-2 whitespace-pre-wrap break-words">
                <span className="text-ink-400 mr-1">{i + 1}.</span> {st.q.text}
              </p>
              {st.q.type === 'choice' ? (
                <div className="space-y-2">
                  {st.opts.map((o: any) => (
                    <div key={o.id}>
                      <div className="flex justify-between gap-3 text-caption text-ink-600 mb-1">
                        <span className="min-w-0 break-words">{o.text}</span>
                        <span className="shrink-0 tabular-nums"><b className="text-ink-800">{o.n}</b> ({o.pct.toFixed(1)}%)</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-ink-100 overflow-hidden">
                        <div className="h-full rounded-full bg-brand-600" style={{ width: `${o.pct}%` }} />
                      </div>
                    </div>
                  ))}
                  {st.others?.length > 0 && (
                    <div className="space-y-1 pt-1">
                      <p className="text-caption font-medium text-ink-600">Nội dung "Khác":</p>
                      {st.others.map((t: any, k: number) => (
                        <div key={k} className="text-body-sm text-ink-700 bg-fog-white border border-ink-200 rounded-md px-3 py-1.5">
                          <span className="text-caption text-ink-400 mr-2">{t.name}:</span> {t.text}
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-caption text-ink-500">
                    Đã trả lời: {st.answeredN}/{total}{st.q.multi ? ' · được chọn nhiều đáp án nên tổng % có thể vượt 100%' : ''}
                  </p>
                </div>
              ) : st.q.type === 'yesno' ? (
                <div>
                  <div className="flex h-8 rounded-md overflow-hidden border border-ink-200 text-[12px] font-semibold">
                    <div className="bg-success-500 text-white flex items-center justify-center" style={{ width: `${st.pctYes}%` }}>
                      {st.pctYes >= 12 ? `Có ${st.pctYes.toFixed(0)}%` : ''}
                    </div>
                    <div className="bg-danger-500 text-white flex items-center justify-center" style={{ width: `${st.pctNo}%` }}>
                      {st.pctNo >= 12 ? `Không ${st.pctNo.toFixed(0)}%` : ''}
                    </div>
                  </div>
                  <div className="flex gap-4 mt-1.5 text-caption text-ink-500">
                    <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-success-500" /> Có: <b className="text-ink-700">{st.yes}</b> ({st.pctYes.toFixed(1)}%)</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-danger-500" /> Không: <b className="text-ink-700">{st.no}</b> ({st.pctNo.toFixed(1)}%)</span>
                    <span>Đã trả lời: {st.answeredN}/{total}</span>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {st.texts.length === 0 ? (
                    <p className="text-caption text-ink-400">Chưa có câu trả lời.</p>
                  ) : (
                    st.texts.map((t: any, k: number) => (
                      <div key={k} className="text-body-sm text-ink-700 bg-fog-white border border-ink-200 rounded-md px-3 py-2">
                        <span className="text-caption text-ink-400 mr-2">{t.name}:</span> {t.text}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Bảng đáp án từng người */}
          <div>
            <p className="text-body-sm font-medium text-ink-800 mb-2">Đáp án từng người</p>
            <div className="overflow-x-auto border border-ink-200 rounded-md">
              <table className="w-full text-caption">
                <thead>
                  <tr className="bg-fog-white text-ink-500">
                    <th className="text-left px-3 py-2 font-semibold whitespace-nowrap">Người tham gia</th>
                    {survey.questions.map((q, i) => (
                      <th key={q.id} className="text-left px-3 py-2 font-semibold whitespace-nowrap" title={q.text}>Câu {i + 1}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {responses.map((r) => (
                    <tr key={r.id} className="border-t border-ink-100">
                      <td className="px-3 py-2 whitespace-nowrap text-ink-700">
                        <span className="inline-flex items-center gap-2">
                          <span className="w-6 h-6 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-[11px] font-semibold">{initials(r.userName || r.userEmail || '')}</span>
                          {r.userName || r.userEmail}
                        </span>
                      </td>
                      {survey.questions.map((q) => {
                        const v = r.answers?.[q.id];
                        return (
                          <td key={q.id} className="px-3 py-2 text-ink-700 max-w-[220px] truncate" title={q.type === 'yesno' ? '' : answerText(q, v, r.answers)}>
                            {q.type === 'choice'
                              ? (answerText(q, v, r.answers) || <span className="text-ink-300">—</span>)
                              : q.type === 'yesno'
                              ? (v === 'yes' ? <span className="text-success-700 font-medium">Có</span> : v === 'no' ? <span className="text-danger font-medium">Không</span> : <span className="text-ink-300">—</span>)
                              : (v || <span className="text-ink-300">—</span>)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------------------- Xuất Excel (.xlsx) ---------------------------- */
// Màu sắc & viền dùng chung cho bảng
const BRAND = 'FF0F6E63';      // xanh teal thương hiệu
const HEADER_FILL = 'FF0F6E63';
const ZEBRA_FILL = 'FFF4F7F6';
const thinBorder = {
  top: { style: 'thin' as const, color: { argb: 'FFD6DEDC' } },
  left: { style: 'thin' as const, color: { argb: 'FFD6DEDC' } },
  bottom: { style: 'thin' as const, color: { argb: 'FFD6DEDC' } },
  right: { style: 'thin' as const, color: { argb: 'FFD6DEDC' } },
};

function styleHeaderRow(row: ExcelJS.Row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEADER_FILL } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = thinBorder;
  });
  row.height = 28;
}

async function exportSurveyXlsx(survey: Survey, responses: SurveyResponse[]) {
  const total = responses.length;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'VHIaly';
  wb.created = new Date();

  /* ---------- Sheet 1: Tổng hợp ---------- */
  const s1 = wb.addWorksheet('Tổng hợp', { views: [{ showGridLines: false }] });
  s1.columns = [
    { width: 6 },   // STT
    { width: 58 },  // Câu hỏi
    { width: 10 },  // Có
    { width: 10 },  // Không
    { width: 12 },  // Đã trả lời
    { width: 12 },  // Tỷ lệ Có
    { width: 12 },  // Tỷ lệ Không
  ];

  // Tiêu đề
  s1.mergeCells('A1:G1');
  const t = s1.getCell('A1');
  t.value = survey.title;
  t.font = { bold: true, size: 15, color: { argb: BRAND } };
  t.alignment = { vertical: 'middle' };
  s1.getRow(1).height = 26;

  // Thông tin chung (nhãn | giá trị)
  const info: [string, string | number][] = [
    ['Trạng thái', survey.status === 'closed' ? 'Đã kết thúc' : 'Đang mở'],
    ['Số người tham gia', total],
    ['Người tạo', survey.createdByName || 'Admin'],
    ['Xuất lúc', new Date().toLocaleString('vi-VN')],
  ];
  let r = 2;
  for (const [k, v] of info) {
    s1.getCell(`A${r}`).value = k;
    s1.getCell(`A${r}`).font = { bold: true, color: { argb: 'FF5B6B67' } };
    s1.mergeCells(`B${r}:G${r}`);
    s1.getCell(`B${r}`).value = v as any;
    r++;
  }

  r++; // dòng trống
  // Tiêu đề khối
  s1.mergeCells(`A${r}:G${r}`);
  const sech = s1.getCell(`A${r}`);
  sech.value = 'TỶ LỆ CÂU HỎI CÓ / KHÔNG';
  sech.font = { bold: true, size: 12, color: { argb: BRAND } };
  r++;

  // Header bảng tỷ lệ
  const ynHeader = s1.getRow(r);
  ynHeader.values = ['STT', 'Câu hỏi', 'Có', 'Không', 'Đã trả lời', 'Tỷ lệ Có', 'Tỷ lệ Không'];
  styleHeaderRow(ynHeader);
  r++;

  const yesnoQuestions = survey.questions.filter((q) => q.type === 'yesno');
  let idx = 1;
  for (const q of yesnoQuestions) {
    let yes = 0, no = 0;
    for (const resp of responses) {
      const v = resp.answers?.[q.id];
      if (v === 'yes') yes++;
      else if (v === 'no') no++;
    }
    const ans = yes + no;
    const row = s1.getRow(r);
    row.getCell(1).value = idx;
    row.getCell(2).value = q.text;
    row.getCell(3).value = yes;
    row.getCell(4).value = no;
    row.getCell(5).value = ans;
    row.getCell(6).value = ans ? yes / ans : 0;
    row.getCell(7).value = ans ? no / ans : 0;
    row.getCell(6).numFmt = '0.0%';
    row.getCell(7).numFmt = '0.0%';
    row.eachCell((cell, col) => {
      cell.border = thinBorder;
      cell.alignment = { vertical: 'middle', horizontal: col === 2 ? 'left' : 'center', wrapText: col === 2 };
    });
    if (idx % 2 === 0) row.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_FILL } }; });
    r++; idx++;
  }
  if (yesnoQuestions.length === 0) {
    s1.mergeCells(`A${r}:G${r}`);
    s1.getCell(`A${r}`).value = 'Khảo sát không có câu hỏi Có/Không.';
    s1.getCell(`A${r}`).font = { italic: true, color: { argb: 'FF9AA6A2' } };
    r++;
  }

  // Khối câu chọn đáp án: mỗi đáp án một dòng (số người chọn, tỷ lệ trên số người đã trả lời câu đó)
  const choiceQuestions = survey.questions.filter((q) => q.type === 'choice');
  if (choiceQuestions.length) {
    r++;
    s1.mergeCells(`A${r}:G${r}`);
    const ch = s1.getCell(`A${r}`);
    ch.value = 'TỶ LỆ CÂU HỎI CHỌN ĐÁP ÁN';
    ch.font = { bold: true, size: 12, color: { argb: BRAND } };
    r++;
    const hdr = s1.getRow(r);
    hdr.values = ['STT', 'Câu hỏi / Đáp án', 'Số chọn', '', 'Đã trả lời', 'Tỷ lệ', ''];
    styleHeaderRow(hdr);
    r++;
    choiceQuestions.forEach((q, qi) => {
      const answeredN = responses.filter((resp) => picked(resp.answers?.[q.id]).length).length;
      const qrow = s1.getRow(r);
      qrow.getCell(1).value = qi + 1;
      qrow.getCell(2).value = q.text + (q.multi ? ' (chọn nhiều)' : '');
      qrow.getCell(5).value = answeredN;
      qrow.eachCell((c) => { c.font = { bold: true }; });
      for (let c = 1; c <= 7; c++) qrow.getCell(c).border = thinBorder;
      r++;
      for (const o of [...(q.options || []), ...(q.other ? [{ id: OTHER, text: 'Khác (ghi rõ)' }] : [])]) {
        const n = responses.filter((resp) => picked(resp.answers?.[q.id]).includes(o.id)).length;
        const row = s1.getRow(r);
        row.getCell(2).value = `   • ${o.text}`;
        row.getCell(3).value = n;
        row.getCell(6).value = answeredN ? n / answeredN : 0;
        row.getCell(6).numFmt = '0.0%';
        for (let c = 1; c <= 7; c++) {
          const cell = row.getCell(c);
          cell.border = thinBorder;
          cell.alignment = { vertical: 'middle', horizontal: c === 2 ? 'left' : 'center', wrapText: c === 2 };
        }
        r++;
      }
    });
  }

  /* ---------- Sheet 2: Chi tiết đáp án ---------- */
  const s2 = wb.addWorksheet('Chi tiết đáp án', { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }] });
  const cols: Partial<ExcelJS.Column>[] = [
    { header: 'STT', width: 6 },
    { header: 'Họ tên', width: 24 },
    { header: 'Tài khoản', width: 16 },
    ...survey.questions.map((q, i) => ({ header: `${i + 1}. ${q.text}`, width: q.type === 'yesno' ? 14 : q.type === 'choice' ? 26 : 40 })),
    { header: 'Thời gian trả lời', width: 20 },
  ];
  s2.columns = cols as ExcelJS.Column[];
  styleHeaderRow(s2.getRow(1));

  responses.forEach((resp, i) => {
    const acct = (resp.userEmail || '').replace(/@ialy\.local$/, '');
    const rowVals: any[] = [
      i + 1,
      resp.userName || '',
      acct,
      ...survey.questions.map((q) => answerText(q, resp.answers?.[q.id], resp.answers)),
      fmtDateTime(resp.updatedAt || resp.createdAt),
    ];
    const row = s2.addRow(rowVals);
    row.eachCell((cell, col) => {
      cell.border = thinBorder;
      const isQuestion = col >= 4 && col < 4 + survey.questions.length;
      const q = isQuestion ? survey.questions[col - 4] : null;
      cell.alignment = {
        vertical: 'middle',
        horizontal: col === 1 ? 'center' : (q && q.type === 'yesno') ? 'center' : 'left',
        wrapText: !!(q && q.type !== 'yesno'),
      };
    });
    if (i % 2 === 1) row.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ZEBRA_FILL } }; });
  });
  s2.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };

  /* ---------- Ghi & tải ---------- */
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const safeName = (survey.title || 'khao-sat').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const stamp = new Date().toISOString().slice(0, 10);
  saveAs(blob, `ket-qua-${safeName || 'khao-sat'}-${stamp}.xlsx`);
}

export default SurveyBoard;
