// Which of our agents a job belongs to.
const AGENT_BY_ROLE = {
    designer: 'senuri',
    frontend: 'kavindu',
    backend: 'tharindu',
    qa: 'nethmi',
    devops: 'isuru',
    finance: 'dilini',
    hr: 'sachini',
    reviewer: 'ruwan',
    researcher: 'chamodi',
}
const TYPE_PREFIX = 'jayarathnatechsolutions:'
const NAME_PREFIX = /^(Ashen|Senuri|Kavindu|Tharindu|Nethmi|Isuru|Dilini|Sachini|Ruwan|Chamodi):\s*/

/** Who did a subagent's job and what it was called, or null if it isn't ours. */
const whoIs = (agentType, description = '') => {
    const named = NAME_PREFIX.exec(description)
    const role = agentType?.startsWith(TYPE_PREFIX) ? agentType.slice(TYPE_PREFIX.length) : ''
    const agent = AGENT_BY_ROLE[role] ?? named?.[1].toLowerCase()
    if (!agent) return null
    return { agent, title: description.replace(NAME_PREFIX, '').slice(0, 200) }
}

module.exports = { whoIs }
