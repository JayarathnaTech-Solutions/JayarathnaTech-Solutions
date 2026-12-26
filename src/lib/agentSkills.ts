import type { DocumentSnapshot } from 'firebase/firestore'
import catalogue from '../content/agentSkills.json'
import type { AgentKey, IAgentSkill } from '../types'

// JSON types `agent` as any string; agentSkills.test.ts holds it to the known names.
const SKILLS = catalogue as IAgentSkill[]

export const skillsOf = (agent: AgentKey): IAgentSkill[] => SKILLS.filter((skill) => skill.agent === agent)

/** What a skill is for, whoever's list it is on. */
export const aboutSkill = (id: string) => SKILLS.find((skill) => skill.id === id)?.about ?? 'No description'

/** The ids switched off in `settings/agentSkills`; a missing document means none. */
export const offFromDoc = (snapshot: DocumentSnapshot): ReadonlySet<string> => {
    const off: unknown = snapshot.data()?.off
    return new Set(Array.isArray(off) ? off.filter((id): id is string => typeof id === 'string') : [])
}
