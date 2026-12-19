'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { q, tx } from '@/lib/db';
import { COOKIE, sessionToken } from '@/lib/auth';

const n = (v: FormDataEntryValue | null, d = 0) => {
  const x = parseFloat(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(x) ? x : d;
};
const s = (v: FormDataEntryValue | null) => String(v ?? '').trim();
const date = (v: FormDataEntryValue | null) => {
  const x = s(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
};
const refresh = () => revalidatePath('/', 'layout');

// ---------- Auth ----------
export async function login(_: unknown, form: FormData) {
  const expected = await sessionToken();
  if (!expected) return { error: 'APP_PASSWORD is not set in Vercel → Settings → Environment Variables.' };
  if (s(form.get('password')) !== process.env.APP_PASSWORD) return { error: 'Wrong password' };
  (await cookies()).set(COOKIE, expected, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 90 });
  redirect('/');
}

export async function logout() {
  (await cookies()).delete(COOKIE);
  redirect('/login');
}

// ---------- Customers ----------
async function findOrCreateCustomer(run: (t: string, p?: unknown[]) => Promise<any[]>, form: FormData): Promise<number | null> {
  const id = n(form.get('customer_id'));
  const name = s(form.get('customer_name'));
  const phone = s(form.get('customer_phone'));
  const address = s(form.get('customer_address'));
  const type = s(form.get('customer_type')) || 'retail';
  if (id) {
    if (phone || address) {
      await run(`update customers set phone = case when $2 <> '' then $2 else phone end,
        address = case when $3 <> '' then $3 else address end where id = $1`, [id, phone, address]);
    }
    return id;
  }
  if (!name) return null;
  const existing = await run(
    `select id from customers where ($2 <> '' and phone = $2) or lower(name) = lower($1) order by (phone = $2) desc limit 1`,
    [name, phone],
  );
  if (existing[0]) return existing[0].id;
  const r = await run('insert into customers(name, phone, address, type) values ($1,$2,$3,$4) returning id', [name, phone, address, type]);
  return r[0].id;
}

export async function updateCustomer(form: FormData) {
  const id = n(form.get('id'));
  await q('update customers set name=$2, phone=$3, phone2=$4, address=$5, type=$6 where id=$1', [
    id, s(form.get('name')), s(form.get('phone')), s(form.get('phone2')), s(form.get('address')), s(form.get('type')) || 'retail',
  ]);
  refresh();
  redirect(`/customers/${id}`);
}

export async function deleteCustomer(form: FormData) {
  await q('delete from customers where id=$1', [n(form.get('id'))]);
  refresh();
  redirect('/customers');
}

// ---------- Orders ----------
function orderValues(form: FormData) {
  const amount = n(form.get('amount'));
  const dc = n(form.get('delivery_charge'));
  const receivedRaw = s(form.get('received'));
  return {
    date: date(form.get('date')),
    kg: n(form.get('kg')),
    qty_text: s(form.get('qty_text')),
    grade: s(form.get('grade')),
    amount,
    delivery_charge: dc,
    delivery_cost: n(form.get('delivery_cost')),
    other_expense: n(form.get('other_expense')),
    received: receivedRaw === '' ? amount + dc : n(receivedRaw),
    payment_mode: s(form.get('payment_mode')) || 'cash',
    notes: s(form.get('notes')),
  };
}

export async function saveOrder(form: FormData) {
  const id = n(form.get('id'));
  const v = orderValues(form);
  const orderId = await tx(async (run) => {
    const customerId = await findOrCreateCustomer(run, form);
    const vals = [v.date, customerId, v.qty_text, v.kg, v.grade, v.amount, v.delivery_charge, v.delivery_cost, v.other_expense, v.received, v.payment_mode, v.notes];
    if (id) {
      await run(`update orders set date=$1, customer_id=$2, qty_text=$3, kg=$4, grade=$5, amount=$6, delivery_charge=$7,
        delivery_cost=$8, other_expense=$9, received=$10, payment_mode=$11, notes=$12 where id=$13`, [...vals, id]);
      return id;
    }
    const r = await run(`insert into orders(date, customer_id, qty_text, kg, grade, amount, delivery_charge, delivery_cost,
      other_expense, received, payment_mode, notes) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) returning id`, vals);
    return r[0].id as number;
  });
  refresh();
  redirect(`/orders/${orderId}?saved=1`);
}

export async function deleteOrder(form: FormData) {
  await q('delete from orders where id=$1', [n(form.get('id'))]);
  refresh();
  redirect('/orders');
}

export async function markPaid(form: FormData) {
  const id = n(form.get('id'));
  await q('update orders set received = amount + delivery_charge where id=$1', [id]);
  refresh();
}

// ---------- Purchases (stock) ----------
export async function savePurchase(form: FormData) {
  const id = n(form.get('id'));
  const vals = [
    date(form.get('date')), s(form.get('supplier')), n(form.get('raw_kg')), n(form.get('rate')), n(form.get('mandi_tax_pct')),
    n(form.get('transport')), n(form.get('other_cost')), n(form.get('wastage_pct'), 30), s(form.get('notes')),
  ];
  if (id) {
    await q(`update purchases set date=$1, supplier=$2, raw_kg=$3, rate=$4, mandi_tax_pct=$5, transport=$6, other_cost=$7,
      wastage_pct=$8, notes=$9 where id=$10`, [...vals, id]);
  } else {
    await q(`insert into purchases(date, supplier, raw_kg, rate, mandi_tax_pct, transport, other_cost, wastage_pct, notes)
      values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, vals);
  }
  refresh();
  redirect('/stock');
}

export async function deletePurchase(form: FormData) {
  await q('delete from purchases where id=$1', [n(form.get('id'))]);
  refresh();
  redirect('/stock');
}

// ---------- Expenses ----------
export async function saveExpense(form: FormData) {
  await q('insert into expenses(date, category, amount, notes) values ($1,$2,$3,$4)', [
    date(form.get('date')), s(form.get('category')) || 'Other', n(form.get('amount')), s(form.get('notes')),
  ]);
  refresh();
  redirect('/expenses');
}

export async function deleteExpense(form: FormData) {
  await q('delete from expenses where id=$1', [n(form.get('id'))]);
  refresh();
  redirect('/expenses');
}

// ---------- Settings ----------
export async function saveSettings(form: FormData) {
  for (const key of ['packaging_per_kg', 'labour_per_kg', 'default_wastage_pct', 'default_mandi_tax_pct', 'monthly_fixed_cost']) {
    await q('insert into settings(key, value) values ($1,$2) on conflict (key) do update set value = excluded.value', [key, n(form.get(key))]);
  }
  refresh();
  redirect('/settings?saved=1');
}

// ---------- One-time import ----------
export async function importData(_: unknown, form: FormData) {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { error: 'Choose the garlic-import.json file first.' };
  let data: any;
  try { data = JSON.parse(await file.text()); } catch { return { error: 'That file is not valid JSON.' }; }
  if (!Array.isArray(data?.orders) || !Array.isArray(data?.customers)) return { error: 'This does not look like a garlic-import file.' };
  const wipe = form.get('wipe') === 'on';
  const counts = await tx(async (run) => {
    if (wipe) await run('truncate orders, customers, purchases, expenses restart identity cascade');
    const ids: number[] = [];
    for (const c of data.customers) {
      const r = await run('insert into customers(name, phone, phone2, address, type) values ($1,$2,$3,$4,$5) returning id',
        [c.name, c.phone ?? '', c.phone2 ?? '', c.address ?? '', c.type ?? 'retail']);
      ids.push(r[0].id);
    }
    for (const o of data.orders) {
      await run(`insert into orders(date, customer_id, qty_text, kg, grade, amount, delivery_charge, delivery_cost, other_expense,
        received, payment_mode, notes) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [o.date, ids[o.customer] ?? null, o.qty_text ?? '', o.kg, o.grade ?? '', o.amount ?? 0, o.delivery_charge ?? 0,
         o.delivery_cost ?? 0, o.other_expense ?? 0, o.received ?? (o.amount ?? 0) + (o.delivery_charge ?? 0), o.payment_mode ?? 'cash', o.notes ?? '']);
    }
    for (const p of data.purchases ?? []) {
      await run(`insert into purchases(date, supplier, raw_kg, rate, mandi_tax_pct, transport, other_cost, wastage_pct, notes)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [p.date, p.supplier ?? '', p.raw_kg, p.rate, p.mandi_tax_pct ?? 0, p.transport ?? 0, p.other_cost ?? 0, p.wastage_pct ?? 30, p.notes ?? '']);
    }
    for (const e of data.expenses ?? []) {
      await run('insert into expenses(date, category, amount, notes) values ($1,$2,$3,$4)', [e.date, e.category, e.amount, e.notes ?? '']);
    }
    for (const [k, v] of Object.entries(data.settings ?? {})) {
      await run('insert into settings(key, value) values ($1,$2) on conflict (key) do update set value = excluded.value', [k, v]);
    }
    return { customers: data.customers.length, orders: data.orders.length };
  });
  refresh();
  return { ok: `Imported ${counts.orders} orders and ${counts.customers} customers.` };
}
