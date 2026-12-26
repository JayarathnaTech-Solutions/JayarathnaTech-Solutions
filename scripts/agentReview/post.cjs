// Checks a review file, starts the workflow that posts it and waits until it is
// on GitHub. The clock and `gh` are passed in, so Jest can run it without either.
const { REPO_NAME, SIGNATURE, originOf, api, isOurReview } = require('./github.cjs')

const USAGE = 'Usage: node scripts/agent-review.mjs post <pr> <review.json> [--repo owner/name]'
const EVENTS = ['APPROVE', 'REQUEST_CHANGES', 'COMMENT']
const SERIOUS = /\*\*\s*(blocker|major)\b/i
const MOST_CHARACTERS = 60_000
// The runner gets the review as one environment variable, which has a byte limit.
const MOST_BYTES = 120_000
const WAIT_MS = 90_000
const EVERY_MS = 5000

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isText = (value) => typeof value === 'string' && value.trim() !== ''
const unknownKeys = (value, known) => Object.keys(value).filter((key) => !known.includes(key))

/** The lines of one file's patch a comment may sit on: in the diff, or deleted. */
const commentableLines = (patch) => {
    const lines = { RIGHT: new Set(), LEFT: new Set() }
    let left = 0
    let right = 0
    for (const line of patch.split('\n')) {
        const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
        if (hunk) [left, right] = [Number(hunk[1]), Number(hunk[2])]
        else if (line.startsWith('+')) lines.RIGHT.add(right++)
        else if (line.startsWith('-')) lines.LEFT.add(left++)
        else if (line.startsWith(' ')) {
            lines.RIGHT.add(right++)
            left++
        }
    }
    return lines
}

const commentProblems = (comment, patches) => {
    if (!isObject(comment)) return ['A comment is not an object.']
    const { path, line, side = 'RIGHT', body } = comment
    const at = `${path}:${line}`
    const extra = unknownKeys(comment, ['path', 'line', 'side', 'body'])
    if (extra.length) return [`${at} has unknown keys: ${extra.join(', ')}.`]
    if (!isText(body)) return [`${at} has no text.`]
    const patch = patches.get(path)
    const isInDiff = patch && ['RIGHT', 'LEFT'].includes(side) && commentableLines(patch)[side].has(line)
    return isInDiff ? [] : [`${at} (${side}) is not a line in the diff.`]
}

/** What GitHub is sent: the file without the commit, which travels beside it. */
const toSend = ({ event, body, comments = [] }) => ({ event, body, comments })

/** Why a review can't be posted; empty when it can. `files` is the pull request's. */
const checkReview = (review, files) => {
    if (!isObject(review)) return ['The review is not a JSON object.']
    const { commit, event, body, comments = [] } = review
    const problems = []
    const extra = unknownKeys(review, ['commit', 'event', 'body', 'comments'])
    if (extra.length) problems.push(`Unknown keys: ${extra.join(', ')}.`)
    if (!/^[0-9a-f]{40}$/.test(commit ?? '')) problems.push('"commit" must be the full id of the commit reviewed.')
    if (!EVENTS.includes(event)) problems.push(`"event" must be one of ${EVENTS.join(', ')}.`)
    if (typeof body !== 'string' || !body.startsWith(SIGNATURE)) problems.push(`"body" must start with "${SIGNATURE}".`)
    if (!Array.isArray(comments)) return [...problems, '"comments" must be a list.']

    const patches = new Map(files.map((file) => [file.filename, file.patch]))
    problems.push(...comments.flatMap((comment) => commentProblems(comment, patches)))
    // What lies outside the diff can't be a comment, so it is told in the body.
    if (event === 'APPROVE' && [body, ...comments.map((comment) => comment?.body)].some((text) => SERIOUS.test(text))) {
        problems.push('APPROVE is not allowed with a Blocker or Major finding.')
    }
    const sent = JSON.stringify(toSend(review))
    if (sent.length >= MOST_CHARACTERS || Buffer.byteLength(sent) > MOST_BYTES) problems.push('The review is too long.')
    return problems
}

const parseArgs = ([pr, file, flag, repo, ...rest]) => {
    const isNumber = /^[1-9]\d{0,9}$/.test(pr ?? '')
    const isRepoGiven = flag === '--repo' && REPO_NAME.test(repo ?? '')
    return isNumber && file && !rest.length && (flag === undefined || isRepoGiven) ? { pr, file, repo } : null
}

const allPages = async (run, target) => (await api(run, `${target}?per_page=100`, '--paginate', '--slurp')).flat()

const sameText = (a, b) => a.replaceAll('\r\n', '\n').trim() === b.replaceAll('\r\n', '\n').trim()

const hasFailed = async (run, repo, runId) => {
    if (!runId) return false
    const { status, conclusion } = JSON.parse(await run('gh', ['run', 'view', runId, '--repo', repo, '--json', 'status,conclusion']))
    return status === 'completed' && conclusion !== 'success'
}

/** The answer once there is one; null while the review is still on its way. */
const lookForReview = async ({ repo, runId, where, findPosted }, run) => {
    // Asked first: a run that has just finished has its review by the next read.
    const [status] = await Promise.allSettled([hasFailed(run, repo, runId)])
    const posted = await findPosted()
    if (posted) return { ok: true, message: posted.html_url }
    // Told only now: no answer about the run must not hide a review that is there.
    if (status.reason) throw status.reason
    return status.value ? { ok: false, message: `The workflow run failed:${where}` } : null
}

const startAndWait = async ({ repo, pr, review }, { run, wait, now }) => {
    const reviews = `repos/${repo}/pulls/${pr}/reviews`
    const before = new Set((await allPages(run, reviews)).map(({ id }) => id))
    const inputs = { pr, commit: review.commit, review: JSON.stringify(toSend(review)) }
    const started = await run('gh', ['workflow', 'run', 'agent-review.yml', '--repo', repo, '--json'], {
        input: JSON.stringify(inputs),
    })
    const runId = /\/actions\/runs\/(\d+)/.exec(started)?.[1]
    const where = runId ? ` https://github.com/${repo}/actions/runs/${runId}` : ''

    const findPosted = async () =>
        (await allPages(run, reviews)).find(
            (item) =>
                !before.has(item.id) && isOurReview(item) && item.commit_id === review.commit && sameText(item.body, review.body),
        )

    const deadline = now() + WAIT_MS
    let lastError = ''
    while (now() < deadline) {
        await wait(EVERY_MS)
        try {
            const result = await lookForReview({ repo, runId, where, findPosted }, run)
            if (result) return result
            lastError = ''
        } catch (error) {
            // The workflow is already running, so giving up here would invite a second post.
            lastError = ` GitHub last said: ${error.message}`
        }
    }
    return { ok: false, message: `The review is not on GitHub after 90 s. See the workflow run:${where}${lastError}` }
}

const failure = (message) => ({ ok: false, message })

/** `{ ok, message }`: the review's address, or why it isn't there. */
const post = async (args, deps) => {
    const given = parseArgs(args)
    if (!given) return failure(USAGE)
    const { pr, file } = given
    let review
    try {
        review = JSON.parse(await deps.readFile(file))
    } catch (error) {
        return failure(`Could not read ${file}: ${error.message}`)
    }
    try {
        const repo = given.repo ?? (await originOf(deps.cwd, deps.run))
        if (!repo) return failure('The origin of this folder is not on GitHub. Give --repo owner/name.')
        const pull = await api(deps.run, `repos/${repo}/pulls/${pr}`)
        if (pull.state !== 'open') return failure(`Pull request #${pr} is not open.`)
        const problems = checkReview(review, await allPages(deps.run, `repos/${repo}/pulls/${pr}/files`))
        if (problems.length) return failure(problems.join('\n'))
        if (pull.head.sha !== review.commit) {
            return failure(`The pull request has moved on since the review: its head is now ${pull.head.sha}.`)
        }
        return await startAndWait({ repo, pr, review }, deps)
    } catch (error) {
        return failure(`GitHub: ${error.message}`)
    }
}

module.exports = { checkReview, post }
