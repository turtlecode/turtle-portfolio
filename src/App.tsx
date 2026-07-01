import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  RefreshCw,
  Clock,
  Lock,
  Unlock,
  Shield,
  Coins,
  FileSpreadsheet,
  AlertCircle,
  LogOut
} from 'lucide-react';
import { Position, DailySnapshot, TradeNote } from './types';
import {
  isPortfolioConfigured,
  configurePortfolio,
  loadPublicPositions,
  loadPrivatePositions,
  savePositions,
  loadCashBalance,
  saveCashBalance,
  loadTradeNotes,
  saveTradeNotes,
  loadSnapshots,
  recordDailySnapshot,
  regenerateHistoricalSnapshots,
  updatePasswords,
  subscribeToCloudPortfolio
} from './portfolioStore';

import SetupScreen from './components/SetupScreen';
import PerformanceChart from './components/PerformanceChart';
import PortfolioTable from './components/PortfolioTable';
import AdminPanel from './components/AdminPanel';

export default function App() {
  const [configured, setConfigured] = useState(false);
  const [masterKey, setMasterKey] = useState<string | null>(null);
  const [role, setRole] = useState<'viewer' | 'admin' | null>(null);

  // Loaded database state
  const [publicPositions, setPublicPositions] = useState<Position[]>([]);
  const [decryptedPositions, setDecryptedPositions] = useState<Position[]>([]);
  const [cash, setCash] = useState<number>(0);
  const [notes, setNotes] = useState<TradeNote[]>([]);
  const [snapshots, setSnapshots] = useState<DailySnapshot[]>([]);

  // Sync / loading indicators
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  // Firestore DB sync states
  const [isDbSyncing, setIsDbSyncing] = useState(false);
  const [dbLastSyncTime, setDbLastSyncTime] = useState<Date | null>(null);
  const [dbSyncError, setDbSyncError] = useState<string | null>(null);

  // Cached value of encrypted positions to display accurate total portfolio worth when locked
  const [privateValueCache, setPrivateValueCache] = useState<number>(() => {
    return parseFloat(localStorage.getItem('portfolio_private_value_cache') || '0');
  });

  // Cached cost basis of encrypted positions to display accurate total invested value when locked
  const [privateCostCache, setPrivateCostCache] = useState<number>(() => {
    return parseFloat(localStorage.getItem('portfolio_private_cost_cache') || '0');
  });

  // Cached daily change of encrypted positions to display accurate daily change when locked
  const [privateDailyChangeCache, setPrivateDailyChangeCache] = useState<number>(() => {
    return parseFloat(localStorage.getItem('portfolio_private_daily_change_cache') || '0');
  });

  // Full details of fetched quotes
  const [quotes, setQuotes] = useState<Record<string, { price: number; change: number; changePercent: number; previousClose: number }>>(() => {
    try {
      const cached = localStorage.getItem('portfolio_quotes_details_cache');
      return cached ? JSON.parse(cached) : {};
    } catch {
      return {};
    }
  });

  // Initialize and check configuration status on mount with live Firestore synchronization
  useEffect(() => {
    // Read immediate cached data first to make sure UI loads instantly
    setPublicPositions(loadPublicPositions());
    setCash(loadCashBalance());
    setNotes(loadTradeNotes());
    setSnapshots(loadSnapshots());
    setPrivateValueCache(parseFloat(localStorage.getItem('portfolio_private_value_cache') || '0'));
    setPrivateCostCache(parseFloat(localStorage.getItem('portfolio_private_cost_cache') || '0'));
    setPrivateDailyChangeCache(parseFloat(localStorage.getItem('portfolio_private_daily_change_cache') || '0'));

    setIsDbSyncing(true);

    // Subscribe to cloud updates in Firestore
    const unsubscribe = subscribeToCloudPortfolio(
      (data) => {
        setPublicPositions(data.publicPositions);
        setCash(data.cash);
        setNotes(data.notes);
        setSnapshots(data.snapshots);
        setConfigured(data.configured);
        setIsDbSyncing(false);
        setDbLastSyncTime(new Date());
        setDbSyncError(null);

        // If user already decrypted private positions with their masterKey, re-decrypt and update state
        if (masterKey) {
          const pri = loadPrivatePositions(masterKey);
          setDecryptedPositions([...data.publicPositions, ...pri]);
        }
      },
      (err) => {
        setDbSyncError(err);
        setIsDbSyncing(false);
      }
    );

    return () => {
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masterKey]);

  // Fetch prices on load once configured and set up automatic 5-minute refreshes
  useEffect(() => {
    if (!configured) return;

    const activeList = masterKey ? decryptedPositions : publicPositions;
    if (activeList.length > 0) {
      fetchLivePrices(activeList);
    }

    // Auto-refresh every 5 minutes (300,000 ms)
    const interval = setInterval(() => {
      const currentList = masterKey ? decryptedPositions : publicPositions;
      if (currentList.length > 0) {
        fetchLivePrices(currentList);
      }
    }, 5 * 60 * 1000);

    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configured, masterKey, decryptedPositions.length, publicPositions.length]);

  const handleSetupComplete = (newMasterKey: string, newRole: 'admin') => {
    setMasterKey(newMasterKey);
    setRole(newRole);
    setConfigured(true);

    // Reload starting state
    const pub = loadPublicPositions();
    const pri = loadPrivatePositions(newMasterKey);
    const combined = [...pub, ...pri];

    setPublicPositions(pub);
    setDecryptedPositions(combined);
    setCash(loadCashBalance());
    setNotes(loadTradeNotes());
    setSnapshots(loadSnapshots());

    // Trigger price fetch for full list
    fetchLivePrices(combined);
  };

  const handleUnlock = (newMasterKey: string, newRole: 'viewer' | 'admin') => {
    setMasterKey(newMasterKey);
    setRole(newRole);

    const pub = loadPublicPositions();
    const pri = loadPrivatePositions(newMasterKey);
    const combined = [...pub, ...pri];

    setDecryptedPositions(combined);
    setNotes(loadTradeNotes());

    // Sync live prices for the full decrypted list
    fetchLivePrices(combined, newMasterKey);
  };

  const handleLock = () => {
    setMasterKey(null);
    setRole(null);
    setDecryptedPositions([]);
  };

  // Fetch live prices and update state
  const fetchLivePrices = async (activePositionsList: Position[], activeKey: string | null = masterKey) => {
    if (isSyncing) return;
    setIsSyncing(true);
    setSyncError(null);

    try {
      const tickersToFetch = ['QQQ', ...activePositionsList.map((p) => p.ticker)];
      const uniqueTickers = Array.from(new Set(tickersToFetch));

      const response = await fetch(`/api/quotes?symbols=${uniqueTickers.join(',')}`);
      if (!response.ok) {
        throw new Error('Failed to fetch quote updates from the secure proxy API.');
      }
      const data = await response.json();

      if (data && data.quotes) {
        const quotesMap = data.quotes;
        setQuotes(quotesMap);
        localStorage.setItem('portfolio_quotes_details_cache', JSON.stringify(quotesMap));

        // 1. Update public positions using the passed in fresh activePositionsList
        const currentPublicList = activeKey ? activePositionsList.slice(0, 2) : activePositionsList;
        const updatedPublic = currentPublicList.map((p) => {
          if (quotesMap[p.ticker]) {
            return { ...p, currentPrice: quotesMap[p.ticker].price };
          }
          return p;
        });
        setPublicPositions(updatedPublic);

        // 2. Update decrypted positions if active
        let finalPositionsList = updatedPublic;
        if (activeKey) {
          const updatedDecrypted = activePositionsList.map((p) => {
            if (quotesMap[p.ticker]) {
              return { ...p, currentPrice: quotesMap[p.ticker].price };
            }
            return p;
          });
          setDecryptedPositions(updatedDecrypted);
          finalPositionsList = updatedDecrypted;

          // Commit updated prices back to storage
          savePositions(updatedDecrypted, activeKey);

          // Update private positions value cache in localStorage and state
          const privVal = updatedDecrypted.slice(2).reduce((sum, p) => sum + p.quantity * p.currentPrice, 0);
          localStorage.setItem('portfolio_private_value_cache', privVal.toString());
          setPrivateValueCache(privVal);

          const privCost = updatedDecrypted.slice(2).reduce((sum, p) => sum + p.quantity * p.avgCost, 0);
          localStorage.setItem('portfolio_private_cost_cache', privCost.toString());
          setPrivateCostCache(privCost);

          const privDailyChange = updatedDecrypted.slice(2).reduce((sum, p) => {
            const q = quotesMap[p.ticker];
            return sum + (q ? p.quantity * q.change : 0);
          }, 0);
          localStorage.setItem('portfolio_private_daily_change_cache', privDailyChange.toString());
          setPrivateDailyChangeCache(privDailyChange);

          const privPrevClose = updatedDecrypted.slice(2).reduce((sum, p) => {
            const q = quotesMap[p.ticker];
            const prevClose = q ? q.previousClose : p.currentPrice;
            return sum + p.quantity * prevClose;
          }, 0);
          localStorage.setItem('portfolio_private_prev_close_value_cache', privPrevClose.toString());
        }

        // 3. Compute current total portfolio value and snap a record
        const totalPositionsValue = finalPositionsList.reduce((sum, p) => {
          const livePrice = quotesMap[p.ticker]?.price || p.currentPrice;
          return sum + p.quantity * livePrice;
        }, 0);
        
        const currentCash = loadCashBalance();
        
        // If locked (activeKey is null), finalPositionsList contains only public positions.
        // We MUST add the cached private value to accurately calculate the total portfolio value and avoid corrupting the daily snapshot history!
        const totalPortValue = totalPositionsValue + currentCash + (
          activeKey ? 0 : parseFloat(localStorage.getItem('portfolio_private_value_cache') || '0')
        );
        const qqqPrice = quotesMap['QQQ']?.price || 727.77;

        // Dynamically regenerate historical snapshots to align with today's actual values if history is empty or flatlined
        const currentSnaps = loadSnapshots();
        const hasZeroHistory = currentSnaps.length === 0 || 
                               currentSnaps.every(s => s.portfolioValue === 0) || 
                               (currentSnaps.length > 5 && currentSnaps[0].portfolioValue === 0);

        if (hasZeroHistory && totalPortValue > 0) {
          const regenerated = regenerateHistoricalSnapshots(
            publicPositions,
            activeKey ? activePositionsList.slice(2) : [],
            currentCash,
            totalPortValue,
            qqqPrice
          );
          setSnapshots(regenerated);
        } else {
          recordDailySnapshot(totalPortValue, qqqPrice);
          setSnapshots(loadSnapshots());
        }

        setLastSyncTime(new Date());
      }
    } catch (err: any) {
      console.error(err);
      setSyncError('Could not sync prices. Live feeds might be rate-limited.');
    } finally {
      setIsSyncing(false);
    }
  };

  // Admin Actions
  const handleAddPosition = (posData: { ticker: string; name: string; quantity: number; avgCost: number }) => {
    if (!masterKey || role !== 'admin') return;

    const newPosition: Position = {
      id: Math.random().toString(36).substring(2, 9),
      ticker: posData.ticker,
      name: posData.name,
      quantity: posData.quantity,
      avgCost: posData.avgCost,
      currentPrice: posData.avgCost // default price to cost basis before next fetch
    };

    const updated = [...decryptedPositions, newPosition];
    setDecryptedPositions(updated);
    
    // Save to storage
    savePositions(updated, masterKey);
    setPublicPositions(updated.slice(0, 2));

    // Update private value cache
    const privVal = updated.slice(2).reduce((sum, p) => sum + p.quantity * p.currentPrice, 0);
    localStorage.setItem('portfolio_private_value_cache', privVal.toString());
    setPrivateValueCache(privVal);

    const privCost = updated.slice(2).reduce((sum, p) => sum + p.quantity * p.avgCost, 0);
    localStorage.setItem('portfolio_private_cost_cache', privCost.toString());
    setPrivateCostCache(privCost);

    const privDailyChange = updated.slice(2).reduce((sum, p) => {
      const q = quotes[p.ticker];
      return sum + (q ? p.quantity * q.change : 0);
    }, 0);
    localStorage.setItem('portfolio_private_daily_change_cache', privDailyChange.toString());
    setPrivateDailyChangeCache(privDailyChange);

    const privPrevClose = updated.slice(2).reduce((sum, p) => {
      const q = quotes[p.ticker];
      const prevClose = q ? q.previousClose : p.currentPrice;
      return sum + p.quantity * prevClose;
    }, 0);
    localStorage.setItem('portfolio_private_prev_close_value_cache', privPrevClose.toString());

    // Force sync to fetch the new position price
    fetchLivePrices(updated);
  };

  const handleEditPosition = (id: string, updatedFields: { ticker: string; name: string; quantity: number; avgCost: number }) => {
    if (!masterKey || role !== 'admin') return;

    const updated = decryptedPositions.map((pos) => {
      if (pos.id === id) {
        return { ...pos, ...updatedFields };
      }
      return pos;
    });

    setDecryptedPositions(updated);
    savePositions(updated, masterKey);
    setPublicPositions(updated.slice(0, 2));

    // Update private value cache
    const privVal = updated.slice(2).reduce((sum, p) => sum + p.quantity * p.currentPrice, 0);
    localStorage.setItem('portfolio_private_value_cache', privVal.toString());
    setPrivateValueCache(privVal);

    const privCost = updated.slice(2).reduce((sum, p) => sum + p.quantity * p.avgCost, 0);
    localStorage.setItem('portfolio_private_cost_cache', privCost.toString());
    setPrivateCostCache(privCost);

    const privDailyChange = updated.slice(2).reduce((sum, p) => {
      const q = quotes[p.ticker];
      return sum + (q ? p.quantity * q.change : 0);
    }, 0);
    localStorage.setItem('portfolio_private_daily_change_cache', privDailyChange.toString());
    setPrivateDailyChangeCache(privDailyChange);

    const privPrevClose = updated.slice(2).reduce((sum, p) => {
      const q = quotes[p.ticker];
      const prevClose = q ? q.previousClose : p.currentPrice;
      return sum + p.quantity * prevClose;
    }, 0);
    localStorage.setItem('portfolio_private_prev_close_value_cache', privPrevClose.toString());

    fetchLivePrices(updated);
  };

  const handleDeletePosition = (id: string) => {
    if (!masterKey || role !== 'admin') return;

    const updated = decryptedPositions.filter((pos) => pos.id !== id);
    setDecryptedPositions(updated);
    savePositions(updated, masterKey);
    setPublicPositions(updated.slice(0, 2));

    // Update private value cache
    const privVal = updated.slice(2).reduce((sum, p) => sum + p.quantity * p.currentPrice, 0);
    localStorage.setItem('portfolio_private_value_cache', privVal.toString());
    setPrivateValueCache(privVal);

    const privCost = updated.slice(2).reduce((sum, p) => sum + p.quantity * p.avgCost, 0);
    localStorage.setItem('portfolio_private_cost_cache', privCost.toString());
    setPrivateCostCache(privCost);

    const privDailyChange = updated.slice(2).reduce((sum, p) => {
      const q = quotes[p.ticker];
      return sum + (q ? p.quantity * q.change : 0);
    }, 0);
    localStorage.setItem('portfolio_private_daily_change_cache', privDailyChange.toString());
    setPrivateDailyChangeCache(privDailyChange);

    const privPrevClose = updated.slice(2).reduce((sum, p) => {
      const q = quotes[p.ticker];
      const prevClose = q ? q.previousClose : p.currentPrice;
      return sum + p.quantity * prevClose;
    }, 0);
    localStorage.setItem('portfolio_private_prev_close_value_cache', privPrevClose.toString());

    fetchLivePrices(updated);
  };

  const handleUpdateCash = (newCash: number) => {
    if (!masterKey || role !== 'admin') return;
    setCash(newCash);
    saveCashBalance(newCash);

    // Record snapshot with updated cash
    const totalPosVal = decryptedPositions.reduce((sum, p) => sum + p.quantity * p.currentPrice, 0);
    const lastSnap = snapshots[snapshots.length - 1];
    const qqqPrice = lastSnap ? lastSnap.qqqPrice : 440.50;
    
    recordDailySnapshot(totalPosVal + newCash, qqqPrice);
    setSnapshots(loadSnapshots());
  };

  const handleAddNote = (content: string) => {
    if (!masterKey || role !== 'admin') return;

    const newNote: TradeNote = {
      id: Math.random().toString(36).substring(2, 9),
      timestamp: new Date().toISOString(),
      content
    };

    const updated = [newNote, ...notes];
    setNotes(updated);
    saveTradeNotes(updated);
  };

  const handleDeleteNote = (id: string) => {
    if (!masterKey || role !== 'admin') return;

    const updated = notes.filter((n) => n.id !== id);
    setNotes(updated);
    saveTradeNotes(updated);
  };

  const handleEditNote = (id: string, newContent: string) => {
    if (!masterKey || role !== 'admin') return;

    const updated = notes.map((n) => {
      if (n.id === id) {
        return { ...n, content: newContent };
      }
      return n;
    });
    setNotes(updated);
    saveTradeNotes(updated);
  };

  const handleUpdatePasswords = (newViewerPass: string, newAdminPass: string) => {
    if (!masterKey || role !== 'admin') {
      throw new Error('Unauthorized action.');
    }
    updatePasswords(masterKey, newViewerPass, newAdminPass);
  };

  // Export positions to CSV
  const handleExportCSV = () => {
    const listToExport = masterKey ? decryptedPositions : publicPositions;
    
    if (!masterKey) {
      alert('You must unlock the portfolio with a password to export full asset holdings. Exporting public positions only.');
    }

    const totalValValue = listToExport.reduce((sum, p) => sum + p.quantity * p.currentPrice, 0) + cash;

    const rows = listToExport.map((p) => {
      const val = p.quantity * p.currentPrice;
      const cost = p.quantity * p.avgCost;
      const pl = val - cost;
      const plPercent = cost > 0 ? (pl / cost) * 100 : 0;
      const weight = totalValValue > 0 ? (val / totalValValue) * 100 : 0;

      return [
        p.ticker,
        p.name,
        p.quantity,
        p.avgCost.toFixed(2),
        p.currentPrice.toFixed(2),
        pl.toFixed(2),
        plPercent.toFixed(2) + '%',
        weight.toFixed(2) + '%'
      ];
    });

    // Append cash row
    const cashWeight = totalValValue > 0 ? (cash / totalValValue) * 100 : 0;
    rows.push([
      'CASH',
      'Liquid Reserves',
      '1',
      cash.toFixed(2),
      cash.toFixed(2),
      '0.00',
      '0.00%',
      cashWeight.toFixed(2) + '%'
    ]);

    const csvContent = [
      ['Ticker', 'Name', 'Quantity', 'Avg Cost ($)', 'Current Price ($)', 'P/L ($)', 'P/L (%)', 'Portfolio Weight (%)'],
      ...rows
    ]
      .map((e) => e.map((val) => `"${val}"`).join(','))
      .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `portfolio_holdings_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Force trigger sync
  const handleManualSync = () => {
    fetchLivePrices(masterKey ? decryptedPositions : publicPositions);
  };

  // Re-generate historical performance snapshots to align perfectly with current assets and current live QQQ price
  const handleRegenerateHistory = () => {
    const currentCash = loadCashBalance();
    const totalPositionsValue = (masterKey ? decryptedPositions : publicPositions).reduce((sum, p) => {
      const livePrice = quotes[p.ticker]?.price || p.currentPrice;
      return sum + p.quantity * livePrice;
    }, 0);

    const cachedPrivateVal = parseFloat(localStorage.getItem('portfolio_private_value_cache') || '0');
    const totalPortValue = totalPositionsValue + currentCash + (
      masterKey ? 0 : cachedPrivateVal
    );

    const qqqPriceVal = quotes['QQQ']?.price || 727.77;

    const regenerated = regenerateHistoricalSnapshots(
      publicPositions,
      masterKey ? decryptedPositions.slice(2) : [],
      currentCash,
      totalPortValue,
      qqqPriceVal
    );
    setSnapshots(regenerated);
  };

  // Render Setup Screen if not configured
  if (!configured) {
    return <SetupScreen onSetupComplete={handleSetupComplete} />;
  }

  // Total Portfolio Value and Cost Basis calculation
  const totalPublicPositionsValue = publicPositions.reduce((sum, p) => sum + p.quantity * p.currentPrice, 0);
  const currentTotalValue = totalPublicPositionsValue + cash + (
    masterKey
      ? decryptedPositions.slice(2).reduce((sum, p) => sum + p.quantity * p.currentPrice, 0)
      : privateValueCache
  );

  const publicCost = publicPositions.reduce((sum, p) => sum + p.quantity * p.avgCost, 0);
  const totalInvested = publicCost + cash + (
    masterKey
      ? decryptedPositions.slice(2).reduce((sum, p) => sum + p.quantity * p.avgCost, 0)
      : privateCostCache
  );

  const totalReturnDollar = currentTotalValue - totalInvested;
  const totalReturnPercent = totalInvested > 0 ? (totalReturnDollar / totalInvested) * 100 : 0;

  // Real-time daily change calculated from quotes based on market open starting value
  const totalPublicOpenValue = publicPositions.reduce((sum, p) => {
    const q = quotes[p.ticker];
    const prevClose = q ? q.previousClose : p.currentPrice;
    return sum + p.quantity * prevClose;
  }, 0);

  const totalPrivateOpenValue = masterKey
    ? decryptedPositions.slice(2).reduce((sum, p) => {
        const q = quotes[p.ticker];
        const prevClose = q ? q.previousClose : p.currentPrice;
        return sum + p.quantity * prevClose;
      }, 0)
    : parseFloat(localStorage.getItem('portfolio_private_prev_close_value_cache') || '0');

  const totalPortfolioOpenValue = totalPublicOpenValue + totalPrivateOpenValue + cash;

  const dailyChangeDollar = currentTotalValue - totalPortfolioOpenValue;

  // Daily yield relative to the deposited / invested capital
  const dailyReturnOnInvestedPercent = totalInvested > 0 ? (dailyChangeDollar / totalInvested) * 100 : 0;

  // Daily change relative to the portfolio's total starting value today (at market open)
  const dailyReturnOnValuePercent = totalPortfolioOpenValue > 0
    ? (dailyChangeDollar / totalPortfolioOpenValue) * 100
    : 0;

  // Live QQQ information for benchmarking
  const qqqQuote = quotes['QQQ'];
  const qqqPrice = qqqQuote ? qqqQuote.price : 727.77;
  const qqqChangePercent = qqqQuote ? qqqQuote.changePercent : -1.19;

  // Find baseline snapshot representing yesterday (or previous recorded day) for fallback charts
  const todayStr = new Date().toISOString().split('T')[0];
  const historicalSnaps = snapshots.filter(s => s.date !== todayStr);
  const baselineSnap = historicalSnaps[historicalSnaps.length - 1] || snapshots[0];

  const changeDollar = dailyChangeDollar !== 0 ? dailyChangeDollar : (baselineSnap ? currentTotalValue - baselineSnap.portfolioValue : 0);
  const changePercent = dailyReturnOnValuePercent !== 0 ? dailyReturnOnValuePercent : (baselineSnap && baselineSnap.portfolioValue > 0 ? ((currentTotalValue - baselineSnap.portfolioValue) / baselineSnap.portfolioValue) * 100 : 0);

  const isUnlocked = masterKey !== null;

  return (
    <div id="dashboard-root" className="min-h-screen bg-[#060913] text-[#f8fafc] font-sans pb-16">
      
      {/* Upper Navigation / Masthead */}
      <header className="border-b border-[#141d30] bg-[#090f1e] sticky top-0 z-50 shadow-md">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-tr from-emerald-500 to-teal-500 rounded-xl shadow-lg">
              <TrendingUp className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-white leading-none">PORTFOLIO VAULT</h1>
              <span className="text-[10px] text-gray-500 font-bold tracking-widest uppercase mt-1 block">Secure Asset Matrix</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            
            {/* Cloud sync indicator */}
            <div className="flex items-center gap-1.5 bg-[#070b14] border border-[#1e293b] px-3.5 py-1.5 rounded-xl text-xs font-mono">
              <span className={`w-1.5 h-1.5 rounded-full ${isDbSyncing ? 'bg-amber-400 animate-pulse' : dbSyncError ? 'bg-rose-500 animate-ping' : 'bg-emerald-500'}`} />
              <span className="text-gray-400 font-bold">Cloud:</span>
              <span className={isDbSyncing ? 'text-amber-400' : dbSyncError ? 'text-rose-400' : 'text-emerald-400'}>
                {isDbSyncing ? 'Syncing...' : dbSyncError ? 'Error' : 'Ready'}
              </span>
            </div>

            {/* Sync status indicator */}
            <div className="flex items-center gap-2.5 bg-[#070b14] border border-[#1e293b] px-3.5 py-1.5 rounded-xl text-xs font-mono">
              <button
                onClick={handleManualSync}
                disabled={isSyncing}
                className="hover:text-emerald-400 text-gray-400 transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                title="Sync live quotes"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin text-emerald-400' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync Prices'}
              </button>
              {lastSyncTime && (
                <>
                  <span className="text-gray-600">|</span>
                  <span className="text-gray-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {lastSyncTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </>
              )}
            </div>

            {/* Locked state description */}
            {isUnlocked ? (
              <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                role === 'admin' 
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' 
                  : 'bg-blue-500/10 border-blue-500/30 text-blue-400'
              }`}>
                <Unlock className="w-3.5 h-3.5" />
                {role === 'admin' ? 'ADMIN' : 'VIEWER'} MODE
              </div>
            ) : (
              <div className="flex items-center gap-1.5 bg-amber-500/10 border border-amber-500/30 text-amber-400 px-3 py-1.5 rounded-xl text-xs font-bold">
                <Lock className="w-3.5 h-3.5 animate-pulse" />
                LOCKED
              </div>
            )}

            {/* Lock/Unlock quick control (Log Out) */}
            {isUnlocked && (
              <button
                onClick={handleLock}
                className="bg-rose-950/20 hover:bg-rose-600 border border-rose-500/30 text-rose-400 hover:text-white font-extrabold py-2 px-4 rounded-xl text-xs transition-all duration-150 cursor-pointer flex items-center gap-1.5 shadow-md"
              >
                <LogOut className="w-3.5 h-3.5" />
                Log Out
              </button>
            )}

          </div>
        </div>
      </header>

      {/* Main Body */}
      <main className="max-w-7xl mx-auto px-6 mt-8 space-y-8">
        
        {/* Errors Alert */}
        {syncError && (
          <div className="p-4 bg-amber-950/40 border border-amber-500/20 rounded-xl text-amber-300 flex items-center gap-3 text-base">
            <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {/* PORTFOLIO WORTH and PERFORMANCE OVERVIEW in a single row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          {/* Portfolio Total Value Stack */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Card 1: Portföy Değeri */}
            <div id="portfolio-worth-card" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-5 shadow-xl relative overflow-hidden">
              <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:12px_12px] opacity-10 pointer-events-none" />
              <div className="relative flex flex-col justify-between h-full">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-gray-400 font-bold tracking-widest text-[10px] uppercase">PORTFOLIO WORTH</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">
                    <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse" />
                    Live Refreshed
                  </span>
                </div>
                <h3 className="text-2xl md:text-3xl font-black tracking-tight text-white font-mono leading-none">
                  {currentTotalValue.toLocaleString(undefined, { style: 'currency', currency: 'USD' })}
                </h3>
                <div className="flex items-center gap-4 text-xs font-mono mt-3 pt-3 border-t border-[#1e293b]/60">
                  <div className="flex-1">
                    <p className="text-gray-500 font-bold text-[9px] uppercase">Cash Reserves</p>
                    <p className="text-indigo-400 font-black mt-0.5">{cash.toLocaleString(undefined, { style: 'currency', currency: 'USD' })}</p>
                  </div>
                  <div className="w-px h-6 bg-[#1e293b]" />
                  <div className="flex-1">
                    <p className="text-gray-500 font-bold text-[9px] uppercase">Market Assets</p>
                    <p className="text-gray-300 font-extrabold mt-0.5">{(currentTotalValue - cash).toLocaleString(undefined, { style: 'currency', currency: 'USD' })}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Yatırım ve Toplam Getiri */}
            <div id="portfolio-invested-card" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-5 shadow-xl relative overflow-hidden">
              <div className="relative flex flex-col justify-between h-full">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-gray-400 font-bold tracking-widest text-[10px] uppercase">INVESTED CAPITAL & RETURN</span>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-gray-500 font-bold text-[9px] uppercase">Total Invested</p>
                    <p className="text-lg font-extrabold font-mono text-gray-200 mt-1">
                      {totalInvested.toLocaleString(undefined, { style: 'currency', currency: 'USD' })}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500 font-bold text-[9px] uppercase">Total Return (ROI)</p>
                    <p className={`text-lg font-black font-mono mt-1 ${totalReturnDollar >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {totalReturnDollar >= 0 ? '+' : ''}{totalReturnDollar.toLocaleString(undefined, { style: 'currency', currency: 'USD' })}
                      <span className="text-xs font-extrabold block mt-0.5">({totalReturnPercent >= 0 ? '+' : ''}{totalReturnPercent.toFixed(2)}%)</span>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Günlük Getiri Oranları */}
            <div id="portfolio-daily-yield-card" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-5 shadow-xl relative overflow-hidden">
              <div className="relative flex flex-col justify-between h-full">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-gray-400 font-bold tracking-widest text-[10px] uppercase">DAILY PERFORMANCE YIELD</span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    dailyChangeDollar >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                  }`}>
                    {dailyChangeDollar >= 0 ? '+' : ''}{dailyChangeDollar.toLocaleString(undefined, { style: 'currency', currency: 'USD' })}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-1">
                  <div className="p-2 bg-[#070b14]/50 rounded-xl border border-[#1e293b]/40">
                    <p className="text-gray-500 font-bold text-[9px] uppercase tracking-tight leading-normal">Yield on Invested Capital</p>
                    <p className={`text-sm md:text-base font-black font-mono mt-1 ${dailyReturnOnInvestedPercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {dailyReturnOnInvestedPercent >= 0 ? '+' : ''}{dailyReturnOnInvestedPercent.toFixed(3)}%
                    </p>
                  </div>
                  <div className="p-2 bg-[#070b14]/50 rounded-xl border border-[#1e293b]/40">
                    <p className="text-gray-500 font-bold text-[9px] uppercase tracking-tight leading-normal">Daily Return on Portfolio</p>
                    <p className={`text-sm md:text-base font-black font-mono mt-1 ${dailyReturnOnValuePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {dailyReturnOnValuePercent >= 0 ? '+' : ''}{dailyReturnOnValuePercent.toFixed(3)}%
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 4: QQQ Endeks Benchmark */}
            <div id="qqq-benchmark-card" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-4 shadow-xl relative overflow-hidden">
              <div className="relative flex items-center justify-between h-full">
                <div>
                  <p className="text-gray-400 font-bold tracking-widest text-[10px] uppercase">BENCHMARK: QQQ INDEX</p>
                  <p className="text-[10px] text-gray-500 mt-0.5">Invesco QQQ Trust ETF</p>
                </div>
                <div className="text-right">
                  <p className="text-base font-black font-mono text-gray-200">{qqqPrice.toLocaleString(undefined, { style: 'currency', currency: 'USD' })}</p>
                  <p className={`text-xs font-black font-mono mt-0.5 ${qqqChangePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {qqqChangePercent >= 0 ? '+' : ''}{qqqChangePercent.toFixed(2)}%
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Performance Overview Line/Bar Chart */}
          <div className="lg:col-span-7 flex flex-col justify-stretch">
            <PerformanceChart 
              snapshots={snapshots} 
              onRegenerateHistory={handleRegenerateHistory} 
              todayPortfolioReturn={dailyReturnOnValuePercent}
              todayQQQReturn={qqqChangePercent}
            />
          </div>
        </div>

        {/* 2. Portfolio holdings table */}
        <PortfolioTable
          publicPositions={publicPositions}
          decryptedPositions={decryptedPositions}
          cash={cash}
          isUnlocked={isUnlocked}
          activeRole={role}
          onUnlock={handleUnlock}
          onLock={handleLock}
          onExportCSV={handleExportCSV}
          privateValueCache={privateValueCache}
          quotes={quotes}
        />

        {/* 3. Notes Section (Appears only after successful viewer or admin password entry) */}
        {isUnlocked && (
          <section id="unlocked-read-only-notes-feed" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-6 shadow-xl animate-[fadeIn_0.5s_ease-out]">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#1e293b]">
              <div>
                <h3 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <Clock className="w-5 h-5 text-amber-400" />
                  Portfolio Trade log
                </h3>
                <p className="text-gray-400 text-sm mt-0.5">
                  Chronological log of portfolio updates, trade adjustments, and target asset rebalancing.
                </p>
              </div>
              <span className="text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20 px-2.5 py-1 rounded-full font-bold uppercase tracking-wider">
                Read Only Feed
              </span>
            </div>

            <div className="space-y-4 max-h-[350px] overflow-y-auto pr-2">
              {notes.length === 0 ? (
                <p className="text-gray-500 text-center py-6 text-base italic">No trade log notes recorded.</p>
              ) : (
                notes.map((note) => (
                  <div key={note.id} className="p-4 bg-[#070b14]/75 border border-[#1e293b] rounded-xl">
                    <p className="text-gray-200 text-base leading-relaxed break-words font-medium">
                      {note.content}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-gray-500 font-mono mt-2 font-medium">
                      <Clock className="w-3.5 h-3.5 text-gray-600" />
                      {new Date(note.timestamp).toLocaleString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* 4. Secure Admin Panel (renders only for authenticated admin password) */}
        {isUnlocked && role === 'admin' && (
          <div className="border-t border-[#141d30] pt-8 animate-[fadeIn_0.5s_ease-out]">
            <div className="flex items-center gap-2 mb-2 text-emerald-400 text-sm font-semibold uppercase tracking-wider">
              <Shield className="w-4 h-4" /> MASTER PORTFOLIO OVERSEER
            </div>
            <h2 className="text-3xl font-black tracking-tight text-white mb-2">
              Administrator Controls
            </h2>
            <p className="text-gray-400 text-base leading-relaxed mb-6 max-w-2xl">
              Add new assets, modify target weights, edit raw cost basis configurations, and publish timestamped notes regarding rebalancing procedures.
            </p>

            <AdminPanel
              positions={decryptedPositions}
              cash={cash}
              notes={notes}
              onAddPosition={handleAddPosition}
              onEditPosition={handleEditPosition}
              onDeletePosition={handleDeletePosition}
              onUpdateCash={handleUpdateCash}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onEditNote={handleEditNote}
              onUpdatePasswords={handleUpdatePasswords}
            />
          </div>
        )}

      </main>

      {/* Footer */}
      <footer className="mt-20 border-t border-[#141d30] py-8 text-center text-gray-500 text-sm max-w-7xl mx-auto px-6">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 Portfolio Share. Secured with browser-local AES-256 wrapping. All rights reserved.</p>
          <p className="flex items-center gap-1">
            <Shield className="w-4 h-4 text-emerald-500" /> Fully Encrypted Client Context
          </p>
        </div>
      </footer>

    </div>
  );
}
