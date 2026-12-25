// The only way this script reaches Firestore. The sign-in it uses is the
// owner's, which rules don't apply to, so the limit on what it may touch is here.
const ALLOWED = /^(agentJobs\/[A-Za-z0-9_-]+|agentLimits\/latest)$/

const valueOf = (value) => {
    if (value === null) return { nullValue: null }
    if (value instanceof Date) return { timestampValue: value.toISOString() }
    if (typeof value === 'string') return { stringValue: value }
    if (Number.isInteger(value)) return { integerValue: String(value) }
    if (typeof value === 'number') return { doubleValue: value }
    return { mapValue: { fields: fieldsOf(value) } }
}

const fieldsOf = (data) => Object.fromEntries(Object.entries(data).map(([key, value]) => [key, valueOf(value)]))

/** `client` is firebase-tools' API client; a write replaces the whole document. */
const createStore = (client, project) => ({
    write: async (target, data) => {
        if (!ALLOWED.test(target)) throw new Error(`Refused to write ${target}`)
        await client.patch(`/projects/${project}/databases/(default)/documents/${target}`, { fields: fieldsOf(data) })
    },
})

module.exports = { createStore }
