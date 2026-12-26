const { existsSync } = require('node:fs')
const path = require('node:path')

/**
 * `start` and the folders above it, up to the one holding `.git`. `root` is
 * null outside a repository, and then nothing is returned above the top of the
 * disk. Anything but an absolute path gives no folders.
 */
const foldersToGitRoot = (start) => {
    const folders = []
    if (typeof start !== 'string' || !path.isAbsolute(start)) return { folders, root: null }
    for (let folder = path.resolve(start); ; folder = path.dirname(folder)) {
        folders.push(folder)
        if (existsSync(path.join(folder, '.git'))) return { folders, root: folder }
        if (folder === path.dirname(folder)) return { folders, root: null }
    }
}

module.exports = { foldersToGitRoot }
