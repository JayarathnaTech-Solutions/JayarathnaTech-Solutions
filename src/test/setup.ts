import '@testing-library/jest-dom/jest-globals'
import { afterEach } from '@jest/globals'
import { cleanup } from '@testing-library/react'
import { mockReducedMotion } from './support/browserFakes'

afterEach(cleanup)

// jsdom doesn't implement IntersectionObserver, which motion's `whileInView` relies on.
class MockIntersectionObserver {
    readonly root = null
    readonly rootMargin = ''
    readonly thresholds: ReadonlyArray<number> = []
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords(): IntersectionObserverEntry[] {
        return []
    }
}

globalThis.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver

// jsdom has no matchMedia or media playback, both of which the home hero uses.
mockReducedMotion(false)

HTMLMediaElement.prototype.play = async () => {}
HTMLMediaElement.prototype.pause = () => {}
HTMLMediaElement.prototype.load = () => {}
