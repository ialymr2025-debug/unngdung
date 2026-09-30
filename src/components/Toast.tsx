// Thông báo nổi ngắn (toast) ở đầu màn hình, tự ẩn sau vài giây.
import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';

export type ToastType = 'success' | 'error';
export type Notify = (message: string, type?: ToastType) => void;
type ToastState = { message: string; type: ToastType } | null;

const DURATION_MS: Record<ToastType, number> = { success: 4000, error: 5000 };

export function useToast() {
  const [toast, setToast] = useState<ToastState>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  const notify: Notify = useCallback((message, type = 'success') => {
    clearTimeout(timer.current);
    setToast({ message, type });
    timer.current = setTimeout(() => setToast(null), DURATION_MS[type]);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);
  return { toast, notify };
}

export function Toast({ toast }: { toast: ToastState }) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ y: -50, opacity: 0 }}
          animate={{ y: 20, opacity: 1 }}
          exit={{ y: -50, opacity: 0 }}
          role="status"
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-[200] px-6 py-3 rounded shadow-2xl flex items-center gap-3 border bg-white ${toast.type === 'success' ? 'border-green-100' : 'border-red-100'}`}
        >
          <div className={`w-8 h-8 rounded-full flex items-center justify-center ${toast.type === 'success' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
            {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          </div>
          <span className={`text-[11px] font-black ${toast.type === 'success' ? 'text-green-700' : 'text-red-700'}`}>{toast.message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
