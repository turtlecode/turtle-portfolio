import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import { DailySnapshot } from '../types';
import { TrendingUp, RefreshCw } from 'lucide-react';

interface PerformanceChartProps {
  snapshots: DailySnapshot[];
  onRegenerateHistory?: () => void;
  todayPortfolioReturn: number;
  todayQQQReturn: number;
}

export type TimeframeType = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';

export default function PerformanceChart({
  snapshots,
  onRegenerateHistory,
  todayPortfolioReturn,
  todayQQQReturn
}: PerformanceChartProps) {
  const [timeframe, setTimeframe] = useState<TimeframeType>('Monthly');

  // Filter and re-index snapshots based on chosen timeframe
  const filteredSnapshots = useMemo(() => {
    if (!snapshots || snapshots.length === 0) return [];

    const latest = snapshots[snapshots.length - 1];
    const todayStrEn = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

    if (timeframe === 'Daily') {
      return [{
        date: todayStrEn,
        portfolioReturnPercent: Math.round(todayPortfolioReturn * 1000) / 1000,
        qqqReturnPercent: Math.round(todayQQQReturn * 1000) / 1000,
        portfolioValue: latest?.portfolioValue || 0,
        qqqPrice: latest?.qqqPrice || 0,
      }];
    }

    if (timeframe === 'Weekly') {
      const len = snapshots.length;
      const sevenDaysAgo = snapshots[Math.max(0, len - 8)] || snapshots[0];
      
      const portReturn = sevenDaysAgo && sevenDaysAgo.portfolioValue > 0
        ? ((latest.portfolioValue - sevenDaysAgo.portfolioValue) / sevenDaysAgo.portfolioValue) * 100
        : 0;
      const qqqReturn = sevenDaysAgo && sevenDaysAgo.qqqPrice > 0
        ? ((latest.qqqPrice - sevenDaysAgo.qqqPrice) / sevenDaysAgo.qqqPrice) * 100
        : 0;

      return [{
        date: 'Last 1 Week',
        portfolioReturnPercent: Math.round(portReturn * 1000) / 1000,
        qqqReturnPercent: Math.round(qqqReturn * 1000) / 1000,
        portfolioValue: latest?.portfolioValue || 0,
        qqqPrice: latest?.qqqPrice || 0,
      }];
    }

    if (timeframe === 'Monthly') {
      const len = snapshots.length;
      const thirtyDaysAgo = snapshots[Math.max(0, len - 31)] || snapshots[0];
      
      const portReturn = thirtyDaysAgo && thirtyDaysAgo.portfolioValue > 0
        ? ((latest.portfolioValue - thirtyDaysAgo.portfolioValue) / thirtyDaysAgo.portfolioValue) * 100
        : 0;
      const qqqReturn = thirtyDaysAgo && thirtyDaysAgo.qqqPrice > 0
        ? ((latest.qqqPrice - thirtyDaysAgo.qqqPrice) / thirtyDaysAgo.qqqPrice) * 100
        : 0;

      return [{
        date: 'Last 1 Month',
        portfolioReturnPercent: Math.round(portReturn * 1000) / 1000,
        qqqReturnPercent: Math.round(qqqReturn * 1000) / 1000,
        portfolioValue: latest?.portfolioValue || 0,
        qqqPrice: latest?.qqqPrice || 0,
      }];
    }

    if (timeframe === 'Yearly') {
      const len = snapshots.length;
      const oneYearAgo = snapshots[Math.max(0, len - 366)] || snapshots[0];
      
      const portReturn = oneYearAgo && oneYearAgo.portfolioValue > 0
        ? ((latest.portfolioValue - oneYearAgo.portfolioValue) / oneYearAgo.portfolioValue) * 100
        : 0;
      const qqqReturn = oneYearAgo && oneYearAgo.qqqPrice > 0
        ? ((latest.qqqPrice - oneYearAgo.qqqPrice) / oneYearAgo.qqqPrice) * 100
        : 0;

      return [{
        date: 'Last 1 Year',
        portfolioReturnPercent: Math.round(portReturn * 1000) / 1000,
        qqqReturnPercent: Math.round(qqqReturn * 1000) / 1000,
        portfolioValue: latest?.portfolioValue || 0,
        qqqPrice: latest?.qqqPrice || 0,
      }];
    }

    return [];
  }, [snapshots, timeframe, todayPortfolioReturn, todayQQQReturn]);

  // Format the date label for X-Axis (e.g., "Jul 01")
  const formatDateLabel = (dateStr: string) => {
    return dateStr;
  };

  const formatPercent = (val: number) => {
    return `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
  };

  const latestSnapshot = filteredSnapshots[filteredSnapshots.length - 1];

  // Custom Tooltip Component
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const dateStr = payload[0].payload.date;
      const portfolioVal = payload[0].payload.portfolioValue;
      const qqqPrice = payload[0].payload.qqqPrice;
      const portReturn = payload[0].payload.portfolioReturnPercent;
      const qqqReturn = payload[0].payload.qqqReturnPercent;

      return (
        <div id="chart-tooltip" className="bg-[#0b111e]/95 border border-[#1e293b] rounded-xl p-4 shadow-2xl backdrop-blur-md">
          <p className="text-gray-400 text-xs font-mono mb-2">{dateStr}</p>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-6">
              <span className="flex items-center gap-1.5 text-sm font-medium text-gray-200">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                My Portfolio
              </span>
              <span className={`text-sm font-bold font-mono ${portReturn >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {formatPercent(portReturn)} (${portfolioVal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
              </span>
            </div>
            <div className="flex items-center justify-between gap-6">
              <span className="flex items-center gap-1.5 text-sm font-medium text-gray-200">
                <span className="w-2 h-2 rounded-full bg-blue-400" />
                QQQ (Nasdaq-100)
              </span>
              <span className={`text-sm font-bold font-mono ${qqqReturn >= 0 ? 'text-blue-400' : 'text-rose-400'}`}>
                {formatPercent(qqqReturn)} (${qqqPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
              </span>
            </div>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div id="performance-chart-section" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-6 shadow-xl relative">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold uppercase tracking-wider mb-1">
            <TrendingUp className="w-4 h-4" /> PERFORMANCE OVERVIEW
          </div>
          <h2 className="text-2xl md:text-3xl font-extrabold tracking-tight text-white">
            Portfolio vs. QQQ Returns
          </h2>
        </div>

        {/* Control and selection tabs */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Timeframe Select */}
          <div className="flex bg-[#070b14] border border-[#1e293b] rounded-xl p-1">
            {(['Daily', 'Weekly', 'Monthly', 'Yearly'] as TimeframeType[]).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all duration-150 cursor-pointer ${
                  timeframe === tf
                    ? 'bg-emerald-600 text-white shadow-md'
                    : 'text-gray-400 hover:text-gray-200 hover:bg-[#111a31]/40'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Re-align History Button */}
          {onRegenerateHistory && (
            <button
              onClick={onRegenerateHistory}
              className="bg-[#070b14] hover:bg-[#111a31]/80 border border-[#1e293b] text-gray-300 hover:text-emerald-400 px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-150 flex items-center gap-1 cursor-pointer"
              title="Regenerate historical snapshots using current assets"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Re-align History
            </button>
          )}

          {latestSnapshot && (
            <div className="flex items-center gap-4 bg-[#070b14] border border-[#1e293b] px-3 py-1.5 rounded-xl text-xs font-mono">
              <div>
                <span className="text-gray-500 uppercase font-semibold text-[9px] block">Portf. Ret</span>
                <span className={`font-bold ${latestSnapshot.portfolioReturnPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {formatPercent(latestSnapshot.portfolioReturnPercent)}
                </span>
              </div>
              <div className="w-px h-5 bg-[#1e293b]" />
              <div>
                <span className="text-gray-500 uppercase font-semibold text-[9px] block">QQQ Ret</span>
                <span className={`font-bold ${latestSnapshot.qqqReturnPercent >= 0 ? 'text-blue-400' : 'text-rose-400'}`}>
                  {formatPercent(latestSnapshot.qqqReturnPercent)}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="h-[280px] md:h-[350px] w-full">
        {filteredSnapshots.length === 0 ? (
          <div className="h-full flex items-center justify-center text-gray-500">
            No performance history recorded yet.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filteredSnapshots} margin={{ top: 10, right: 10, left: -20, bottom: 5 }} barGap={12}>
              <CartesianGrid strokeDasharray="3 3" stroke="#141d2f" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatDateLabel}
                stroke="#475569"
                tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                dy={10}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                stroke="#475569"
                tickFormatter={(tick) => `${tick >= 0 ? '+' : ''}${tick}%`}
                tick={{ fill: '#64748b', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                dx={-5}
                axisLine={false}
                tickLine={false}
                domain={[
                  (dataMin) => {
                    if (dataMin >= 0) return 0;
                    return Math.floor(dataMin * 1.1 * 10) / 10;
                  },
                  (dataMax) => {
                    if (dataMax <= 0) return 0;
                    return Math.ceil(dataMax * 1.1 * 10) / 10;
                  }
                ]}
              />
              <Tooltip content={<CustomTooltip />} />
              <Legend
                verticalAlign="top"
                height={36}
                iconType="circle"
                wrapperStyle={{ color: '#94a3b8', fontSize: '12px', fontWeight: 500 }}
              />
              <Bar
                name="My Portfolio (%)"
                dataKey="portfolioReturnPercent"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
                barSize={36}
              />
              <Bar
                name="QQQ Return (%)"
                dataKey="qqqReturnPercent"
                fill="#3b82f6"
                radius={[4, 4, 0, 0]}
                barSize={36}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
