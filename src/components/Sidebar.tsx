import React from 'react';
import {
  LayoutGrid,
  BarChart3,
  FolderClosed,
  ChevronRight,
  Settings,
  HelpCircle
} from 'lucide-react';
import { cn } from '../lib/utils';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export function Sidebar({ activeTab, setActiveTab }: SidebarProps) {
  const menuItems = [
    { id: 'portal', label: 'Cổng thông tin', icon: LayoutGrid },
    { id: 'dashboard', label: 'Bản đồ dữ liệu', icon: BarChart3 },
    { id: 'repository', label: 'Kế hoạch & QT', icon: FolderClosed },
  ];

  return (
    <aside className="w-60 bg-paper-white border-r border-hairline flex flex-col fixed inset-y-0 left-0 z-50">
      <div className="p-8">
        <div className="flex items-center gap-3 mb-10">
          <div className="w-9 h-9 rounded-md flex items-center justify-center text-white font-display font-bold text-[15px]" style={{ background: 'var(--gradient-brand)' }}>
            IA
          </div>
          <div>
            <h1 className="steep-heading text-[17px] text-ink-black leading-none">Ialy Portal</h1>
            <p className="steep-tag text-[13px] mt-1 leading-none">Vận hành 4.0</p>
          </div>
        </div>

        <nav className="space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;

            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={cn(
                  'w-full flex items-center justify-between px-4 py-3 rounded-full transition-colors group',
                  isActive
                    ? 'bg-ink-black text-paper-white'
                    : 'text-slate-gray hover:bg-mist-gray hover:text-ink-black'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon size={17} className={cn(isActive ? 'text-paper-white' : 'text-smoke-gray group-hover:text-ink-black')} />
                  <span className="text-[15px]">{item.label}</span>
                </div>
                {isActive && <ChevronRight size={14} className="opacity-50" />}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="mt-auto p-8 space-y-5">
        <div className="p-5 steep-card">
          <p className="steep-tag mb-2.5">Trạng thái thiết bị</p>
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-ink-black" />
            <span className="text-[15px] text-ink-black">6/6 tổ máy active</span>
          </div>
        </div>

        <div className="space-y-1">
          <button className="w-full flex items-center gap-3 px-4 py-2 text-slate-gray hover:text-ink-black transition-colors">
            <Settings size={16} />
            <span className="text-[14px]">Cài đặt</span>
          </button>
          <button className="w-full flex items-center gap-3 px-4 py-2 text-slate-gray hover:text-ink-black transition-colors">
            <HelpCircle size={16} />
            <span className="text-[14px]">Hướng dẫn</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
