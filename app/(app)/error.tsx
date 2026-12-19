'use client';

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card p-6 space-y-3 mt-6">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="text-stone-600 text-sm">Usually this means the database is not reachable. In Vercel, check <b>Storage</b> shows a connected Neon database, then <b>Redeploy</b>.</p>
      <button onClick={reset} className="btn-primary">Try again</button>
    </div>
  );
}
