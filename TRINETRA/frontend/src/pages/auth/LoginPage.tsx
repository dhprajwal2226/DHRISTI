import React, { useState } from 'react';
import { ShieldCheck, LogIn, AlertCircle } from 'lucide-react';
import { authApi } from '../../services/api';
import { Officer } from '../../types';

interface LoginPageProps {
  onLogin: (officer: Officer) => void;
}

export function LoginPage({ onLogin }: LoginPageProps) {
  const [officerId, setOfficerId] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!officerId.trim()) return;
    setError(null);
    setIsLoading(true);
    try {
      const officer = await authApi.login(officerId.trim());
      onLogin(officer);
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your Officer ID.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        {/* Brand */}
        <div className="flex flex-col items-center mb-10">
          <div className="flex items-center gap-3 mb-3">
            <div className="h-12 w-12 rounded-xl bg-intelligence-900/60 border border-intelligence-500/40 flex items-center justify-center">
              <ShieldCheck className="h-7 w-7 text-intelligence-400" />
            </div>
            <h1 className="text-3xl font-bold tracking-widest text-white uppercase">THRINETRA</h1>
          </div>
          <p className="text-slate-400 text-sm tracking-wide">
            Investigation Intelligence Platform — Secure Access
          </p>
        </div>

        {/* Card */}
        <div className="bg-surface border border-border rounded-xl p-8 shadow-2xl">
          <h2 className="text-xl font-semibold text-white mb-1">Officer Authentication</h2>
          <p className="text-slate-400 text-sm mb-6">
            Enter your Officer ID to access the ABAC-protected system.
          </p>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="officerId" className="block text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">
                Officer ID
              </label>
              <input
                id="officerId"
                type="text"
                placeholder="e.g. OFF-101"
                value={officerId}
                onChange={e => setOfficerId(e.target.value.toUpperCase())}
                className="w-full bg-slate-900/60 border border-slate-700 rounded-lg px-4 py-3 text-slate-100 font-mono text-sm placeholder:text-slate-600 focus:outline-none focus:border-intelligence-500 focus:ring-1 focus:ring-intelligence-500 transition-all"
                disabled={isLoading}
                autoFocus
              />
            </div>

            {error && (
              <div className="flex items-start gap-3 p-3 bg-danger/10 border border-danger/20 rounded-lg">
                <AlertCircle className="h-4 w-4 text-danger flex-shrink-0 mt-0.5" />
                <p className="text-sm text-danger">{error}</p>
              </div>
            )}

            <button
              id="loginSubmitBtn"
              type="submit"
              disabled={isLoading || !officerId.trim()}
              className="btn-primary w-full flex items-center justify-center gap-2 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Authenticating...
                </span>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Authenticate
                </>
              )}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-border">
            <p className="text-xs text-slate-500 text-center mb-3">Demo Officer IDs</p>
            <div className="grid grid-cols-2 gap-2">
              {['OFF-101', 'OFF-102', 'OFF-103', 'OFF-104'].map(id => (
                <button
                  key={id}
                  onClick={() => setOfficerId(id)}
                  className="text-xs font-mono bg-slate-900/40 border border-slate-700/60 hover:border-intelligence-500/50 hover:text-intelligence-400 text-slate-400 px-3 py-2 rounded-md transition-all"
                >
                  {id}
                </button>
              ))}
            </div>
          </div>
        </div>

        <p className="text-center text-xs text-slate-600 mt-6">
          TRINETRA ABAC Prototype • SIH 2026 • Authorized Personnel Only
        </p>
      </div>
    </div>
  );
}
