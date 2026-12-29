import { percentChange } from '../../../lib/dashboardMetrics'
import { cardClass, cardTitleClass, noteClass } from './styles'
import type { IMonthFigure } from '../../../types'

const describeChange = (current: number, previous: number) => {
    const change = percentChange(current, previous)

    if (change === null) return current > 0 ? 'None last month' : 'None this month or last'
    if (change === 0) return 'Same as last month'
    return `${change > 0 ? '+' : '−'}${Math.abs(change)}% vs last month`
}

export const ThisMonth = ({ monthName, figures }: { monthName: string; figures: IMonthFigure[] }) => (
    <section aria-labelledby="this-month-title" className={cardClass}>
        <h3 id="this-month-title" className={cardTitleClass}>
            This month
        </h3>
        <p className={noteClass}>{monthName}</p>
        <div className="mt-2 divide-y divide-admin-line">
            {figures.map(({ label, note, totals: [previous, current], format = String }) => (
                <div key={label} role="group" aria-label={label} className="flex items-start justify-between gap-4 py-3">
                    <div className="min-w-0">
                        <p className="text-sm text-white">{label}</p>
                        <p className={noteClass}>{note}</p>
                    </div>
                    <div className="min-w-0 text-right">
                        <p className="text-sm font-semibold wrap-anywhere text-white tabular-nums">{format(current)}</p>
                        <p className={noteClass}>{describeChange(current, previous)}</p>
                    </div>
                </div>
            ))}
        </div>
    </section>
)
