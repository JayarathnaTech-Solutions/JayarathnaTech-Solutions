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
    ['a written-out password or token', new RegExp(`${NAME}["']?\\s*[:=]\\s*(["'])(?!\\{\\{|<|\\$)[^"'\\s]{8,}\\1`, 'i')],
    ['a password or token in a setting', /^\s*(?:export )?[A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)=["']?(?![<$"'{])\S{8,}/m],
]

const secretIn = (content, isLibrary) => (isLibrary ? NARROW : BROAD).find(([, pattern]) => pattern.test(content))?.[0]

module.exports = { secretIn }
