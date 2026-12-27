import { useEffect, useRef, useState, type KeyboardEvent, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { motion } from 'motion/react'
import { toResizedUrl } from '../lib/cloudinary'
import { keepFocusInside } from '../lib/keepFocusInside'
import { useEscapeKey } from '../lib/useEscapeKey'
import type { IScreenshotViewerProps, ITouchPoint, IViewerPictureProps } from '../types'

const buttonClass =
    'grid size-11 shrink-0 place-items-center rounded-full text-white ring-1 ring-white/30 ring-inset transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-iris'

// In CSS pixels: shorter or steeper drags are taps and scrolls.
const SWIPE_DISTANCE = 50

const ViewerPicture = ({ src, alt }: IViewerPictureProps) => {
    const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')

    if (status === 'failed') {
        return (
            <p role="alert" className="text-white/75">
                This picture could not be loaded.
            </p>
        )
    }

    return (
        <>
            {status === 'loading' && <p className="absolute text-white/75">Loading&hellip;</p>}
            <img
                src={src}
                alt={alt}
                onLoad={() => setStatus('loaded')}
                onError={() => setStatus('failed')}
                className="relative max-h-full max-w-full object-contain"
            />
        </>
    )
}

export const ScreenshotViewer = ({ pictures, index, onSelect, onClose }: IScreenshotViewerProps) => {
    const closeRef = useRef<HTMLButtonElement>(null)
    const picture = pictures[index]
    const many = pictures.length > 1

    const step = (by: number) => onSelect((index + by + pictures.length) % pictures.length)

    useEscapeKey(true, onClose)

    useEffect(() => {
        const opener = document.activeElement
        const { overflow } = document.body.style
        const page = document.documentElement.style
        const { overscrollBehaviorX } = page
        document.body.style.overflow = 'hidden'
        // Or a swipe to the right is also the browser's own "go back".
        page.overscrollBehaviorX = 'contain'
        closeRef.current?.focus()

        return () => {
            document.body.style.overflow = overflow
            page.overscrollBehaviorX = overscrollBehaviorX
            if (opener instanceof HTMLElement) opener.focus()
        }
    }, [])

    const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        keepFocusInside(event)
        if (!many) return
        if (event.key === 'ArrowRight') step(1)
        if (event.key === 'ArrowLeft') step(-1)
    }

    const touchStart = useRef<ITouchPoint | null>(null)

    const handleTouchStart = ({ touches }: TouchEvent) => {
        // A second finger means a pinch, not a swipe.
        touchStart.current = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null
    }

    // Nothing is prevented here, so pinch zoom and vertical movement stay the browser's.
    const handleTouchEnd = ({ changedTouches }: TouchEvent) => {
        const start = touchStart.current
        touchStart.current = null
        // Zoomed in, a sideways drag is looking around the picture.
        if (!start || !many || (window.visualViewport?.scale ?? 1) > 1.01) return
        const x = changedTouches[0].clientX - start.x
        const y = changedTouches[0].clientY - start.y
        if (Math.abs(x) < SWIPE_DISTANCE || Math.abs(x) < 1.5 * Math.abs(y)) return
        step(x < 0 ? 1 : -1)
    }

    // On the body, so no animated ancestor can trap the fixed layer and the
    // navbar and chat button stay underneath.
    return createPortal(
        <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Screenshots"
            tabIndex={-1}
            onKeyDown={handleKeyDown}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => (touchStart.current = null)}
            // On a short screen the controls move to side columns, so the picture gets the full height.
            className="fixed inset-0 z-[100] grid grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-3 bg-night p-4 text-white outline-none sm:p-6 short:grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] short:gap-2 short:p-2"
        >
            <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                // Otherwise the Enter that closes also presses the thumbnail focus returns to.
                onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    onClose()
                }}
                aria-label="Close"
                className={`col-start-3 row-start-1 justify-self-end short:justify-self-center ${buttonClass}`}
            >
                <X size={20} aria-hidden="true" />
            </button>

            <div className="relative col-span-3 row-start-2 short:col-span-1 short:col-start-2 short:row-span-3 short:row-start-1">
                {/* Absolute, so the picture's size never pushes the rows apart. */}
                <div
                    data-testid="viewer-backdrop"
                    className="absolute inset-0 flex items-center justify-center"
                    onClick={(event) => {
                        // The second click of a double click on the thumbnail lands here.
                        if (event.target === event.currentTarget && event.detail < 2) onClose()
                    }}
                >
                    <ViewerPicture key={picture.url} src={toResizedUrl(picture.url, 2400)} alt={picture.caption} />
                </div>
            </div>

            {many && (
                <button
                    type="button"
                    onClick={() => step(-1)}
                    aria-label="Previous picture"
                    className={`col-start-1 row-start-3 self-center short:row-start-2 short:justify-self-center ${buttonClass}`}
                >
                    <ChevronLeft size={20} aria-hidden="true" />
                </button>
            )}
            <div
                className="col-start-2 row-start-3 min-w-0 self-center text-center short:col-start-1 short:text-xs"
                aria-live="polite"
            >
                <p className="line-clamp-3 break-words short:line-clamp-6">{picture.caption}</p>
                <p className="mt-1 text-sm text-white/75 short:text-xs">
                    {index + 1} of {pictures.length}
                </p>
            </div>
            {many && (
                <button
                    type="button"
                    onClick={() => step(1)}
                    aria-label="Next picture"
                    className={`col-start-3 row-start-3 self-center short:row-start-2 short:justify-self-center ${buttonClass}`}
                >
                    <ChevronRight size={20} aria-hidden="true" />
                </button>
            )}
        </motion.div>,
        document.body,
    )
}
