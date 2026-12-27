import { useState } from 'react'
import { planLimitsAt } from '../../../../lib/agentMetrics'
import { formatReadingTime } from './format'
import type { ILimitBarProps, IPlanLimitsProps } from './props'
import type { IAgentLimits } from '../../../../types'

const HIGH_PERCENT = 80
const SHOWN_ACCOUNTS = 3

const LimitBar = ({ name, shortName = name, percent, missing }: ILimitBarProps) => {
    const shown = percent === null ? null : Math.round(percent)
    const text = shown === null ? missing : `${shown}% used`
    const isHigh = shown !== null && shown >= HIGH_PERCENT

    return (
        <div className="ai-limit">
            <div>
                <span>{shortName}</span> {percent === null ? <span>{text}</span> : <b>{text}</b>}
            </div>
            <div className={`ai-bar${isHigh ? ' high' : ''}`} role="img" aria-label={`${name}: ${text}`}>
                <i style={{ width: `${Math.min(100, percent ?? 0)}%` }} />
            </div>
        </div>
    )
}

const Account = ({ email }: { email: string }) => (
    <span className="ai-account" title={email}>{email}</span>
)

const AccountLimits = ({ reading, now }: { reading: IAgentLimits; now: Date }) => {
    const { fiveHourPercent, weeklyPercent } = planLimitsAt(reading, now)

    return (
        <li aria-label={reading.account}>
            <div className="ai-as-of">
                <Account email={reading.account ?? ''} />
                <span>as of {formatReadingTime(reading.savedAt, now)}</span>
            </div>
            <LimitBar name="5-hour limit" shortName="5-hour" percent={fiveHourPercent} missing="May have reset" />
            <LimitBar name="Weekly limit" shortName="Weekly" percent={weeklyPercent} missing="May have reset" />
        </li>
    )
}

const AccountList = ({ accounts, now }: { accounts: IAgentLimits[]; now: Date }) => {
    const [showsAll, setShowsAll] = useState(false)

    return (
        <div className="ai-accounts">
            <ul aria-label="Plan limits by account">
                {(showsAll ? accounts : accounts.slice(0, SHOWN_ACCOUNTS)).map((reading) => (
                    <AccountLimits key={reading.account} reading={reading} now={now} />
                ))}
            </ul>
            {accounts.length > SHOWN_ACCOUNTS && (
                <button type="button" aria-expanded={showsAll} onClick={() => setShowsAll(!showsAll)}>
                    {showsAll ? 'Show fewer' : 'Show all'}
                </button>
            )}
        </div>
    )
}

/** With one account it keeps its size without a reading, so nothing moves when one arrives. */
export const PlanLimits = ({ limits, now }: IPlanLimitsProps) => {
    if (limits && limits.length > 1) return <AccountList accounts={limits} now={now} />

    const reading = limits?.[0]
    const { fiveHourPercent, weeklyPercent } = reading
        ? planLimitsAt(reading, now)
        : { fiveHourPercent: null, weeklyPercent: null }
    const withoutReading = limits === undefined ? 'Loading' : 'No reading yet'
    const missing = reading ? 'May have reset' : withoutReading

    return (
        <div className="ai-limits">
            <LimitBar name="5-hour limit" percent={fiveHourPercent} missing={missing} />
            <LimitBar name="Weekly limit" percent={weeklyPercent} missing={missing} />
            <div className="ai-as-of">
                {reading?.account && <Account email={reading.account} />}
                {reading && <span>as of {formatReadingTime(reading.savedAt, now)}</span>}
            </div>
        </div>
    )
}
