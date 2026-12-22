import type { ReactNode } from 'react'
import { formatCompactMoney, formatMoney, sparklineHeight } from '../../../lib/dashboardMetrics'
import { adminCardClass, adminLabelClass } from '../../../lib/ui'
import type { Currency, IBreakdownRow } from '../../../types'

interface RevenueBreakdownProps {
    title: string
    totalLabel: string
    rows: IBreakdownRow[]
    currency: Currency
    /** Quotes created in each of the last weeks, oldest first. */
    weeklyQuotes: number[]
    insight: ReactNode
}

const rowOpacity = ['opacity-100', 'opacity-60', 'opacity-40']

export const RevenueBreakdown = ({ title, totalLabel, rows, currency, weeklyQuotes, insight }: RevenueBreakdownProps) => {
    const total = rows.reduce((sum, row) => sum + row.amount, 0)
    const busiestWeek = Math.max(...weeklyQuotes)
    const quoteCount = weeklyQuotes.reduce((sum, count) => sum + count, 0)

    return (
        <section aria-labelledby="breakdown-title" className={`${adminCardClass} flex flex-col p-4 lg:col-span-4`}>
            <div className="flex items-baseline justify-between gap-3">
                <h2 id="breakdown-title" className="text-base font-semibold text-white">
                    {title}
                </h2>
                <p className="text-xs text-admin-body">
                    <span className="font-semibold text-white">{formatCompactMoney(total, currency)}</span> {totalLabel}
                </p>
            </div>

            <div className="mt-4">{insight}</div>

            <ul className="mt-4 space-y-3">
                {rows.map((row, index) => (
                    <li key={row.label}>
                        <div className="flex justify-between gap-3 text-xs">
                            <span className="text-admin-body">{row.label}</span>
                            <span className="font-medium text-white tabular-nums">{formatMoney(row.amount, currency)}</span>
                        </div>
                        <div aria-hidden="true" className="mt-1.5 h-1.5 rounded-full bg-admin-raised">
                            <div
                                className={`h-full rounded-full bg-admin-accent ${rowOpacity[index]}`}
                                style={{ width: `${total === 0 ? 0 : (row.amount / total) * 100}%` }}
                            />
                        </div>
                    </li>
                ))}
            </ul>

            <div className="mt-auto pt-5">
                <div className="flex items-baseline justify-between gap-3">
                    <h3 className={adminLabelClass}>Quotes per week</h3>
                    <p className="text-xs text-admin-body">
                        {quoteCount} in {weeklyQuotes.length} weeks
                    </p>
                </div>
                <div aria-hidden="true" className="mt-2 flex h-12 items-end gap-1">
                    {weeklyQuotes.map((count, index) => (
                        <div
                            key={index}
                            title={`${count} ${count === 1 ? 'quote' : 'quotes'}`}
                            className={`flex-1 rounded-sm bg-admin-accent ${
                                index === weeklyQuotes.length - 1 ? '' : 'opacity-40'
                            }`}
                            style={{ height: `${sparklineHeight(count, busiestWeek)}%` }}
                        />
                    ))}
                </div>
            </div>
        </section>
    )
}
