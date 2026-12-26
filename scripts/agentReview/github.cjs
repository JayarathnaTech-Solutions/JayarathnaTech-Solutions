// What the hooks and `post` both need to know about the repository. `run` starts
// `git` or `gh` without a shell, so no value can become part of a command.
const REPO_NAME = /^[A-Za-z0-9-]{1,39}\/(?!\.\.?$)[A-Za-z0-9._-]{1,100}$/
// The address can carry a token, so only the name is ever taken from it.
const ORIGIN = /^(?:https:\/\/(?:[^@/]*@)?github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)(.+?)(?:\.git)?\/?$/
const BOT = 'github-actions[bot]'
const SIGNATURE = 'Reviewed by Ruwan, AI code reviewer'

/** `owner/name` of the folder's origin on GitHub, or null. */
const originOf = async (folder, run) => {
    const url = (await run('git', ['-C', folder, 'remote', 'get-url', 'origin'])).trim()
    const name = ORIGIN.exec(url)?.[1]
    return name && REPO_NAME.test(name) ? name : null
}

const api = async (run, target, ...flags) => JSON.parse(await run('gh', ['api', target, ...flags]))

/** Our own reviews: other workflows post as the same bot. */
const isOurReview = (review) => review.user?.login === BOT && String(review.body).startsWith(SIGNATURE)

module.exports = { REPO_NAME, SIGNATURE, originOf, api, isOurReview }
