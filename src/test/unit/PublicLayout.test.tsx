import { afterEach, beforeEach, describe, expect, it } from '@jest/globals'
import { PublicLayout } from '../../components/PublicLayout'
import { renderAtRoute } from '../support/render'

describe('PublicLayout', () => {
    beforeEach(() => {
        window.history.scrollRestoration = 'auto'
    })

    afterEach(() => {
        window.history.scrollRestoration = 'auto'
    })

    it('stops the browser from restoring an old scroll position after a reload', () => {
        renderAtRoute(<PublicLayout />)

        expect(window.history.scrollRestoration).toBe('manual')
    })

    it('gives scroll restoration back when the visitor leaves the public site', () => {
        const { unmount } = renderAtRoute(<PublicLayout />)

        unmount()

        expect(window.history.scrollRestoration).toBe('auto')
    })
})
