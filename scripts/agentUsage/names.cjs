// The only source of a packet's name. Nothing from a transcript is copied out:
// a command or skill is named from the lists here, a file only by its place
// inside the project and a web address only by its host.
const { existsSync, realpathSync } = require('node:fs')
const { homedir } = require('node:os')
const path = require('node:path')

const OUTSIDE = 'Outside the project'
const LONGEST = 200

// A command, and the second words worth telling apart. Any other word is an argument.
const COMMANDS = new Map(
    Object.entries({
        git: 'add blame branch checkout cherry-pick clone commit diff fetch grep init log ls-files merge pull push rebase remote reset restore rev-parse show stash status switch tag worktree',
        npm: 'audit ci install ls outdated run test view',
        npx: 'eslint firebase jest playwright prettier tsc vite vitest vercel',
        gh: 'api auth issue pr repo run workflow',
        firebase: 'deploy emulators:exec emulators:start',
        flutter: 'analyze build pub run test',
        composer: 'install require test update',
        php: 'artisan',
        cargo: 'build test run',
        go: 'build test run mod vet',
        docker: 'build compose logs ps run',
        ...Object.fromEntries(
            'awk bash cat chmod cp curl cut date diff du echo eslint file find grep head jest jq kill ls mkdir mv node pip pnpm printf ps pwd python python3 rg rm sed sh sleep sort stat tail tar tee touch tr tsc uniq unzip vite wc wget which xargs yarn zip'
                .split(' ')
                .map((word) => [word, '']),
        ),
    }).map(([word, seconds]) => [word, new Set(seconds.split(' ').filter(Boolean))]),
)

// What may stand before the command itself, each cut only when it is plainly whole.
const PREFIXES = [
    /^\s+/,
    /^#[^\n]*\n/,
    /^set\s+[-+][a-z]+(?:[ \t]+pipefail)?[ \t]*(?:&&|;|\n)/,
    /^[A-Za-z_]\w*=(?:"[^"$`\\]*"|'[^']*'|[^\s"'`$;&|()<>\\]*)[ \t]*(?:&&|;|\n)/,
    /^cd\s+(?:"[^"$`\\]*"|'[^']*'|[^\s;&|"'$`\\]+)\s*(?:&&|;|\n)/,
    /^[A-Za-z_]\w*=(?:"[^"$`\\]*"|'[^']*'|[^\s"'`$;&|()<>\\]*)(?=\s)/,
    /^timeout\s+\d+[smh]?(?=\s)/,
]

const commandName = (command) => {
    if (typeof command !== 'string') return ''
    let rest = command.slice(0, 2000)
    for (let cut = true; cut; ) {
        cut = PREFIXES.some((prefix) => {
            const found = prefix.exec(rest)?.[0]
            if (found) rest = rest.slice(found.length)
            return Boolean(found)
        })
    }
    const [first, second] = rest.split(/[ \t]*[\n;&|<>()]|[ \t]+/)
    const seconds = COMMANDS.get(first)
    if (!seconds) return ''
    return seconds.has(second) ? `${first} ${second}` : first
}

const HOST = /^(localhost|[a-z0-9-]+(\.[a-z0-9-]+)+)$/

const hostName = (address) => {
    if (typeof address !== 'string' || /\s/.test(address)) return ''
    try {
        const url = new URL(address.includes('://') ? address : `https://${address}`)
        const isWeb = url.protocol === 'http:' || url.protocol === 'https:'
        return isWeb && url.hostname.length <= 100 && HOST.test(url.hostname) ? url.hostname : ''
    } catch {
        return ''
    }
}

const skillIds = () => {
    try {
        return new Set(require('../../src/content/agentSkills.json').map(({ id }) => id))
    } catch {
        return new Set()
    }
}
const SKILLS = skillIds()

const skillName = (skill) => {
    const id = typeof skill === 'string' ? skill.slice(skill.lastIndexOf(':') + 1) : ''
    return SKILLS.has(id) ? id : ''
}

// Where a symlink really leads, also for a file that isn't there any more.
const realPath = (file) => {
    try {
        return realpathSync(file)
    } catch {
        const parent = path.dirname(file)
        return parent === file ? file : path.join(realPath(parent), path.basename(file))
    }
}

// A home folder kept in git would otherwise make everything in it "the project".
const isRepositoryFolder = (folder) =>
    folder !== homedir() && folder !== path.dirname(folder) && existsSync(path.join(folder, '.git'))

/** The file system is passed in, so tests need none. */
const createNames = ({ isRepository = isRepositoryFolder, real = realPath } = {}) => {
    const roots = new Map()

    /** The project a folder is in, or null. */
    const rootOf = (folder) => {
        if (typeof folder !== 'string' || !path.isAbsolute(folder)) return null
        if (!roots.has(folder)) {
            const parent = path.dirname(folder)
            roots.set(folder, isRepository(folder) ? folder : parent === folder ? null : rootOf(parent))
        }
        return roots.get(folder)
    }

    const pathName = (file, root, cwd = root) => {
        if (typeof file !== 'string' || !file || /[\u0000-\u001f\u007f]/.test(file)) return ''
        // A shell would expand these to somewhere we can't see.
        if (!root || /^[~$]/.test(file)) return OUTSIDE
        const inside = path.relative(real(root), real(path.resolve(cwd, file)))
        if (inside === '..' || inside.startsWith(`..${path.sep}`) || path.isAbsolute(inside)) return OUTSIDE
        return inside.length > LONGEST ? '' : inside
    }

    return { rootOf, path: pathName, command: commandName, host: hostName, skill: skillName }
}

module.exports = { createNames, OUTSIDE }
