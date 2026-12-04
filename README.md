# Artha — Personal Finance & Cashflow Intelligence

A standalone, local-first personal finance dashboard for everyday spending and independent business income. Built with React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React, and Dexie/IndexedDB.

**Live app:** https://artha-orpin.vercel.app/

Your data stays in your own browser. Nothing is sent to a server, so the live link is safe to try. Export a JSON backup if you want to keep what you enter.

## Run locally

Install Node.js 20.19+ or 22+, then run:

```bash
npm install
npm run dev
```

Open the local address shown by Vite (typically http://localhost:5173).

For a production build:

```bash
npm run build
npm run preview
npm test
```

## Deployment

The app is deployed on [Vercel](https://vercel.com) at https://artha-orpin.vercel.app/. Each push to `main` triggers a new production deploy.

Vercel settings (detected automatically for Vite):

| Setting          | Value           |
| ---------------- | --------------- |
| Framework preset | Vite            |
| Build command    | `npm run build` |
| Output directory | `dist`          |
| Node.js version  | 20.x or 22.x    |

Because it is a fully static site with no backend or environment variables, it also deploys as-is to Cloudflare Pages, Netlify, or GitHub Pages.

## Quick usage

1. Choose a month or custom date range.
2. Press **Add transaction** or **Ctrl+K** (Cmd+K on Mac). Record income, expense, or refund.
3. Include the payment channel (UPI, cards, cash, bank transfer, net banking, wallet), context (Personal or Business), optional merchant, client/project, and reference.
4. Use the Transactions screen to search, filter, edit, delete, export CSV, or back up and restore JSON.
5. Set a monthly budget on the Budgets screen. Mark individual expenses as recurring and set an expected due date to list upcoming commitments.
6. Switch between **Cash-date** and **Adjusted spending** to control the month to which linked refunds are attributed.

## Financial rules

- All amounts are stored as integer paise.
- Gross outflow = sum of expenses; refund credits = sum of refunds; net spend = gross outflow minus refunds; net cashflow = income minus net spend.
- Cash-date view attributes refunds to the date received. Adjusted view attributes linked refunds to the original expense date; standalone refunds remain on their receipt date.
- Refunds can make net spend negative. Multiple linked refunds cannot exceed their original expense.
- Savings rate is unavailable when income is zero. Percentage change is unavailable when the prior baseline is zero.
- Forecast = spending to date / elapsed selected days × selected days, a simple extrapolation rather than a guarantee. The monthly budget is a reference limit, not a prorated budget for custom ranges.
- The app does **not** track actual bank account balances or automate payments.

## Privacy and backups

Records are stored in your browser's IndexedDB only. There is no backend, bank connection, or cloud sync. Clearing browser/site data or using a different browser/device may lose records. Export JSON backups frequently and keep them outside the browser. JSON backup includes all transactions and preferences; CSV includes currently visible filtered entries. Import **replaces** existing data after explicit confirmation. Import validation checks transaction structure and refund links. Never enter card numbers, PINs, passwords, or CVVs in the reference or notes fields.

## Known boundaries

- This is a manual-entry app, not a bank-integrated accounting system.
- Recurring entries are reminders, not auto-generated transactions or notifications.
- The forecast uses a simple daily-rate extrapolation; sparse data can be misleading.
- The app is browser-local. Assets must be loaded at least once, and offline availability is not guaranteed without a service worker.
- Financial context is recorded for each transaction, but there is no tax or bookkeeping automation.
