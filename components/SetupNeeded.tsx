export default function SetupNeeded() {
  return (
    <main className="min-h-screen grid place-items-center bg-stone-100 p-4">
      <div className="card max-w-lg w-full p-6 space-y-4">
        <div className="flex items-center gap-3">
          <img src="/icon.svg" alt="" className="w-10 h-10" />
          <h1 className="text-xl font-bold">Connect your database</h1>
        </div>
        <p className="text-stone-600">Garlic Books needs a free Postgres database to save your orders. One-time setup in Vercel:</p>
        <ol className="list-decimal pl-5 space-y-2 text-sm">
          <li>Open your project on <b>vercel.com</b> → <b>Storage</b> tab.</li>
          <li>Click <b>Create Database</b> → choose <b>Neon</b> (Serverless Postgres) → <b>Free</b> plan → <b>Create</b>.</li>
          <li>When asked, <b>Connect</b> it to this project (keep all environments ticked).</li>
          <li>Go to <b>Deployments</b> → <b>⋯</b> on the latest one → <b>Redeploy</b>.</li>
        </ol>
        <p className="text-sm text-stone-500">After that, open this page again and go to Settings → Import data to upload your garlic-import.json.</p>
      </div>
    </main>
  );
}
