# Expense Tracker (Pocket Ledger)

A local-first, multi-currency expense tracker with a calm editorial dashboard and category insights.

## Features
- Record income and expense transactions with categories and dates
- Multi-currency entries with a configurable base currency
- Manual exchange-rate refresh from currency-api
- Dashboard totals, balance, and spending mix chart
- Search and filter activity; delete entries
- localStorage persistence with safe fallbacks

## Tech Stack
- React 19 + Vite 7
- Tailwind CSS (custom theme)
- Recharts

## Getting Started
```sh
npm install
npm run dev
```

## Scripts
- `npm run dev` - start the dev server
- `npm run build` - build for production
- `npm run preview` - preview the production build
- `npm run lint` - run ESLint

## Data Model
- Transaction: `{ id, name, amount, category, date, type, currency, createdAt }`
- Settings: `{ baseCurrency, currencies, rates, lastRatesAt }`

## Storage
- localStorage key: `expense-tracker:v1`
- Stored payload: `{ transactions, settings }`
- Parsing errors fall back to defaults; the app remains usable

## Currency and Rates
- Base currency defaults to `NGN`
- Rates represent `1 baseCurrency = rate in target currency`
- Base conversion: `amount / rate`
- Missing rates exclude transactions from totals and charts
- Base currency rate is always `1`

## Project Layout
- `index.html` mounts the app in `#root`
- `src/main.jsx` bootstraps React and imports `src/index.css`
- `src/App.jsx` contains the main UI and logic
- `src/index.css` holds global styles and font imports
- `tailwind.config.js` and `postcss.config.js` configure Tailwind

## Tests
- Tests are not configured yet.
