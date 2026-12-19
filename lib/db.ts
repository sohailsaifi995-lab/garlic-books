import { Pool, types } from 'pg';

// Return NUMERIC as JS numbers and DATE as plain 'YYYY-MM-DD' strings
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));
types.setTypeParser(1082, (v) => v);

export function dbUrl(): string | undefined {
  return process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.DATABASE_URL_UNPOOLED || process.env.POSTGRES_URL_NON_POOLING;
}

const g = globalThis as unknown as { _pool?: Pool; _ready?: Promise<void> };

function getPool(): Pool {
  if (!g._pool) {
    const url = dbUrl();
    if (!url) throw new Error('DATABASE_URL is not set. Add a Postgres database in Vercel (Storage → Neon).');
    g._pool = new Pool({ connectionString: url, max: 5 });
  }
  return g._pool;
}

const SCHEMA = `
create table if not exists settings (key text primary key, value numeric not null);
create table if not exists customers (
  id serial primary key, name text not null, phone text not null default '', phone2 text not null default '',
  address text not null default '', type text not null default 'retail', created_at timestamptz not null default now());
create table if not exists purchases (
  id serial primary key, date date not null, supplier text not null default '', raw_kg numeric not null,
  rate numeric not null, mandi_tax_pct numeric not null default 0, transport numeric not null default 0,
  other_cost numeric not null default 0, wastage_pct numeric not null default 30, notes text not null default '',
  created_at timestamptz not null default now());
create table if not exists orders (
  id serial primary key, date date not null, customer_id int references customers(id) on delete set null,
  qty_text text not null default '', kg numeric not null, grade text not null default '', amount numeric not null default 0,
  delivery_charge numeric not null default 0, delivery_cost numeric not null default 0, other_expense numeric not null default 0,
  received numeric not null default 0, payment_mode text not null default 'cash', notes text not null default '',
  created_at timestamptz not null default now());
create table if not exists expenses (
  id serial primary key, date date not null, category text not null, amount numeric not null,
  notes text not null default '', created_at timestamptz not null default now());
create index if not exists orders_date_idx on orders(date);
create index if not exists orders_customer_idx on orders(customer_id);
insert into settings(key, value) values
  ('packaging_per_kg', 5.8), ('labour_per_kg', 6), ('default_wastage_pct', 30),
  ('default_mandi_tax_pct', 8), ('monthly_fixed_cost', 10600)
on conflict (key) do nothing;
`;

async function ready() {
  if (!g._ready) {
    g._ready = getPool().query(SCHEMA).then(() => undefined).catch((e) => { g._ready = undefined; throw e; });
  }
  return g._ready;
}

export async function q<T = Record<string, any>>(text: string, params: unknown[] = []): Promise<T[]> {
  await ready();
  const r = await getPool().query(text, params as any[]);
  return r.rows as T[];
}

export async function tx<T>(fn: (run: (text: string, params?: unknown[]) => Promise<any[]>) => Promise<T>): Promise<T> {
  await ready();
  const client = await getPool().connect();
  try {
    await client.query('begin');
    const out = await fn(async (text, params = []) => (await client.query(text, params as any[])).rows);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback');
    throw e;
  } finally {
    client.release();
  }
}
