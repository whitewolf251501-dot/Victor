'use client';

import { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Victor runtime error boundary caught:', error);
  }, [error]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-[#0a0a0f] p-6 text-center text-zinc-100">
      <div className="max-w-md space-y-4 rounded-xl border border-red-500/30 bg-[#12121a] p-6">
        <h2 className="text-lg font-semibold text-red-400">Something went wrong</h2>
        <p className="text-sm text-zinc-400">
          {error.message || 'An unexpected error interrupted this screen.'}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-lg bg-sky-500 px-4 py-2 text-sm font-medium text-white hover:bg-sky-400"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
