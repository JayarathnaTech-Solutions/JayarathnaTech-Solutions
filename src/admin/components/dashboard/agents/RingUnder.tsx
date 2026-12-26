import { firstName } from './agentName'
import { formatWhen } from './format'
import { PacketMark } from './PacketMark'
import type { IAgentTeamSummary } from '../../../../types'
import type { IRingUnderProps } from './props'

const headline = (team: IAgentTeamSummary, hasJobs: boolean) => {
    if (!hasJobs) return 'No jobs recorded yet'
    const working = team.agents.filter((summary) => summary.isWorking)
    if (working.length === 0) return 'Nobody is working now'
    return working.length === 1 ? `${firstName(working[0].agent)} is working` : `${working.length} agents are working`
}

const secondLine = ({ team, hasJobs, now, lostSince, hint }: IRingUnderProps) => {
    if (hint) return <p className="ai-hint">{hint}</p>
    if (lostSince) return <p className="ai-lost">Connection lost, waiting to connect</p>
    if (!hasJobs) return <p>Figures appear when a team job ends</p>
    const { lastJob } = team
    if (!lastJob) return null
    return (
        <p>
            Last job: {firstName(lastJob.agent)}, {formatWhen(lastJob.endedAt ?? lastJob.startedAt, now)}
        </p>
    )
}

export const RingUnder = (props: IRingUnderProps) => {
    const { team, hasJobs, now, lostSince } = props
    const isAnyoneWorking = team.agents.some((summary) => summary.isWorking)

    return (
        <div className="ai-under">
            <h3 role="status">
                {lostSince ? `As of ${formatWhen(lostSince.toISOString(), now)}` : headline(team, hasJobs)}
            </h3>
            {secondLine(props)}
            {isAnyoneWorking ? (
                <div className="ai-key">
                    <span>
                        <PacketMark direction="in" />
                        Received
                    </span>
                    <span>
                        <PacketMark direction="out" />
                        Sent
                    </span>
                </div>
            ) : (
                team.tokensToday > 0 && <small>Each tick is 5% of today&rsquo;s tokens</small>
            )}
        </div>
    )
}
