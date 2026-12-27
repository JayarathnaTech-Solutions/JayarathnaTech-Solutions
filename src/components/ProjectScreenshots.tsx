import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Reveal } from './motion'
import { ScreenshotViewer } from './ScreenshotViewer'
import { toResizedUrl } from '../lib/cloudinary'
import type { IProjectScreenshot, IProjectScreenshotsProps, IViewerHistoryState } from '../types'

// Padding keeps the rounded corners off the picture itself.
const GROUPS = [
    {
        view: 'web',
        label: 'Web',
        width: 640,
        listClass: 'grid gap-4 md:grid-cols-2 md:gap-6',
        frameClass: 'bg-white ring-1 ring-ink/10',
        shapeClass: 'aspect-16/10',
    },
    {
        view: 'mobile',
        label: 'Mobile',
        width: 320,
        listClass: 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 md:gap-6',
        frameClass: 'bg-night text-sm text-white/75',
        shapeClass: 'aspect-390/844',
    },
] as const

export const ProjectScreenshots = ({ title, screenshots }: IProjectScreenshotsProps) => {
    // The open picture lives in the history entry, so the Back button closes the large view.
    const location = useLocation()
    const navigate = useNavigate()
    // Opening or closing has been asked for and has not landed yet.
    const moving = useRef(false)

    useEffect(() => {
        moving.current = false
    }, [location.key])

    const groups = GROUPS.map((group) => ({
        ...group,
        shots: screenshots.filter((shot) => shot.view === group.view),
    })).filter((group) => group.shots.length > 0)

    // The large view steps through the pictures in the order they are on the page.
    const pictures: IProjectScreenshot[] = groups.flatMap((group) =>
        group.shots.map((shot, index) => ({
            ...shot,
            caption: shot.caption || `${title}, ${group.view} screenshot ${index + 1}`,
        })),
    )

    const stored = (location.state as IViewerHistoryState | null)?.screenshot
    const openIndex = stored !== undefined && pictures[stored] ? stored : null

    // Opening adds the one entry; stepping rewrites it and closing goes back off it.
    const show = (index: number, replace: boolean) =>
        navigate(location, { replace, state: { ...location.state, screenshot: index } })

    // The second click of a double click would add a second entry.
    const open = (index: number) => {
        if (moving.current) return
        moving.current = true
        show(index, false)
    }

    const close = () => {
        // A second Escape before the first has landed would leave the page.
        if (moving.current) return
        moving.current = true
        navigate(-1)
    }

    return (
        <Reveal className="mt-16 sm:mt-20">
            <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Screenshots</h2>

            {groups.map((group, groupIndex) => {
                const start = groups.slice(0, groupIndex).reduce((total, previous) => total + previous.shots.length, 0)

                return (
                    <div key={group.view} className="mt-8">
                        <h3 className="text-xl font-semibold">{group.label}</h3>
                        <ul className={`mt-4 ${group.listClass}`}>
                            {group.shots.map((shot, index) => {
                                const { caption } = pictures[start + index]

                                return (
                                    <li key={`${shot.url}-${index}`} className="min-w-0">
                                        <button
                                            type="button"
                                            onClick={(event) => {
                                                // Safari does not focus a clicked button, and the viewer returns focus to it.
                                                event.currentTarget.focus()
                                                open(start + index)
                                            }}
                                            aria-label={`View larger: ${caption}`}
                                            className={`block w-full cursor-zoom-in rounded-2xl p-2 transition-transform duration-200 hover:-translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris ${group.frameClass}`}
                                        >
                                            <span className={`block ${group.shapeClass}`}>
                                                <img
                                                    src={toResizedUrl(shot.url, group.width)}
                                                    srcSet={`${toResizedUrl(shot.url, group.width)} 1x, ${toResizedUrl(shot.url, group.width * 2)} 2x`}
                                                    alt={caption}
                                                    loading="lazy"
                                                    className="h-full w-full object-contain"
                                                />
                                            </span>
                                        </button>
                                        {shot.caption && (
                                            <p className="mt-2 text-sm break-words text-dusk" aria-hidden="true">
                                                {shot.caption}
                                            </p>
                                        )}
                                    </li>
                                )
                            })}
                        </ul>
                    </div>
                )
            })}

            {openIndex !== null && (
                <ScreenshotViewer
                    pictures={pictures}
                    index={openIndex}
                    onSelect={(index) => show(index, true)}
                    onClose={close}
                />
            )}
        </Reveal>
    )
}
