import React, { useState } from 'react';
import { Lock, Unlock, Eye, EyeOff, ShieldAlert, Download, Youtube } from 'lucide-react';
import { Position } from '../types';
import { authenticatePassword } from '../portfolioStore';

interface PortfolioTableProps {
  publicPositions: Position[];
  decryptedPositions: Position[];
  cash: number;
  isUnlocked: boolean;
  activeRole: 'viewer' | 'admin' | null;
  onUnlock: (masterKey: string, role: 'viewer' | 'admin') => void;
  onLock: () => void;
  onExportCSV: () => void;
  privateValueCache: number;
  quotes: Record<string, { price: number; change: number; changePercent: number; previousClose: number }>;
}

export default function PortfolioTable({
  publicPositions,
  decryptedPositions,
  cash,
  isUnlocked,
  activeRole,
  onUnlock,
  onLock,
  onExportCSV,
  privateValueCache,
  quotes
}: PortfolioTableProps) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);
  const [showPass, setShowPass] = useState(false);

  // Compute portfolio values
  const totalPublicPositionsValue = publicPositions.reduce((sum, p) => sum + (p.quantity * p.currentPrice), 0);
  const totalPortfolioValue = totalPublicPositionsValue + cash + (
    isUnlocked
      ? decryptedPositions.slice(2).reduce((sum, p) => sum + (p.quantity * p.currentPrice), 0)
      : privateValueCache
  );

  // Enhance positions with computed statistics
  const visiblePositions = isUnlocked ? decryptedPositions : publicPositions;
  const processedPositions = visiblePositions.map(p => {
    const value = p.quantity * p.currentPrice;
    const costBasis = p.quantity * p.avgCost;
    const pl = value - costBasis;
    const plPercent = costBasis > 0 ? (pl / costBasis) * 100 : 0;
    const weight = totalPortfolioValue > 0 ? (value / totalPortfolioValue) * 100 : 0;

    // Daily change calculation using quotes
    const quote = quotes[p.ticker];
    const dailyPl = quote ? p.quantity * quote.change : 0;
    const dailyPlPercent = quote ? quote.changePercent : 0;

    return {
      ...p,
      value,
      costBasis,
      pl,
      plPercent,
      weight,
      dailyPl,
      dailyPlPercent
    };
  });

  // Sort positions by allocation weight in descending order
  const sortedPositions = [...processedPositions].sort((a, b) => b.weight - a.weight);

  const cashWeight = totalPortfolioValue > 0 ? (cash / totalPortfolioValue) * 100 : 0;

  // Calculate the total daily P/L of the entire portfolio
  const visibleDailyPl = processedPositions.reduce((sum, p) => sum + p.dailyPl, 0);
  const totalDailyPl = visibleDailyPl + (isUnlocked ? 0 : parseFloat(localStorage.getItem('portfolio_private_daily_change_cache') || '0'));
  const portfolioOpenValue = totalPortfolioValue - totalDailyPl;
  const totalDailyPlPercent = portfolioOpenValue > 0 ? (totalDailyPl / portfolioOpenValue) * 100 : 0;

  const handleSubmitPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Password is required');
      triggerShake();
      return;
    }

    const auth = authenticatePassword(password);
    if (auth) {
      setError('');
      setPassword('');
      onUnlock(auth.masterKey, auth.role);
    } else {
      setError('Incorrect password, please try again');
      triggerShake();
    }
  };

  const triggerShake = () => {
    setShake(true);
    setTimeout(() => setShake(false), 400);
  };

  const formatCurrency = (val: number) => {
    return `$${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatPercent = (val: number) => {
    return `${val > 0 ? '+' : ''}${val.toFixed(2)}%`;
  };

  return (
    <div id="portfolio-table-section" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl shadow-xl overflow-hidden font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 border-b border-[#1e293b] bg-[#090f1e]">
        <div>
          <h2 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2">
            Asset Holdings
            {isUnlocked ? (
              <span className={`text-xs px-2.5 py-1 rounded-full font-semibold border ${
                activeRole === 'admin' 
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' 
                  : 'bg-blue-500/10 text-blue-400 border-blue-500/25'
              }`}>
                {activeRole === 'admin' ? 'ADMIN ACCESS' : 'VIEWER ACCESS'}
              </span>
            ) : (
              <span className="text-xs px-2.5 py-1 rounded-full font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/25 flex items-center gap-1">
                <Lock className="w-3 h-3" /> SECURED
              </span>
            )}
          </h2>
          <p className="text-gray-400 text-base mt-1">
            Current holdings and weights. Total value includes cash balance.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={onExportCSV}
            className="flex items-center gap-2 bg-[#070b14] hover:bg-[#111a31] border border-[#1e293b] text-gray-200 hover:text-white font-semibold py-2.5 px-4 rounded-xl transition-all duration-150 text-base cursor-pointer"
          >
            <Download className="w-5 h-5 text-gray-400" /> Export CSV
          </button>

          {isUnlocked && (
            <button
              onClick={onLock}
              className="flex items-center gap-2 bg-rose-950/40 hover:bg-rose-900/50 border border-rose-500/30 text-rose-300 hover:text-rose-200 font-semibold py-2.5 px-4 rounded-xl transition-all duration-150 text-base cursor-pointer"
            >
              <Lock className="w-4 h-4" /> Lock Vault
            </button>
          )}
        </div>
      </div>

      {/* Grid Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[800px]">
          <thead>
            <tr className="border-b border-[#141d30] bg-[#090f1e]/50">
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase">TICKER</th>
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase">NAME</th>
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase text-right">QUANTITY</th>
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase text-right">AVG COST</th>
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase text-right">CURRENT PRICE</th>
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase text-right">P/L</th>
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase text-right">DAILY P/L</th>
              <th className="py-4 px-6 text-sm font-bold text-gray-400 tracking-wider uppercase text-right">ALLOCATION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#141d30]">
            {/* Sorted Positions List */}
            {sortedPositions.map((pos) => (
              <tr key={pos.id} className="hover:bg-[#111a31]/30 transition-colors">
                <td className="py-5 px-6 font-mono text-xl font-black text-white">{pos.ticker}</td>
                <td className="py-5 px-6 text-gray-200 text-lg font-medium">{pos.name}</td>
                <td className="py-5 px-6 font-mono text-lg font-bold text-gray-300 text-right">{pos.quantity.toLocaleString()}</td>
                <td className="py-5 px-6 font-mono text-lg font-semibold text-gray-400 text-right">{formatCurrency(pos.avgCost)}</td>
                <td className="py-5 px-6 font-mono text-lg font-bold text-gray-200 text-right">{formatCurrency(pos.currentPrice)}</td>
                <td className="py-5 px-6 text-right font-mono text-lg font-black">
                  <div className={pos.pl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {formatCurrency(pos.pl)}
                  </div>
                  <div className={`text-sm font-bold ${pos.plPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {formatPercent(pos.plPercent)}
                  </div>
                </td>
                <td className="py-5 px-6 text-right font-mono text-lg font-black">
                  <div className={pos.dailyPl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                    {pos.dailyPl >= 0 ? '+' : ''}{formatCurrency(pos.dailyPl)}
                  </div>
                  <div className={`text-sm font-bold ${pos.dailyPlPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                    ({pos.dailyPlPercent >= 0 ? '+' : ''}{pos.dailyPlPercent.toFixed(2)}%)
                  </div>
                </td>
                <td className="py-5 px-6 font-mono text-lg font-black text-blue-400 text-right">{pos.weight.toFixed(1)}%</td>
              </tr>
            ))}

            {/* Locked / Inline Password Decryption Row */}
            {!isUnlocked && (
              <tr>
                <td colSpan={8} className="p-0 border-t border-[#1e293b]">
                  <div className="bg-gradient-to-b from-[#090f1e]/40 to-[#0d1527] py-10 px-6 flex flex-col items-center justify-center text-center">
                    <div className="max-w-md w-full bg-[#070b14]/95 border border-[#1e293b] rounded-2xl p-6 shadow-2xl relative my-2">
                      <div className="absolute -top-6 left-1/2 -translate-x-1/2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-full shadow-lg">
                        <Lock className="w-5 h-5 text-amber-400 animate-pulse" />
                      </div>
                      
                      <h3 className="text-lg font-black text-white mt-4 mb-2 tracking-tight">Portfolio Holdings Locked</h3>
                      <p className="text-gray-400 text-xs mb-5">
                        Enter password to unblur and decrypt remaining asset positions in active memory.
                      </p>

                      <form onSubmit={handleSubmitPassword} className={`space-y-4 ${shake ? 'animate-shake' : ''}`}>
                        <div className="relative">
                          <input
                            type={showPass ? 'text' : 'password'}
                            placeholder="Enter password..."
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-[#0d1527] border border-[#1e293b] rounded-xl pl-4 pr-12 py-3 text-base text-white placeholder-gray-500 focus:outline-none focus:border-amber-500 transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPass(!showPass)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-300"
                          >
                            {showPass ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                          </button>
                        </div>

                        {error && (
                          <div className="flex items-center gap-2 text-rose-400 text-xs font-semibold justify-center bg-rose-950/20 py-2 px-3 border border-rose-500/10 rounded-lg">
                            <ShieldAlert className="w-4 h-4 flex-shrink-0" /> {error}
                          </div>
                        )}

                        <button
                          type="submit"
                          className="w-full bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-white font-extrabold py-2.5 px-4 rounded-xl transition-all duration-150 shadow-lg active:scale-[0.98] cursor-pointer text-sm"
                        >
                          Decrypt Vault
                        </button>
                      </form>

                      {/* YouTube Password Guidance */}
                      <div className="mt-6 pt-5 border-t border-[#1e293b]/80 text-center">
                        <p className="text-[11px] font-black text-rose-400 uppercase tracking-widest mb-2 flex items-center justify-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                          How to Get the Password?
                        </p>
                        <p className="text-gray-400 text-[11px] leading-relaxed mb-4 max-w-sm mx-auto">
                          To unblur the portfolio, reveal hidden lot numbers, and view the trade logs, you can obtain the password by joining the channel via the link below and checking the members-only community post:
                        </p>
                        <a
                          href="https://www.youtube.com/channel/UChc8lo6K1HPM4_WDjsMSH6g/join"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 text-white font-extrabold px-4 py-2 rounded-xl text-xs transition-all shadow-md hover:shadow-rose-600/10 active:scale-[0.97] cursor-pointer"
                        >
                          <Youtube className="w-4 h-4 text-white" />
                          Join Channel & Get Password
                        </a>
                      </div>
                    </div>
                  </div>
                </td>
              </tr>
            )}

            {/* Cash Row (Always visible in clear text) */}
            <tr className="bg-[#090f1e]/40 hover:bg-[#111a31]/20 font-sans">
              <td className="py-5 px-6 font-mono text-xl font-black text-indigo-400">CASH</td>
              <td className="py-5 px-6 text-gray-200 text-lg font-semibold">Liquid Reserves</td>
              <td className="py-5 px-6 text-right text-gray-400 font-medium font-mono text-lg">—</td>
              <td className="py-5 px-6 text-right text-gray-400 font-medium font-mono text-lg">—</td>
              <td className="py-5 px-6 text-right text-gray-400 font-medium font-mono text-lg">—</td>
              <td className="py-5 px-6 font-mono text-lg font-bold text-indigo-400 text-right">{formatCurrency(cash)}</td>
              <td className="py-5 px-6 text-right font-mono text-lg font-bold text-gray-400">—</td>
              <td className="py-5 px-6 font-mono text-lg font-black text-blue-400 text-right">{cashWeight.toFixed(1)}%</td>
            </tr>

            {/* Total Row */}
            <tr className="bg-[#090f1e] font-sans border-t border-[#1e293b]">
              <td className="py-6 px-6 text-xl font-black text-white">TOTAL</td>
              <td className="py-6 px-6 text-gray-400 text-base font-semibold">Net Portfolio Worth</td>
              <td className="py-6 px-6 text-right font-mono text-lg">—</td>
              <td className="py-6 px-6 text-right font-mono text-lg">—</td>
              <td className="py-6 px-6 text-right font-mono text-lg">—</td>
              <td className="py-6 px-6 font-mono text-xl font-extrabold text-emerald-400 text-right">{formatCurrency(totalPortfolioValue)}</td>
              <td className="py-6 px-6 text-right font-mono text-lg font-black">
                <div className={totalDailyPl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  {totalDailyPl >= 0 ? '+' : ''}{formatCurrency(totalDailyPl)}
                </div>
                <div className={`text-sm font-bold ${totalDailyPlPercent >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {formatPercent(totalDailyPlPercent)}
                </div>
              </td>
              <td className="py-6 px-6 font-mono text-lg font-black text-blue-400 text-right">100.0%</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
