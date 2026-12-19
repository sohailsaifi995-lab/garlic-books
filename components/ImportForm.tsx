'use client';
import { useActionState } from 'react';
import { importData } from '@/app/actions';

export default function ImportForm() {
  const [state, action, pending] = useActionState(importData, null as null | { error?: string; ok?: string });
  return (
    <form action={action} className="space-y-3">
      <input type="file" name="file" accept=".json,application/json" className="block text-sm" />
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="wipe" defaultChecked /> Delete existing data first (recommended for the first import)</label>
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-emerald-700 font-medium">✓ {state.ok}</p>}
      <button className="btn-primary" disabled={pending}>{pending ? 'Importing…' : 'Import'}</button>
    </form>
  );
}
