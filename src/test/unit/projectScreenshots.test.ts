import { describe, expect, it } from '@jest/globals'
import type { DocumentSnapshot } from 'firebase/firestore'
import { toResizedUrl } from '../../lib/cloudinary'
import { projectFromDoc } from '../../lib/firestore'
import { buildScreenshot } from '../support/factories'

const snapshotWith = (screenshots: unknown) =>
    ({ id: 'p1', data: () => ({ title: 'Fuely', screenshots }) }) as unknown as DocumentSnapshot

const urlsOf = (screenshots: unknown) => projectFromDoc(snapshotWith(screenshots)).screenshots?.map((shot) => shot.url)

describe('projectFromDoc screenshots', () => {
    it('keeps the screenshots in their stored order', () => {
        const stored = [buildScreenshot({ url: 'b', view: 'mobile' }), buildScreenshot({ url: 'a' })]

        const project = projectFromDoc(snapshotWith(stored))

        expect(project.screenshots).toEqual(stored)
    })

    it.each([undefined, null, 'nope', {}, []])('reads %p as no screenshots', (stored) => {
        const project = projectFromDoc(snapshotWith(stored))

        expect(project.screenshots ?? []).toEqual([])
    })

    it('drops entries with no url or an unknown view', () => {
        const stored = [
            null,
            'text',
            { view: 'web', caption: 'No url' },
            { url: '', view: 'web' },
            { url: 5, view: 'web' },
            { url: 'tablet', view: 'tablet' },
            buildScreenshot({ url: 'good' }),
        ]

        expect(urlsOf(stored)).toEqual(['good'])
    })

    it('reads a missing caption as an empty one', () => {
        const project = projectFromDoc(snapshotWith([{ url: 'a', view: 'web' }]))

        expect(project.screenshots).toEqual([{ url: 'a', view: 'web', caption: '' }])
    })

    it('keeps at most 24', () => {
        const stored = Array.from({ length: 30 }, (_, index) => buildScreenshot({ url: `shot${index}` }))

        expect(urlsOf(stored)).toHaveLength(24)
    })
})

describe('toResizedUrl', () => {
    it('asks Cloudinary for a smaller, uncropped copy', () => {
        const url = 'https://res.cloudinary.com/demo/image/upload/v1/shot.webp'

        const resized = toResizedUrl(url, 640)

        expect(resized).toBe('https://res.cloudinary.com/demo/image/upload/c_limit,w_640,q_auto,f_auto/v1/shot.webp')
    })

    it('leaves a picture from another host as it is', () => {
        const url = 'https://example.com/upload/shot.png'

        const resized = toResizedUrl(url, 640)

        expect(resized).toBe(url)
    })
})
