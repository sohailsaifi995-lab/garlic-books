import { getSettings } from '@/lib/data';
import { PageHeader } from '@/components/ui';
import SubmitButton from '@/components/SubmitButton';
import ImportForm from '@/components/ImportForm';
import { saveSettings } from '@/app/actions';

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const s = await getSettings();
  const sp = await searchParams;
  const f = (k: keyof typeof s, label: string, hint: string) => (
    <div><label className="label">{label}</label><input name={k} defaultValue={s[k]} className="input" inputMode="decimal" /><p className="text-xs text-stone-500 mt-1">{hint}</p></div>
  );
  return (
    <div className="space-y-4 max-w-2xl">
      <PageHeader title="Settings" />
      {sp.saved && <div className="rounded-xl bg-emerald-50 text-emerald-800 px-4 py-2 text-sm font-medium">✓ Saved. All profits are recalculated.</div>}
      <form action={saveSettings} className="card p-4 grid sm:grid-cols-2 gap-3">
        <h2 className="font-bold sm:col-span-2">Cost per kg</h2>
        {f('packaging_per_kg', 'Packaging per kg (₹)', 'Panni + sticker for 1 kg')}
        {f('labour_per_kg', 'Peeling labour per kg (₹)', 'Paid per kg peeled')}
        {f('monthly_fixed_cost', 'Fixed costs per month (₹)', 'Used for break-even & calculator')}
        {f('default_wastage_pct', 'Default wastage %', 'Pre-filled on new purchases')}
        {f('default_mandi_tax_pct', 'Default mandi tax %', 'Pre-filled on new purchases')}
        <div className="sm:col-span-2"><SubmitButton>Save settings</SubmitButton></div>
      </form>
      <div id="import" className="card p-4 space-y-2">
        <h2 className="font-bold">Import data</h2>
        <p className="text-sm text-stone-500">Upload <b>garlic-import.json</b> (your Google Sheet orders, customers, purchase & expenses) once.</p>
        <ImportForm />
      </div>
      <div className="card p-4 space-y-2">
        <h2 className="font-bold">Backup</h2>
        <p className="text-sm text-stone-500">Download everything as spreadsheets (opens in Excel / Google Sheets).</p>
        <div className="flex gap-2 flex-wrap">
          <a href="/api/export?t=orders" className="btn-ghost">Orders CSV</a>
          <a href="/api/export?t=customers" className="btn-ghost">Customers CSV</a>
          <a href="/api/export?t=purchases" className="btn-ghost">Purchases CSV</a>
          <a href="/api/export?t=expenses" className="btn-ghost">Expenses CSV</a>
        </div>
      </div>
    </div>
  );
}
