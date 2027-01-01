// Puts together what a connected computer is given. It only reads.
const { createHash } = require('node:crypto')
const { existsSync, readdirSync, readFileSync } = require('node:fs')
const path = require('node:path')
const { brotliCompressSync, constants } = require('node:zlib')
const { secretIn } = require('./secrets.cjs')

// A Firestore document holds 1 MiB, and the rules allow 20 parts.
const PART_BYTES = 700_000
const MAX_PARTS = 20

const PLUGIN = 'skills/jayarathnatechsolutions'
const LIBRARY = `${PLUGIN}/library/`
const SCRIPTS = ['agent-usage.mjs', 'agent-skills.mjs', 'agent-review.mjs']
const FOLDERS = ['agentUsage', 'agentSkills', 'agentReview', 'agentConnect']

const SKIPPED_FOLDERS = new Set(['.git', 'node_modules', '__pycache__', '__tests__', 'test', 'tests'])
// Each computer writes its own of these, and swaps each in from a draft named with a UUID.
const OWN_FILES = /^(agent-skills-off\.json|agent-skills-index-[a-z]+(-laravel)?\.md)(\.[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})?$/
const SKIPPED_FILES = /^(\.env(\..*)?|\.?credentials(\.json)?|\.DS_Store)$|\.(test|spec)\.[cm]?[jt]sx?$/

const isSkipped = (name) => SKIPPED_FILES.test(name) || OWN_FILES.test(name)

const filesIn = (folder) =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(folder, entry.name)
        // A link could point anywhere on this computer, so it is never followed.
        if (entry.isDirectory()) return SKIPPED_FOLDERS.has(entry.name) ? [] : filesIn(file)
        return entry.isFile() && !isSkipped(entry.name) ? [file] : []
    })

const required = (repoDir, name) => {
    const target = path.join(repoDir, name)
    if (!existsSync(target)) throw new Error(`${name} is missing from ${repoDir}, so the bundle would not work`)
    return target
}

const tree = (folder, prefix) =>
    filesIn(folder).map((file) => [`${prefix}/${path.relative(folder, file).split(path.sep).join('/')}`, file])

const sourcesOf = ({ pluginDir, teamDir, repoDir }) => {
    const ours = (name) => [`jayarathnatech-team/${name}`, required(repoDir, name)]
    return [
        ...tree(pluginDir, PLUGIN),
        ...tree(teamDir, 'skills/team'),
        ...SCRIPTS.map((script) => ours(`scripts/${script}`)),
        ...FOLDERS.flatMap((folder) => tree(required(repoDir, `scripts/${folder}`), `jayarathnatech-team/scripts/${folder}`)),
        ours('src/content/agentSkills.json'),
        ['jayarathnatech-team/connect.mjs', required(repoDir, 'public/connect.mjs')],
    ].sort(([a], [b]) => (a < b ? -1 : 1))
}

const textOf = (data) => {
    if (data.includes(0)) return undefined
    const content = data.toString('utf8')
    return Buffer.from(content, 'utf8').equals(data) ? content : undefined
}

const escaped = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// The main checkout, as the plugin's own files write it: whatever stands before its scripts.
const teamRootIn = (files) => {
    const roots = new Set(
        files
            .filter(({ name }) => name.startsWith(`${PLUGIN}/`) && !name.startsWith(LIBRARY))
            .flatMap(({ content = '' }) => [...content.matchAll(/(\/[^\s"'`]+?)\/scripts\/agent-[a-z]+\.mjs/g)].map((match) => match[1])),
    )
    if (roots.size !== 1) throw new Error(`The plugin's files should name one path to the scripts, but name ${roots.size}`)
    return [...roots][0]
}

// Everything but the compressing, which `check` has no need of.
const pack = (folders) => {
    const files = sourcesOf(folders).map(([name, source]) => {
        const data = readFileSync(source)
        return { name, data, content: textOf(data) }
    })
    const teamRoot = teamRootIn(files)
    const team = new RegExp(`${escaped(teamRoot)}(?![A-Za-z0-9_-])`, 'g')

    const found = []
    const packed = files.map(({ name, data, content }) => {
        const isLibrary = name.startsWith(LIBRARY)
        // latin1 reads any bytes, so a key inside a binary file is still seen.
        const kind = secretIn(content ?? data.toString('latin1'), isLibrary, name)
        if (kind) found.push(`${name}: ${kind}`)
        const bytes =
            isLibrary || content === undefined
                ? data
                : Buffer.from(content.replace(team, '{{TEAM}}').replaceAll('$HOME/.nvm/versions/node/v26.5.0/bin', '{{NODE_BIN}}'))
        return { path: name, data: bytes.toString('base64') }
    })
    if (found.length) throw new Error(`Nothing was published. These look like they hold a secret:\n${found.join('\n')}`)

    const version = createHash('sha256').update(JSON.stringify(packed)).digest('hex').slice(0, 40)
    return { version, files: packed, teamRoot }
}

const bundleVersion = (folders) => pack(folders).version

const buildBundle = (folders) => {
    const { version, files, teamRoot } = pack(folders)
    const json = Buffer.from(JSON.stringify({ version, files }))
    // Top quality takes about two minutes, for little gain.
    const params = { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_SIZE_HINT]: json.length }
    const compressed = brotliCompressSync(json, { params })
    const parts = []
    for (let at = 0; at < compressed.length; at += PART_BYTES) parts.push(compressed.subarray(at, at + PART_BYTES))
    if (parts.length > MAX_PARTS) throw new Error(`The bundle needs ${parts.length} parts and only ${MAX_PARTS} are allowed`)

    return {
        version,
        compressed,
        parts,
        sha256: createHash('sha256').update(compressed).digest('hex'),
        fileCount: files.length,
        size: json.length,
        teamRoot,
    }
}

module.exports = { buildBundle, bundleVersion, PART_BYTES }
