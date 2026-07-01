import React, { useState } from 'react';
import { Shield, Lock, KeyRound } from 'lucide-react';

interface SetupScreenProps {
  onSetupComplete: (masterKey: string, role: 'admin') => void;
}

export default function SetupScreen({ onSetupComplete }: SetupScreenProps) {
  const [viewerPass, setViewerPass] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewerPass.trim() || !adminPass.trim()) {
      setError('Both passwords are required.');
      return;
    }

    if (viewerPass === adminPass) {
      setError('Viewer password and Admin password must be different.');
      return;
    }

    if (viewerPass.length < 4 || adminPass.length < 4) {
      setError('Passwords must be at least 4 characters long.');
      return;
    }

    try {
      // Dynamic import or direct call to setup
      const { configurePortfolio } = require('../portfolioStore');
      const masterKey = configurePortfolio(viewerPass, adminPass);
      onSetupComplete(masterKey, 'admin');
    } catch (err) {
      // Direct call fallback if require is not used in ESM bundler
      import('../portfolioStore').then((store) => {
        const masterKey = store.configurePortfolio(viewerPass, adminPass);
        onSetupComplete(masterKey, 'admin');
      });
    }
  };

  return (
    <div id="setup-screen" className="min-h-screen bg-[#060913] text-[#f8fafc] flex items-center justify-center p-6 font-sans">
      <div className="max-w-md w-full bg-[#0d1527] border border-[#1e293b] rounded-2xl p-8 shadow-2xl relative overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-blue-500 to-indigo-500" />
        
        <div className="flex flex-col items-center text-center mb-8">
          <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-full mb-4">
            <Shield className="w-10 h-10 text-emerald-400" />
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-white mb-2">Secure Portfolio</h1>
          <p className="text-gray-400 text-base leading-relaxed">
            Set up your local access keys. Your data is encrypted in your browser using PBKDF2 key derivation and AES-256.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <div className="p-3 bg-red-950/40 border border-red-500/30 rounded-lg text-red-400 text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-300 mb-2 flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-400" /> Viewer Password (Read-Only)
            </label>
            <input
              type="password"
              placeholder="Enter viewer password..."
              value={viewerPass}
              onChange={(e) => setViewerPass(e.target.value)}
              className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
            />
            <p className="mt-1 text-xs text-gray-500">Allows unblurring positions and viewing charts, but disables editing.</p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-300 mb-2 flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-400" /> Admin Password (Full Access)
            </label>
            <input
              type="password"
              placeholder="Enter admin password..."
              value={adminPass}
              onChange={(e) => setAdminPass(e.target.value)}
              className="w-full bg-[#070b14] border border-[#1e293b] rounded-xl px-4 py-3 text-lg text-white placeholder-gray-500 focus:outline-none focus:border-emerald-500 transition-colors"
            />
            <p className="mt-1 text-xs text-gray-500">Unlocks the complete Admin Panel, trade logging, and position editing.</p>
          </div>

          <button
            type="submit"
            className="w-full bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-semibold py-3 px-4 rounded-xl transition-all duration-200 shadow-lg shadow-emerald-950/20 active:scale-[0.98] cursor-pointer"
          >
            Create Vault & Initialize Portfolio
          </button>
        </form>

        <div className="mt-8 border-t border-[#1e293b] pt-6 text-center">
          <p className="text-xs text-gray-500 leading-normal">
            No server-side database is used. Passwords are never sent plaintext. Decryption keys exist only in active browser memory.
          </p>
        </div>
      </div>
    </div>
  );
}
