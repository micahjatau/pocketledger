import { useEffect, useMemo, useRef, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'

const STORAGE_KEY = 'expense-tracker:v1'
const EXCHANGE_API_PRIMARY =
  'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies'
const EXCHANGE_API_FALLBACK = 'https://latest.currency-api.pages.dev/v1/currencies'

const CATEGORY_OPTIONS = [
  'Food',
  'Rent',
  'Utilities',
  'Transport',
  'Shopping',
  'Health',
  'Fun',
  'Travel',
  'Other',
]

const CATEGORY_COLORS = [
  '#2f6f6d',
  '#f2b866',
  '#ee8c65',
  '#6d8b74',
  '#c78552',
  '#3e6165',
  '#d48a6a',
  '#8da394',
  '#b1856c',
]

const DEFAULT_SETTINGS = {
  baseCurrency: 'NGN',
  currencies: ['NGN'],
  rates: { NGN: 1 },
  lastRatesAt: null,
}

const getToday = () => new Date().toISOString().slice(0, 10)

const normalizeCurrency = (value) => String(value || '').trim().toUpperCase()

const sanitizeCurrency = (value, fallback) => {
  const normalized = normalizeCurrency(value)
  return isValidCurrency(normalized) ? normalized : fallback
}

const isValidCurrency = (value) => /^[A-Z]{3,5}$/.test(value)

const formatMoney = (amount, currency) => {
  if (!Number.isFinite(amount)) return '--'
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

const formatDate = (value) => {
  if (!value) return ''
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(parsed)
}

const formatTimestamp = (value) => {
  if (!value) return 'Never'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return value
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(parsed)
}

const formatRate = (value) => {
  if (!Number.isFinite(value)) return '--'
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 4,
  }).format(value)
}

const getRateForCurrency = (rates, baseCurrency, currency) => {
  if (!currency) return null
  if (currency === baseCurrency) return 1
  const rate = rates?.[currency]
  return typeof rate === 'number' && rate > 0 ? rate : null
}

const toBaseAmount = (amount, currency, settings) => {
  const rate = getRateForCurrency(
    settings.rates,
    settings.baseCurrency,
    currency,
  )
  if (!rate || !Number.isFinite(amount)) return null
  return amount / rate
}

const getCategoryAccent = (category) => {
  const index = CATEGORY_OPTIONS.indexOf(category)
  const color = CATEGORY_COLORS[
    index >= 0 ? index : CATEGORY_COLORS.length - 1
  ]
  const initials = category
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return { color, initials }
}

const getId = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `txn-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

const sanitizeSettings = (rawSettings) => {
  const baseCurrency = sanitizeCurrency(
    rawSettings?.baseCurrency,
    DEFAULT_SETTINGS.baseCurrency,
  )
  const currencies = Array.isArray(rawSettings?.currencies)
    ? rawSettings.currencies
        .map((currency) => normalizeCurrency(currency))
        .filter((currency) => isValidCurrency(currency))
    : [baseCurrency]
  const uniqueCurrencies = Array.from(new Set(currencies))
  if (!uniqueCurrencies.includes(baseCurrency)) {
    uniqueCurrencies.unshift(baseCurrency)
  }
  if (uniqueCurrencies.length === 0) {
    uniqueCurrencies.push(baseCurrency)
  }
  const rawRates =
    rawSettings?.rates && typeof rawSettings.rates === 'object'
      ? rawSettings.rates
      : {}
  const normalizedRates = Object.entries(rawRates).reduce(
    (accumulator, [code, value]) => {
      const normalizedCode = normalizeCurrency(code)
      if (!isValidCurrency(normalizedCode)) return accumulator
      accumulator[normalizedCode] = value
      return accumulator
    },
    {},
  )
  const rateCodes = Array.from(
    new Set([...uniqueCurrencies, ...Object.keys(normalizedRates)]),
  )
  const rates = {}
  rateCodes.forEach((code) => {
    if (code === baseCurrency) {
      rates[code] = 1
      return
    }
    const parsedRate = Number(normalizedRates?.[code])
    rates[code] = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : null
  })
  const lastRatesAt =
    typeof rawSettings?.lastRatesAt === 'string' ||
    typeof rawSettings?.lastRatesAt === 'number'
      ? rawSettings.lastRatesAt
      : DEFAULT_SETTINGS.lastRatesAt

  return {
    baseCurrency,
    currencies: uniqueCurrencies,
    rates,
    lastRatesAt,
  }
}

const sanitizeTransaction = (rawTransaction, settings) => {
  if (!rawTransaction || typeof rawTransaction !== 'object') return null

  const name =
    typeof rawTransaction.name === 'string' ? rawTransaction.name.trim() : ''
  const amount = Number(rawTransaction.amount)
  const type =
    rawTransaction.type === 'income' || rawTransaction.type === 'expense'
      ? rawTransaction.type
      : 'expense'
  const currency = sanitizeCurrency(
    rawTransaction.currency,
    settings?.baseCurrency || DEFAULT_SETTINGS.baseCurrency,
  )
  const rawCategory =
    typeof rawTransaction.category === 'string'
      ? rawTransaction.category.trim()
      : ''
  const category = CATEGORY_OPTIONS.includes(rawCategory) ? rawCategory : 'Other'
  const rawDate =
    typeof rawTransaction.date === 'string' ? rawTransaction.date : ''
  const createdAtValue = Number(rawTransaction.createdAt)
  const createdAt = Number.isFinite(createdAtValue) ? createdAtValue : Date.now()
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : new Date(createdAt).toISOString().slice(0, 10)
  const rawId =
    typeof rawTransaction.id === 'string' ||
    typeof rawTransaction.id === 'number'
      ? String(rawTransaction.id).trim()
      : ''
  const id = rawId || getId()

  if (!name || !Number.isFinite(amount) || amount <= 0) {
    return null
  }

  return {
    id,
    name,
    amount,
    category,
    date,
    type,
    currency,
    createdAt,
  }
}

const sanitizeTransactions = (rawTransactions, settings) => {
  if (!Array.isArray(rawTransactions)) return []
  return rawTransactions
    .map((transaction) => sanitizeTransaction(transaction, settings))
    .filter(Boolean)
}

const loadStoredState = () => {
  if (typeof window === 'undefined') {
    return { transactions: [], settings: DEFAULT_SETTINGS }
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return { transactions: [], settings: DEFAULT_SETTINGS }
    }
    const parsed = JSON.parse(raw)
    const settings = sanitizeSettings(parsed?.settings)
    const transactions = sanitizeTransactions(parsed?.transactions, settings)
    return { transactions, settings }
  } catch {
    return { transactions: [], settings: DEFAULT_SETTINGS }
  }
}

const saveStoredState = (nextState) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState))
  } catch {
    return
  }
}

const EmptyState = ({ title, body }) => (
  <div className="rounded-3xl border border-dune/60 bg-sand/80 px-6 py-10 text-center text-sm text-slate">
    <p className="font-display text-lg text-ink">{title}</p>
    <p className="mt-2 text-sm text-slate">{body}</p>
  </div>
)

const ChartTooltip = ({ active, payload, label, formatter }) => {
  if (!active || !payload?.length) return null
  const entry = payload[0]
  return (
    <div className="rounded-2xl border border-dune/70 bg-white/90 px-4 py-3 text-sm shadow-float backdrop-blur">
      <p className="font-semibold text-ink">{label || entry?.name}</p>
      <p className="mt-1 text-slate">
        {formatter ? formatter(entry.value) : entry.value}
      </p>
    </div>
  )
}

const IconGrid = ({ className }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
  >
    <rect x="2.5" y="2.5" width="6" height="6" rx="1.5" />
    <rect x="11.5" y="2.5" width="6" height="6" rx="1.5" />
    <rect x="2.5" y="11.5" width="6" height="6" rx="1.5" />
    <rect x="11.5" y="11.5" width="6" height="6" rx="1.5" />
  </svg>
)

const IconActivity = ({ className }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M2 12l4-4 4 4 4-6 4 4" />
    <path d="M2 17h16" />
  </svg>
)

const IconRates = ({ className }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M3 6h8" />
    <path d="M3 10h14" />
    <path d="M3 14h8" />
    <path d="M13 4l3 2-3 2" />
    <path d="M17 14l-3-2 3-2" />
  </svg>
)

const IconPlus = ({ className }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
  >
    <path d="M10 4v12" />
    <path d="M4 10h12" />
  </svg>
)

const IconSearch = ({ className }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 20 20"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
  >
    <circle cx="9" cy="9" r="5" />
    <path d="M13 13l4 4" />
  </svg>
)

function App() {
  const initialState = useMemo(() => loadStoredState(), [])
  const [transactions, setTransactions] = useState(initialState.transactions)
  const [settings, setSettings] = useState(initialState.settings)
  const [formState, setFormState] = useState({
    name: '',
    amount: '',
    category: CATEGORY_OPTIONS[0],
    date: getToday(),
    type: 'expense',
    currency: initialState.settings.baseCurrency,
  })
  const [formErrors, setFormErrors] = useState({})
  const [filters, setFilters] = useState({
    search: '',
    type: 'all',
    category: 'all',
  })
  const [currencyInput, setCurrencyInput] = useState('')
  const [currencyError, setCurrencyError] = useState('')
  const [rateStatus, setRateStatus] = useState({
    loading: false,
    error: '',
  })
  const [activeView, setActiveView] = useState('dashboard')
  const rateRequestRef = useRef(0)

  useEffect(() => {
    saveStoredState({ transactions, settings })
  }, [transactions, settings])

  useEffect(() => {
    setFormState((prev) => {
      const currencyAvailable = settings.currencies.includes(prev.currency)
      const nextCurrency = currencyAvailable
        ? prev.currency
        : settings.baseCurrency
      return { ...prev, currency: nextCurrency }
    })
  }, [settings.baseCurrency, settings.currencies])

  const totals = useMemo(() => {
    return transactions.reduce(
      (accumulator, transaction) => {
        const baseAmount = toBaseAmount(
          Number(transaction.amount),
          transaction.currency,
          settings,
        )
        if (baseAmount === null) {
          accumulator.missingRates += 1
          return accumulator
        }
        if (transaction.type === 'income') {
          accumulator.income += baseAmount
        } else {
          accumulator.expense += baseAmount
        }
        return accumulator
      },
      { income: 0, expense: 0, missingRates: 0 },
    )
  }, [transactions, settings])

  const balance = totals.income - totals.expense

  const categoryData = useMemo(() => {
    const totalsByCategory = CATEGORY_OPTIONS.reduce((accumulator, category) => {
      accumulator[category] = 0
      return accumulator
    }, {})
    let missingRates = 0

    transactions.forEach((transaction) => {
      if (transaction.type !== 'expense') return
      const baseAmount = toBaseAmount(
        Number(transaction.amount),
        transaction.currency,
        settings,
      )
      if (baseAmount === null) {
        missingRates += 1
        return
      }
      const category = CATEGORY_OPTIONS.includes(transaction.category)
        ? transaction.category
        : 'Other'
      totalsByCategory[category] += baseAmount
    })

    const data = Object.entries(totalsByCategory)
      .filter(([, value]) => value > 0)
      .map(([name, value], index) => ({
        name,
        value,
        color: CATEGORY_COLORS[index % CATEGORY_COLORS.length],
      }))
    return { data, missingRates }
  }, [transactions, settings])

  const filteredTransactions = useMemo(() => {
    const searchTerm = filters.search.trim().toLowerCase()
    return transactions
      .filter((transaction) => {
        const matchesSearch = searchTerm
          ? transaction.name.toLowerCase().includes(searchTerm) ||
            transaction.category.toLowerCase().includes(searchTerm)
          : true
        const matchesType =
          filters.type === 'all' || transaction.type === filters.type
        const matchesCategory =
          filters.category === 'all' ||
          transaction.category === filters.category
        return matchesSearch && matchesType && matchesCategory
      })
      .sort((a, b) => {
        const dateA = new Date(a.date).getTime()
        const dateB = new Date(b.date).getTime()
        if (dateA !== dateB) return dateB - dateA
        return (b.createdAt || 0) - (a.createdAt || 0)
      })
  }, [transactions, filters])

  const handleSubmit = (event) => {
    event.preventDefault()
    const nextErrors = {}
    const trimmedName = formState.name.trim()
    const amountValue = Number(formState.amount)
    const rateRequired =
      formState.currency !== settings.baseCurrency &&
      !getRateForCurrency(
        settings.rates,
        settings.baseCurrency,
        formState.currency,
      )

    if (!trimmedName) {
      nextErrors.name = 'Add a name for this transaction.'
    }
    if (!Number.isFinite(amountValue) || amountValue <= 0) {
      nextErrors.amount = 'Amount must be greater than zero.'
    }
    if (!formState.date) {
      nextErrors.date = 'Pick a date.'
    }
    if (rateRequired) {
      nextErrors.currency = `Add a rate for ${formState.currency}.`
    }

    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors)
      return
    }

    const nextTransaction = {
      id: getId(),
      name: trimmedName,
      amount: amountValue,
      category: formState.category,
      date: formState.date,
      type: formState.type,
      currency: formState.currency,
      createdAt: Date.now(),
    }

    setTransactions((prev) => [nextTransaction, ...prev])
    setFormState((prev) => ({
      ...prev,
      name: '',
      amount: '',
      date: getToday(),
    }))
    setFormErrors({})
  }

  const handleClearFilters = () => {
    setFilters({ search: '', type: 'all', category: 'all' })
  }

  const handleSetView = (nextView) => {
    setActiveView(nextView)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const handleDelete = (id) => {
    setTransactions((prev) => prev.filter((transaction) => transaction.id !== id))
  }

  const handleAddCurrency = () => {
    const normalized = normalizeCurrency(currencyInput)
    if (!isValidCurrency(normalized)) {
      setCurrencyError('Use a 3-5 letter code (e.g. USD).')
      return
    }
    if (settings.currencies.includes(normalized)) {
      setCurrencyError('That currency already exists.')
      return
    }
    setSettings((prev) => ({
      ...prev,
      currencies: [...prev.currencies, normalized],
      rates: {
        ...prev.rates,
        [normalized]: normalized === prev.baseCurrency ? 1 : null,
      },
    }))
    setCurrencyInput('')
    setCurrencyError('')
  }

  const handleRemoveCurrency = (code) => {
    if (code === settings.baseCurrency) return
    const usedInTransactions = transactions.some(
      (transaction) => transaction.currency === code,
    )
    setSettings((prev) => {
      const nextCurrencies = prev.currencies.filter((currency) => currency !== code)
      const nextRates = { ...prev.rates }
      if (!usedInTransactions) {
        delete nextRates[code]
      } else if (nextRates[code] === undefined) {
        nextRates[code] = null
      }
      return { ...prev, currencies: nextCurrencies, rates: nextRates }
    })
  }

  const handleBaseChange = (event) => {
    const nextBase = event.target.value
    setSettings((prev) => {
      if (prev.baseCurrency === nextBase) return prev
      const nextCurrencies = prev.currencies.includes(nextBase)
        ? prev.currencies
        : [nextBase, ...prev.currencies]
      const nextRates = nextCurrencies.reduce((accumulator, code) => {
        accumulator[code] = code === nextBase ? 1 : null
        return accumulator
      }, {})
      return {
        ...prev,
        baseCurrency: nextBase,
        currencies: nextCurrencies,
        rates: nextRates,
        lastRatesAt: null,
      }
    })
    refreshRates(nextBase)
  }

  const handleRateChange = (code, event) => {
    const rawValue = event.target.value
    if (rawValue === '') {
      setSettings((prev) => ({
        ...prev,
        rates: { ...prev.rates, [code]: null },
      }))
      return
    }
    const nextValue = event.target.valueAsNumber
    if (!Number.isFinite(nextValue) || nextValue <= 0) return
    setSettings((prev) => ({
      ...prev,
      rates: { ...prev.rates, [code]: nextValue },
    }))
  }

  const refreshRates = async (baseOverride) => {
    const baseCurrency = normalizeCurrency(
      typeof baseOverride === 'string' ? baseOverride : settings.baseCurrency,
    )
    if (!isValidCurrency(baseCurrency)) {
      setRateStatus({ loading: false, error: 'Invalid base currency.' })
      return
    }
    const transactionCurrencies = Array.from(
      new Set(
        transactions
          .map((transaction) => normalizeCurrency(transaction.currency))
          .filter((currency) => isValidCurrency(currency)),
      ),
    )
    const currenciesToUpdate = Array.from(
      new Set([...settings.currencies, ...transactionCurrencies, baseCurrency]),
    )
    const requestId = rateRequestRef.current + 1
    rateRequestRef.current = requestId
    setRateStatus({ loading: true, error: '' })
    try {
      const base = baseCurrency.toLowerCase()
      const endpoints = [
        `${EXCHANGE_API_PRIMARY}/${base}.json`,
        `${EXCHANGE_API_FALLBACK}/${base}.json`,
      ]
      let data = null

      for (const endpoint of endpoints) {
        try {
          const response = await fetch(endpoint)
          if (!response.ok) {
            continue
          }
          data = await response.json()
          break
        } catch {
          // Try the fallback endpoint.
        }
      }

      if (!data) {
        throw new Error('Unable to fetch rates right now.')
      }
      const baseRates = data?.[base]
      if (!baseRates) {
        throw new Error(`No rates found for ${baseCurrency}.`)
      }
      setSettings((prev) => {
        if (prev.baseCurrency.toLowerCase() !== base) {
          return prev
        }
        const nextRates = { ...prev.rates, [prev.baseCurrency]: 1 }
        currenciesToUpdate.forEach((code) => {
          if (code === prev.baseCurrency) return
          const apiRate = baseRates?.[code.toLowerCase()]
          if (typeof apiRate === 'number' && apiRate > 0) {
            nextRates[code] = apiRate
          }
        })
        return {
          ...prev,
          rates: nextRates,
          lastRatesAt: data?.date || new Date().toISOString(),
        }
      })
      if (rateRequestRef.current === requestId) {
        setRateStatus({ loading: false, error: '' })
      }
    } catch (error) {
      if (rateRequestRef.current === requestId) {
        setRateStatus({
          loading: false,
          error: error?.message || 'Unable to refresh rates.',
        })
      }
    }
  }

  const rateMissingForForm =
    formState.currency !== settings.baseCurrency &&
    !getRateForCurrency(
      settings.rates,
      settings.baseCurrency,
      formState.currency,
    )

  const showDashboard = activeView === 'dashboard'
  const showActivity = activeView === 'activity'
  const showRates = activeView === 'rates'
  const todayLabel = formatDate(getToday())
  const monthLabel = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    year: 'numeric',
  }).format(new Date())
  const syncStatusLabel = settings.lastRatesAt
    ? `Synced ${formatTimestamp(settings.lastRatesAt)}`
    : 'Not synced yet'
  const updatedLabel = settings.lastRatesAt
    ? formatTimestamp(settings.lastRatesAt)
    : 'Not synced'
  const benchmarkBaseLabel = `Base ${settings.baseCurrency}`
  const rateStatusLabel = totals.missingRates > 0
    ? `${totals.missingRates} missing rates`
    : 'All rates synced'
  const marketRates = settings.currencies
    .filter((currency) => currency !== settings.baseCurrency)
    .map((currency) => ({
      pair: `${settings.baseCurrency}/${currency}`,
      currency,
      rate: settings.rates?.[currency],
    }))
    .filter((entry) => Number.isFinite(entry.rate))
  const categoryTotal = categoryData.data.reduce(
    (total, entry) => total + entry.value,
    0,
  )
  const topCategory = categoryData.data.reduce((currentTop, entry) => {
    if (!currentTop || entry.value > currentTop.value) return entry
    return currentTop
  }, null)
  const topCategoryPercent =
    topCategory && categoryTotal > 0
      ? Math.round((topCategory.value / categoryTotal) * 100)
      : 0
  const hasFilters =
    filters.search.trim() || filters.type !== 'all' || filters.category !== 'all'
  const recentTransactions = filteredTransactions.slice(0, 3)

  const inputClass =
    'mt-2 w-full rounded-2xl border border-dune/60 bg-white px-4 py-3 text-sm text-ink shadow-sm placeholder:text-slate/50 transition focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/20'
  const navItemClass = (view) =>
    `flex flex-col items-center gap-1 text-[9px] font-semibold uppercase tracking-[0.3em] transition ${
      activeView === view ? 'text-ink' : 'text-slate/50'
    }`
  const navIconClass = (view) =>
    `h-5 w-5 ${activeView === view ? 'text-ink' : 'text-slate/50'}`

  return (
    <div className="min-h-screen bg-sand text-ink">
      <div className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 right-10 h-64 w-64 rounded-full bg-sage/20 blur-3xl animate-float-slow" />
        <div className="pointer-events-none absolute left-10 top-1/3 h-40 w-40 rounded-full bg-lagoon/30 blur-3xl animate-float-slow" />
        <div className="pointer-events-none absolute -bottom-20 right-1/3 h-56 w-56 rounded-full bg-amber/20 blur-3xl animate-float-slow" />

        <main className="relative z-10 mx-auto flex min-h-screen max-w-6xl flex-col gap-8 px-4 pb-32 pt-8 md:gap-10 md:pb-20 md:pt-12 lg:px-8">
          <header className="hidden items-end justify-between gap-6 md:flex">
            <div className="max-w-xl">
              <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                Personal wealth
              </p>
              <h1 className="mt-2 font-display text-4xl text-ink md:text-5xl">
                Pocket Ledger
              </h1>
              <p className="mt-3 text-sm text-slate">
                Your quiet space for mindful financial tracking.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-sm" />
                <span>{syncStatusLabel}</span>
              </div>
              <span className="h-3 w-px bg-dune/60" />
              <span>{todayLabel}</span>
            </div>
          </header>

          <section className="hidden md:block">
            <div className="relative overflow-hidden rounded-[36px] bg-gradient-to-br from-pine via-sage to-ink p-8 text-white shadow-2xl shadow-sage/30 md:p-12">
              <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-emerald-400/10 blur-3xl" />
              <div className="absolute bottom-0 left-0 h-24 w-24 rounded-full bg-amber/20 blur-2xl" />
              <div className="relative z-10 flex flex-col gap-8 md:flex-row md:flex-wrap md:items-end md:justify-between md:gap-6">
                <div className="space-y-4 md:flex-1">
                  <div className="flex items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.3em] text-sand/70">
                    <span>Total portfolio balance</span>
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  </div>
                  <div className="font-display text-5xl leading-[0.95] tracking-tight text-white md:pr-6 md:text-7xl lg:text-8xl md:whitespace-nowrap">
                    {formatMoney(balance, settings.baseCurrency)}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-sand/70">
                    <span>Consolidated value in {settings.baseCurrency}</span>
                    <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.2em]">
                      {settings.currencies.length} assets
                    </span>
                  </div>
                </div>
                <div className="flex w-full flex-col gap-3 md:ml-auto md:w-auto md:flex-row md:flex-nowrap">
                  <div className="rounded-2xl bg-white/10 px-5 py-4 backdrop-blur md:min-w-[180px]">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/60">
                      Monthly income
                    </p>
                    <p className="mt-2 font-display text-2xl text-white">
                      {formatMoney(totals.income, settings.baseCurrency)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-white/10 px-5 py-4 backdrop-blur md:min-w-[180px]">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-white/60">
                      Expenses
                    </p>
                    <p className="mt-2 font-display text-2xl text-white">
                      {formatMoney(totals.expense, settings.baseCurrency)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="hidden gap-6 md:grid lg:grid-cols-[1.35fr_0.65fr]">
            <div className="flex flex-col gap-6">
              <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                      New entry
                    </p>
                    <h2 className="mt-2 font-display text-2xl text-ink">
                      Record transaction
                    </h2>
                  </div>
                  <div className="flex rounded-full bg-sand/70 p-1 text-[10px] font-semibold uppercase tracking-wide text-slate">
                    {['expense', 'income'].map((type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() =>
                          setFormState((prev) => ({ ...prev, type }))
                        }
                        className={`rounded-full px-4 py-2 transition ${
                          formState.type === type
                            ? 'bg-ink text-white shadow-sm'
                            : 'text-slate'
                        }`}
                      >
                        {type === 'expense' ? 'Expense' : 'Income'}
                      </button>
                    ))}
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="mt-6 grid gap-5">
                  <div className="grid gap-5 md:grid-cols-2">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Reference name
                      <input
                        type="text"
                        value={formState.name}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            name: event.target.value,
                          }))
                        }
                        placeholder="Grocery run, salary"
                        className={inputClass}
                      />
                      {formErrors.name ? (
                        <span className="mt-2 block text-xs text-coral">
                          {formErrors.name}
                        </span>
                      ) : null}
                    </label>

                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Value amount
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formState.amount}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            amount: event.target.value,
                          }))
                        }
                        placeholder="0.00"
                        className={inputClass}
                      />
                      {formErrors.amount ? (
                        <span className="mt-2 block text-xs text-coral">
                          {formErrors.amount}
                        </span>
                      ) : null}
                    </label>
                  </div>

                  <div className="grid gap-5 md:grid-cols-3">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Classification
                      <select
                        value={formState.category}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            category: event.target.value,
                          }))
                        }
                        className={inputClass}
                      >
                        {CATEGORY_OPTIONS.map((category) => (
                          <option key={category} value={category}>
                            {category}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Currency
                      <select
                        value={formState.currency}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            currency: event.target.value,
                          }))
                        }
                        className={inputClass}
                      >
                        {settings.currencies.map((currency) => (
                          <option key={currency} value={currency}>
                            {currency}
                          </option>
                        ))}
                      </select>
                      {rateMissingForForm ? (
                        <span className="mt-2 block text-xs text-coral">
                          Add a rate for {formState.currency}.
                        </span>
                      ) : null}
                    </label>

                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Date
                      <input
                        type="date"
                        value={formState.date}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            date: event.target.value,
                          }))
                        }
                        className={inputClass}
                      />
                      {formErrors.date ? (
                        <span className="mt-2 block text-xs text-coral">
                          {formErrors.date}
                        </span>
                      ) : null}
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-sand/70 pt-4">
                    {formErrors.currency ? (
                      <span className="text-xs text-coral">
                        {formErrors.currency}
                      </span>
                    ) : (
                      <span className="text-xs text-slate">
                        Auto-converted using {settings.baseCurrency} base rates.
                      </span>
                    )}
                    <button
                      type="submit"
                      className="rounded-full bg-pine px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-white shadow-soft transition hover:bg-ink"
                    >
                      Create transaction
                    </button>
                  </div>
                </form>
              </div>

              <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                      Activity log
                    </p>
                    <h2 className="mt-2 font-display text-2xl text-ink">
                      Recent history
                    </h2>
                  </div>
                  <span className="text-xs text-slate">
                    {filteredTransactions.length} of {transactions.length}
                  </span>
                </div>

                <div className="mt-5 grid gap-3 rounded-2xl bg-sand/70 p-4 md:grid-cols-3">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                    Search
                    <input
                      type="search"
                      value={filters.search}
                      onChange={(event) =>
                        setFilters((prev) => ({
                          ...prev,
                          search: event.target.value,
                        }))
                      }
                      placeholder="Search name or category"
                      className={inputClass}
                    />
                  </label>
                  <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                    Type
                    <select
                      value={filters.type}
                      onChange={(event) =>
                        setFilters((prev) => ({
                          ...prev,
                          type: event.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="all">All</option>
                      <option value="income">Income</option>
                      <option value="expense">Expense</option>
                    </select>
                  </label>
                  <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                    Category
                    <select
                      value={filters.category}
                      onChange={(event) =>
                        setFilters((prev) => ({
                          ...prev,
                          category: event.target.value,
                        }))
                      }
                      className={inputClass}
                    >
                      <option value="all">All</option>
                      {CATEGORY_OPTIONS.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="mt-4 flex items-center justify-between text-xs text-slate">
                  <span>{rateStatusLabel}</span>
                  {hasFilters ? (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="text-xs font-semibold uppercase tracking-[0.2em] text-sage"
                    >
                      Clear filters
                    </button>
                  ) : null}
                </div>

                <div className="mt-5 grid gap-3">
                  {filteredTransactions.length === 0 ? (
                    <EmptyState
                      title="No transactions yet"
                      body="Add your first entry to see spending history here."
                    />
                  ) : (
                    filteredTransactions.map((transaction, index) => {
                      const baseAmount = toBaseAmount(
                        Number(transaction.amount),
                        transaction.currency,
                        settings,
                      )
                      const isIncome = transaction.type === 'income'
                      const { color, initials } = getCategoryAccent(
                        transaction.category,
                      )
                      return (
                        <div
                          key={transaction.id}
                          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dune/50 bg-white px-5 py-4 text-sm shadow-sm"
                          style={{ animationDelay: `${index * 40}ms` }}
                        >
                          <div className="flex items-center gap-4">
                            <div
                              className="flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-semibold text-white shadow-sm"
                              style={{ backgroundColor: color }}
                            >
                              {initials}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-ink">
                                  {transaction.name}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-1 text-[9px] font-semibold uppercase tracking-wide ${
                                    isIncome
                                      ? 'bg-lagoon/60 text-pine'
                                      : 'bg-amber/30 text-amber'
                                  }`}
                                >
                                  {transaction.type}
                                </span>
                              </div>
                              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate">
                                <span>{formatDate(transaction.date)}</span>
                                <span className="text-slate/40">|</span>
                                <span>{transaction.category}</span>
                                <span className="text-slate/40">|</span>
                                <span>{transaction.currency}</span>
                                {baseAmount === null ? (
                                  <span className="text-coral">
                                    Missing rate
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-right">
                              <p
                                className={`font-semibold ${
                                  isIncome ? 'text-sage' : 'text-ink'
                                }`}
                              >
                                {formatMoney(
                                  Number(transaction.amount),
                                  transaction.currency,
                                )}
                              </p>
                              {transaction.currency !== settings.baseCurrency &&
                              baseAmount !== null ? (
                                <p className="text-xs text-slate">
                                  ~ {formatMoney(
                                    baseAmount,
                                    settings.baseCurrency,
                                  )}
                                </p>
                              ) : null}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDelete(transaction.id)}
                              className="rounded-full border border-transparent bg-sand px-3 py-2 text-xs font-semibold text-slate transition hover:text-coral"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-6">
              <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft md:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                      Currency studio
                    </p>
                    <h2 className="mt-2 font-display text-xl text-ink">
                      Display base
                    </h2>
                  </div>
                  <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                    {rateStatusLabel}
                  </span>
                </div>

                <div className="mt-5 grid gap-4">
                  <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                    Base currency
                    <select
                      value={settings.baseCurrency}
                      onChange={handleBaseChange}
                      className={inputClass}
                    >
                      {settings.currencies.map((currency) => (
                        <option key={currency} value={currency}>
                          {currency}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Add new tracker
                      <div className="mt-2 flex flex-wrap gap-2">
                        <input
                          type="text"
                          value={currencyInput}
                          onChange={(event) =>
                            setCurrencyInput(event.target.value)
                          }
                          placeholder="USD"
                          className="w-full flex-1 rounded-2xl border border-dune/60 bg-white px-4 py-3 text-sm text-ink shadow-sm placeholder:text-slate/50 focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/20"
                        />
                        <button
                          type="button"
                          onClick={handleAddCurrency}
                          className="rounded-2xl bg-ink px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white"
                        >
                          Add
                        </button>
                      </div>
                    </label>
                    {currencyError ? (
                      <p className="mt-2 text-xs text-coral">{currencyError}</p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft md:p-7">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                      Live benchmarks
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      <h2 className="font-display text-xl text-ink">
                        Exchange rates
                      </h2>
                      <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                        {benchmarkBaseLabel}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={refreshRates}
                    disabled={rateStatus.loading}
                    className="rounded-full border border-sage/40 bg-white px-4 py-2 text-[10px] font-semibold uppercase tracking-wide text-sage transition hover:border-sage hover:bg-sage hover:text-white disabled:opacity-60"
                  >
                    {rateStatus.loading ? 'Refreshing...' : 'Refresh rates'}
                  </button>
                </div>

                <div className="mt-5 grid gap-3">
                  {settings.currencies.map((currency) => (
                    <div
                      key={currency}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dune/60 bg-sand/60 px-4 py-3 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink">{currency}</span>
                        {currency === settings.baseCurrency ? (
                          <span className="rounded-full bg-lagoon/60 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-pine">
                            Base
                          </span>
                        ) : null}
                        <span className="text-xs text-slate">
                          1 {settings.baseCurrency} =
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          step="0.0001"
                          min="0"
                          disabled={currency === settings.baseCurrency}
                          value={settings.rates[currency] ?? ''}
                          onChange={(event) =>
                            handleRateChange(currency, event)
                          }
                          className="w-24 rounded-2xl border border-dune/60 bg-white px-3 py-2 text-xs text-ink shadow-sm focus:border-sage focus:outline-none focus:ring-2 focus:ring-sage/20 disabled:bg-sand/50"
                        />
                        <span className="text-xs text-slate">{currency}</span>
                        {currency !== settings.baseCurrency ? (
                          <button
                            type="button"
                            onClick={() => handleRemoveCurrency(currency)}
                            className="text-xs font-semibold text-slate transition hover:text-coral"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>

                {rateStatus.error ? (
                  <p className="mt-4 text-xs text-coral">{rateStatus.error}</p>
                ) : null}

                <div className="mt-5 flex items-center justify-between text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                  <span>Source: currency-api</span>
                  <span>Updated {updatedLabel}</span>
                </div>
              </div>

              <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft md:p-7">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                      Allocation
                    </p>
                    <h2 className="mt-2 font-display text-xl text-ink">
                      Spending mix
                    </h2>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-semibold text-ink">
                      {formatMoney(totals.expense, settings.baseCurrency)}
                    </span>
                    <span className="block text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                      Total
                    </span>
                  </div>
                </div>

                {categoryData.data.length === 0 ? (
                  <div className="mt-6">
                    <EmptyState
                      title="No expense data"
                      body="Add expense transactions to see a category breakdown."
                    />
                  </div>
                ) : (
                  <div className="mt-6">
                    <div className="relative mx-auto h-48 w-48">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categoryData.data}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={60}
                            outerRadius={90}
                            paddingAngle={2}
                            startAngle={90}
                            endAngle={-270}
                          >
                            {categoryData.data.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            content={
                              <ChartTooltip
                                formatter={(value) =>
                                  formatMoney(value, settings.baseCurrency)
                                }
                              />
                            }
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                          Top category
                        </span>
                        <span className="mt-1 font-display text-lg text-ink">
                          {topCategory ? topCategory.name : 'No data'}
                        </span>
                        {topCategory ? (
                          <span className="mt-1 text-[10px] text-slate">
                            {topCategoryPercent}% of spend
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-6 grid gap-2 text-sm text-slate">
                      {categoryData.data.map((entry) => {
                        const percent = categoryTotal
                          ? Math.round((entry.value / categoryTotal) * 100)
                          : 0
                        return (
                          <div
                            key={entry.name}
                            className="flex items-center justify-between rounded-2xl bg-sand/60 px-4 py-3"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: entry.color }}
                              />
                              <span className="text-xs font-semibold text-slate">
                                {entry.name}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="block text-xs font-semibold text-ink">
                                {formatMoney(entry.value, settings.baseCurrency)}
                              </span>
                              <span className="text-[9px] text-slate/60">
                                {percent}%
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
                {categoryData.missingRates > 0 ? (
                  <p className="mt-4 text-xs text-coral">
                    {categoryData.missingRates} expense entries are missing
                    exchange rates.
                  </p>
                ) : null}
              </div>
            </div>
          </section>

          <section className="space-y-6 md:hidden">
            {showDashboard ? (
              <div className="space-y-6">
                <header className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                    Personal wealth
                  </p>
                  <div className="flex items-end justify-between">
                    <div>
                      <h1 className="font-display text-3xl text-ink">
                        Pocket Ledger
                      </h1>
                      <p className="mt-1 text-xs text-slate">
                        Mindful tracking for everyday spending.
                      </p>
                    </div>
                    <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      {todayLabel}
                    </span>
                  </div>
                </header>

                <div className="relative overflow-hidden rounded-[32px] bg-gradient-to-br from-pine via-sage to-ink p-6 text-white shadow-2xl shadow-sage/30">
                  <div className="absolute -right-10 -top-10 h-28 w-28 rounded-full bg-emerald-400/10 blur-2xl" />
                  <div className="space-y-4">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-sand/70">
                      Total portfolio balance
                    </p>
                    <p className="font-display text-4xl tracking-tight text-white">
                      {formatMoney(balance, settings.baseCurrency)}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 text-[10px] font-semibold uppercase tracking-[0.25em] text-sand/70">
                      <span className="rounded-full bg-white/10 px-3 py-2">
                        Base {settings.baseCurrency}
                      </span>
                      <span className="rounded-full bg-white/10 px-3 py-2">
                        {settings.currencies.length} assets
                      </span>
                    </div>
                  </div>
                  <div className="mt-6 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-white/10 px-4 py-3">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.3em] text-white/60">
                        Income
                      </p>
                      <p className="mt-2 text-sm font-semibold">
                        {formatMoney(totals.income, settings.baseCurrency)}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/10 px-4 py-3">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.3em] text-white/60">
                        Expenses
                      </p>
                      <p className="mt-2 text-sm font-semibold">
                        {formatMoney(totals.expense, settings.baseCurrency)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                        New entry
                      </p>
                      <h2 className="mt-2 font-display text-xl text-ink">
                        Record transaction
                      </h2>
                    </div>
                    <div className="flex rounded-full bg-sand/70 p-1 text-[10px] font-semibold uppercase tracking-wide text-slate">
                      {['expense', 'income'].map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() =>
                            setFormState((prev) => ({ ...prev, type }))
                          }
                          className={`rounded-full px-4 py-2 transition ${
                            formState.type === type
                              ? 'bg-ink text-white shadow-sm'
                              : 'text-slate'
                          }`}
                        >
                          {type === 'expense' ? 'Expense' : 'Income'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <form onSubmit={handleSubmit} className="mt-5 grid gap-5">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Reference name
                      <input
                        type="text"
                        value={formState.name}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            name: event.target.value,
                          }))
                        }
                        placeholder="Grocery run, salary"
                        className={inputClass}
                      />
                      {formErrors.name ? (
                        <span className="mt-2 block text-xs text-coral">
                          {formErrors.name}
                        </span>
                      ) : null}
                    </label>

                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Value amount
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={formState.amount}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            amount: event.target.value,
                          }))
                        }
                        placeholder="0.00"
                        className={inputClass}
                      />
                      {formErrors.amount ? (
                        <span className="mt-2 block text-xs text-coral">
                          {formErrors.amount}
                        </span>
                      ) : null}
                    </label>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                        Classification
                        <select
                          value={formState.category}
                          onChange={(event) =>
                            setFormState((prev) => ({
                              ...prev,
                              category: event.target.value,
                            }))
                          }
                          className={inputClass}
                        >
                          {CATEGORY_OPTIONS.map((category) => (
                            <option key={category} value={category}>
                              {category}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                        Currency
                        <select
                          value={formState.currency}
                          onChange={(event) =>
                            setFormState((prev) => ({
                              ...prev,
                              currency: event.target.value,
                            }))
                          }
                          className={inputClass}
                        >
                          {settings.currencies.map((currency) => (
                            <option key={currency} value={currency}>
                              {currency}
                            </option>
                          ))}
                        </select>
                        {rateMissingForForm ? (
                          <span className="mt-2 block text-xs text-coral">
                            Add a rate for {formState.currency}.
                          </span>
                        ) : null}
                      </label>
                    </div>

                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Date
                      <input
                        type="date"
                        value={formState.date}
                        onChange={(event) =>
                          setFormState((prev) => ({
                            ...prev,
                            date: event.target.value,
                          }))
                        }
                        className={inputClass}
                      />
                      {formErrors.date ? (
                        <span className="mt-2 block text-xs text-coral">
                          {formErrors.date}
                        </span>
                      ) : null}
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-sand/70 pt-4">
                      {formErrors.currency ? (
                        <span className="text-xs text-coral">
                          {formErrors.currency}
                        </span>
                      ) : (
                        <span className="text-xs text-slate">
                          Auto-converted using {settings.baseCurrency} base rates.
                        </span>
                      )}
                      <button
                        type="submit"
                        className="w-full rounded-full bg-pine px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-white shadow-soft"
                      >
                        Create transaction
                      </button>
                    </div>
                  </form>
                </div>

                <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                        Activity log
                      </p>
                      <h2 className="mt-2 font-display text-xl text-ink">
                        Recent history
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSetView('activity')}
                      className="text-[10px] font-semibold uppercase tracking-[0.3em] text-sage"
                    >
                      View all
                    </button>
                  </div>

                  <div className="mt-4 grid gap-3">
                    {recentTransactions.length === 0 ? (
                      <EmptyState
                        title="No transactions yet"
                        body="Add your first entry to see spending history here."
                      />
                    ) : (
                      recentTransactions.map((transaction) => {
                        const baseAmount = toBaseAmount(
                          Number(transaction.amount),
                          transaction.currency,
                          settings,
                        )
                        const isIncome = transaction.type === 'income'
                        const { color, initials } = getCategoryAccent(
                          transaction.category,
                        )
                        return (
                          <div
                            key={transaction.id}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-dune/50 bg-white px-4 py-3 text-xs shadow-sm"
                          >
                            <div className="flex items-center gap-3">
                              <div
                                className="flex h-10 w-10 items-center justify-center rounded-2xl text-xs font-semibold text-white"
                                style={{ backgroundColor: color }}
                              >
                                {initials}
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-ink">
                                    {transaction.name}
                                  </span>
                                  <span
                                    className={`rounded-full px-2 py-1 text-[8px] font-semibold uppercase tracking-wide ${
                                      isIncome
                                        ? 'bg-lagoon/60 text-pine'
                                        : 'bg-amber/30 text-amber'
                                    }`}
                                  >
                                    {transaction.type}
                                  </span>
                                </div>
                                <div className="mt-1 text-[10px] text-slate">
                                  {formatDate(transaction.date)} •{' '}
                                  {transaction.currency}
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <p
                                className={`text-xs font-semibold ${
                                  isIncome ? 'text-sage' : 'text-ink'
                                }`}
                              >
                                {formatMoney(
                                  Number(transaction.amount),
                                  transaction.currency,
                                )}
                              </p>
                              {transaction.currency !== settings.baseCurrency &&
                              baseAmount !== null ? (
                                <p className="text-[10px] text-slate">
                                  ~ {formatMoney(
                                    baseAmount,
                                    settings.baseCurrency,
                                  )}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        )
                      })
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {showActivity ? (
              <div className="space-y-6">
                <header className="sticky top-0 z-30 -mx-4 bg-sand/90 px-4 py-4 backdrop-blur">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                        {monthLabel}
                      </p>
                      <h2 className="mt-1 font-display text-2xl text-ink">
                        Activity log
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-dune/60 bg-white text-slate"
                    >
                      <IconSearch className="h-4 w-4" />
                    </button>
                  </div>
                </header>

                <div className="flex items-center justify-between px-1">
                  <div className="rounded-full border border-dune/60 bg-white px-4 py-2 text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                    Last 30 days
                  </div>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="text-[9px] font-semibold uppercase tracking-[0.3em] text-sage"
                  >
                    View all
                  </button>
                </div>

                <div className="space-y-3">
                  {filteredTransactions.length === 0 ? (
                    <EmptyState
                      title="No activity yet"
                      body="Add your first entry to see activity here."
                    />
                  ) : (
                    filteredTransactions.map((transaction) => {
                      const baseAmount = toBaseAmount(
                        Number(transaction.amount),
                        transaction.currency,
                        settings,
                      )
                      const isIncome = transaction.type === 'income'
                      const { color, initials } = getCategoryAccent(
                        transaction.category,
                      )
                      return (
                        <div
                          key={transaction.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-dune/50 bg-white px-4 py-4 text-xs shadow-sm"
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className="flex h-11 w-11 items-center justify-center rounded-2xl text-xs font-semibold text-white"
                              style={{ backgroundColor: color }}
                            >
                              {initials}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-ink">
                                  {transaction.name}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-1 text-[7px] font-semibold uppercase tracking-wide ${
                                    isIncome
                                      ? 'bg-lagoon/60 text-pine'
                                      : 'bg-amber/30 text-amber'
                                  }`}
                                >
                                  {transaction.type}
                                </span>
                              </div>
                              <div className="mt-1 text-[10px] text-slate">
                                {formatDate(transaction.date)} •{' '}
                                {transaction.currency}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p
                              className={`text-xs font-semibold ${
                                isIncome ? 'text-sage' : 'text-ink'
                              }`}
                            >
                              {formatMoney(
                                Number(transaction.amount),
                                transaction.currency,
                              )}
                            </p>
                            {transaction.currency !== settings.baseCurrency &&
                            baseAmount !== null ? (
                              <p className="text-[10px] text-slate">
                                ~ {formatMoney(
                                  baseAmount,
                                  settings.baseCurrency,
                                )}
                              </p>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => handleDelete(transaction.id)}
                              className="mt-2 text-[9px] font-semibold uppercase tracking-[0.2em] text-slate/60"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                        Allocation
                      </p>
                      <h2 className="mt-2 font-display text-xl text-ink">
                        Spending mix
                      </h2>
                    </div>
                    <div className="text-right">
                      <span className="text-xs font-semibold text-ink">
                        {formatMoney(totals.expense, settings.baseCurrency)}
                      </span>
                      <span className="block text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                        Total
                      </span>
                    </div>
                  </div>

                  {categoryData.data.length === 0 ? (
                    <div className="mt-6">
                      <EmptyState
                        title="No expense data"
                        body="Add expense transactions to see a category breakdown."
                      />
                    </div>
                  ) : (
                    <div className="mt-6">
                      <div className="relative mx-auto h-44 w-44">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={categoryData.data}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={50}
                              outerRadius={80}
                              paddingAngle={2}
                              startAngle={90}
                              endAngle={-270}
                            >
                              {categoryData.data.map((entry) => (
                                <Cell key={entry.name} fill={entry.color} />
                              ))}
                            </Pie>
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                          <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                            Top category
                          </span>
                          <span className="mt-1 font-display text-base text-ink">
                            {topCategory ? topCategory.name : 'No data'}
                          </span>
                        </div>
                      </div>
                      <div className="mt-5 grid gap-2">
                        {categoryData.data.map((entry) => {
                          const percent = categoryTotal
                            ? Math.round((entry.value / categoryTotal) * 100)
                            : 0
                          return (
                            <div
                              key={entry.name}
                              className="flex items-center justify-between rounded-2xl bg-sand/60 px-4 py-3 text-xs"
                            >
                              <div className="flex items-center gap-2">
                                <span
                                  className="h-2.5 w-2.5 rounded-full"
                                  style={{ backgroundColor: entry.color }}
                                />
                                <span className="text-xs font-semibold text-slate">
                                  {entry.name}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="block text-xs font-semibold text-ink">
                                  {formatMoney(entry.value, settings.baseCurrency)}
                                </span>
                                <span className="text-[9px] text-slate/60">
                                  {percent}%
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-3xl border border-dune/60 bg-sand/70 p-6 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.3em] text-sage">
                        Market brief
                      </span>
                    </div>
                    <span className="text-[9px] text-slate/60">
                      Updated {updatedLabel}
                    </span>
                  </div>
                  <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
                    {marketRates.length === 0 ? (
                      <span className="text-xs text-slate">
                        No market rates yet. Refresh to load the latest.
                      </span>
                    ) : (
                      marketRates.map((rate) => (
                        <div
                          key={rate.currency}
                          className="min-w-[110px] rounded-2xl border border-dune/60 bg-white px-4 py-3 text-xs"
                        >
                          <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-slate/50">
                            {rate.pair}
                          </span>
                          <p className="mt-2 text-sm font-semibold text-ink">
                            {formatRate(rate.rate)}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : null}

            {showRates ? (
              <div className="space-y-6">
                <header className="sticky top-0 z-30 -mx-4 bg-sand/90 px-4 py-4 backdrop-blur">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                        Global markets
                      </p>
                      <h2 className="mt-1 font-display text-2xl text-ink">
                        Currencies
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={refreshRates}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-dune/60 bg-white text-slate"
                    >
                      <IconRates className="h-4 w-4" />
                    </button>
                  </div>
                </header>

                <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                      Currency studio
                    </span>
                  </div>
                  <div className="mt-5 grid gap-4">
                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Display base
                      <select
                        value={settings.baseCurrency}
                        onChange={handleBaseChange}
                        className={inputClass}
                      >
                        {settings.currencies.map((currency) => (
                          <option key={currency} value={currency}>
                            {currency}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-[10px] font-semibold uppercase tracking-[0.3em] text-slate/60">
                      Add new tracker
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          value={currencyInput}
                          onChange={(event) =>
                            setCurrencyInput(event.target.value)
                          }
                          placeholder="ISO Code"
                          className="flex-1 rounded-2xl border border-dune/60 bg-white px-4 py-3 text-sm text-ink shadow-sm"
                        />
                        <button
                          type="button"
                          onClick={handleAddCurrency}
                          className="rounded-2xl bg-ink px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white"
                        >
                          Add
                        </button>
                      </div>
                    </label>
                    {currencyError ? (
                      <p className="text-xs text-coral">{currencyError}</p>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-3xl border border-dune/60 bg-white/90 p-6 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.35em] text-slate/60">
                        Live benchmarks
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xl text-ink">
                          Exchange rates
                        </h3>
                        <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                          {benchmarkBaseLabel}
                        </span>
                      </div>
                    </div>
                    <span className="text-[9px] font-semibold uppercase tracking-[0.3em] text-slate/50">
                      {rateStatusLabel}
                    </span>
                  </div>

                  <div className="mt-5 grid gap-3">
                    {settings.currencies.map((currency) => (
                      <div
                        key={currency}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dune/60 bg-sand/60 px-4 py-3 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-ink">{currency}</span>
                          {currency === settings.baseCurrency ? (
                            <span className="rounded-full bg-lagoon/60 px-2 py-1 text-[9px] font-semibold uppercase tracking-wide text-pine">
                              Base
                            </span>
                          ) : null}
                          <span className="text-[10px] text-slate">
                            1 {settings.baseCurrency} =
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="0.0001"
                            min="0"
                            disabled={currency === settings.baseCurrency}
                            value={settings.rates[currency] ?? ''}
                            onChange={(event) =>
                              handleRateChange(currency, event)
                            }
                            className="w-24 rounded-2xl border border-dune/60 bg-white px-3 py-2 text-[11px] text-ink shadow-sm"
                          />
                          <span className="text-[10px] text-slate">
                            {currency}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {rateStatus.error ? (
                    <p className="mt-4 text-xs text-coral">{rateStatus.error}</p>
                  ) : null}
                </div>

                <div className="rounded-3xl border border-dune/60 bg-sand/70 p-6 shadow-soft">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-sage">
                        Market rates
                      </p>
                      <p className="mt-2 text-lg font-semibold text-ink">
                        Live synced
                      </p>
                      <p className="mt-1 text-xs text-slate">
                        Rates updated {updatedLabel}.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={refreshRates}
                      disabled={rateStatus.loading}
                      className="rounded-full border border-dune/60 bg-white px-4 py-2 text-[9px] font-semibold uppercase tracking-[0.3em] text-slate"
                    >
                      {rateStatus.loading ? 'Refreshing...' : 'Refresh'}
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </section>
        </main>

        <nav className="fixed bottom-6 left-1/2 z-50 w-[calc(100%-2.5rem)] max-w-sm -translate-x-1/2 rounded-[28px] border border-white/70 bg-white/90 px-6 py-4 shadow-2xl backdrop-blur md:hidden relative">
          <div className="grid grid-cols-4 items-center text-center">
            <button
              type="button"
              onClick={() => handleSetView('dashboard')}
              className={navItemClass('dashboard')}
            >
              <IconGrid className={navIconClass('dashboard')} />
              <span>Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => handleSetView('activity')}
              className={navItemClass('activity')}
            >
              <IconActivity className={navIconClass('activity')} />
              <span>Activity</span>
            </button>
            <div aria-hidden="true" className="h-6" />
            <button
              type="button"
              onClick={() => handleSetView('rates')}
              className={navItemClass('rates')}
            >
              <IconRates className={navIconClass('rates')} />
              <span>Rates</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => handleSetView('dashboard')}
            className="absolute left-1/2 top-0 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-pine text-white shadow-2xl shadow-pine/40"
          >
            <IconPlus className="h-6 w-6" />
          </button>
        </nav>
      </div>
    </div>
  )
}

export default App
