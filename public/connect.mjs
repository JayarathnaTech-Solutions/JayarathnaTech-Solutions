// Connects this computer's Claude Code to the JayarathnaTech team.
//
//   node connect.mjs <code> <apiKey> "<computer name>"   (the command from the admin panel)
//   node connect.mjs update | check | remove
//
// Node built-ins only: it is downloaded alone and runs on Linux, macOS and Windows.
// It never prints a token.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
    chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync,
    realpathSync, renameSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import { homedir, platform } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { brotliDecompressSync } from 'node:zlib'

const PROJECT = 'jayarathnatech-solutions'
const PLUGIN_ID = 'jayarathnatechsolutions@skills-dir'
const FOLDERS = ['skills/jayarathnatechsolutions', 'skills/team', 'jayarathnatech-team']
const COMPUTER = 'jayarathnatech-team/computer.json'
const SKILLS_OFF = 'skills/jayarathnatechsolutions/agent-skills-off.json'
const INSTALLER = 'jayarathnatech-team/connect.mjs'
const MAX_PARTS = 20
const MAX_BUNDLE_BYTES = 128 * 1024 * 1024

const CONFIG = path.resolve(process.env.CLAUDE_CONFIG_DIR || path.join(homedir(), '.claude'))
const inConfig = (relative) => path.join(CONFIG, ...relative.split('/'))
const forward = (value) => value.replaceAll('\\', '/')
const TEAM = forward(inConfig('jayarathnatech-team'))
const SETTINGS = inConfig('settings.json')

/** A problem to show the person as it is, without a stack. */
class Stop extends Error {}
/** The sign-in itself is no longer valid, so trying again will not help. */
class Refused extends Stop {}
const REVOKED = /^(TOKEN_EXPIRED|USER_DISABLED|USER_NOT_FOUND|INVALID_REFRESH_TOKEN)/

// The sign-in goes to these addresses, so only this computer may stand in for them.
const baseUrl = (name, fallback) => {
    const value = process.env[name]
    if (!value) return fallback
    if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname)) {
        throw new Stop(`${name} may only point to localhost.`)
    }
    return value
}
const identityUrl = () => baseUrl('JT_IDENTITY_URL', 'https://identitytoolkit.googleapis.com')
const tokenUrl = () => baseUrl('JT_TOKEN_URL', 'https://securetoken.googleapis.com')
const firestoreUrl = () => baseUrl('JT_FIRESTORE_URL', 'https://firestore.googleapis.com')
const DOCUMENTS = `projects/${PROJECT}/databases/(default)/documents`

const request = async (url, { method = 'GET', token, json, form } = {}) => {
    const headers = {}
    if (token) headers.authorization = `Bearer ${token}`
    if (json) headers['content-type'] = 'application/json'
    try {
        const response = await fetch(url, {
            method,
            headers,
            body: json ? JSON.stringify(json) : form && new URLSearchParams(form),
            signal: AbortSignal.timeout(60_000),
        })
        const data = await response.json().catch(() => ({}))
        return { status: response.status, ok: response.ok, data }
    } catch {
        // The error may carry the address, which holds the API key.
        throw new Stop(`Could not reach ${new URL(url).host}. Check the internet connection and try again.`)
    }
}

const failed = (what, { status, data }) =>
    new Stop(`${what} failed (${status}${data?.error?.message ? `: ${data.error.message}` : ''}).`)

const documentUrl = (target) => `${firestoreUrl()}/v1/${DOCUMENTS}/${target}`

const getDocument = async (target, token) => {
    const response = await request(documentUrl(target), { token })
    if (!response.ok) throw failed(`Reading ${target}`, response)
    return response.data.fields ?? {}
}

const signUp = async (apiKey) => {
    const response = await request(`${identityUrl()}/v1/accounts:signUp?key=${apiKey}`, {
        method: 'POST',
        json: { returnSecureToken: true },
    })
    if (!response.ok) throw failed('Signing up', response)
    const { idToken, refreshToken, localId } = response.data
    return { token: idToken, refreshToken, uid: localId }
}

const saveComputer = (computer) => {
    const target = inConfig(COMPUTER)
    mkdirSync(path.dirname(target), { recursive: true })
    // Renamed into place, so another session never reads half a file.
    const temporary = `${target}.${process.pid}.tmp`
    try {
        writeFileSync(temporary, `${JSON.stringify(computer, null, 2)}\n`, { mode: 0o600 })
        chmodSync(temporary, 0o600)
        renameSync(temporary, target)
    } finally {
        rmSync(temporary, { force: true })
    }
}

const readComputer = () => {
    try {
        return JSON.parse(readFileSync(inConfig(COMPUTER), 'utf8'))
    } catch {
        return undefined
    }
}

const signIn = async (computer) => {
    const response = await request(`${tokenUrl()}/v1/token?key=${computer.apiKey}`, {
        method: 'POST',
        form: { grant_type: 'refresh_token', refresh_token: computer.refreshToken },
    })
    if (REVOKED.test(response.data.error?.message ?? '')) throw new Refused(failed('Signing in', response).message)
    if (!response.ok) throw new Stop(`${failed('Signing in', response).message} Nothing was changed. Try again later.`)
    saveComputer({ ...computer, refreshToken: response.data.refresh_token })
    return response.data.id_token
}

// Only a definite answer counts: taking a busy server for "no" would register a second computer.
const isStillConnected = async (computer, token) => {
    const response = await request(documentUrl(`agentComputers/${computer.uid}`), { token })
    if (response.ok) return true
    if (response.status === 403 || response.status === 404) return false
    throw new Stop(`${failed('Checking this computer', response).message} Nothing was changed. Try again later.`)
}

const commit = (token, writes) =>
    request(`${firestoreUrl()}/v1/${DOCUMENTS}:commit`, { method: 'POST', token, json: { writes } })

const serverTime = (fieldPath) => ({ fieldPath, setToServerValue: 'REQUEST_TIME' })

const register = async (code, apiKey, name) => {
    if (!name) throw new Stop('The computer name is missing. Copy the whole command from the admin panel again.')
    const { token, refreshToken, uid } = await signUp(apiKey)

    const system = { win32: 'windows', darwin: 'mac' }[platform()] ?? 'linux'
    const fields = Object.fromEntries(
        Object.entries({ name, code, system, version: 'installing' }).map(([key, value]) => [key, { stringValue: value }]),
    )
    const response = await commit(token, [
        {
            update: { name: `${DOCUMENTS}/agentComputers/${uid}`, fields },
            currentDocument: { exists: false },
            updateTransforms: [serverTime('connectedAt'), serverTime('lastSeenAt')],
        },
        { delete: `${DOCUMENTS}/agentConnectCodes/${code}` },
    ])
    if (response.status === 403) {
        throw new Stop('The code was not accepted: it is wrong, used or expired, or the name differs. Make a new one in the admin panel.')
    }
    if (!response.ok) throw failed('Connecting', response)

    // Saved before the download, so a failed download does not cost a new code: run "update".
    const computer = { apiKey, project: PROJECT, uid, refreshToken, version: '' }
    saveComputer(computer)
    return { computer, token }
}

const currentBundle = async (token) => {
    const fields = await getDocument('agentBundle/current', token)
    const current = {
        version: fields.version?.stringValue,
        parts: Number(fields.parts?.integerValue),
        sha256: fields.sha256?.stringValue,
    }
    const isUsable = /^[A-Za-z0-9._-]{1,40}$/.test(current.version ?? '')
        && Number.isInteger(current.parts) && current.parts >= 1 && current.parts <= MAX_PARTS
    if (!isUsable) throw new Stop('The team download is damaged: its description is not valid.')
    return current
}

const isSafePath = (name) => {
    if (typeof name !== 'string' || /[\\:\0]/.test(name)) return false
    if (!FOLDERS.some((folder) => name.startsWith(`${folder}/`))) return false
    // Windows ignores case, and trailing dots and spaces.
    if (name.split('/').some((part) => part === '' || /[. ]$/.test(part))) return false
    return name.toLowerCase() !== COMPUTER
}

const downloadBundle = async (current, token) => {
    const parts = []
    for (let part = 0; part < current.parts; part++) {
        const fields = await getDocument(`agentBundle/${current.version}-${part}`, token)
        parts.push(Buffer.from(fields.data?.bytesValue ?? '', 'base64'))
    }
    const compressed = Buffer.concat(parts)
    if (createHash('sha256').update(compressed).digest('hex') !== current.sha256) {
        throw new Stop('The team download is damaged (its check sum differs). Nothing was written. Try "update" again.')
    }
    const { files } = JSON.parse(brotliDecompressSync(compressed, { maxOutputLength: MAX_BUNDLE_BYTES }).toString('utf8'))
    if (!Array.isArray(files) || !files.length) throw new Stop('The team download is damaged: it holds no files.')
    const unsafe = files.find((file) => !isSafePath(file?.path) || typeof file.data !== 'string')
    if (unsafe) throw new Stop(`The team download holds an unsafe path (${JSON.stringify(unsafe?.path)}). Nothing was written.`)
    return files
}

// Built from pieces: this file is in the download too, and must never be filled in.
const slot = (key) => `{{${key}}}`

const fillPlaceholders = (name, buffer) => {
    if (name === INSTALLER || name.includes('/library/') || !buffer.includes('{{')) return buffer
    const isScript = /\.[cm]?[jt]s$|\.json$/.test(name)
    // limits.js hands this to sh, where "C:/..." would be read as two PATH entries.
    let nodeBin = forward(path.dirname(process.execPath)).replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`)
    let team = TEAM
    let text = buffer.toString('utf8')
    if (isScript) {
        const escape = (value) => value.replaceAll("'", "\\'")
        team = escape(team)
        nodeBin = escape(nodeBin)
    } else if (team.includes(' ')) {
        // A command written in the instructions has to stay one argument.
        text = text.replace(/(?<!["'])\{\{TEAM\}\}([^\s`"')]*)/g, `"${slot('TEAM')}$1"`)
    }
    return text.replaceAll(slot('TEAM'), () => team).replaceAll(slot('NODE_BIN'), () => nodeBin)
}

const listFiles = (folder) => {
    if (!existsSync(inConfig(folder))) return []
    return readdirSync(inConfig(folder), { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? listFiles(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
    )
}

const writeFiles = (files) => {
    const kept = new Set([COMPUTER, SKILLS_OFF, INSTALLER])
    const stale = new Set(FOLDERS.flatMap(listFiles))
    for (const file of files) {
        stale.delete(file.path)
        if (file.path === SKILLS_OFF && existsSync(inConfig(SKILLS_OFF))) continue
        mkdirSync(path.dirname(inConfig(file.path)), { recursive: true })
        writeFileSync(inConfig(file.path), fillPlaceholders(file.path, Buffer.from(file.data, 'base64')))
    }
    for (const name of stale) if (!kept.has(name)) rmSync(inConfig(name), { force: true })
    const self = fileURLToPath(import.meta.url)
    if (!files.some((file) => file.path === INSTALLER) && self !== inConfig(INSTALLER)) copyFileSync(self, inConfig(INSTALLER))
}

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

/** Read before anything else is done, so a file we can't understand stops us first. */
const readSettings = () => {
    if (!existsSync(SETTINGS)) return {}
    let settings
    try {
        settings = JSON.parse(readFileSync(SETTINGS, 'utf8').replace(/^\uFEFF/, ''))
    } catch {
        throw new Stop(`${SETTINGS} is not valid JSON. Nothing was changed. Fix that file, then run this again.`)
    }
    const isUsable = isObject(settings)
        && (settings.enabledPlugins === undefined || isObject(settings.enabledPlugins))
        && (settings.hooks === undefined || (isObject(settings.hooks) && Object.values(settings.hooks).every(Array.isArray)))
    if (!isUsable) throw new Stop(`${SETTINGS} is not laid out as Claude Code settings. Nothing was changed.`)
    return settings
}

const hookCommand = (script) => {
    const file = `${TEAM}/scripts/${script}`
    // Windows may run this in Git Bash or PowerShell: only this form works in both.
    if (platform() === 'win32') return `node "${file}" hook`
    const quote = (value) => `'${value.replaceAll("'", "'\\''")}'`
    return `PATH="$PATH:"${quote(path.dirname(process.execPath))} node ${quote(file)} hook 2>/dev/null || true`
}

const wantedHooks = () => {
    const hook = (script, extra) => ({ type: 'command', ...extra, command: hookCommand(script) })
    const usage = hook('agent-usage.mjs', { async: true })
    const review = (extra) => hook('agent-review.mjs', { timeout: 10, ...extra })
    const team = '^jayarathnatechsolutions:'
    return {
        SubagentStart: [
            { matcher: team, hooks: [usage] },
            { matcher: team, hooks: [hook('agent-skills.mjs', { timeout: 16 })] },
        ],
        SubagentStop: [{ matcher: team, hooks: [usage] }],
        Stop: [{ hooks: [usage] }],
        UserPromptSubmit: [{ hooks: [usage] }],
        PostToolUse: [{ matcher: 'Bash', hooks: [review({ if: 'Bash(git *)' }), review({ if: 'Bash(gh *)' })] }],
        SessionStart: [{ matcher: 'startup|resume', hooks: [review()] }],
    }
}

const isOurs = (hook) =>
    typeof hook?.command === 'string' && forward(hook.command).includes('jayarathnatech-team/scripts/agent-')

const withoutOurs = (settings) => {
    const result = structuredClone(settings)
    for (const [event, groups] of Object.entries(result.hooks ?? {})) {
        const left = groups.flatMap((group) => {
            if (!group?.hooks?.some?.(isOurs)) return [group]
            const others = group.hooks.filter((hook) => !isOurs(hook))
            return others.length ? [{ ...group, hooks: others }] : []
        })
        if (left.length || !groups.length) result.hooks[event] = left
        else delete result.hooks[event]
    }
    if (result.enabledPlugins) delete result.enabledPlugins[PLUGIN_ID]
    for (const key of ['hooks', 'enabledPlugins']) {
        if (result[key] && !Object.keys(result[key]).length && Object.keys(settings[key]).length) delete result[key]
    }
    return result
}

const withOurs = (settings) => {
    const result = withoutOurs(settings)
    result.hooks ??= {}
    for (const [event, groups] of Object.entries(wantedHooks())) result.hooks[event] = [...(result.hooks[event] ?? []), ...groups]
    result.enabledPlugins = { ...result.enabledPlugins, [PLUGIN_ID]: true }
    return result
}

const saveSettings = (change) => {
    const before = readSettings()
    const after = change(before)
    const exists = existsSync(SETTINGS)
    // Compared by content, so a second run leaves the file as it is.
    const stable = (value) => JSON.stringify(value, (_, inner) =>
        isObject(inner) ? Object.fromEntries(Object.entries(inner).sort(([a], [b]) => a.localeCompare(b))) : inner)
    if (stable(before) === stable(after)) return
    // Through a link, so a settings.json kept elsewhere stays linked.
    const target = exists ? realpathSync(SETTINGS) : SETTINGS
    const mode = exists ? statSync(target).mode & 0o777 : 0o600
    if (exists) copyFileSync(target, `${SETTINGS}.before-jayarathnatech-${Date.now()}`)
    const draft = `${target}.jayarathnatech-new`
    writeFileSync(draft, `${JSON.stringify(after, null, 2)}\n`, { mode })
    renameSync(draft, target)
}

const installTeam = async (computer, token) => {
    const current = await currentBundle(token)
    writeFiles(await downloadBundle(current, token))
    saveSettings(withOurs)
    saveComputer({ ...readComputer(), version: current.version })
    const name = `${DOCUMENTS}/agentComputers/${computer.uid}`
    const response = await commit(token, [{
        update: { name, fields: { version: { stringValue: current.version } } },
        updateMask: { fieldPaths: ['version'] },
        currentDocument: { exists: true },
        updateTransforms: [serverTime('lastSeenAt')],
    }])
    if (!response.ok) console.log('The team is installed, but the admin panel could not be told its version.')
    console.log(`Team version ${current.version} is installed.`)
}

const requireClaudeCode = () => {
    if (!existsSync(CONFIG)) throw new Stop(`${CONFIG} was not found. Install Claude Code, open it once, then run this again.`)
}

const succeeds = (program, args) => {
    try {
        return execFileSync(program, args, { stdio: ['ignore', 'pipe', 'ignore'], timeout: 15_000 }).toString().trim() !== ''
            || program === 'gh'
    } catch {
        return false
    }
}

const signInState = async () => {
    const computer = readComputer()
    if (!computer) return { problem: 'this computer is not connected. Get a command in the admin panel, under Settings.' }
    try {
        const token = await signIn(computer)
        if (!(await isStillConnected(computer, token))) return { problem: 'the admin panel no longer lists this computer. Connect it again.' }
        const { version } = await currentBundle(token)
        return { computer, version }
    } catch (error) {
        return { problem: error.message }
    }
}

const check = async () => {
    let isWorking = true
    const report = (isOk, name, help, isRequired = true) => {
        if (!isOk && isRequired) isWorking = false
        console.log(isOk ? `OK       ${name}` : `MISSING  ${name}: ${help}`)
    }
    report(Number(process.versions.node.split('.')[0]) >= 20, 'Node 20 or newer', 'install a newer Node.')
    const { computer, version, problem } = await signInState()
    report(!problem, 'Sign-in', problem)
    if (!problem) report(computer.version === version, 'Latest team version', 'run "update".')

    let settings = {}
    try {
        settings = readSettings()
    } catch (error) {
        console.log(error.message)
    }
    const commands = Object.values(settings.hooks ?? {}).flat().flatMap((group) => group?.hooks ?? []).map((hook) => hook.command)
    const wanted = Object.values(wantedHooks()).flat().flatMap((group) => group.hooks).map((hook) => hook.command)
    report(wanted.every((command) => commands.includes(command)), 'Hooks', 'run "update".')
    report(
        settings.enabledPlugins?.[PLUGIN_ID] === true && existsSync(inConfig('skills/jayarathnatechsolutions/.claude-plugin/plugin.json')),
        'Team plugin',
        'run "update".',
    )
    report(succeeds('gh', ['auth', 'status']), 'GitHub sign-in (gh)', 'install the GitHub CLI, then run "gh auth login".', false)
    report(
        succeeds('git', ['config', '--global', 'user.name']) && succeeds('git', ['config', '--global', 'user.email']),
        'Git name and email',
        'install git, then set user.name and user.email with "git config --global".',
        false,
    )
    console.log('REMEMBER Sign the Claude in Chrome extension in to the same Claude account as Claude Code.')
    return isWorking
}

const connect = async (code, apiKey, name) => {
    if (!/^[0-9a-f]{32}$/.test(code ?? '') || !/^[A-Za-z0-9_-]{10,100}$/.test(apiKey ?? '') || name.length > 60) {
        throw new Stop('Usage: node connect.mjs <code> <apiKey> "<computer name>"  |  update  |  check  |  remove')
    }
    requireClaudeCode()
    readSettings()
    let computer = readComputer()
    if (!computer) {
        const taken = FOLDERS.slice(0, 2).find((folder) => existsSync(inConfig(folder)))
        if (taken) throw new Stop(`${inConfig(taken)} already exists and was not made by this installer. Move it away first.`)
    }

    let token
    if (computer) {
        // Connected already: the code is not needed and stays unused.
        try {
            const current = await signIn(computer)
            if (await isStillConnected(computer, current)) token = current
        } catch (error) {
            // Its old sign-in is revoked, so it connects as new.
            if (!(error instanceof Refused)) throw error
        }
    }
    if (!token) ({ computer, token } = await register(code, apiKey, name))

    await installTeam(computer, token)
    await check()
    console.log('\nOpen a new Claude Code session and type /team')
}

const update = async () => {
    requireClaudeCode()
    readSettings()
    const computer = readComputer()
    if (!computer) throw new Stop('This computer is not connected. Get a command in the admin panel, under Settings.')
    const token = await signIn(computer)
    if (!(await isStillConnected(computer, token))) throw new Stop('The admin panel no longer lists this computer. Connect it again.')
    await installTeam(computer, token)
}

const remove = () => {
    // Without our file the folders may be somebody else's, such as the owner's own.
    if (!readComputer()) throw new Stop('This installer has not connected this computer. Nothing was removed.')
    saveSettings(withoutOurs)
    for (const folder of FOLDERS) rmSync(inConfig(folder), { recursive: true, force: true })
    console.log('Removed. Also remove this computer in the admin panel, under Settings.')
}

const main = async ([command, ...rest]) => {
    if (Number(process.versions.node.split('.')[0]) < 20) throw new Stop('Node 20 or newer is needed.')
    if (command === 'check') return (await check()) ? 0 : 1
    if (command === 'update') await update()
    else if (command === 'remove') remove()
    else await connect(command, rest[0], rest.slice(1).join(' ').trim())
    return 0
}

try {
    process.exitCode = await main(process.argv.slice(2))
} catch (error) {
    console.error(error instanceof Stop ? error.message : `Something went wrong: ${error.message}`)
    process.exitCode = 1
}
