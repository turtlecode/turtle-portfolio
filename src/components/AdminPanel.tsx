import React, { useState, useEffect } from 'react';
import { PlusCircle, Edit, Trash2, Coins, BookOpen, Clock, AlertTriangle, X, Lock } from 'lucide-react';
import { Position, TradeNote } from '../types';

interface AdminPanelProps {
  positions: Position[];
  cash: number;
  notes: TradeNote[];
  onAddPosition: (pos: { ticker: string; name: string; quantity: number; avgCost: number }) => void;
  onEditPosition: (id: string, updated: { ticker: string; name: string; quantity: number; avgCost: number }) => void;
  onDeletePosition: (id: string) => void;
  onUpdateCash: (cash: number) => void;
  onAddNote: (content: string) => void;
  onDeleteNote: (id: string) => void;
  onEditNote: (id: string, newContent: string) => void;
  onUpdatePasswords: (newViewerPass: string, newAdminPass: string) => void;
}

export default function AdminPanel({
  positions,
  cash,
  notes,
  onAddPosition,
  onEditPosition,
  onDeletePosition,
  onUpdateCash,
  onAddNote,
  onDeleteNote,
  onEditNote,
  onUpdatePasswords
}: AdminPanelProps) {
  // Cash form state
  const [cashInput, setCashInput] = useState(cash.toString());

  // Position form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ticker, setTicker] = useState('');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [avgCost, setAvgCost] = useState('');
  const [liveValue, setLiveValue] = useState(0);

  // Notes state
  const [noteContent, setNoteContent] = useState('');

  // Confirmation states for deletions
  const [confirmDeletePosId, setConfirmDeletePosId] = useState<string | null>(null);
  const [confirmDeleteNoteId, setConfirmDeleteNoteId] = useState<string | null>(null);

  // Notes editing state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteText, setEditingNoteText] = useState('');

  // Passwords form state
  const [newViewerPass, setNewViewerPass] = useState('');
  const [newAdminPass, setNewAdminPass] = useState('');
  const [passwordsSuccess, setPasswordsSuccess] = useState(false);
  const [passwordsError, setPasswordsError] = useState('');

  const handlePasswordsUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newViewerPass.trim() || !newAdminPass.trim()) {
      setPasswordsError('Both passwords are required.');
      setPasswordsSuccess(false);
      return;
    }
    if (newViewerPass === newAdminPass) {
      setPasswordsError('Viewer password and Admin password must be different.');
      setPasswordsSuccess(false);
      return;
    }
    if (newViewerPass.length < 4 || newAdminPass.length < 4) {
      setPasswordsError('Passwords must be at least 4 characters long.');
      setPasswordsSuccess(false);
      return;
    }

    try {
      onUpdatePasswords(newViewerPass.trim(), newAdminPass.trim());
      setPasswordsSuccess(true);
      setPasswordsError('');
      setNewViewerPass('');
      setNewAdminPass('');
      setTimeout(() => setPasswordsSuccess(false), 5000);
    } catch (err: any) {
      setPasswordsError(err.message || 'Failed to update passwords.');
      setPasswordsSuccess(false);
    }
  };

  // Update live value as quantity or avgCost changes
  useEffect(() => {
    const qtyNum = parseFloat(quantity) || 0;
    const costNum = parseFloat(avgCost) || 0;
    setLiveValue(qtyNum * costNum);
  }, [quantity, avgCost]);

  // Sync cash input with prop changes
  useEffect(() => {
    setCashInput(cash.toString());
  }, [cash]);

  // Handle Position Submit (Add or Edit)
  const handlePositionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticker.trim() || !name.trim() || !quantity || !avgCost) {
      alert('Please fill out all fields.');
      return;
    }

    const qtyNum = parseFloat(quantity);
    const costNum = parseFloat(avgCost);

    if (isNaN(qtyNum) || qtyNum <= 0) {
      alert('Quantity must be a positive number.');
      return;
    }
    if (isNaN(costNum) || costNum <= 0) {
      alert('Average price must be a positive number.');
      return;
    }

    const payload = {
      ticker: ticker.toUpperCase().trim(),
      name: name.trim(),
      quantity: qtyNum,
      avgCost: costNum
    };

    if (editingId) {
      onEditPosition(editingId, payload);
      setEditingId(null);
    } else {
      onAddPosition(payload);
    }

    // Reset Form
    setTicker('');
    setName('');
    setQuantity('');
    setAvgCost('');
  };

  // Populate form for editing
  const handleEditClick = (pos: Position) => {
    setEditingId(pos.id);
    setTicker(pos.ticker);
    setName(pos.name);
    setQuantity(pos.quantity.toString());
    setAvgCost(pos.avgCost.toString());
  };

  const cancelEdit = () => {
    setEditingId(null);
    setTicker('');
    setName('');
    setQuantity('');
    setAvgCost('');
  };

  // Handle Cash update
  const handleCashUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(cashInput);
    if (isNaN(val) || val < 0) {
      alert('Cash balance must be a non-negative number.');
      return;
    }
    onUpdateCash(val);
  };

  // Handle Note submit
  const handleNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    onAddNote(noteContent.trim());
    setNoteContent('');
  };

  // Format date elegantly
  const formatTimestamp = (isoStr: string) => {
    const d = new Date(isoStr);
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div id="admin-panel" className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-8 font-sans">
      
      {/* 1. Edit / Add Position form & Cash controls */}
      <div className="lg:col-span-2 space-y-8">
        
        {/* Position Form */}
        <div id="admin-position-manager" className="bg-[#0d1527] border border-emerald-500/20 rounded-2xl p-6 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 to-teal-500" />
          
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-emerald-400" />
              {editingId ? 'Edit Position' : 'Add New Position'}
            </h3>
            {editingId && (
              <button
                onClick={cancelEdit}
                className="flex items-center gap-1 text-xs text-gray-400 hover:text-white bg-[#070b14] border border-[#1e293b] py-1.5 px-3 rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handlePositionSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  Ticker Symbol
                </label>
                <input
                  type="text"
                  placeholder="e.g. TSLA"
                  value={ticker}
                  onChange={(e) => setTicker(e.target.value)}
                  className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-lg text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 uppercase font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  Company Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tesla Inc."
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-lg text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  Lot Size (Quantity)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 50"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-lg text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-300 mb-2">
                  Average Price (Cost Basis)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 175.50"
                  value={avgCost}
                  onChange={(e) => setAvgCost(e.target.value)}
                  className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-lg text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>
            </div>

            {/* Live Calculation Indicator */}
            <div className="p-4 bg-[#070b14] border border-[#1e293b] rounded-xl flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-500 font-semibold tracking-wide uppercase">ESTIMATED COST VALUE (AUTOMATIC)</p>
                <p className="text-sm text-gray-400 mt-1 leading-none">
                  {parseFloat(quantity) || 0} shares × {parseFloat(avgCost) ? `$${parseFloat(avgCost).toFixed(2)}` : '$0.00'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-semibold tracking-wide uppercase">TOTAL LOT BASIS</p>
                <p className="text-2xl font-black font-mono text-emerald-400 leading-none mt-1">
                  ${liveValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-semibold py-3.5 px-4 rounded-xl transition-all duration-150 shadow-lg cursor-pointer text-lg"
            >
              {editingId ? 'Update Holding' : 'Add Position to Portfolio'}
            </button>
          </form>
        </div>

        {/* Existing Positions List with edit / delete */}
        <div id="admin-holdings-list" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-6 shadow-xl">
          <h3 className="text-xl font-bold text-white tracking-tight mb-6 flex items-center gap-2">
            <Edit className="w-5 h-5 text-blue-400" />
            Manage Current Assets
          </h3>

          <div className="space-y-4">
            {positions.map((pos, index) => (
              <div
                key={pos.id}
                className="flex items-center justify-between p-4 bg-[#070b14] border border-[#1e293b] rounded-xl hover:border-slate-700 transition-all duration-150"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-black text-white text-lg">{pos.ticker}</span>
                    <span className="text-gray-400 text-sm">{pos.name}</span>
                    {index < 2 && (
                      <span className="text-[10px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1.5 py-0.5 rounded font-bold uppercase">
                        Public
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 font-semibold font-mono mt-1">
                    {pos.quantity.toLocaleString()} shares @ ${pos.avgCost.toFixed(2)} cost basis
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {confirmDeletePosId === pos.id ? (
                    <div className="flex items-center gap-1.5 bg-rose-950/25 border border-rose-500/20 px-2.5 py-1.5 rounded-xl animate-pulse">
                      <span className="text-[11px] text-rose-400 font-extrabold mr-1">Confirm?</span>
                      <button
                        onClick={() => {
                          onDeletePosition(pos.id);
                          setConfirmDeletePosId(null);
                        }}
                        className="bg-rose-600 hover:bg-rose-500 text-white font-extrabold px-2.5 py-1 rounded text-xs transition-all cursor-pointer"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => setConfirmDeletePosId(null)}
                        className="bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold px-2.5 py-1 rounded text-xs transition-all cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <>
                      <button
                        onClick={() => handleEditClick(pos)}
                        className="p-2 hover:bg-blue-500/10 border border-transparent hover:border-blue-500/20 text-blue-400 rounded-lg transition-all cursor-pointer"
                        title="Edit position"
                      >
                        <Edit className="w-5 h-5" />
                      </button>
                      <button
                        onClick={() => setConfirmDeletePosId(pos.id)}
                        className="p-2 rounded-lg transition-all hover:bg-rose-500/10 hover:border-rose-500/20 text-rose-400 cursor-pointer"
                        title="Delete position"
                      >
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Right column: Cash Updater & Trade Notes */}
      <div className="space-y-8">
        
        {/* Cash balance config */}
        <div id="admin-cash-config" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-6 shadow-xl">
          <h3 className="text-xl font-bold text-white tracking-tight mb-4 flex items-center gap-2">
            <Coins className="w-5 h-5 text-indigo-400" />
            Cash Allocation
          </h3>
          <p className="text-gray-400 text-sm mb-6 leading-relaxed">
            Update available liquid funds inside the portfolio.
          </p>

          <form onSubmit={handleCashUpdate} className="flex gap-3">
            <div className="relative flex-1">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold font-mono text-lg">$</span>
              <input
                type="number"
                step="any"
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl pl-9 pr-4 py-3 text-lg text-white placeholder-gray-600 focus:outline-none focus:border-indigo-500 font-mono"
              />
            </div>
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-5 rounded-xl transition-all shadow-lg active:scale-[0.98] cursor-pointer text-base"
            >
              Update
            </button>
          </form>
        </div>

        {/* Vault Password Settings */}
        <div id="admin-security-settings" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-6 shadow-xl">
          <h3 className="text-xl font-bold text-white tracking-tight mb-4 flex items-center gap-2">
            <Lock className="w-5 h-5 text-emerald-400" />
            Vault Password Settings
          </h3>
          <p className="text-gray-400 text-sm mb-6 leading-relaxed">
            Determine and update both the viewer password and the administrator password for your secure local storage vault.
          </p>

          <form onSubmit={handlePasswordsUpdate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                  New Viewer Password
                </label>
                <input
                  type="password"
                  placeholder="e.g. view987"
                  value={newViewerPass}
                  onChange={(e) => setNewViewerPass(e.target.value)}
                  className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-base text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">
                  New Admin Password
                </label>
                <input
                  type="password"
                  placeholder="e.g. adm987"
                  value={newAdminPass}
                  onChange={(e) => setNewAdminPass(e.target.value)}
                  className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-base text-white placeholder-gray-600 focus:outline-none focus:border-emerald-500 font-mono"
                />
              </div>
            </div>

            {passwordsError && (
              <p className="text-xs text-rose-400 font-semibold bg-rose-950/20 py-2 px-3 border border-rose-500/10 rounded-lg">
                {passwordsError}
              </p>
            )}

            {passwordsSuccess && (
              <p className="text-xs text-emerald-400 font-semibold bg-emerald-950/20 py-2 px-3 border border-emerald-500/10 rounded-lg">
                Vault credentials successfully modified!
              </p>
            )}

            <button
              type="submit"
              className="w-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-white font-bold py-3 px-4 rounded-xl transition-all shadow-lg cursor-pointer text-sm"
            >
              Update Vault Passwords
            </button>
          </form>
        </div>

        {/* Trade Notes */}
        <div id="admin-trade-notes" className="bg-[#0d1527] border border-[#1e293b] rounded-2xl p-6 shadow-xl flex flex-col h-[480px]">
          <h3 className="text-xl font-bold text-white tracking-tight mb-4 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-amber-400" />
            Trade Log Notes
          </h3>

          <form onSubmit={handleNoteSubmit} className="mb-6">
            <textarea
              placeholder="Record a portfolio action, rebalance, or trade note..."
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              className="w-full h-24 bg-[#070b14] border border-[#1e293b] rounded-xl p-3 text-base text-gray-200 placeholder-gray-600 focus:outline-none focus:border-amber-500 resize-none mb-3"
            />
            <button
              type="submit"
              disabled={!noteContent.trim()}
              className="w-full bg-gradient-to-r from-amber-500 to-amber-600 disabled:from-gray-800 disabled:to-gray-850 disabled:text-gray-500 hover:from-amber-400 hover:to-amber-500 text-white font-bold py-2.5 px-4 rounded-xl transition-all shadow-lg cursor-pointer"
            >
              Post Timestamped Note
            </button>
          </form>

          {/* Chronological list container */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-1">
            {notes.length === 0 ? (
              <p className="text-gray-500 text-center py-6 text-sm">No trade notes logged yet.</p>
            ) : (
              notes.map((note) => (
                <div key={note.id} className="p-4 bg-[#070b14] border border-[#1e293b] rounded-xl relative group">
                  {editingNoteId === note.id ? (
                    <div className="space-y-3">
                      <textarea
                        value={editingNoteText}
                        onChange={(e) => setEditingNoteText(e.target.value)}
                        className="w-full h-24 bg-[#0d1527] border border-[#1e293b] rounded-xl p-3 text-base text-gray-200 focus:outline-none focus:border-amber-500 resize-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingNoteText.trim()) {
                              onEditNote(note.id, editingNoteText.trim());
                              setEditingNoteId(null);
                            }
                          }}
                          className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNoteId(null)}
                          className="bg-gray-800 hover:bg-gray-700 text-gray-300 font-bold px-3 py-1.5 rounded-lg text-xs transition-all cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-100 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                        {confirmDeleteNoteId === note.id ? (
                          <div className="flex items-center gap-1.5 bg-[#070b14] border border-rose-500/20 px-2 py-1 rounded-lg">
                            <span className="text-[10px] text-rose-400 font-extrabold mr-0.5">Delete?</span>
                            <button
                              onClick={() => {
                                onDeleteNote(note.id);
                                setConfirmDeleteNoteId(null);
                              }}
                              className="bg-rose-600 hover:bg-rose-500 text-white font-extrabold px-1.5 py-0.5 rounded text-[10px] transition-all cursor-pointer"
                            >
                              Yes
                            </button>
                            <button
                              onClick={() => setConfirmDeleteNoteId(null)}
                              className="bg-gray-800 hover:bg-gray-700 text-gray-300 font-semibold px-1.5 py-0.5 rounded text-[10px] transition-all cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setEditingNoteId(note.id);
                                setEditingNoteText(note.content);
                              }}
                              className="text-gray-400 hover:text-blue-400 p-1 rounded hover:bg-blue-500/10 transition-colors cursor-pointer"
                              title="Edit note"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => setConfirmDeleteNoteId(note.id)}
                              className="text-gray-400 hover:text-rose-400 p-1 rounded hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Delete note"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                      <p className="text-gray-300 text-base leading-relaxed break-words pr-12">{note.content}</p>
                      <div className="flex items-center gap-1.5 text-xs text-gray-500 font-mono mt-2 font-medium">
                        <Clock className="w-3.5 h-3.5 text-gray-600" />
                        {formatTimestamp(note.timestamp)}
                      </div>
                    </>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
