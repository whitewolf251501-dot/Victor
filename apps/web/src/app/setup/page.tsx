'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';

const MIGRATION_FILES = [
  '00000000000000_init.sql',
  '20261101000001_victor_foundation.sql',
  '20261101000002_vte_pending_approvals.sql',
  '20261101000003_vte_hardening.sql',
  '20261101000004_device_pairing_and_revocation.sql',
  '20261101000005_memory_knowledge_hardening.sql',
  '20261101000006_conversation_context_hardening.sql',
  '20261101000007_planning_orchestration_hardening.sql',
  '20261119000001_user_api_settings.sql',
  '20261201000001_embedding_vectors.sql',
  '20261208000001_productivity_mvp.sql',
];

export default function SetupWizardPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState<number>(1);

  // Step 1: Supabase
  const [supabaseUrl, setSupabaseUrl] = useState(process.env.NEXT_PUBLIC_SUPABASE_URL || '');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  );
  const [isTestingSupabase, setIsTestingSupabase] = useState(false);
  const [supabaseStatus, setSupabaseStatus] = useState<{
    success?: boolean;
    message?: string;
  } | null>(null);

  // Step 2: Database Migrations
  const [migrationStatus, setMigrationStatus] = useState<
    Record<string, 'pending' | 'running' | 'success' | 'failed'>
  >({});
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationError, setMigrationError] = useState<string | null>(null);

  // Step 3: Account Creation / Sign in
  const [authMode, setAuthMode] = useState<'signup' | 'signin'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAuthing, setIsAuthing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState(false);

  // Step 4: Add AI Key
  const [geminiKey, setGeminiKey] = useState('');
  const [isActivatingAi, setIsActivatingAi] = useState(false);
  const [aiStatus, setAiStatus] = useState<{ success?: boolean; message?: string } | null>(null);

  useEffect(() => {
    // Check bootstrap or env
    const savedBootstrap = localStorage.getItem('vic_supabase_bootstrap');
    if (savedBootstrap) {
      try {
        const parsed = JSON.parse(savedBootstrap);
        if (parsed.url && !supabaseUrl) setSupabaseUrl(parsed.url);
        if (parsed.key && !supabaseAnonKey) setSupabaseAnonKey(parsed.key);
      } catch {
        // ignore
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTestSupabase = async () => {
    if (!supabaseUrl.trim() || !supabaseAnonKey.trim()) {
      setSupabaseStatus({ success: false, message: 'Both URL and Anon Key are required.' });
      return;
    }

    setIsTestingSupabase(true);
    setSupabaseStatus(null);
    try {
      const client = createClient(supabaseUrl.trim(), supabaseAnonKey.trim());
      const { error } = await client.auth.getSession();
      if (error && !error.message.includes('Auth session missing')) {
        setSupabaseStatus({ success: false, message: error.message });
      } else {
        setSupabaseStatus({ success: true, message: 'Connected successfully to Supabase.' });
        localStorage.setItem(
          'vic_supabase_bootstrap',
          JSON.stringify({ url: supabaseUrl.trim(), key: supabaseAnonKey.trim() })
        );
      }
    } catch (err: any) {
      setSupabaseStatus({ success: false, message: err.message || 'Connection test failed' });
    } finally {
      setIsTestingSupabase(false);
    }
  };

  const handleRunMigrations = async () => {
    setIsMigrating(true);
    setMigrationError(null);
    const initialStatuses: Record<string, 'running' | 'pending'> = {};
    MIGRATION_FILES.forEach((f) => (initialStatuses[f] = 'pending'));
    setMigrationStatus(initialStatuses);

    try {
      const res = await fetch('/api/setup/migrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supabaseUrl: supabaseUrl.trim(),
        }),
      });

      const data = await res.json();
      if (data.migrations && Array.isArray(data.migrations)) {
        const updated: Record<string, 'pending' | 'running' | 'success' | 'failed'> = {};
        data.migrations.forEach((m: any) => {
          updated[m.file] = m.status === 'success' ? 'success' : 'failed';
        });
        setMigrationStatus(updated);
      }

      if (!data.success && data.error) {
        setMigrationError(data.error);
      } else {
        setTimeout(() => setCurrentStep(3), 1000);
      }
    } catch (err: any) {
      setMigrationError(err.message || 'Migration execution failed.');
    } finally {
      setIsMigrating(false);
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;

    setIsAuthing(true);
    setAuthError(null);

    try {
      const client = createClient(supabaseUrl.trim(), supabaseAnonKey.trim());
      if (authMode === 'signup') {
        const { error } = await client.auth.signUp({
          email: email.trim(),
          password: password.trim(),
        });
        if (error) throw error;
      } else {
        const { error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password: password.trim(),
        });
        if (error) throw error;
      }
      setAuthSuccess(true);
      setTimeout(() => setCurrentStep(4), 1000);
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    } finally {
      setIsAuthing(false);
    }
  };

  const handleTestAndActivateAi = async () => {
    if (!geminiKey.trim()) {
      setAiStatus({ success: false, message: 'Please enter a Gemini API key.' });
      return;
    }

    setIsActivatingAi(true);
    setAiStatus(null);

    try {
      // 1. Test key
      const testRes = await fetch('/api/settings/api-keys/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          api_key: geminiKey.trim(),
        }),
      });
      const testData = await testRes.json();
      if (!testData.success) {
        setAiStatus({
          success: false,
          message: testData.error || 'Gemini key validation failed.',
        });
        setIsActivatingAi(false);
        return;
      }

      // 2. Save and activate
      const saveRes = await fetch('/api/settings/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'gemini',
          api_key: geminiKey.trim(),
          is_active: true,
        }),
      });
      const saveData = await saveRes.json();
      if (!saveData.success) {
        setAiStatus({
          success: false,
          message: saveData.error || 'Failed to save API key to database.',
        });
        setIsActivatingAi(false);
        return;
      }

      setAiStatus({
        success: true,
        message: `Verified (${testData.latency_ms}ms) & activated! Victor is live.`,
      });
      setTimeout(() => {
        router.push('/command');
      }, 1500);
    } catch (err: any) {
      setAiStatus({ success: false, message: err.message || 'Activation failed.' });
    } finally {
      setIsActivatingAi(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-[#e2e8f0] flex flex-col items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-2xl bg-[#111118] border border-[#2a2a3a] rounded-xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="border-b border-[#2a2a3a] p-6 bg-[#1a1a24]/50 flex items-center justify-between">
          <div>
            <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full border border-sky-500/20 bg-sky-500/10 text-sky-400 text-xs font-mono mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
              SYSTEM 07 • INITIALIZATION WIZARD
            </div>
            <h1 className="text-2xl font-bold font-mono tracking-tight text-white">
              VICTOR NOCTIS SETUP
            </h1>
            <p className="text-xs text-slate-400 font-mono mt-0.5">
              Configure credentials, execute schema, and bring Victor online
            </p>
          </div>
          <div className="text-right">
            <span className="text-xs font-mono text-slate-500 block">STEP</span>
            <span className="text-xl font-bold font-mono text-sky-400">{currentStep} / 4</span>
          </div>
        </div>

        {/* Step indicator bar */}
        <div className="grid grid-cols-4 border-b border-[#2a2a3a] bg-[#0c0c14] text-[11px] font-mono">
          <div
            className={`p-3 text-center border-r border-[#2a2a3a] ${
              currentStep === 1
                ? 'text-sky-400 bg-sky-500/10 font-bold'
                : currentStep > 1
                ? 'text-emerald-400'
                : 'text-slate-500'
            }`}
          >
            1. Supabase
          </div>
          <div
            className={`p-3 text-center border-r border-[#2a2a3a] ${
              currentStep === 2
                ? 'text-sky-400 bg-sky-500/10 font-bold'
                : currentStep > 2
                ? 'text-emerald-400'
                : 'text-slate-500'
            }`}
          >
            2. Database
          </div>
          <div
            className={`p-3 text-center border-r border-[#2a2a3a] ${
              currentStep === 3
                ? 'text-sky-400 bg-sky-500/10 font-bold'
                : currentStep > 3
                ? 'text-emerald-400'
                : 'text-slate-500'
            }`}
          >
            3. Account
          </div>
          <div
            className={`p-3 text-center ${
              currentStep === 4
                ? 'text-sky-400 bg-sky-500/10 font-bold'
                : 'text-slate-500'
            }`}
          >
            4. AI Brain
          </div>
        </div>

        {/* Content Area */}
        <div className="p-6 sm:p-8">
          {/* STEP 1: SUPABASE */}
          {currentStep === 1 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-white mb-1">Connect Supabase</h2>
                <p className="text-xs text-slate-400">
                  Victor uses Supabase Postgres for hybrid memory, authentication, and cross-device
                  coordination.
                </p>
              </div>

              <div>
                <label className="block text-xs font-mono text-slate-400 mb-1">
                  SUPABASE PROJECT URL
                </label>
                <input
                  type="text"
                  placeholder="https://xyzcompany.supabase.co"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-slate-400 mb-1">
                  SUPABASE ANON KEY
                </label>
                <input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  value={supabaseAnonKey}
                  onChange={(e) => setSupabaseAnonKey(e.target.value)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500 font-mono"
                />
              </div>

              {supabaseStatus && (
                <div
                  className={`p-3 rounded-lg text-xs font-mono border ${
                    supabaseStatus.success
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-red-500/10 border-red-500/30 text-red-400'
                  }`}
                >
                  {supabaseStatus.success ? '✓ ' : '✗ '}
                  {supabaseStatus.message}
                </div>
              )}

              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={handleTestSupabase}
                  disabled={isTestingSupabase}
                  className="px-4 py-2 bg-[#1a1a24] hover:bg-[#252533] border border-[#2a2a3a] text-xs font-mono rounded-lg transition-colors"
                >
                  {isTestingSupabase ? 'Testing Connection...' : 'Test Connection'}
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentStep(2)}
                  className="px-5 py-2 bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs rounded-lg transition-colors"
                >
                  Next Step →
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: DATABASE MIGRATIONS */}
          {currentStep === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-white mb-1">Initialize Database Schema</h2>
                <p className="text-xs text-slate-400">
                  Provision 8 foundation migration schemas into your Supabase database.
                </p>
              </div>

              <div className="space-y-2 border border-[#2a2a3a] bg-[#0c0c14] rounded-lg p-3 max-h-56 overflow-y-auto font-mono text-xs">
                {MIGRATION_FILES.map((file, idx) => {
                  const status = migrationStatus[file] || 'pending';
                  return (
                    <div
                      key={file}
                      className="flex items-center justify-between py-1 border-b border-[#1f1f2e] last:border-b-0"
                    >
                      <span className="text-slate-300">
                        {idx + 1}. {file}
                      </span>
                      <span
                        className={
                          status === 'success'
                            ? 'text-emerald-400'
                            : status === 'failed'
                            ? 'text-red-400'
                            : status === 'running'
                            ? 'text-sky-400 animate-pulse'
                            : 'text-slate-500'
                        }
                      >
                        {status === 'success' && '✓ Done'}
                        {status === 'failed' && '✗ Failed'}
                        {status === 'running' && '⏳ Running'}
                        {status === 'pending' && 'Queued'}
                      </span>
                    </div>
                  );
                })}
              </div>

              {migrationError && (
                <div className="p-3 rounded-lg text-xs font-mono bg-red-500/10 border border-red-500/30 text-red-400">
                  ✗ {migrationError}
                </div>
              )}

              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="px-4 py-2 bg-[#1a1a24] text-xs font-mono rounded-lg border border-[#2a2a3a]"
                >
                  ← Back
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleRunMigrations}
                    disabled={isMigrating}
                    className="px-5 py-2 bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs rounded-lg transition-colors"
                  >
                    {isMigrating ? 'Running Migrations...' : "Initialize Victor's Database"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentStep(3)}
                    className="px-4 py-2 bg-[#1a1a24] hover:bg-[#252533] text-xs font-mono rounded-lg border border-[#2a2a3a]"
                  >
                    Skip to Step 3 →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: ACCOUNT CREATION */}
          {currentStep === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-white mb-1">Create Owner Profile</h2>
                <p className="text-xs text-slate-400">
                  Victor binds exclusively to your authorized owner identity.
                </p>
              </div>

              <div className="flex rounded-lg border border-[#2a2a3a] p-1 bg-[#1a1a24]">
                <button
                  type="button"
                  onClick={() => setAuthMode('signup')}
                  className={`flex-1 py-1.5 text-xs font-mono rounded-md ${
                    authMode === 'signup' ? 'bg-[#252533] text-sky-400 font-bold' : 'text-slate-400'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('signin')}
                  className={`flex-1 py-1.5 text-xs font-mono rounded-md ${
                    authMode === 'signin' ? 'bg-[#252533] text-sky-400 font-bold' : 'text-slate-400'
                  }`}
                >
                  Sign In
                </button>
              </div>

              <form onSubmit={handleAuth} className="space-y-4">
                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1">
                    OWNER EMAIL
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@example.com"
                    className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-400 mb-1">PASSWORD</label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500 font-mono"
                  />
                </div>

                {authError && (
                  <div className="p-3 rounded-lg text-xs font-mono bg-red-500/10 border border-red-500/30 text-red-400">
                    ✗ {authError}
                  </div>
                )}
                {authSuccess && (
                  <div className="p-3 rounded-lg text-xs font-mono bg-emerald-500/10 border border-emerald-500/30 text-emerald-400">
                    ✓ Authenticated successfully! Proceeding...
                  </div>
                )}

                <div className="flex items-center justify-between pt-4">
                  <button
                    type="button"
                    onClick={() => setCurrentStep(2)}
                    className="px-4 py-2 bg-[#1a1a24] text-xs font-mono rounded-lg border border-[#2a2a3a]"
                  >
                    ← Back
                  </button>

                  <button
                    type="submit"
                    disabled={isAuthing}
                    className="px-5 py-2 bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs rounded-lg transition-colors"
                  >
                    {isAuthing
                      ? 'Authenticating...'
                      : authMode === 'signup'
                      ? 'Create Account'
                      : 'Sign In'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 4: ADD AI KEY */}
          {currentStep === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-bold text-white mb-1">Add AI Brain</h2>
                <p className="text-xs text-slate-400">
                  Victor needs an AI brain. Gemini is free, fast, and works great with Victor&apos;s core.
                </p>
                <a
                  href="https://aistudio.google.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block text-xs font-mono text-sky-400 hover:underline mt-1"
                >
                  Get a free Gemini key at aistudio.google.com ↗
                </a>
              </div>

              <div>
                <label className="block text-xs font-mono text-slate-400 mb-1">
                  GEMINI API KEY
                </label>
                <input
                  type="password"
                  placeholder="AIzaSy..."
                  value={geminiKey}
                  onChange={(e) => setGeminiKey(e.target.value)}
                  className="w-full bg-[#1a1a24] border border-[#2a2a3a] rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500 font-mono"
                />
              </div>

              {aiStatus && (
                <div
                  className={`p-3 rounded-lg text-xs font-mono border ${
                    aiStatus.success
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                      : 'bg-red-500/10 border-red-500/30 text-red-400'
                  }`}
                >
                  {aiStatus.success ? '✓ ' : '✗ '}
                  {aiStatus.message}
                </div>
              )}

              <div className="flex items-center justify-between pt-4">
                <button
                  type="button"
                  onClick={() => setCurrentStep(3)}
                  className="px-4 py-2 bg-[#1a1a24] text-xs font-mono rounded-lg border border-[#2a2a3a]"
                >
                  ← Back
                </button>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleTestAndActivateAi}
                    disabled={isActivatingAi}
                    className="px-5 py-2 bg-sky-500 hover:bg-sky-400 text-black font-semibold text-xs rounded-lg transition-colors"
                  >
                    {isActivatingAi ? 'Testing & Activating...' : 'Test & Activate'}
                  </button>

                  <button
                    type="button"
                    onClick={() => router.push('/command')}
                    className="px-4 py-2 bg-[#1a1a24] hover:bg-[#252533] text-xs font-mono rounded-lg border border-[#2a2a3a]"
                  >
                    Skip to Command →
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
