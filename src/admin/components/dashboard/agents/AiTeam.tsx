import { useState } from 'react'
import { summariseTeam } from '../../../../lib/agentMetrics'
import { useAgentTeam } from '../../../../lib/useAgentTeam'
import { useWork } from '../../../../lib/useWork'
import { AgentPanel } from './AgentPanel'
import { formatTokens } from './format'
import { PlanLimits } from './PlanLimits'
import { TeamBoard } from './TeamBoard'
import { TeamFailed, TeamLoading } from './TeamStates'
import { useIntro } from './useIntro'
import { useNow } from './useNow'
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
    const [openIndex, setOpenIndex] = useState<number | null>(null)

    const team = jobs && !error ? summariseTeam(jobs, work.items ?? [], now) : null
    const hasJobs = Boolean(jobs?.length)
    const intro = useIntro(team !== null)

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
                    {team && limits && <PlanLimits limits={limits} now={now} />}
                </div>
                {error && <TeamFailed onRetry={tryAgain} />}
                {!error && !team && <TeamLoading />}
                {team && (
                    <TeamBoard
                        team={team}
                        hasJobs={hasJobs}
                        now={now}
                        intro={intro}
                        openIndex={openIndex}
                        onOpen={setOpenIndex}
                    />
                )}
            </section>
            <AgentPanel
                summary={team && openIndex !== null ? team.agents[openIndex] : null}
                now={now}
                sentBackUnknown={work.items === null}
                onClose={() => setOpenIndex(null)}
            />
        </div>
    )
}
