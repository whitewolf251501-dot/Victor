import { redirect } from 'next/navigation';

export default function LegacyProductivityRedirect() {
  redirect('/command');
}
