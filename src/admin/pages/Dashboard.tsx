import { useState } from 'react'
import { X } from 'lucide-react'
import {
    buildSalesTrend,
    buildTransactions,
    countPerWeek,
    formatCompactMoney,
    lastMonths,
    mainCurrency,
    paymentBreakdown,
    quoteBreakdown,
    quotedAmounts,
    receivedAmounts,
    totalsByMonth,
} from '../../lib/dashboardMetrics'
import { invoiceStatus, toDay } from '../../lib/invoices'
import { useDashboardData } from '../../lib/useDashboardData'
import { useAuth } from '../AuthContext'
import { PendingTestimonials, TaskCounts } from '../components/dashboard/ActivityCards'
import { AiTeam } from '../components/dashboard/agents/AiTeam'
import { InsightBar } from '../components/dashboard/InsightBar'
import { MetricCard } from '../components/dashboard/MetricCard'
import { RevenueBreakdown } from '../components/dashboard/RevenueBreakdown'
import { SalesTrendChart } from '../components/dashboard/SalesTrendChart'
import { TransactionsTable } from '../components/dashboard/TransactionsTable'
import type { Currency, IDashboardData, IDashboardTask, InvoiceStatus } from '../../types'

const METRIC_MONTHS = 5
const TREND_MONTHS = 8
const QUOTE_WEEKS = 12
const CURRENCIES: Currency[] = ['LKR', 'USD']

interface CurrencySwitchProps {
    currency: Currency
    onChange: (currency: Currency) => void
}

const oncePerDate = (items: { createdAt: string }[]) => items.map((item) => ({ date: item.createdAt, amount: 1 }))

const countStatuses = (data: IDashboardData, statuses: InvoiceStatus[]) =>
    data.billing?.invoices.filter((invoice) => statuses.includes(invoiceStatus(invoice, toDay(new Date())))).length ?? 0

const listTasks = (data: IDashboardData): IDashboardTask[] => [
    ...(data.billing
        ? [
              { label: 'Overdue invoices', count: countStatuses(data, ['overdue']), to: '/admin/invoices?status=overdue' },
              {
                  label: 'Invoices not yet due',
                  count: countStatuses(data, ['due', 'partially_paid']),
                  to: '/admin/invoices?status=due',
              },
          ]
        : []),
    { label: 'Pending testimonials', count: data.pendingTestimonialsCount, to: '/admin/testimonials' },
    {
        label: 'Open quotes',
        count: data.quotes.filter((quote) => quote.status === 'draft' || quote.status === 'sent').length,
        to: '/admin/quotes',
    },
    { label: 'Total projects', count: data.projects.length, to: '/admin/projects' },
]

// The one thing most worth doing next, money first.
const pickInsight = (data: IDashboardData): { text: string; to: string | null } => {
    const overdue = countStatuses(data, ['overdue'])
    const testimonials = data.pendingTestimonialsCount

    if (overdue > 0) {
        return {
            text: overdue === 1 ? '1 invoice is overdue' : `${overdue} invoices are overdue`,
            to: '/admin/invoices?status=overdue',
        }
    }
    if (testimonials > 0) {
        return {
            text: testimonials === 1 ? '1 testimonial is waiting for approval' : `${testimonials} testimonials are waiting for approval`,
            to: '/admin/testimonials',
        }
    }
    return { text: 'You are all caught up', to: null }
}

const CurrencySwitch = ({ currency, onChange }: CurrencySwitchProps) => (
    <div role="group" aria-label="Currency" className="flex rounded-lg border border-admin-line-strong bg-admin-surface p-0.5">
        {CURRENCIES.map((option) => (
            <button
                key={option}
                type="button"
                aria-pressed={option === currency}
                onClick={() => onChange(option)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors duration-200 ease-in-out ${
                    option === currency ? 'bg-admin-accent/15 text-admin-accent-light' : 'text-admin-body hover:text-white'
                }`}
            >
                {option}
            </button>
        ))}
    </div>
)

const ErrorBanner = ({ onDismiss }: { onDismiss: () => void }) => (
    <div
        role="alert"
        className="flex items-center justify-between gap-3 rounded-xl border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger"
    >
        <span>Couldn&rsquo;t load dashboard data — try refreshing.</span>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="hover:text-white">
            <X size={16} aria-hidden="true" />
        </button>
    </div>
)

const Loading = () => (
    <div role="status" aria-label="Loading dashboard" className="animate-pulse space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
                <div key={index} className="h-34 rounded-xl border border-admin-line bg-admin-surface" />
            ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="h-92 rounded-xl border border-admin-line bg-admin-surface lg:col-span-8" />
            <div className="h-92 rounded-xl border border-admin-line bg-admin-surface lg:col-span-4" />
        </div>
        <div className="h-72 rounded-xl border border-admin-line bg-admin-surface" />
    </div>
)

const Metrics = ({ data, currency, now }: { data: IDashboardData; currency: Currency; now: Date }) => {
    const months = lastMonths(now, METRIC_MONTHS)
    const money = (amount: number) => formatCompactMoney(amount, currency)

    return (
        <div className={`grid grid-cols-1 gap-4 ${data.billing ? 'sm:grid-cols-2 xl:grid-cols-4' : 'sm:grid-cols-3'}`}>
            {data.billing && (
                <MetricCard
                    title="Received this month"
                    hint={`Payments received in ${currency}`}
                    monthlyTotals={totalsByMonth(receivedAmounts(data.billing, currency), months)}
                    format={money}
                />
            )}
            <MetricCard
                title="Quoted this month"
                hint={`Sent and accepted quotes in ${currency}`}
                monthlyTotals={totalsByMonth(quotedAmounts(data.quotes, currency), months)}
                format={money}
            />
            {data.billing && (
                <MetricCard
                    title="New invoices"
                    hint="Invoices issued this month, void ones left out"
                    monthlyTotals={totalsByMonth(oncePerDate(data.billing.invoices.filter((invoice) => !invoice.voidedAt)), months)}
                />
            )}
            <MetricCard
                title="New quotes"
                hint="Quotes created this month, drafts included"
                monthlyTotals={totalsByMonth(oncePerDate(data.quotes), months)}
            />
            {!data.billing && (
                <MetricCard
                    title="New projects"
                    hint="Portfolio projects added this month"
                    monthlyTotals={totalsByMonth(oncePerDate(data.projects), months)}
                />
            )}
        </div>
    )
}

const DashboardContent = ({ data, currency }: { data: IDashboardData; currency: Currency }) => {
    const now = new Date()
    const today = toDay(now)
    const invoices = data.billing?.invoices ?? null
    const insight = pickInsight(data)

    return (
        <>
            <Metrics data={data} currency={currency} now={now} />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <SalesTrendChart
                    points={buildSalesTrend({
                        quotes: data.quotes,
                        billing: data.billing,
                        currency,
                        months: lastMonths(now, TREND_MONTHS),
                    })}
                    currency={currency}
                />
                <RevenueBreakdown
                    title={invoices ? 'Revenue breakdown' : 'Quote breakdown'}
                    totalLabel={invoices ? 'invoiced' : 'in total'}
                    rows={invoices ? paymentBreakdown(invoices, currency, today) : quoteBreakdown(data.quotes, currency)}
                    currency={currency}
                    weeklyQuotes={countPerWeek(data.quotes.map((quote) => quote.createdAt), now, QUOTE_WEEKS)}
                    insight={<InsightBar text={insight.text} to={insight.to} showSettings={data.billing !== null} />}
                />
            </div>
            {invoices && <TransactionsTable transactions={buildTransactions(invoices, today)} />}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <TaskCounts tasks={listTasks(data)} />
                <PendingTestimonials testimonials={data.pendingTestimonials} />
            </div>
        </>
    )
}

export const Dashboard = () => {
    const { staff } = useAuth()
    const { data, error } = useDashboardData(staff.role === 'admin')
    const [dismissed, setDismissed] = useState(false)
    const [chosenCurrency, setChosenCurrency] = useState<Currency | null>(null)

    const records = data ? [...data.quotes, ...(data.billing?.invoices ?? [])] : []
    const currency = chosenCurrency ?? mainCurrency(records)
    const usesBothCurrencies = CURRENCIES.every((option) => records.some((record) => record.currency === option))

    return (
        <div className="space-y-4">
            <div className="flex min-h-9 items-center justify-between gap-3">
                <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
                {usesBothCurrencies && <CurrencySwitch currency={currency} onChange={setChosenCurrency} />}
            </div>
            {error && !dismissed && <ErrorBanner onDismiss={() => setDismissed(true)} />}
            {/* Loads and fails on its own; the padding makes the gap below it 24px. */}
            {staff.role === 'admin' && (
                <div className="pb-2">
                    <AiTeam />
                </div>
            )}
            {data === null ? <Loading /> : !error && <DashboardContent data={data} currency={currency} />}
        </div>
    )
}
