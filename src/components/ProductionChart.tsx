import React from 'react';
import { 
  AreaChart, 
  Area, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell
} from 'recharts';

const data = [
  { name: '00:00', load: 450 },
  { name: '02:00', load: 420 },
  { name: '04:00', load: 400 },
  { name: '06:00', load: 580 },
  { name: '08:00', load: 720 },
  { name: '10:00', load: 710 },
  { name: '12:00', load: 680 },
  { name: '14:00', load: 700 },
  { name: '16:00', load: 720 },
  { name: '18:00', load: 720 },
  { name: '20:00', load: 650 },
  { name: '22:00', load: 500 },
];

export const DailyLoadChart: React.FC = () => {
  return (
    <div className="w-full h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="colorLoad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#141a1a" stopOpacity={0.3}/>
              <stop offset="95%" stopColor="#141a1a" stopOpacity={0}/>
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e3e8e7" />
          <XAxis 
            dataKey="name" 
            axisLine={false} 
            tickLine={false} 
            tick={{fontSize: 10, fontWeight: 700, fill: '#a5aead'}}
            dy={10}
          />
          <YAxis 
            axisLine={false} 
            tickLine={false} 
            tick={{fontSize: 10, fontWeight: 700, fill: '#a5aead'}}
          />
          <Tooltip 
            contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)', fontSize: '12px', fontWeight: 700 }}
          />
          <Area 
            type="monotone" 
            dataKey="load" 
            stroke="#141a1a" 
            strokeWidth={3}
            fillOpacity={1} 
            fill="url(#colorLoad)" 
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

const monthlyData = [
  { month: 'T1', value: 120 },
  { month: 'T2', value: 150 },
  { month: 'T3', value: 180 },
  { month: 'T4', value: 140 },
  { month: 'T5', value: 160 },
  { month: 'T6', value: 200 },
  { month: 'T7', value: 210 },
  { month: 'T8', value: 190 },
  { month: 'T9', value: 170 },
  { month: 'T10', value: 130 },
  { month: 'T11', value: 110 },
  { month: 'T12', value: 100 },
];

export const MonthlyProductionChart: React.FC = () => {
  return (
    <div className="w-full h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={monthlyData}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.05)" />
          <XAxis 
            dataKey="month" 
            axisLine={false} 
            tickLine={false} 
            tick={{fontSize: 10, fontWeight: 700, fill: 'rgba(255,255,255,0.3)'}}
            dy={10}
          />
          <YAxis 
            axisLine={false} 
            tickLine={false} 
            tick={{fontSize: 10, fontWeight: 700, fill: 'rgba(255,255,255,0.3)'}}
          />
          <Tooltip 
            cursor={{fill: 'rgba(255,255,255,0.05)'}}
            contentStyle={{ backgroundColor: '#141a1a', borderRadius: '12px', border: 'none', color: '#fff', fontSize: '12px' }}
          />
          <Bar dataKey="value" radius={[6, 6, 0, 0]}>
            {monthlyData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={index === 6 ? '#141a1a' : 'rgba(255,255,255,0.1)'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
