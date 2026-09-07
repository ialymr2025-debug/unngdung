import React, { useEffect, useState } from 'react';
import { CountUp } from './CountUp';

interface SakuraPetal {
  id: number;
  left: number;
  fontSize: number;
  duration: number;
  opacity: number;
  rotation: number;
  swayDelay: number;
  type: string;
}

const PETAL_TYPES = ['🌸', '💮', '🌸'];

export const EvnLogoWidget: React.FC = () => {
  const [petals, setPetals] = useState<SakuraPetal[]>([]);

  useEffect(() => {
    // Generate initial cherry blossoms
    const initialPetals: SakuraPetal[] = Array.from({ length: 15 }).map((_, idx) => ({
      id: idx,
      left: Math.random() * 100,
      fontSize: Math.random() * 8 + 12,
      duration: Math.random() * 5 + 6, // Slower, more graceful fall for petals
      opacity: Math.random() * 0.7 + 0.3,
      rotation: Math.random() * 360,
      swayDelay: Math.random() * -5,
      type: PETAL_TYPES[idx % PETAL_TYPES.length],
    }));
    setPetals(initialPetals);

    let counter = 15;
    const interval = setInterval(() => {
      setPetals((prev) => {
        const kept = prev.filter((s) => s.id > counter - 30); // Max 30 floating petals
        const newItem: SakuraPetal = {
          id: counter++,
          left: Math.random() * 100,
          fontSize: Math.random() * 8 + 12,
          duration: Math.random() * 5 + 6,
          opacity: Math.random() * 0.7 + 0.3,
          rotation: Math.random() * 360,
          swayDelay: Math.random() * -5,
          type: PETAL_TYPES[Math.floor(Math.random() * PETAL_TYPES.length)],
        };
        return [...kept, newItem];
      });
    }, 500);

    return () => clearInterval(interval);
  }, []);

  return (
    <div 
      id="evn-logo-widget" 
      className="relative overflow-hidden w-full min-h-[380px] sm:min-h-[420px] flex flex-col items-center justify-between py-12 px-8 text-center bg-[#17191c] shrink-0"
      style={{ fontFamily: '"Times New Roman", Times, serif' }}
    >
      {/* Dynamic Keyframes injecting inline styles strictly bounded to this component */}
      <style>{`
        @keyframes evn-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes evn-sakura-fall {
          0% {
            transform: translateY(-20px) rotate(0deg);
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 0.9;
          }
          100% {
            transform: translateY(420px) rotate(360deg);
            opacity: 0;
          }
        }
        @keyframes evn-sakura-sway {
          0%, 100% {
            margin-left: 0px;
          }
          50% {
            margin-left: 25px;
          }
        }
        .evn-petal-el {
          position: absolute;
          top: -20px;
          pointer-events: none;
          user-select: none;
          animation: evn-sakura-fall linear infinite, evn-sakura-sway ease-in-out infinite;
        }
        .evn-logo-svg {
          animation: evn-spin 12s linear infinite;
        }
      `}</style>

      {/* Background Image Layer with Full Clarity */}
      <div 
        className="absolute inset-0 bg-cover bg-center opacity-100"
        style={{ backgroundImage: 'url("https://i.ibb.co/zWPTxZvg/123.png")' }}
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#17191c]/40 via-[#17191c]/10 to-[#17191c]/60" />

      {/* Cherry Blossom Petals Container */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
        {petals.map((petal) => (
          <span
            key={petal.id}
            className="evn-petal-el flex items-center justify-center filter drop-shadow-[0_1px_3px_rgba(236,72,153,0.3)]"
            style={{
              left: `${petal.left}%`,
              fontSize: `${petal.fontSize}px`,
              animationDuration: `${petal.duration}s, ${petal.duration * 0.4}s`,
              animationDelay: `0s, ${petal.swayDelay}s`,
              opacity: petal.opacity,
              transform: `rotate(${petal.rotation}deg)`,
            }}
          >
            {petal.type}
          </span>
        ))}
      </div>

      <div className="relative z-30 flex flex-col items-center gap-6 w-full my-auto">
        {/* EVN Logo SVG with spinning 4-pointed compass/magnetic star design */}
        <svg 
          className="evn-logo-svg w-36 h-36 md:w-44 md:h-44 transition-transform duration-500 hover:scale-105 filter " 
          viewBox="0 0 200 200" 
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Circular White Badge Background */}
          <circle cx="100" cy="100" r="92" fill="#ffffff" stroke="#0033A0" strokeWidth="5.5" />
          
          {/* Inner Elegance Blue Ring */}
          <circle cx="100" cy="100" r="84" fill="none" stroke="#0033A0" strokeWidth="1.5" />
          
          <g className="drop-shadow-[0_2px_4px_rgba(0,0,0,0.15)]">
            {/* Outermost Blue 4-Pointed Star */}
            <path 
              d="M 100 16 Q 101.4 98.6 178 100 Q 101.4 101.4 100 184 Q 98.6 101.4 22 100 Q 98.6 98.6 100 16 Z" 
              fill="#0033A0" 
            />

            {/* Middle Red 4-Pointed Star */}
            <path 
              d="M 100 45 Q 100.8 99.2 155 100 Q 100.8 100.8 100 155 Q 99.2 100.8 45 100 Q 99.2 99.2 100 45 Z" 
              fill="#ee1c25" 
            />

            {/* Innermost Yellow 4-Pointed Star */}
            <path 
              d="M 100 73 Q 100.4 99.6 127 100 Q 100.4 100.4 100 127 Q 99.6 100.4 73 100 Q 99.6 99.6 100 73 Z" 
              fill="#ffd100" 
            />
          </g>
        </svg>

        {/* Text Section with Original Colors (Red & Sky Blue) */}
        <div className="max-w-4xl px-4 flex flex-col gap-3">
          <h1 className="text-xs sm:text-xl md:text-2xl lg:text-3xl steep-heading text-blush-peach leading-snug whitespace-nowrap">
            An toàn - Hiệu quả - Chất lượng - Liên tục
          </h1>
          <h2 className="text-xs sm:text-sm md:text-base md:text-lg text-paper-white/80 leading-normal">
            Nhà máy Thủy điện Ialy & Ialy mở rộng
          </h2>
        </div>

        {/* Stats Grid with Slate / Blue configuration */}
        <div className="grid grid-cols-3 gap-4 sm:gap-8 max-w-xl w-full mt-4 bg-[#17191c]/55 backdrop-blur-sm border border-white/10 p-4 sm:p-6 rounded-2xl">
          <div className="flex flex-col items-center">
            <span className="text-2xl sm:text-3xl md:text-4xl text-blush-peach tracking-tight">
              <CountUp value={1080} />
            </span>
            <span className="text-[13px] text-paper-white/70 mt-1.5 leading-tight">
              MW CÔNG SUẤT
            </span>
          </div>

          <div className="flex flex-col items-center border-x border-slate-800/50 px-2">
            <span className="text-2xl sm:text-3xl md:text-4xl text-blush-peach tracking-tight">
              <CountUp value={3.68} decimals={2} />
            </span>
            <span className="text-[13px] text-paper-white/70 mt-1.5 leading-tight">
              TỶ kWh/NĂM
            </span>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-2xl sm:text-3xl md:text-4xl text-blush-peach tracking-tight">
              24/7
            </span>
            <span className="text-[13px] text-paper-white/70 mt-1.5 leading-tight">
              VẬN HÀNH
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
