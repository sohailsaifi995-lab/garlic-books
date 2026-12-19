'use client';
import { useActionState } from 'react';
import { login } from '../actions';

export default function Login() {
  const [state, action, pending] = useActionState(login, null as null | { error?: string });
  return (
    <main className="min-h-screen grid place-items-center bg-brand-900 p-4">
      <form action={action} className="card w-full max-w-sm p-6 space-y-4">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="w-10 h-10" />
          <div>
            <h1 className="text-xl font-bold">Garlic Books</h1>
            <p className="text-sm text-stone-500">Your business, in plain numbers</p>
          </div>
        </div>
        <div>
          <label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" className="input" autoFocus required />
        </div>
        {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
        <button className="btn-primary w-full" disabled={pending}>{pending ? 'Opening…' : 'Open'}</button>
      </form>
    </main>
  );
}
