import { formatReadingTime } from './format'
import type { ILimitBarProps, IPlanLimitsProps } from './props'

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000
const HIGH_PERCENT = 80

const LimitBar = ({ name, percent }: ILimitBarProps) => {
    const text = percent === null ? 'May have reset' : `${Math.round(percent)}% used`
    const isHigh = percent !== null && percent >= HIGH_PERCENT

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

export const PlanLimits = ({ limits, now }: IPlanLimitsProps) => {
    const isOld = now.getTime() - new Date(limits.savedAt).getTime() > FIVE_HOURS_MS

    return (
        <div className="ai-limits">
            <LimitBar name="5-hour limit" percent={isOld ? null : limits.fiveHourPercent} />
            <LimitBar name="Weekly limit" percent={limits.weeklyPercent} />
            <div className="ai-as-of">as of {formatReadingTime(limits.savedAt, now)}</div>
        </div>
    )
}
