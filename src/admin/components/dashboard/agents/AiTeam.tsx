import { dataJobs, recentLimits, summariseTeam } from '../../../../lib/agentMetrics'
import { useAgentPackets, useLostSince } from '../../../../lib/useAgentPackets'
import { useAgentTeam } from '../../../../lib/useAgentTeam'
import { useFollowedJobs } from '../../../../lib/useFollowedJobs'
import { useWork } from '../../../../lib/useWork'
import { AgentPanel } from './AgentPanel'
import { formatTokens } from './format'
import { OtherAccounts, PlanLimits } from './PlanLimits'
import { TeamBoard } from './TeamBoard'
import { TeamFailed, TeamLoading } from './TeamStates'
import { useIntro } from './useIntro'
import { useNow } from './useNow'
import { usePanelStack } from './usePanelStack'
import type { IAgentTeamSummary } from '../../../../types'
import './agents.css'

const subtitle = ({ tokensWeek, jobsWeek }: IAgentTeamSummary, hasJobs: boolean) =>
    hasJobs
        ? `${formatTokens(tokensWeek)} tokens in the last 7 days, ${jobsWeek === 1 ? '1 job' : `${jobsWeek} jobs`} on your computer`
        : 'Counts work done on your computer'

/** What the AI agents did. Admin only: mounting it starts the listeners. */
export const AiTeam = () => {
    const { jobs, limits, error, retry } = useAgentTeam()
    const work = useWork()
    const now = useNow()
    const panel = usePanelStack()

    const team = jobs && !error ? summariseTeam(jobs, work.items ?? [], now) : null
    const hasJobs = Boolean(jobs?.length)
    const intro = useIntro(team !== null)

    // Jobs running or just finished, for the dots, and the jobs the panel is showing.
    const followed = useFollowedJobs(jobs, now)
    const open = panel.stack.flatMap((view) => {
        if (view.type === 'job') return [view.jobId]
        if (view.type !== 'agent' || view.tab !== 'data' || !team) return []
        return dataJobs(team.agents[view.index], now).map((job) => job.id)
    })
    const store = useAgentPackets(error ? [] : [...followed.ids, ...open], followed.startedHere)
    const lostSince = useLostSince(store)
    const first = panel.stack[0]
    const accounts = limits && recentLimits(limits, now)
    // Only the newest fits in the head without moving the ring; the rest go under the team.
    const others = accounts?.slice(1) ?? []

    const tryAgain = () => {
        retry()
        void work.reload()
    }

    return (
        // The panel stays outside the section: a size container can trap a fixed overlay.
        <div>
            <section className="ai-team" aria-labelledby="ai-team-title">
                <div className="ai-head">
                    <div>
                        <h2 id="ai-team-title">AI team</h2>
                        {team && <p>{subtitle(team, hasJobs)}</p>}
                        {!team && !error && <p role="status">Loading the AI team</p>}
                    </div>
                    {!error && <PlanLimits limits={accounts} now={now} />}
                </div>
                {error && <TeamFailed onRetry={tryAgain} />}
                {!error && !team && <TeamLoading />}
                {team && (
                    <TeamBoard
                        team={team}
                        hasJobs={hasJobs}
                        now={now}
                        intro={intro}
                        openIndex={first?.type === 'agent' ? first.index : null}
                        lostSince={lostSince}
                        store={store}
                        onOpen={(index, tab) => panel.open({ type: 'agent', index, tab })}
                        onOpenToday={() => panel.open({ type: 'today' })}
                    />
                )}
                {!error && others.length > 0 && <OtherAccounts accounts={others} now={now} />}
            </section>
            <AgentPanel
                team={team}
                stack={panel.stack}
                now={now}
                sentBackUnknown={work.items === null}
                store={store}
                lostSince={lostSince}
                onPush={panel.push}
                onBack={panel.back}
                onTab={panel.setTab}
                onClose={panel.close}
            />
        </div>
    )
}
