// Plan limits belong to a Claude account, so each is saved under its own.
const { createHash } = require('node:crypto')
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs')
const path = require('node:path')

const SEEN_EVERY = 10 * 60_000

/**
 * `{ uuid, email }` of the signed-in Claude account, or null (an API key has none).
 * The desktop app names its account in the environment, which can differ from the
 * terminal's. Only these two fields are read.
 */
const accountOf = (env, home) => {
    const { CLAUDE_CODE_ACCOUNT_UUID: uuid, CLAUDE_CODE_USER_EMAIL: email } = env
    if (uuid && email) return { uuid, email }
    try {
        const file = path.join(env.CLAUDE_CONFIG_DIR || home, '.claude.json')
        const { accountUuid, emailAddress } = JSON.parse(readFileSync(file, 'utf8')).oauthAccount
        return accountUuid && emailAddress ? { uuid: accountUuid, email: emailAddress } : null
    } catch {
        return null
    }
}

const limitsWrite = (limits, account, computer, now) => {
    const who = computer?.uid ?? 'main'
    const id = createHash('sha256').update(account.uuid).digest('hex').slice(0, 16)
    return {
        path: `agentLimits/${who}_${id}`,
        data: { ...limits, savedAt: now, account: String(account.email).slice(0, 120), computer: who },
    }
}

const seenFile = (folder) => path.join(folder, 'last-seen')

const isSeenDue = (folder, now) => {
    try {
        return !(now - Number(readFileSync(seenFile(folder), 'utf8')) < SEEN_EVERY)
    } catch {
        return true
    }
}

const markSeen = (folder, now) => {
    mkdirSync(folder, { recursive: true })
    writeFileSync(seenFile(folder), String(now))
}

module.exports = { accountOf, limitsWrite, isSeenDue, markSeen }
