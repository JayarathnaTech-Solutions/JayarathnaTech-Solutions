import type { IProjectScreenshot } from '../types'

export const MAX_SCREENSHOTS = 24

const isStored = (entry: unknown): entry is IProjectScreenshot => {
    const { url, view } = (entry ?? {}) as Partial<IProjectScreenshot>
    return typeof url === 'string' && url !== '' && (view === 'web' || view === 'mobile')
}

/** The usable screenshots of a stored document; a bad entry is left out rather than breaking the page. */
export const screenshotsFrom = (value: unknown): IProjectScreenshot[] | undefined => {
    if (!Array.isArray(value)) return undefined
    return value
        .filter(isStored)
        .slice(0, MAX_SCREENSHOTS)
        .map(({ url, view, caption }) => ({ url, view, caption: typeof caption === 'string' ? caption : '' }))
}
