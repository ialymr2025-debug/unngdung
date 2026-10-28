import React, { useEffect, useRef, useState } from 'react';

interface CountUpProps {
  value: number | string;
  duration?: number;
  decimals?: number;
  className?: string;
  /** Chuỗi hiển thị khi value không phải số (vd "24/7") */
  fallback?: string;
}

const easeOutExpo = (t: number) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t));

/**
 * Số đếm tăng từ 0 → value khi cuộn vào khung nhìn (giống hiệu ứng ".count"
 * của reference site). Tôn trọng prefers-reduced-motion (hiện thẳng kết quả).
 * Nếu value không phải số hợp lệ → render nguyên văn (fallback).
 */
export const CountUp: React.FC<CountUpProps> = ({ value, duration = 1500, decimals, className, fallback }) => {
  const target = typeof value === 'number' ? value : Number(value);
  const isNumeric = Number.isFinite(target);
  const dp = decimals ?? (isNumeric && !Number.isInteger(target) ? String(target).split('.')[1]?.length ?? 0 : 0);

  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState<string>(() =>
    isNumeric ? (0).toLocaleString('vi-VN', { minimumFractionDigits: dp, maximumFractionDigits: dp }) : (fallback ?? String(value))
  );
  const done = useRef(false);

  useEffect(() => {
    if (!isNumeric) {
      setDisplay(fallback ?? String(value));
      return;
    }
    const el = ref.current;
    if (!el) return;

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const fmt = (n: number) => n.toLocaleString('vi-VN', { minimumFractionDigits: dp, maximumFractionDigits: dp });

    if (reduce || typeof IntersectionObserver === 'undefined') {
      setDisplay(fmt(target));
      return;
    }

    // Giá trị đổi (vd dữ liệu tải xong sau khi đã đếm tới 0) → đếm lại tới giá trị mới.
    done.current = false;
    const run = () => {
      if (done.current) return;
      done.current = true;
      const start = performance.now();
      const tick = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        setDisplay(fmt(target * easeOutExpo(p)));
        if (p < 1) requestAnimationFrame(tick);
        else setDisplay(fmt(target));
      };
      requestAnimationFrame(tick);
    };

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            run();
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.4 }
    );
    io.observe(el);

    // An toàn: nếu đã nằm trong khung nhìn ngay từ đầu.
    const r = el.getBoundingClientRect();
    if (r.top < (window.innerHeight || 0) && r.bottom > 0) run();

    return () => io.disconnect();
  }, [target, isNumeric, dp, duration, value, fallback]);

  return (
    <span ref={ref} className={className}>
      {display}
    </span>
  );
};

export default CountUp;
