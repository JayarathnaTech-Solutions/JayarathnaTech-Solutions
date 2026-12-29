import { useState } from 'react'
import { axisTicks, formatAxisValue, formatMoney, formatSignedMoney, signedAxisTicks } from '../../../lib/dashboardMetrics'
import { cardClass, cardTitleClass, noteClass, paintedClass } from './styles'
import type { Currency, ISalesTrendPoint } from '../../../types'

interface ITrendChartProps {
    points: ISalesTrendPoint[]
    currency: Currency
}

interface IBarProps {
    value: number
    low: number
    range: number
    className: string
}

// Outline and hollow against solid, so the two are told apart without colour.
const outlinedClass = `border border-admin-body bg-admin-body/20 ${paintedClass}`
const solidClass = `bg-admin-accent ${paintedClass}`

const plotHeightClass = 'h-52 sm:h-60'

const describePoint = (point: ISalesTrendPoint, currency: Currency) => {
    const spoken = (amount: number) => `${amount < 0 ? 'minus ' : ''}${formatMoney(Math.abs(amount), currency)}`
    const money =
        point.received === null
            ? []
            : [
                  `received ${spoken(point.received)}`,
                  `spent ${spoken(point.spent ?? 0)}`,
                  `left after expenses ${spoken(point.left ?? 0)}`,
              ]

    return `${point.name}: ${[...money, `quoted ${spoken(point.quoted)}`].join(', ')}`
}

// Positive bars stand on the zero line, negative ones hang from it.
const Bar = ({ value, low, range, className }: IBarProps) => {
    const zero = (-low / range) * 100

    return (
        <span className="relative h-full w-1/4 max-w-6">
            {value !== 0 && (
                <span
                    className={`absolute inset-x-0 min-h-0.5 ${value > 0 ? 'rounded-t' : 'rounded-b'} ${className}`}
                    style={{
                        height: `${(Math.abs(value) / range) * 100}%`,
                        ...(value > 0 ? { bottom: `${zero}%` } : { top: `${100 - zero}%` }),
                    }}
                />
            )}
        </span>
    )
}

const LegendItem = ({ label, swatchClass }: { label: string; swatchClass: string }) => (
    <span className="flex items-center gap-1.5">
        <span aria-hidden="true" className={`size-2.5 rounded-sm ${swatchClass}`} />
        {label}
    </span>
)

const TooltipRow = ({ label, value }: { label: string; value: string }) => (
    <p className="mt-1 flex justify-between gap-3">
        <span>{label}</span>
        <span className="min-w-0 text-right wrap-anywhere text-white tabular-nums">{value}</span>
    </p>
)

const Tooltip = ({ point, currency }: { point: ISalesTrendPoint; currency: Currency }) => (
    <>
        <p className="font-semibold text-white">{point.name}</p>
        {point.received !== null && (
            <div className="mb-1 border-b border-admin-line-strong pb-1">
                <TooltipRow label="Received" value={formatMoney(point.received, currency)} />
                <TooltipRow label="Spent" value={formatMoney(point.spent ?? 0, currency)} />
                <TooltipRow label="Left after expenses" value={formatSignedMoney(point.left ?? 0, currency)} />
            </div>
        )}
        <TooltipRow label="Quoted" value={formatMoney(point.quoted, currency)} />
    </>
)

export const TrendChart = ({ points, currency }: ITrendChartProps) => {
    const [selected, setSelected] = useState<number | null>(null)
    const showsMoney = points[0].received !== null
    const title = showsMoney ? 'Received and left after expenses' : 'Quotes sent and accepted'
    const isEmpty = points.every((point) =>
        showsMoney ? point.received === 0 && point.spent === 0 : point.quoted === 0,
    )

    const ticks = showsMoney
        ? signedAxisTicks(
              Math.min(...points.map((point) => point.left ?? 0)),
              Math.max(...points.flatMap((point) => [point.received ?? 0, point.left ?? 0])),
          )
        : axisTicks(Math.max(...points.map((point) => point.quoted)))
    const low = ticks[0]
    const range = ticks[ticks.length - 1] - low || 1
    const positionOf = (value: number) => ({ bottom: `${((value - low) / range) * 100}%` })

    const point = selected === null ? null : points[selected]
    // Against the far edge, so the tooltip never covers its own month.
    const tooltipSide = selected !== null && selected >= points.length / 2 ? 'lg:left-11' : 'lg:right-0'

    return (
        <section aria-labelledby="trend-title" className={`${cardClass} xl:col-span-2`}>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-4">
                <div>
                    <h3 id="trend-title" className={cardTitleClass}>
                        {title}
                    </h3>
                    <p className={noteClass}>
                        Last {points.length} months, in {currency}
                    </p>
                </div>
                {showsMoney && !isEmpty && (
                    <div className={`flex flex-wrap gap-4 ${noteClass}`}>
                        <LegendItem label="Received" swatchClass={outlinedClass} />
                        <LegendItem label="Left after expenses" swatchClass={solidClass} />
                    </div>
                )}
            </div>

            {isEmpty ? (
                <p className="mt-6 flex h-59 items-center justify-center text-center text-sm text-admin-body sm:h-67">
                    Nothing {showsMoney ? 'received or spent' : 'quoted'} in the last {points.length} months.
                </p>
            ) : (
                <div className="relative mt-6">
                    <div className="flex gap-1">
                        <div aria-hidden="true" className={`relative w-10 shrink-0 text-right text-xs tabular-nums ${plotHeightClass}`}>
                            {ticks.map((tick) => (
                                <span
                                    key={tick}
                                    className={`absolute right-0 translate-y-1/2 leading-none ${
                                        tick === 0 ? 'text-white' : 'text-admin-body'
                                    }`}
                                    style={positionOf(tick)}
                                >
                                    {formatAxisValue(tick)}
                                </span>
                            ))}
                        </div>
                        <div className="relative min-w-0 flex-1" onMouseLeave={() => setSelected(null)}>
                            <div aria-hidden="true" className={`absolute inset-x-0 top-0 ${plotHeightClass}`}>
                                {ticks.map((tick) => (
                                    <div key={tick} className="absolute inset-x-0 border-t border-admin-line" style={positionOf(tick)} />
                                ))}
                            </div>
                            <ul className="relative flex">
                                {points.map((month, index) => (
                                    <li key={month.key} className="min-w-0 flex-1">
                                        <button
                                            type="button"
                                            aria-label={describePoint(month, currency)}
                                            onMouseEnter={() => setSelected(index)}
                                            onFocus={() => setSelected(index)}
                                            // Safari doesn't focus a tapped button.
                                            onClick={() => setSelected(index)}
                                            onBlur={() => setSelected(null)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Escape') setSelected(null)
                                            }}
                                            className={`block w-full cursor-default rounded-lg ${index === selected ? 'bg-white/[0.03]' : ''}`}
                                        >
                                            <span className={`flex justify-center gap-1 ${plotHeightClass}`}>
                                                {month.received === null ? (
                                                    <Bar value={month.quoted} low={low} range={range} className={solidClass} />
                                                ) : (
                                                    <>
                                                        <Bar value={month.received} low={low} range={range} className={outlinedClass} />
                                                        <Bar value={month.left ?? 0} low={low} range={range} className={solidClass} />
                                                    </>
                                                )}
                                            </span>
                                            <span
                                                className={`flex h-7 items-end justify-center text-xs ${
                                                    index === points.length - 1 ? 'font-semibold text-white' : 'text-admin-body'
                                                }`}
                                            >
                                                {month.label}
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <div aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 ${plotHeightClass}`}>
                                <div className="absolute inset-x-0 border-t border-admin-label" style={positionOf(0)} />
                            </div>
                        </div>
                    </div>
                    {/* Under the months on small screens, over the plot from `lg`. */}
                    <div
                        aria-hidden="true"
                        className={`mt-3 w-full rounded-lg border border-admin-line-strong bg-admin-raised p-3 text-xs text-admin-body lg:pointer-events-none lg:absolute lg:top-0 lg:mt-0 lg:min-h-0 lg:w-52 ${tooltipSide} ${
                            showsMoney ? 'min-h-32' : 'min-h-16'
                        } ${point ? '' : 'lg:hidden'}`}
                    >
                        {point ? <Tooltip point={point} currency={currency} /> : 'Choose a month to see its figures.'}
                    </div>
                </div>
            )}
        </section>
    )
}
