import { useState } from 'react'
import {
    buildSalesTrend,
    buildTransactions,
    formatMoney,
    lastMonths,
    mainCurrency,
    paymentBreakdown,
    quoteBreakdown,
    quotedAmounts,
    totalsByMonth,
} from '../../lib/dashboardMetrics'
import { invoiceStatus, toDay } from '../../lib/invoices'
import { useDashboardData } from '../../lib/useDashboardData'
import { useAuth } from '../AuthContext'
import { AiTeam } from '../components/dashboard/agents/AiTeam'
import { AtAGlance } from '../components/dashboard/AtAGlance'
import { Breakdown } from '../components/dashboard/Breakdown'
import { CurrencySwitch } from '../components/dashboard/CurrencySwitch'
import { DashboardError, DashboardLoading } from '../components/dashboard/DashboardStates'
import { LeftCard } from '../components/dashboard/LeftCard'
import { NoticeRow } from '../components/dashboard/NoticeRow'
import { PendingTestimonials } from '../components/dashboard/PendingTestimonials'
import { RecentInvoices } from '../components/dashboard/RecentInvoices'
import { gridClass } from '../components/dashboard/styles'
import { ThisMonth } from '../components/dashboard/ThisMonth'
import { TrendChart } from '../components/dashboard/TrendChart'
import type { Currency, IDashboardData, IDashboardTask, IMonthFigure, InvoiceStatus } from '../../types'

const METRIC_MONTHS = 2
const TREND_MONTHS = 6
const CURRENCIES: Currency[] = ['LKR', 'USD']

// Paid, due, overdue; and accepted, sent, draft.
const PAYMENT_FILLS = ['bg-admin-accent', 'border border-admin-body', 'bg-admin-danger']
const QUOTE_FILLS = ['bg-admin-accent', 'border border-admin-body', 'bg-admin-label']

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

const listMonthFigures = (data: IDashboardData, currency: Currency, now: Date): IMonthFigure[] => {
    const months = lastMonths(now, METRIC_MONTHS)
    const countOf = (items: { createdAt: string }[]) => totalsByMonth(oncePerDate(items), months)
    const newQuotes = { label: 'New quotes', note: 'Drafts included', totals: countOf(data.quotes) }
    const quoted = {
        label: 'Quoted this month',
        note: `Sent and accepted, in ${currency}`,
        totals: totalsByMonth(quotedAmounts(data.quotes, currency), months),
        format: (amount: number) => formatMoney(amount, currency),
    }

    if (!data.billing) {
        return [quoted, newQuotes, { label: 'New projects', note: 'Added to the portfolio', totals: countOf(data.projects) }]
    }

    const issued = data.billing.invoices.filter((invoice) => !invoice.voidedAt)

    return [quoted, { label: 'New invoices', note: 'Void ones left out', totals: countOf(issued) }, newQuotes]
}

const DashboardContent = ({ data, currency }: { data: IDashboardData; currency: Currency }) => {
    const now = new Date()
    const today = toDay(now)
    const { billing, expenses } = data
    const points = buildSalesTrend({
        quotes: data.quotes,
        billing,
        expenses,
        currency,
        months: lastMonths(now, TREND_MONTHS),
    })
    const month = points[points.length - 1]
    const excluded = expenses?.find((expense) => expense.currency !== currency && expense.spentOn.startsWith(month.key))

    const chart = <TrendChart points={points} currency={currency} />
    const thisMonth = <ThisMonth monthName={month.name} figures={listMonthFigures(data, currency, now)} />

    return (
        <>
            <NoticeRow overdueCount={countStatuses(data, ['overdue'])} testimonialCount={data.pendingTestimonialsCount} />
            {billing ? (
                <>
                    <div className={`${gridClass} xl:grid-cols-3`}>
                        <LeftCard
                            month={month}
                            previous={points[points.length - 2]}
                            currency={currency}
                            excludedCurrency={excluded?.currency ?? null}
                        />
                        {chart}
                    </div>
                    <div className={`${gridClass} lg:grid-cols-2`}>
                        <Breakdown
                            title="Invoices: paid, due and overdue"
                            note={`All ${currency} invoices to date. Expenses are not part of this.`}
                            rows={paymentBreakdown(billing.invoices, currency, today)}
                            fills={PAYMENT_FILLS}
                            totalLabel="Total invoiced"
                            emptyText={`No ${currency} invoices yet.`}
                            currency={currency}
                        />
                        {thisMonth}
                    </div>
                    <RecentInvoices transactions={buildTransactions(billing.invoices, today)} />
                </>
            ) : (
                <>
                    {chart}
                    <div className={`${gridClass} lg:grid-cols-2`}>
                        <Breakdown
                            title="Quotes by status"
                            note={`All ${currency} quotes to date`}
                            rows={quoteBreakdown(data.quotes, currency)}
                            fills={QUOTE_FILLS}
                            totalLabel="Total quoted"
                            emptyText={`No ${currency} quotes yet.`}
                            currency={currency}
                        />
                        {thisMonth}
                    </div>
                </>
            )}
            <div className={`${gridClass} lg:grid-cols-2`}>
                <AtAGlance tasks={listTasks(data)} showSettings={billing !== null} />
                <PendingTestimonials testimonials={data.pendingTestimonials} />
            </div>
        </>
    )
}

export const Dashboard = () => {
    const { staff } = useAuth()
    const isAdmin = staff.role === 'admin'
    const { data, error, retry } = useDashboardData(isAdmin)
    const [chosenCurrency, setChosenCurrency] = useState<Currency | null>(null)

    const records = data ? [...data.quotes, ...(data.billing?.invoices ?? [])] : []
    const allRecords = [...records, ...(data?.billing?.receipts ?? []), ...(data?.expenses ?? [])]
    const usesBothCurrencies = CURRENCIES.every((option) => allRecords.some((record) => record.currency === option))
    // The switch goes when a live change leaves one currency; the choice must not outlive it.
    const currency = (usesBothCurrencies && chosenCurrency) || mainCurrency(records)

    const renderContent = () => {
        // An error wins over older data still in memory: it may be out of date.
        if (error) return <DashboardError onRetry={retry} />
        if (data === null) return <DashboardLoading showsMoney={isAdmin} />
        return <DashboardContent data={data} currency={currency} />
    }

    return (
        <div>
            <div className="space-y-4">
                <div className="flex min-h-9 items-center">
                    <h1 className="text-2xl font-semibold text-white">Dashboard</h1>
                </div>
                {/* Loads and fails on its own. */}
                {isAdmin && (
                    <div className="pb-2">
                        <AiTeam />
                    </div>
                )}
            </div>
            {/* The scroll margin keeps a focused control clear of the sticky top bar. */}
            <div className="mt-10 space-y-4 sm:space-y-6 [&_a]:scroll-mt-20 [&_button]:scroll-mt-20 [&_input]:scroll-mt-20">
                <div className="flex min-h-11 items-center justify-between gap-3 lg:min-h-9">
                    <h2 className="text-xl font-semibold text-white">{isAdmin ? 'Money' : 'Quotes'}</h2>
                    {!error && data && usesBothCurrencies && (
                        <CurrencySwitch currencies={CURRENCIES} currency={currency} onChange={setChosenCurrency} />
                    )}
                </div>
                {renderContent()}
            </div>
        </div>
    )
}
