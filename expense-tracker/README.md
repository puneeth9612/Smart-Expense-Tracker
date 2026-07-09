# Expense Tracker

A calm, Scandinavian-themed expense tracker. Log expenses, set monthly budgets per
category, and watch each category fill up like a stacked stone cairn as you spend.

## Features

- Add expenses with category, note, and date
- Set a monthly budget per category
- Month-over-month navigation
- Spending trend chart + category breakdown chart
- Auto-generated insights (pace projections, biggest category, over-budget warnings)
- Data saved locally in your browser (`localStorage`) — private to your device
- Smooth entrance and hover animations throughout

## Getting started

```bash
npm install
npm run dev
```

Then open the local URL Vite prints (usually `http://localhost:5173`).

## Build for production

```bash
npm run build
npm run preview   # optional local preview of the production build
```

The production files are output to `dist/`.

## Deploying

Any static host works (the build output is plain static files):

- **GitHub Pages** — build, then push the `dist/` folder to a `gh-pages` branch
  (e.g. with the `gh-pages` npm package), or use a GitHub Actions workflow.
- **Vercel / Netlify** — import the repo, framework preset "Vite", done.

## Notes

- Data is stored per-browser via `localStorage`, so it won't sync across devices
  or browsers. Clearing browser data will clear your expenses.
- Currency is set to ₹ (INR) — change the `CURRENCY` constant in `src/App.jsx` if
  you'd like a different symbol.
