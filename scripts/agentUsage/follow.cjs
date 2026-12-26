// Reads a growing transcript, each time only what was added: some are over 100 MB.
const { createReadStream } = require('node:fs')
const { stat } = require('node:fs/promises')
const { createTranscript } = require('./parse.cjs')

const NEWLINE = 10

const createFollower = (file, options) => {
    let transcript = createTranscript(options)
    let offset = 0
    // The start of a line still being written, as bytes: a cut can split a character.
    let rest = []

    const read = async () => {
        const { size } = await stat(file)
        if (size < offset) {
            transcript = createTranscript(options)
            offset = 0
            rest = []
        }
        const sofar = (isChanged) => ({ isChanged, figures: transcript.result(), packets: transcript.packets() })
        if (size === offset) return sofar(false)

        for await (const chunk of createReadStream(file, { start: offset, end: size - 1 })) {
            let from = 0
            for (let end = chunk.indexOf(NEWLINE); end !== -1; end = chunk.indexOf(NEWLINE, from)) {
                transcript.add(Buffer.concat([...rest, chunk.subarray(from, end)]).toString('utf8'))
                rest = []
                from = end + 1
            }
            if (from < chunk.length) rest.push(chunk.subarray(from))
        }
        offset = size
        return sofar(true)
    }

    return { read }
}

module.exports = { createFollower }
