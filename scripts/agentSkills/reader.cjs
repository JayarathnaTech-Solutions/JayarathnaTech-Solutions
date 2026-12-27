// The only way the skills script reaches Firestore. On the owner's computer the
// sign-in it uses is the owner's, which rules don't apply to, so the path is fixed here: it takes none
// from the caller and only ever gets.
const createReader = (client, project) => ({
    readOff: async () => {
        const { status, body } = await client.get(`/projects/${project}/databases/(default)/documents/settings/agentSkills`, {
            resolveOnHTTPError: true,
        })
        if (status === 404) return []
        if (status !== 200) throw new Error(`Could not read the switches: ${status}`)
        const values = body.fields?.off?.arrayValue?.values ?? []
        return values.map((value) => value.stringValue).filter(Boolean)
    },
})

module.exports = { createReader }
