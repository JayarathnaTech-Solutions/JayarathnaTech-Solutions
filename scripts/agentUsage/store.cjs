// The only way this script reaches Firestore. On the owner's computer the sign-in
// it uses is the owner's, which rules don't apply to, so the limit on what it may
// touch is here.
const JOB_DOCUMENT = /^(agentJobs|agentPackets)\/[A-Za-z0-9_-]+$/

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

// A connected computer may only write job documents that say they are its own.
const stamp = (target, data, computer) =>
    computer && JOB_DOCUMENT.test(target) ? { ...data, computer: computer.uid } : data

/**
 * `client` is firebase-tools' API client, or a connected computer's like it.
 * A write replaces the whole document; an update changes the named fields of one
 * that exists. `computer` is null on the owner's computer.
 */
const createStore = (client, project, computer = null) => {
    // Plan limits: `{who}_{account}`, where `who` is only ever this computer.
    const limitsDocument = new RegExp(`^agentLimits/${computer?.uid ?? 'main'}_[0-9a-f]{16}$`)
    const isAllowed = (target) => JOB_DOCUMENT.test(target) || limitsDocument.test(target)
    const urlOf = (target) => `/projects/${project}/databases/(default)/documents/${target}`

    const patchFields = async (target, data) => {
        const queryParams = new URLSearchParams(Object.keys(data).map((field) => ['updateMask.fieldPaths', field]))
        queryParams.append('currentDocument.exists', 'true')
        await client.patch(urlOf(target), { fields: fieldsOf(data) }, { queryParams })
    }

    return {
        write: async (target, data) => {
            if (!isAllowed(target)) throw new Error(`Refused to write ${target}`)
            await client.patch(urlOf(target), { fields: fieldsOf(stamp(target, data, computer)) })
        },
        update: async (target, data) => {
            const isJob = JOB_DOCUMENT.test(target) && target.startsWith('agentJobs/')
            if (!isJob || !Object.keys(data).every((field) => UPDATABLE.includes(field))) {
                throw new Error(`Refused to update ${target}`)
            }
            await patchFields(target, data)
        },
        /** A connected computer's own `lastSeenAt`: the caller names no document. */
        seen: async (at) => {
            if (!computer) throw new Error('Refused: not a connected computer')
            await patchFields(`agentComputers/${computer.uid}`, { lastSeenAt: at })
        },
    }
}

module.exports = { createStore, stamp }
