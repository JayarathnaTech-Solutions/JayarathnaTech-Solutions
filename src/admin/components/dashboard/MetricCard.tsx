import { Info } from 'lucide-react'
import { percentChange, sparklineHeight } from '../../../lib/dashboardMetrics'
import { adminCardClass, adminLabelClass } from '../../../lib/ui'

interface MetricCardProps {
    title: string
    /** What exactly is counted, shown on the info icon. */
    hint: string
    /** One total per month, oldest first; the last one is the current month. */
    monthlyTotals: number[]
    format?: (value: number) => string
}

const FADED_BARS = 2

const Sparkline = ({ values }: { values: number[] }) => {
    const max = Math.max(...values)

    return (
        <div aria-hidden="true" className="flex h-10 items-end gap-0.5">
            {values.map((value, index) => (
                <div
                    key={index}
                    className={`w-1.5 rounded-sm bg-admin-accent ${index < FADED_BARS ? 'opacity-40' : ''}`}
                    style={{ height: `${sparklineHeight(value, max)}%` }}
                />
            ))}
        </div>
    )
}

const changeColor = (change: number) => {
    if (change === 0) return 'text-white'
    return change > 0 ? 'text-admin-success' : 'text-admin-danger'
}

const ChangeText = ({ current, previous }: { current: number; previous: number }) => {
    const change = percentChange(current, previous)

    if (change === null) {
        return <span className="text-admin-body">{current > 0 ? 'None last month' : 'None this month or last'}</span>
    }

    return (
        <span className="text-admin-body">
            <span className={`font-semibold ${changeColor(change)}`}>
                {change > 0 ? '+' : ''}
                {change}%
            </span>{' '}
            vs last month
        </span>
    )
}

export const MetricCard = ({ title, hint, monthlyTotals, format = String }: MetricCardProps) => {
    const current = monthlyTotals.at(-1) ?? 0
    const previous = monthlyTotals.at(-2) ?? 0

    return (
        <div
            role="group"
            aria-label={title}
            className={`${adminCardClass} p-4 transition-colors duration-200 ease-in-out hover:border-admin-line-strong`}
        >
            <p className={adminLabelClass}>{title}</p>
            <div className="mt-2 flex items-end justify-between gap-3">
                <p className="truncate text-2xl leading-10 font-bold text-white">{format(current)}</p>
                <Sparkline values={monthlyTotals} />
            </div>
            <div className="mt-3 flex items-center gap-1.5 border-t border-admin-line pt-3 text-xs">
                <span title={hint} className="text-admin-label">
                    <Info size={12} aria-hidden="true" />
                    <span className="sr-only">{hint}</span>
                </span>
                <ChangeText current={current} previous={previous} />
            </div>
        </div>
    )
}
