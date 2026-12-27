import { useState } from 'react'
import { uploadImage } from '../lib/cloudinary'
import { MAX_SCREENSHOTS } from '../lib/screenshots'
import type { IProjectScreenshot, IScreenshotDraft } from '../types'

const toDraft = (view: IProjectScreenshot['view'], fileName: string): IScreenshotDraft => ({
    key: crypto.randomUUID(),
    view,
    fileName,
    url: '',
    caption: '',
    progress: 0,
})

const toScreenshots = (drafts: IScreenshotDraft[]): IProjectScreenshot[] =>
    drafts.filter((draft) => draft.url !== '').map(({ url, view, caption }) => ({ url, view, caption: caption.trim() }))

/** The screenshots of the project form. Array order is display order, across both views. */
export const useScreenshotDrafts = (saved: IProjectScreenshot[] = []) => {
    const [drafts, setDrafts] = useState<IScreenshotDraft[]>(() =>
        saved.map((shot) => ({ ...toDraft(shot.view, ''), url: shot.url, caption: shot.caption })),
    )
    const [skipped, setSkipped] = useState(0)

    const change = (key: string, changes: Partial<IScreenshotDraft>) =>
        setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...changes } : draft)))

    const upload = async (key: string, file: File) => {
        try {
            const url = await uploadImage(file, (progress) => change(key, { progress }))
            change(key, { url })
        } catch {
            change(key, { error: 'upload failed. Remove it and add it again.' })
        }
    }

    const add = (view: IProjectScreenshot['view'], files: File[]) => {
        let room = MAX_SCREENSHOTS - drafts.filter((draft) => !draft.error).length
        let leftOut = 0
        const added: IScreenshotDraft[] = []
        const toUpload: [string, File][] = []

        for (const file of files) {
            const draft = toDraft(view, file.name)
            if (!file.type.startsWith('image/')) {
                added.push({ ...draft, error: 'not a picture, so it was not uploaded.' })
            } else if (room > 0) {
                room -= 1
                added.push(draft)
                toUpload.push([draft.key, file])
            } else {
                leftOut += 1
            }
        }

        setSkipped(leftOut)
        setDrafts((current) => [...current, ...added])
        // After the rows exist, so the first progress report has somewhere to go.
        toUpload.forEach(([key, file]) => void upload(key, file))
    }

    // Moves within its own view; the other view's pictures keep their places.
    const move = (key: string, step: -1 | 1) =>
        setDrafts((current) => {
            const from = current.findIndex((draft) => draft.key === key)
            const sameView = current.filter((draft) => draft.view === current[from].view)
            const neighbour = sameView[sameView.indexOf(current[from]) + step]
            if (!neighbour) return current
            const next = [...current]
            next[current.indexOf(neighbour)] = current[from]
            next[from] = neighbour
            return next
        })

    const remove = (key: string) => {
        setSkipped(0)
        setDrafts((current) => current.filter((draft) => draft.key !== key))
    }

    const screenshots = toScreenshots(drafts)

    return {
        drafts,
        skipped,
        add,
        move,
        remove,
        setCaption: (key: string, caption: string) => change(key, { caption }),
        screenshots,
        // Left alone, the stored list is not written back.
        changed: JSON.stringify(screenshots) !== JSON.stringify(saved),
        uploading: drafts.some((draft) => draft.url === '' && !draft.error),
    }
}
