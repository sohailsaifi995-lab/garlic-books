# Garlic Books

Private order book + profit & loss app for a peeled garlic business (Vyapar-style, with profit per order).

- **Dashboard**: profit / loss in plain words, stock in hand, cash position, money to collect, per-kg economics, 30-day chart
- **Orders**: every sale with its own profit or loss; filter by period, customer type, loss-making, unpaid
- **New sale**: shows the profit *while you type* and the lowest price that avoids a loss
- **Parties**: customer history, total bought, profit made, dues, WhatsApp button
- **Stock**: mandi purchases → garlic cost per peeled kg (avg of all purchases), stock left
- **Expenses**: rent, electricity, salaries
- **Price calculator**: try prices and volumes, see monthly profit & break-even
- **Settings**: packaging & labour cost per kg, one-time import, CSV backup

## Deploy on Vercel (about 10 minutes)

1. **Put the code on GitHub**: create a new *private* repository on github.com, click **"uploading an existing file"**, and drag in everything inside this folder (not the folder itself). Commit.
2. **Import into Vercel**: vercel.com → **Add New… → Project** → pick the repository → **Deploy**. (The first deploy works but shows an error page until steps 3–4 are done.)
3. **Add the database**: in the Vercel project → **Storage** → **Create Database** → **Neon (Postgres)** → Free plan → **Connect** to this project. Vercel adds `DATABASE_URL` for you.
4. **Add your password**: project → **Settings → Environment Variables**, add:
   - `APP_PASSWORD` = the password you'll use to open the app
   - `AUTH_SECRET` = any long random text (e.g. smash the keyboard for 30 characters)
5. **Redeploy**: **Deployments** → ⋯ on the latest → **Redeploy**.
6. Open your app URL, log in, go to **Settings → Import data** and upload `garlic-import.json` (your Google Sheet data). Done.

Tables are created automatically on first use. To change the password later, edit `APP_PASSWORD` and redeploy.

## How profit is calculated

- Garlic cost per peeled kg = (all mandi purchases incl. tax, transport, other) ÷ (peeled kg they produce after wastage). It's a running average, so it updates when you add purchases.
- Order profit = garlic amount + delivery charge − kg × (garlic cost + packaging + labour) − delivery cost you paid − other order expense.
- Net profit (dashboard) = order profits − expenses (rent, electricity…) in the chosen period.
- Stock in hand = peeled kg produced − kg sold. Valued at garlic cost.

## Run locally (optional)

```
npm install
cp .env.example .env.local   # fill in DATABASE_URL, APP_PASSWORD, AUTH_SECRET
npm run dev
```
