import { jest } from '@jest/globals'

/** Sets what `prefers-reduced-motion` reports. Every other media query stays unmatched. */
export const mockReducedMotion = (isReduced: boolean) => {
    window.matchMedia = ((query: string) => ({
        matches: isReduced && query.includes('prefers-reduced-motion'),
        media: query,
        onchange: null,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: jest.fn(),
    })) as unknown as typeof window.matchMedia
}

/**
 * Fakes the Web Animations API and returns a function that removes it. Never
 * install it globally: Motion would switch to it, and its exit animations
 * would wait forever for a finish that never comes.
 */
export const mockWebAnimations = () => {
    Element.prototype.animate = (() => ({
        currentTime: 0,
        pause: () => {},
        cancel: () => {},
    })) as unknown as typeof Element.prototype.animate

    return () => {
        delete (Element.prototype as Partial<Element>).animate
    }
}
