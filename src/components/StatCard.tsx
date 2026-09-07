import React from 'react';
import { motion } from 'framer-motion';

interface StatCardProps {
  label: string;
  value: string | number;
  unit: string;
  trend?: string;
  trendUp?: boolean;
  color?: 'blue' | 'green' | 'orange' | 'purple';
  icon?: React.ReactNode;
}

/**
 * Stat card — "floating product artifact" theo hệ Steep:
 * nền giấy trắng, bo 20px, bóng 10%, số liệu Sohne 500, delta ở sắc độ mực nhạt.
 */
const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  unit,
  trend,
  trendUp,
  color = 'blue',
  icon
}) => {
  // Chỉ thẻ "cảnh báo" mới được mượn sắc peach — còn lại giữ nguyên achromatic
  const isAccent = color === 'orange';

  return (
    <motion.div
      whileHover={{ y: -3 }}
      className="steep-artifact p-5 pb-4 relative overflow-hidden"
    >
      <div className="flex justify-between items-start mb-5 relative z-10">
        <p className="steep-tag">{label}</p>
        {icon && <div className="text-smoke-gray">{icon}</div>}
      </div>

      <div className="flex items-baseline gap-2 relative z-10">
        <span className="text-[32px] leading-none text-ink-black" style={{ fontWeight: 500, letterSpacing: '-0.02em' }}>
          {value}
        </span>
        <span className="text-[15px] text-slate-gray">{unit}</span>
      </div>

      {trend && (
        <div className="mt-4 flex items-center gap-2 relative z-10">
          <span
            className={
              isAccent
                ? 'text-[13px] px-2.5 py-1 rounded-full bg-blush-peach text-sienna-brown leading-none'
                : 'text-[13px] px-2.5 py-1 rounded-full bg-mist-gray text-ink-black leading-none'
            }
          >
            {trendUp ? '↑' : '↓'} {trend}
          </span>
          <span className="text-[13px] text-ash-gray">so với hôm qua</span>
        </div>
      )}
    </motion.div>
  );
};

export default StatCard;
