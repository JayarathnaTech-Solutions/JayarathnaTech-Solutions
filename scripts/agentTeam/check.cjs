// Says whether the owner's own computer is set up. It changes nothing.
const PLUGIN = 'jayarathnatechsolutions@skills-dir'

const HOOKS = {
    'agent-usage.mjs': ['SubagentStart', 'SubagentStop', 'Stop', 'UserPromptSubmit'],
    'agent-skills.mjs': ['SubagentStart'],
    'agent-review.mjs': ['PostToolUse', 'SessionStart'],
}

const missingHooks = (settings) =>
    Object.entries(HOOKS).flatMap(([script, events]) =>
        events
            .filter((event) => !JSON.stringify(settings.hooks?.[event] ?? []).includes(script))
            .map((event) => `${event} (${script})`),
    )

const check = async ({ nodeVersion, readSettings, isGhSignedIn, publishedVersion, localVersion }) => {
    const lines = []
    let isReady = true
    const report = (isOk, good, bad) => {
        isReady &&= isOk
        lines.push(isOk ? `OK       ${good}` : `PROBLEM  ${bad}`)
    }

    report(Number.parseInt(nodeVersion, 10) >= 20, `Node ${nodeVersion}`, `Node 20 or newer is needed; this is ${nodeVersion}`)

    let published
    try {
        published = await publishedVersion()
        report(true, 'Signed in to Firebase')
    } catch {
        report(false, '', 'Could not read from Firebase. Run: npx firebase login, then try again')
    }

    report(isGhSignedIn(), 'Signed in to GitHub (gh)', 'Not signed in to GitHub. Run: gh auth login')

    try {
        const settings = readSettings()
        const missing = missingHooks(settings)
        report(!missing.length, 'Hooks are set up', `Hooks missing from ~/.claude/settings.json: ${missing.join(', ')}`)
        report(settings.enabledPlugins?.[PLUGIN] === true, 'The plugin is switched on', `The plugin is not switched on (${PLUGIN})`)
    } catch {
        report(false, '', '~/.claude/settings.json could not be read')
    }

    if (published !== undefined) {
        try {
            report(
                published === localVersion(),
                'Connected computers get the current version',
                published === null
                    ? 'Nothing is published yet. Run: node scripts/agent-team.mjs publish'
                    : 'The published version is not the current one. Run: node scripts/agent-team.mjs publish',
            )
        } catch (error) {
            report(false, '', `The current version could not be worked out. ${error.message}`)
        }
    }

    lines.push('NOTE     The Claude in Chrome extension must be signed in to the same Claude account as Claude Code.')
    return { isReady, lines }
}

module.exports = { check }
