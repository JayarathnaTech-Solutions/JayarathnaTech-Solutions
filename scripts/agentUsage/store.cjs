// The only way this script reaches Firestore. The sign-in it uses is the
// owner's, which rules don't apply to, so the limit on what it may touch is here.
const ALLOWED = /^((agentJobs|agentPackets)\/[A-Za-z0-9_-]+|agentLimits\/latest)$/

const valueOf = (value) => {
    if (value === null) return { nullValue: null }
    if (value instanceof Date) return { timestampValue: value.toISOString() }
    if (typeof value === 'string') return { stringValue: value }
    if (Array.isArray(value)) return { arrayValue: { values: value.map(valueOf) } }
    if (Number.isInteger(value)) return { integerValue: String(value) }
    if (typeof value === 'number') return { doubleValue: value }
    return { mapValue: { fields: fieldsOf(value) } }
}

const fieldsOf = (data) => Object.fromEntries(Object.entries(data).map(([key, value]) => [key, valueOf(value)]))

// All a running job's update may change, so it can never undo a finish.
const UPDATABLE = ['tokensByDay', 'cacheByDay', 'activeSeconds', 'title']

/**
 * `client` is firebase-tools' API client. A write replaces the whole document;
 * an update changes the named fields of one that exists.
 */
const createStore = (client, project) => {
    const urlOf = (target) => `/projects/${project}/databases/(default)/documents/${target}`

    return {
        write: async (target, data) => {
            if (!ALLOWED.test(target)) throw new Error(`Refused to write ${target}`)
            await client.patch(urlOf(target), { fields: fieldsOf(data) })
        },
        update: async (target, data) => {
            const fields = Object.keys(data)
            const isAllowed = ALLOWED.test(target) && target.startsWith('agentJobs/')
            if (!isAllowed || !fields.every((field) => UPDATABLE.includes(field))) throw new Error(`Refused to update ${target}`)
            const queryParams = new URLSearchParams(fields.map((field) => ['updateMask.fieldPaths', field]))
            queryParams.append('currentDocument.exists', 'true')
            await client.patch(urlOf(target), { fields: fieldsOf(data) }, { queryParams })
        },
    }
}

module.exports = { createStore }
