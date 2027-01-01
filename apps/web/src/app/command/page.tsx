import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { VictorApp } from '@/components/victor/victor-app';
import { ErrorBoundary } from '@/components/ErrorBoundary';

export default async function CommandWorkspacePage() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    redirect('/login');
  }

  return (
    <ErrorBoundary>
      <VictorApp />
    </ErrorBoundary>
  );
}
