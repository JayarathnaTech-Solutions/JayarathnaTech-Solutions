import { AGENTS } from '../../../../lib/agentMetrics'
import type { AgentKey } from '../../../../types'

export const agentOf = (key: AgentKey) => AGENTS.find((agent) => agent.key === key)!

/** The design calls the team by first name. */
export const firstName = (key: AgentKey) => agentOf(key).name.split(' ')[0]
