import { useLayoutEffect, useRef } from 'react'
import type { IRetryButtonProps } from './props'

/** "Try again" goes away once it works, and focus would leave the panel with it. */
export const RetryButton = ({ onRetry, focusTarget }: IRetryButtonProps) => {
    const buttonRef = useRef<HTMLButtonElement>(null)

    useLayoutEffect(() => {
        const button = buttonRef.current
        const target = focusTarget.current
        return () => {
            if (document.activeElement === button) target?.focus({ preventScroll: true })
        }
    }, [focusTarget])

    return (
        <button ref={buttonRef} type="button" className="ai-button" onClick={onRetry}>
            Try again
        </button>
    )
}
