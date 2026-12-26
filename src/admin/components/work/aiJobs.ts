// Which of the AI agents' jobs the Work page lists. All days are local.
import { AGENTS, isWorking, workingSince } from '../../../lib/agentMetrics'
import type { IAgentJob } from '../../../types'

/**
 * Open: those working now, newest start first. Done: those finished today or in
 * the six days before, newest finish first.
 */
export const listAiJobs = (jobs: IAgentJob[], done: boolean, now: Date): IAgentJob[] => {
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime()
    const timeOf = (job: IAgentJob) => new Date(done ? (job.endedAt ?? 0) : workingSince(job)).getTime()

    return jobs
        .filter((job) => AGENTS.some((agent) => agent.key === job.agent))
        .filter((job) => (done ? job.status === 'done' && timeOf(job) >= weekStart : isWorking(job, now)))
        .sort((a, b) => timeOf(b) - timeOf(a))
}
