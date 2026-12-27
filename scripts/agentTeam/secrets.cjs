// What stops a publish. A match is reported by file and kind, never by value.

// Shapes only a real key has, so they are safe to look for in skill texts too.
const NARROW = [
    ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----(\r?\n|\\n)([A-Za-z-]+: .*\r?\n|\r?\n)*[A-Za-z0-9+/=]{40,}/],
    ['a Google API key', /AIza[0-9A-Za-z_-]{35}/],
    ['a GitHub token', /\bgh[pousr]_[A-Za-z0-9]{36}|\bgithub_pat_[A-Za-z0-9_]{60,}/],
    ['an Anthropic key', /\bsk-ant-[a-z0-9]+-[A-Za-z0-9_-]{40,}/],
    ['an AWS key', /\bAKIA(?![A-Z0-9]*EXAMPLE)[A-Z0-9]{16}\b/],
    ['a Slack token', /\bxox[abprs]-\d{8,}-[A-Za-z0-9-]{10,}/],
]

const NAME = '(?:password|passwd|secret|token|api[_-]?key|private[_-]?key|client[_-]?secret)'

// Our own files hold no examples, so anything written out as a secret counts.
const BROAD = [
    ...NARROW,
    ['a private key', /-----BEGIN [A-Z ]*PRIVATE KEY/],
    ['a secret key', /\bsk-[A-Za-z0-9_-]{20,}/],
    ['a sign-in token', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.|\bya29\.[A-Za-z0-9_-]{20,}|\b1\/\/0[A-Za-z0-9_-]{30,}/],
    // A quoted value in code or JSON; a variable or a placeholder is not one.
    ['a password or token in a setting', /^\s*(?:export )?[A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)=["']?(?![<$"'{])\S{8,}/m],
]

const WORD = '(?:password|passwd|secret|token|api[ _-]?key|private[ _-]?key)s?'
// In quotes or backticks, after `:`, `=` or "is".
const QUOTED = new RegExp(`${WORD}["'*_\\]]*\\s*(?:[:=]|\\bis\\b)[*_]*\\s*(["'\`])([^"'\`\\s]{6,})\\1`, 'gi')
// Bare, which only notes and settings do: in code it is a variable.
const BARE = new RegExp(`${WORD}[*_]*[ \\t]*[:=][*_]*[ \\t]*([^\\s"'\`|,;]{6,})(.*)`, 'gi')
const CODE_FILE = /\.([cm]?[jt]sx?|json)$/i

const PLACEHOLDER = /^[<$%{[(]|^x{3,}|^\*+$|\.\.\.|…|your|example|placeholder|change[_-]?me|dummy|redacted/i
const TYPE_OR_NAME = /^(string|number|boolean|undefined|required|optional|password|secret|token)$/i
// A call, a property, a constant's name or an address.
const REFERENCE = /\(|^[A-Za-z_$][A-Za-z_$]*(\??\.[A-Za-z_$]+)+$|^[A-Z]+(_[A-Z0-9]+)+$|^https?:/

const isValue = (value) => !PLACEHOLDER.test(value) && !TYPE_OR_NAME.test(value)

const isWrittenOut = (content, name) => {
    if ([...content.matchAll(QUOTED)].some(([, , value]) => isValue(value))) return true
    if (CODE_FILE.test(name)) return false
    return [...content.matchAll(BARE)].some(([, found, rest]) => {
        const value = found.replace(/[.:)\]}*_]+$/, '')
        if (value.length < 6 || !isValue(value) || REFERENCE.test(value)) return false
        // A lone word is a value; in a sentence it needs a digit or a symbol.
        return /\d|[!@#$%^&*+=?~]/.test(value) || /^[\s.*_]*$/.test(rest)
    })
}

const secretIn = (content, isLibrary, name = '') => {
    const kind = (isLibrary ? NARROW : BROAD).find(([, pattern]) => pattern.test(content))?.[0]
    if (kind || isLibrary) return kind
    return isWrittenOut(content, name) ? 'a written-out password or token' : undefined
}

module.exports = { secretIn }
