// The only way the publisher reaches Firestore. The sign-in it uses is the
// owner's, which rules don't apply to, so the limit on what it may touch is here.
const WRITABLE = /^agentBundle\/(current|[0-9a-f]{40}-\d{1,2})$/
const DELETABLE = /^agentBundle\/[A-Za-z0-9_.-]+-\d{1,2}$/

const valueOf = (value) => {
    if (value instanceof Date) return { timestampValue: value.toISOString() }
    if (Buffer.isBuffer(value)) return { bytesValue: value.toString('base64') }
    if (Number.isInteger(value)) return { integerValue: String(value) }
    return { stringValue: value }
}

/** `client` is firebase-tools' API client. */
const createStore = (client, project) => {
    const documents = `/projects/${project}/databases/(default)/documents`

    const read = async (target, queryParams) => {
        const { status, body } = await client.get(`${documents}/${target}`, { resolveOnHTTPError: true, queryParams })
        if (status === 404) return null
        if (status >= 400) throw new Error(`Firestore answered ${status} when reading ${target}`)
        return body
    }

    return {
        publishedVersion: async () => (await read('agentBundle/current'))?.fields?.version?.stringValue ?? null,

        ids: async () => {
            const ids = []
            let pageToken
            do {
                // The mask names a field no document has, so only the names come back, not the parts.
                const query = { pageSize: '100', 'mask.fieldPaths': 'none', ...(pageToken && { pageToken }) }
                const page = await read('agentBundle', new URLSearchParams(query))
                ids.push(...(page?.documents ?? []).map(({ name }) => name.split('/').pop()))
                pageToken = page?.nextPageToken
            } while (pageToken)
            return ids
        },

        write: async (target, data) => {
            if (!WRITABLE.test(target)) throw new Error(`Refused to write ${target}`)
            const fields = Object.fromEntries(Object.entries(data).map(([key, value]) => [key, valueOf(value)]))
            await client.patch(`${documents}/${target}`, { fields })
        },

        remove: async (target) => {
            if (!DELETABLE.test(target)) throw new Error(`Refused to delete ${target}`)
            await client.delete(`${documents}/${target}`)
        },
    }
}

module.exports = { createStore }
