import { formatMoney } from '../../../lib/dashboardMetrics'
import { cardClass, cardTitleClass, noteClass, paintedClass, rowClass } from './styles'
import type { Currency, IBreakdownRow } from '../../../types'

interface IBreakdownProps {
    title: string
    note: string
    rows: IBreakdownRow[]
    /** One fill per row, in the rows' order. */
    fills: string[]
    totalLabel: string
    emptyText: string
    currency: Currency
}

const amountClass = 'ml-auto min-w-0 text-right text-sm font-semibold wrap-anywhere text-white tabular-nums'

export const Breakdown = ({ title, note, rows, fills, totalLabel, emptyText, currency }: IBreakdownProps) => {
    const total = rows.reduce((sum, row) => sum + row.amount, 0)

    return (
        <section aria-labelledby="breakdown-title" className={cardClass}>
            <h3 id="breakdown-title" className={cardTitleClass}>
                {title}
            </h3>
            <p className={noteClass}>{note}</p>
            {total === 0 ? (
                <p className="mt-5 text-sm text-admin-body">{emptyText}</p>
            ) : (
                <>
                    <div aria-hidden="true" className="mt-5 flex h-2 gap-0.5">
                        {rows.map((row, index) =>
                            row.amount > 0 ? (
                                <span
                                    key={row.label}
                                    className={`rounded-sm ${fills[index]} ${paintedClass}`}
                                    style={{ flexGrow: row.amount, flexBasis: 0 }}
                                />
                            ) : null,
                        )}
                    </div>
                    <ul className="mt-4 divide-y divide-admin-line">
                        {rows.map((row, index) => (
                            <li key={row.label} className={rowClass}>
                                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-sm ${fills[index]} ${paintedClass}`} />
                                <span className="text-sm text-admin-body">{row.label}</span>
                                <span className={amountClass}>{formatMoney(row.amount, currency)}</span>
                            </li>
                        ))}
                        <li className={rowClass}>
                            <span className="text-sm text-white">{totalLabel}</span>
                            <span className={amountClass}>{formatMoney(total, currency)}</span>
                        </li>
                    </ul>
                </>
            )}
        </section>
    )
}
