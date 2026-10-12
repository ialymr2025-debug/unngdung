import React, { useState, useEffect, useMemo } from 'react';
import {
  db,
  collection,
  query,
  orderBy,
  onSnapshot,
  Timestamp
} from '../lib/fireshim';
import { motion } from 'motion/react';
import PortalManager from './PortalManager';
import { AccountManager } from './AccountManager';
import { 
  Users, 
  Activity, 
  Calendar, 
  Clock, 
  Search, 
  Filter, 
  BarChart, 
  User as UserIcon, 
  HardDrive, 
  Eye, 
  LogIn, 
  ShieldCheck, 
  TrendingUp, 
  Activity as ActivityIcon, 
  Globe,
  KeyRound
} from 'lucide-react';
import {
  BarChart as ReBarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as ReTooltip,
  ResponsiveContainer,
  Cell,
  LineChart,
  Line
} from 'recharts';

interface ActivityLog {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  action: string;
  details: string;
  timestamp: any;
}

// Chỉ tài khoản quản trị cao nhất mới thấy tab đặt lại mật khẩu. Đây chỉ là
// tiện dụng giao diện — quyền thật được Edge Function kiểm tra lại phía máy chủ.
const SUPER_ADMIN_EMAIL = 'admin@ialy.local';

export const AdminMonitor: React.FC<{
  currentEmail?: string | null;
  logActivity?: (a: string, d: string) => void;
}> = ({ currentEmail, logActivity }) => {
  const [activeTab, setActiveTab] = useState<'logs' | 'portal' | 'accounts'>('logs');
  const canResetPassword = (currentEmail || '').toLowerCase() === SUPER_ADMIN_EMAIL;
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterAction, setFilterAction] = useState<string>('all');
  const [monitorSubTab, setMonitorSubTab] = useState<'timeline' | 'users'>('timeline');

  useEffect(() => {
    const q = query(collection(db, 'activity_logs'), orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const logsData: ActivityLog[] = [];
      snapshot.forEach((doc) => {
        logsData.push({ id: doc.id, ...doc.data() } as ActivityLog);
      });
      setLogs(logsData);
      setIsLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const filteredLogs = useMemo(() => {
    return logs.filter(log => {
      const uEmail = log.userEmail || '';
      const uName = log.userName || '';
      const uDetails = log.details || '';
      
      const matchesSearch = uEmail.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          uName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          uDetails.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesFilter = filterAction === 'all' || log.action === filterAction;
      return matchesSearch && matchesFilter;
    });
  }, [logs, searchTerm, filterAction]);

  const userSummaries = useMemo(() => {
    const summariesMap: { [key: string]: {
      id: string;
      userId: string;
      userEmail: string;
      userName: string;
      lastAction: string;
      lastDetails: string;
      lastActive: any;
      activityCount: number;
    } } = {};
    
    logs.forEach(log => {
      const groupKey = log.userId || log.userEmail?.trim().toLowerCase() || '';
      if (!groupKey) return;
      
      if (!summariesMap[groupKey]) {
        summariesMap[groupKey] = {
          id: groupKey,
          userId: log.userId || '',
          userEmail: log.userEmail || '',
          userName: log.userName || (log.userEmail ? log.userEmail.split('@')[0] : 'Người dùng'),
          lastAction: log.action || '',
          lastDetails: log.details || '',
          lastActive: log.timestamp,
          activityCount: 1
        };
      } else {
        summariesMap[groupKey].activityCount += 1;
        // Keep the latest/best metadata
        if (log.userEmail && !summariesMap[groupKey].userEmail) {
          summariesMap[groupKey].userEmail = log.userEmail;
        }
        if (log.userName && (!summariesMap[groupKey].userName || summariesMap[groupKey].userName === 'Người dùng')) {
          summariesMap[groupKey].userName = log.userName;
        }
      }
    });
    
    return Object.values(summariesMap).sort((a, b) => {
      const timeA = a.lastActive ? (a.lastActive as Timestamp).toDate().getTime() : 0;
      const timeB = b.lastActive ? (b.lastActive as Timestamp).toDate().getTime() : 0;
      return timeB - timeA;
    });
  }, [logs]);

  const filteredUserSummaries = useMemo(() => {
    return userSummaries.filter(user => {
      const email = user.userEmail || '';
      const name = user.userName || '';
      return email.toLowerCase().includes(searchTerm.toLowerCase()) ||
             name.toLowerCase().includes(searchTerm.toLowerCase());
    });
  }, [userSummaries, searchTerm]);

  const isOnline = (userActiveTimestamp: any) => {
    if (!userActiveTimestamp) return false;
    const date = (userActiveTimestamp as Timestamp).toDate();
    const diffMs = new Date().getTime() - date.getTime();
    return diffMs < 15 * 60 * 1000; // Active in last 15 mins
  };

  const getRelativeTime = (userActiveTimestamp: any) => {
    if (!userActiveTimestamp) return 'Chưa hoạt động';
    const date = (userActiveTimestamp as Timestamp).toDate();
    const diffMs = new Date().getTime() - date.getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffMs < 0) {
      return 'Vừa xong';
    }

    if (diffSec < 30) {
      return 'Vừa xong';
    } else if (diffSec < 60) {
      return `${diffSec} giây trước`;
    } else if (diffMin < 60) {
      return `${diffMin} phút trước`;
    } else if (diffHour < 24) {
      return `${diffHour} giờ trước`;
    } else if (diffDay < 7) {
      return `${diffDay} ngày trước`;
    } else {
      return date.toLocaleDateString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric'
      }) + ' ' + date.toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit'
      });
    }
  };

  const stats = useMemo(() => {
    const totalActions = logs.length;
    const uniqueUsers = new Set(logs.map(l => l.userId)).size;
    const today = new Date().toLocaleDateString('vi-VN');
    const actionsToday = logs.filter(l => l.timestamp && (l.timestamp as Timestamp).toDate().toLocaleDateString('vi-VN') === today).length;
    
    // User Activity Map for Chart
    const userActivityMap: {[key: string]: number} = {};
    const monthlyActivityMap: {[key: string]: number} = {};

    logs.forEach(log => {
      const name = log.userName || (log.userEmail ? log.userEmail.split('@')[0] : 'Unknown');
      userActivityMap[name] = (userActivityMap[name] || 0) + 1;

      if (log.timestamp) {
        const date = (log.timestamp as Timestamp).toDate();
        const monthKey = `${date.getMonth() + 1}/${date.getFullYear()}`;
        monthlyActivityMap[monthKey] = (monthlyActivityMap[monthKey] || 0) + 1;
      }
    });

    const chartData = Object.entries(userActivityMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    const monthlyData = Object.entries(monthlyActivityMap)
      .map(([month, count]) => ({ month, count }))
      .sort((a, b) => {
        const [mA, yA] = a.month.split('/').map(Number);
        const [mB, yB] = b.month.split('/').map(Number);
        return (yA * 12 + mA) - (yB * 12 + mB);
      });

    return { totalActions, uniqueUsers, actionsToday, chartData, monthlyData };
  }, [logs]);

  const getActionIcon = (action: string) => {
    switch(action) {
      case 'Đăng nhập': return <LogIn size={16} className="text-blue-500" />;
      case 'Truy cập': return <Activity size={16} className="text-emerald-500" />;
      case 'Xem file': return <Eye size={16} className="text-amber-500" />;
      case 'Tải lên file': return <HardDrive size={16} className="text-purple-500" />;
      default: return <Activity size={16} className="text-slate-400" />;
    }
  };

  return (
    <div className="flex flex-col gap-8 h-full">
      {/* Header Stats */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
           <h2 className="text-3xl font-black text-gray-900 tracking-tight flex items-center gap-3">
             <div className="p-2 bg-purple-600 rounded-2xl text-white shadow-lg shadow-purple-600/20">
               <ShieldCheck size={24} />
             </div>
             HỆ THỐNG QUẢN TRỊ VIÊN
           </h2>
           <p className="text-sm text-gray-500 font-medium mt-2">Giám sát hoạt động và cấu hình nội dung cổng thông tin</p>
        </div>

        <div className="flex flex-wrap bg-slate-100 p-1.5 rounded-2xl gap-1 max-w-full">
          <button 
            onClick={() => setActiveTab('logs')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black transition-all ${activeTab === 'logs' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <Activity size={14} /> GIÁM SÁT
          </button>
          <button 
            onClick={() => setActiveTab('portal')}
            className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black transition-all ${activeTab === 'portal' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <Globe size={14} /> CỔNG THÔNG TIN
          </button>
          {canResetPassword && (
            <button
              onClick={() => setActiveTab('accounts')}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black transition-all ${activeTab === 'accounts' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
            >
              <KeyRound size={14} /> TÀI KHOẢN
            </button>
          )}
        </div>
      </div>

      {activeTab === 'logs' ? (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-5 hover:shadow-md transition-shadow">
          <div className="w-14 h-14 bg-blue-50 rounded-full flex items-center justify-center text-blue-600 shadow-inner">
            <Activity size={28} />
          </div>
          <div>
            <p className="text-[13px] font-black   text-slate-400 mb-1">Tổng hoạt động</p>
            <p className="text-3xl font-black text-slate-900 leading-none">{stats.totalActions}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-5 hover:shadow-md transition-shadow">
          <div className="w-14 h-14 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600 shadow-inner">
            <Users size={28} />
          </div>
          <div>
            <p className="text-[13px] font-black   text-slate-400 mb-1">Người dùng</p>
            <p className="text-3xl font-black text-slate-900 leading-none">{stats.uniqueUsers}</p>
          </div>
        </div>
        <div className="bg-white p-6 rounded-[2rem] border border-slate-100 shadow-sm flex items-center gap-5 hover:shadow-md transition-shadow">
          <div className="w-14 h-14 bg-purple-50 rounded-full flex items-center justify-center text-purple-600 shadow-inner">
            <Calendar size={28} />
          </div>
          <div>
            <p className="text-[13px] font-black   text-slate-400 mb-1">Hành động hôm nay</p>
            <p className="text-3xl font-black text-slate-900 leading-none">{stats.actionsToday}</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* User Activity Chart */}
        <div className="lg:col-span-2 flex flex-col bg-white rounded-[2.5rem] shadow-xl border border-slate-100 p-5 sm:p-8">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-blue-100 rounded-2xl text-blue-600"><BarChart size={18} /></div>
              <h2 className="text-sm font-black   text-slate-700">Tần suất hoạt động theo người dùng</h2>
            </div>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <ReBarChart data={stats.chartData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e3e9f1" />
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" stroke="#a3aebb" fontSize={10} width={100} />
                <ReTooltip cursor={{ fill: '#f3f6fa' }} contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {stats.chartData.map((_, i) => (
                    <Cell key={`cell-${i}`} fill={['#131a26', '#1566b8', '#f59102', '#c2382c', '#3a4658'][i % 5]} />
                  ))}
                </Bar>
              </ReBarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Monthly Trend Chart */}
        <div className="flex flex-col bg-white rounded-[2.5rem] shadow-xl border border-slate-100 p-5 sm:p-8">
          <div className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-purple-100 rounded-2xl text-purple-600"><TrendingUp size={18} /></div>
              <h2 className="text-sm font-black   text-slate-700">Xu hướng hàng tháng</h2>
            </div>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={stats.monthlyData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e9f1" />
                <XAxis dataKey="month" stroke="#a3aebb" fontSize={10} tickLine={false} axisLine={false} />
                <YAxis stroke="#a3aebb" fontSize={10} tickLine={false} axisLine={false} />
                <ReTooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }} />
                <Line type="monotone" dataKey="count" stroke="#3a4658" strokeWidth={4} dot={{ r: 4, fill: '#3a4658', strokeWidth: 2, stroke: '#fff' }} activeDot={{ r: 6 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Logs Table / Active Users */}
        <div className="lg:col-span-3 flex flex-col bg-white rounded-[2.5rem] shadow-2xl border border-slate-100 overflow-hidden">
          <div className="p-4 sm:p-8 border-b border-slate-50 flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-3">
              <div className="flex flex-wrap bg-slate-100 p-1 rounded-2xl gap-1 max-w-full">
                <button
                  onClick={() => setMonitorSubTab('timeline')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${monitorSubTab === 'timeline' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  <Clock size={14} /> NHẬT KÝ CHI TIẾT
                </button>
                <button
                  onClick={() => setMonitorSubTab('users')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${monitorSubTab === 'users' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-400 hover:text-slate-600'}`}
                >
                  <Users size={14} /> HOẠT ĐỘNG CUỐI
                </button>
              </div>
            </div>
            
            <div className="flex flex-wrap gap-3 w-full sm:w-auto">
               <div className="relative flex-1 sm:flex-none min-w-[160px]">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input 
                    type="text" 
                    placeholder="Tìm email, tên..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-9 pr-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-xs font-bold w-full sm:w-48 sm:focus:w-64 transition-all outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
               </div>
               {monitorSubTab === 'timeline' && (
                 <select 
                   value={filterAction}
                   onChange={(e) => setFilterAction(e.target.value)}
                   className="px-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-xs font-bold outline-none cursor-pointer"
                 >
                   <option value="all">Tất cả hành động</option>
                   <option value="Đăng nhập">Đăng nhập</option>
                   <option value="Truy cập">Truy cập</option>
                   <option value="Xem file">Xem file</option>
                   <option value="Tải lên file">Tải lên file</option>
                 </select>
               )}
            </div>
          </div>

          <div className="flex-1 overflow-x-auto custom-scrollbar">
            {monitorSubTab === 'timeline' ? (
              /* Điện thoại: bảng cố định độ rộng cột để phần mô tả xuống dòng, không phải vuốt ngang */
              <table className="w-full text-left table-fixed lg:table-auto">
                <thead>
                  <tr className="bg-slate-50/50 text-[13px] font-black   text-slate-400">
                    <th className="w-[58px] sm:w-28 lg:w-auto px-2 sm:px-8 py-4">Thời gian</th>
                    <th className="w-[92px] sm:w-48 lg:w-auto px-2 sm:px-8 py-4">Người dùng</th>
                    <th className="px-2 sm:px-8 py-4">Hành động</th>
                    <th className="px-3 sm:px-8 py-4 hidden lg:table-cell">Nội dung chi tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {isLoading ? (
                    Array(5).fill(0).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td colSpan={4} className="px-8 py-6"><div className="h-4 bg-slate-100 rounded w-full"></div></td>
                      </tr>
                    ))
                  ) : filteredLogs.length > 0 ? (
                    filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-2 sm:px-8 py-5 whitespace-nowrap align-top">
                          {/* Điện thoại: giờ và ngày xuống hai dòng cho cột hẹp lại */}
                          <span className="text-[13px] font-bold text-slate-400 flex flex-col sm:flex-row sm:gap-1">
                            {log.timestamp ? (
                              <>
                                <span>{(log.timestamp as Timestamp).toDate().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</span>
                                <span>{(log.timestamp as Timestamp).toDate().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}</span>
                              </>
                            ) : 'Vừa xong'}
                          </span>
                        </td>
                        <td className="px-2 sm:px-8 py-5 align-top">
                          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                            <div className="hidden sm:flex shrink-0 w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 font-bold text-[13px] ">
                              {log.userName?.[0] || 'U'}
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="text-xs font-black text-slate-800  tracking-tighter break-words">{log.userName || 'Unknown'}</span>
                              {log.userEmail && <span className="text-[13px] text-slate-400 font-bold hidden sm:block">{log.userEmail}</span>}
                            </div>
                          </div>
                        </td>
                        <td className="px-2 sm:px-8 py-5 align-top">
                           <div className="flex items-center gap-2 min-w-0">
                             <div className="p-1.5 rounded-lg bg-white shadow-sm border border-slate-100 shrink-0">
                               {getActionIcon(log.action)}
                             </div>
                             <span className="text-xs font-black   text-slate-600">{log.action}</span>
                           </div>
                           {/* Trên điện thoại cột "Nội dung" bị ẩn nên gộp xuống dưới hành động */}
                           {log.details && (
                             <p className="lg:hidden mt-1 text-[13px] font-medium text-slate-400 italic break-words">
                               {log.details}
                             </p>
                           )}
                        </td>
                        <td className="px-3 sm:px-8 py-5 hidden lg:table-cell">
                          <p className="text-[13px] font-medium text-slate-500 italic max-w-sm truncate group-hover:whitespace-normal group-hover:overflow-visible transition-all">
                            {log.details}
                          </p>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-20 text-center text-slate-300">
                        <ActivityIcon size={40} className="mx-auto mb-4 opacity-20" />
                        <p className="text-xs font-black   opacity-40">Không tìm thấy dữ liệu phù hợp</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="bg-slate-50/50 text-[13px] font-black   text-slate-400">
                    <th className="px-3 sm:px-8 py-4">Thành viên</th>
                    <th className="px-3 sm:px-8 py-4">Hoạt động cuối</th>
                    <th className="px-3 sm:px-8 py-4 hidden lg:table-cell">Nội dung chi tiết</th>
                    <th className="px-3 sm:px-8 py-4 hidden sm:table-cell">Thời điểm cuối</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {isLoading ? (
                    Array(5).fill(0).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td colSpan={4} className="px-8 py-6"><div className="h-4 bg-slate-100 rounded w-full"></div></td>
                      </tr>
                    ))
                  ) : filteredUserSummaries.length > 0 ? (
                    filteredUserSummaries.map((user) => {
                      const isUserOnline = isOnline(user.lastActive);
                      return (
                        <tr key={user.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="px-3 sm:px-8 py-5">
                            <div className="flex items-center gap-3">
                              <div className="relative shrink-0">
                                <div className="w-9 h-9 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-black text-xs  shadow-sm border border-indigo-100">
                                  {user.userName?.[0] || 'U'}
                                </div>
                                <span className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-white ${isUserOnline ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`}></span>
                              </div>
                              <div className="flex flex-col">
                                <span className="text-xs font-black text-slate-800  tracking-tighter flex items-center gap-1.5 flex-wrap">
                                  {user.userName}
                                  {isUserOnline && <span className="text-[13px] px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-600 font-bold normal-case shrink-0">Hoạt động</span>}
                                </span>
                                {user.userEmail && <span className="text-[13px] text-slate-400 font-bold break-all">{user.userEmail}</span>}
                                {/* Điện thoại: cột "Thời điểm cuối" ẩn, ghi gọn ở đây */}
                                <span className={`sm:hidden text-[12px] font-bold ${isUserOnline ? 'text-emerald-600' : 'text-slate-400'}`}>
                                  {isUserOnline ? '● Đang online' : `Hoạt động ${getRelativeTime(user.lastActive)}`} · {user.activityCount} lượt
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 sm:px-8 py-5">
                             <div className="flex items-center gap-2">
                               <div className="p-1.5 rounded-lg bg-white shadow-sm border border-slate-100">
                                 {getActionIcon(user.lastAction)}
                               </div>
                               <span className="text-xs font-black   text-slate-600">{user.lastAction}</span>
                             </div>
                          </td>
                          <td className="px-3 sm:px-8 py-5 hidden lg:table-cell">
                            <p className="text-[13px] font-medium text-slate-500 italic max-w-sm truncate">
                              {user.lastDetails}
                            </p>
                          </td>
                          <td className="px-3 sm:px-8 py-5 whitespace-nowrap hidden sm:table-cell">
                            <div className="flex flex-col gap-0.5">
                              <span className={`text-[11px] font-black  tracking-wider ${isUserOnline ? 'text-emerald-600 animate-pulse' : 'text-slate-500'}`}>
                                {isUserOnline ? '● Đang online' : `Hoạt động ${getRelativeTime(user.lastActive)}`}
                              </span>
                              <span className="text-[13px] text-slate-400 font-bold">
                                {user.lastActive ? (user.lastActive as Timestamp).toDate().toLocaleString('vi-VN', { 
                                  hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric'
                                }) : 'Không rõ'}
                              </span>
                              <span className="text-[13px] text-slate-400 font-medium italic">
                                ({user.activityCount} lượt tương tác)
                              </span>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={4} className="py-20 text-center text-slate-300">
                        <Users size={40} className="mx-auto mb-4 opacity-20" />
                        <p className="text-xs font-black   opacity-40">Không tìm thấy dữ liệu phù hợp</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  ) : activeTab === 'portal' ? (
    <PortalManager />
  ) : canResetPassword ? (
    <AccountManager logActivity={logActivity} />
  ) : (
    <PortalManager />
  )}
  </div>
);
};
