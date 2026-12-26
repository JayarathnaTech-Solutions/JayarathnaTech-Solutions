import { planLimitsAt } from '../../../../lib/agentMetrics'
import { formatReadingTime } from './format'
import type { ILimitBarProps, IPlanLimitsProps } from './props'

const HIGH_PERCENT = 80

const LimitBar = ({ name, percent, missing }: ILimitBarProps) => {
    const shown = percent === null ? null : Math.round(percent)
    const text = shown === null ? missing : `${shown}% used`
    const isHigh = shown !== null && shown >= HIGH_PERCENT

    return (
        <div className="ai-limit">
            <div>
                <span>{name}</span> {percent === null ? <span>{text}</span> : <b>{text}</b>}
            </div>
            <div className={`ai-bar${isHigh ? ' high' : ''}`} role="img" aria-label={`${name}: ${text}`}>
                <i style={{ width: `${Math.min(100, percent ?? 0)}%` }} />
            </div>
        </div>
    )
}

/** Keeps its size without a reading, so nothing moves when one arrives. */
export const PlanLimits = ({ limits, now }: IPlanLimitsProps) => {
    const { fiveHourPercent, weeklyPercent } = limits
        ? planLimitsAt(limits, now)
        : { fiveHourPercent: null, weeklyPercent: null }
    const withoutReading = limits === undefined ? 'Loading' : 'No reading yet'
    const missing = limits ? 'May have reset' : withoutReading

    return (
        <div className="ai-limits">
            <LimitBar name="5-hour limit" percent={fiveHourPercent} missing={missing} />
            <LimitBar name="Weekly limit" percent={weeklyPercent} missing={missing} />
            <div className="ai-as-of">{limits && `as of ${formatReadingTime(limits.savedAt, now)}`}</div>
        </div>
    )
}
