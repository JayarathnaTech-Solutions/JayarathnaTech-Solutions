// Parts first and `current` last, so a computer never reads a version that is half there.
const publish = async (bundle, store, now = new Date()) => {
    const { version, parts, sha256 } = bundle
    if ((await store.publishedVersion()) === version) return { isUnchanged: true, deleted: 0 }

    for (const [index, data] of parts.entries()) await store.write(`agentBundle/${version}-${index}`, { data })
    await store.write('agentBundle/current', { version, parts: parts.length, sha256, savedAt: now })

    const old = (await store.ids()).filter((id) => id !== 'current' && !id.startsWith(`${version}-`))
    for (const id of old) await store.remove(`agentBundle/${id}`)
    return { isUnchanged: false, deleted: old.length }
}

module.exports = { publish }
