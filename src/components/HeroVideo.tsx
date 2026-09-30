import { useEffect, useRef } from 'react';
import { cn } from '../lib/utils';

// Video nền toàn khung (kiểu spacex.com): tự chạy, không tiếng, lặp; chỉ phát
// khi đang nằm trong khung nhìn để đỡ tốn CPU/băng thông.
export function HeroVideo({ src, poster, className }: { src: string; poster: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (typeof IntersectionObserver === 'undefined') { v.play().catch(() => {}); return; }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.15 });
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
      aria-hidden="true"
      className={cn(className || 'absolute', 'inset-0 w-full h-full object-cover pointer-events-none')}
    />
  );
}
