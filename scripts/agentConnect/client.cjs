// The sign-in the scripts reach Firestore with. A computer connected from the
// admin panel has `computer.json` beside `scripts/` and its own anonymous
// sign-in; the owner's computer has none and uses firebase-tools.
// Errors here never carry a token, a key or a response: they can end up on screen.
const { chmodSync, existsSync, readFileSync, renameSync, rmSync, writeFileSync } = require('node:fs')
const path = require('node:path')

const HOST = 'https://firestore.googleapis.com'
const TIMEOUT = 10_000

const readSaved = (file) => {
    try {
        const saved = JSON.parse(readFileSync(file, 'utf8'))
        // The uid goes into document paths.
        const isUsable = /^[A-Za-z0-9]{1,128}$/.test(saved.uid) && saved.apiKey && saved.refreshToken
        if (isUsable) return saved
    } catch {
        // A parser's message would quote the file.
    }
    throw new Error('computer.json can not be used')
}

const fileIn = (root) => path.join(root, 'computer.json')

/** `{ uid }` of a connected computer, or null on the owner's. Sends nothing. */
const readComputer = (root) => (existsSync(fileIn(root)) ? { uid: readSaved(fileIn(root)).uid } : null)

// Renamed into place, so another session never reads half a file.
const keep = (file, uid, refreshToken) => {
    const temporary = `${file}.${process.pid}.tmp`
    try {
        // Read again: it may have been changed, or connected anew, while signing in.
        const latest = readSaved(file)
        if (latest.uid !== uid) return
        writeFileSync(temporary, JSON.stringify({ ...latest, refreshToken }), { mode: 0o600 })
        chmodSync(temporary, 0o600)
        renameSync(temporary, file)
    } catch {
        // The token just used still works; the next refresh tries again.
        rmSync(temporary, { force: true })
    }
}

const createComputerClient = (file, fetch) => {
    let signedIn

    const signIn = async () => {
        // Read each time: another session may have saved a newer token.
        const saved = readSaved(file)
        const response = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(saved.apiKey)}`, {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: saved.refreshToken }).toString(),
            signal: AbortSignal.timeout(TIMEOUT),
        })
        if (!response.ok) throw new Error(`Could not sign in: ${response.status}`)
        const body = await response.json()
        if (body.refresh_token && body.refresh_token !== saved.refreshToken) {
            keep(file, saved.uid, body.refresh_token)
        }
        return { token: body.id_token, until: Date.now() + (Number(body.expires_in) - 60) * 1000 }
    }

    // The watcher outlives an id token, which lasts an hour.
    const idToken = async () => {
        const current = await signedIn?.catch(() => null)
        if (!current || Date.now() >= current.until) signedIn = signIn()
        return (await signedIn).token
    }

    const request = async (method, target, body, { queryParams, resolveOnHTTPError } = {}) => {
        const query = queryParams ? `?${queryParams}` : ''
        const response = await fetch(`${HOST}/v1${target}${query}`, {
            method,
            headers: { authorization: `Bearer ${await idToken()}`, 'content-type': 'application/json' },
            ...(body && { body: JSON.stringify(body) }),
            signal: AbortSignal.timeout(TIMEOUT),
        })
        if (!response.ok && !resolveOnHTTPError) throw new Error(`Firestore answered ${response.status}`)
        return { status: response.status, body: await response.json().catch(() => null) }
    }

    return {
        get: (target, options) => request('GET', target, undefined, options),
        patch: (target, body, options) => request('PATCH', target, body, options),
    }
}

// firebase-tools is already signed in on the owner's computer. Its token stays inside it.
const ownerClient = async (root, project) => {
    const lib = path.join(root, 'node_modules/firebase-tools/lib')
    const auth = require(path.join(lib, 'auth'))
    const { requireAuth } = require(path.join(lib, 'requireAuth'))
    const { Client } = require(path.join(lib, 'apiv2'))

    const options = { project }
    auth.setActiveAccount(options, auth.selectAccount(undefined, root))
    await requireAuth(options)
    return new Client({ urlPrefix: HOST, apiVersion: 'v1', auth: true })
}

/** `root` is the folder above `scripts/`. */
const connect = async ({ root, project, fetch = globalThis.fetch }) => {
    const computer = readComputer(root)
    const client = computer ? createComputerClient(fileIn(root), fetch) : await ownerClient(root, project)
    return { client, computer }
}

module.exports = { connect, readComputer }
