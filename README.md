# Garlic Books

Orders, customers, stock, money to collect, labour and profit for a peeled garlic business.
One web app: laptop layout on a big screen, phone layout on a phone. Same login, same data.

Built with Next.js 16, Postgres (Drizzle ORM), Tailwind CSS. Hosted on Vercel.

---

## Try the demo on this computer

1. `npm run demo:seed` fills an empty local database with made-up data. It stops if there is any data already.
2. `npm run dev`, then open http://localhost:3000. The demo login is at the top of `scripts/seed-demo.ts`.
3. To start again, stop the app, delete the `.data` folder and run step 1.

`npm test` checks the cost formulas and the weekly closing.

## How cost is worked out

- Garlic that comes back unpeeled is **not** a loss. It goes back into raw stock and is peeled again.
- Garlic used = unpeeled at start + bought − unpeeled left.
- Garlic cost per kg = cost of garlic used ÷ peeled kg.
- Labour is paid on **peeled** kg only, never on raw. Labour per kg = labour paid in the week or month ÷ peeled kg.
- Any cost can be typed for a single order (0 is allowed). That order keeps it, and the other orders share the rest.
- Peeling ratio = peeled ÷ given. Real loss = garlic used − peeled.
- New orders use the cost of the oldest garlic still in stock and say "estimate". **Weekly closing** makes them final and locks the week.
- Delivery is free for the customer. Each order carries the delivery cost you pay (usual amount in Settings, change it on any order).
- Garlic is costed stock by stock: the oldest purchase is used first, and a new purchase's rate starts only when the older garlic is finished. Closed weeks never change.
- Cash flow = money you put in + money collected − garlic, labour, packing, delivery, expenses and money you took out.

---

## Put it on Vercel (about 15 minutes, once)

### 1. Upload the code to GitHub
1. Create a free account at github.com if you don't have one.
2. Click **New repository**, name it `garlic-books`, keep it **Private**, click **Create**.
3. On the new page click **uploading an existing file**, drag in everything from this folder
   (not `node_modules`, `.next` or `.data` if you have them), then **Commit changes**.

### 2. Connect it to your Vercel project
1. In Vercel open your `garlic-books` project → **Settings → Git** → **Connect Git Repository** → pick the repo.
   (Or **Add New → Project** and import the repo.)
2. Framework is detected as Next.js. No build settings need changing.

### 3. Add the database (where your data is stored)
1. In the project, open **Storage → Create Database → Neon (Postgres)**. The free plan is enough to start.
2. Connect it to this project for all environments. This adds `DATABASE_URL` by itself.
3. The app creates its own tables the first time it starts.

### 4. Add these settings (Project → Settings → Environment Variables)

| Name | What to put | Needed? |
| --- | --- | --- |
| `DATABASE_URL` | Added by Neon in step 3 | Yes |
| `CRON_SECRET` | Any long random text, e.g. from a password generator | Recommended (protects the nightly backup link) |
| `GOOGLE_CLIENT_ID` | From step 5 | For Google Drive backup |
| `GOOGLE_CLIENT_SECRET` | From step 5 | For Google Drive backup |
| `SESSION_SECRET` | Any long random text | Optional (the app makes one if missing) |
| `APP_URL` | Your app address, e.g. `https://garlic-books.vercel.app` | Only if you use your own domain |

Then **Deployments → ⋯ → Redeploy**.

### 5. Google Drive backup: one-time Google setup
This lets the app save to *your* Drive. You do it once; after that, Settings only asks for your email.

1. Go to **console.cloud.google.com** and sign in with the Gmail where backups should go.
2. Top bar → project picker → **New project** → name it `Garlic Books` → **Create**.
3. Menu → **APIs & Services → Library** → search **Google Drive API** → **Enable**.
4. **APIs & Services → OAuth consent screen** (also called **Google Auth Platform**):
   - App name `Garlic Books`, your email as support and developer email.
   - Audience: **External**.
   - Data access / Scopes: add `.../auth/drive.file` (lets the app see only files it creates).
   - Under **Audience**, click **Publish app** so it is **In production**.
     (If you leave it in *Testing*, Google stops the connection after 7 days.)
5. **APIs & Services → Credentials → Create credentials → OAuth client ID**
   - Type: **Web application**
   - Authorised redirect URI: `https://YOUR-APP.vercel.app/api/google/callback`
     (use your real app address)
   - **Create**, then copy the **Client ID** and **Client secret** into Vercel (step 4) and redeploy.

When you connect, Google may show *"Google hasn't verified this app"*. That's normal for your own private app:
click **Advanced → Go to Garlic Books**.

### 6. Start using it
1. Open your app address. The first screen creates the **owner account** (your name, phone or email, password).
2. **Settings**: check your costs (packing, labour, usual price), add your UPI ID, then in **Google Drive backup**
   type your Gmail and press **Connect Google Drive**. The first backup is saved straight away.
3. **Stock → Add purchase** with your latest mandi buy, so the app knows your garlic cost.
4. If you already have peeled garlic, use **Stock → Correct stock** to add your opening stock.
5. On your phone: open the app in Chrome → menu ⋮ → **Add to Home screen**. It opens like an app.

---

## Daily backup

- Every night at about **11 pm India time** Vercel runs the backup (set in `vercel.json`).
- A file like `Garlic-Books-Backup-2026-12-19.xlsx` is saved in a Drive folder called **Garlic Books Backups**.
- Sheets inside: Summary, Orders, Customers, Payments received, Purchases, Peeling & labour, Expenses,
  Mandi rates, Stock corrections, Workers.
- **Settings → Back up now** saves one immediately. **Download Excel** saves a copy to your device anytime.
- If a backup fails (for example Google access was removed), Settings shows the reason. Press Connect again.

## How the numbers work

- **Raw cost per kg** = mandi rate × (1 + mandi tax %) + transport per kg
- **Peeled cost per kg** = raw cost ÷ (1 − wastage %). Uses your latest purchase.
- **Cost per kg of an order** = peeled cost + packing + labour per kg. Packing is typed per purchase in Cash flow and used by every order from that garlic.
  This is saved with each order, so old orders keep their real cost when prices change.
- **Order profit** = what the customer pays − kg × cost per kg − your delivery cost.
- **Monthly profit** = all order profits − rent & bills (Expenses). For a week, rent & bills are shared out by days.
- **No-loss point** = rent & bills ÷ (average price − cost per kg).
- **Stock**: purchases add raw; peeling moves raw → peeled; each order takes peeled stock out when it's saved.
- **Orders every** = average days between a customer's orders. *Gone quiet* = no order for 30+ days.

## Staff logins

Settings → People who use the app → Add a person. **Staff** can take orders, update deliveries, add stock and
labour, but don't see profit, money to collect, expenses or settings.

## Run it on your own computer (optional)

```bash
npm install
npm run dev
```
Open http://localhost:3000. Without `DATABASE_URL` it stores data in a local `.data` folder.
