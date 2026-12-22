import { describe, expect, it } from '@jest/globals'
import { fireEvent, screen, within } from '@testing-library/react'
import { Navbar } from '../../components/Navbar'
import { renderAtRoute } from '../support/render'

describe('Navbar', () => {
    it('lists every public page without a menu to open first', () => {
        renderAtRoute(<Navbar />, '/')

        const links = within(screen.getByRole('navigation', { name: 'Main' })).getAllByRole('link')

        expect(links.map((link) => link.textContent)).toEqual([
            'Home', 'About', 'Services', 'Projects', 'Blog', 'Contact',
        ])
    })

    it('marks the page the visitor is on', () => {
        renderAtRoute(<Navbar />, '/services')

        expect(screen.getByRole('link', { current: 'page' })).toHaveTextContent('Services')
    })

    it('sends the quote button to the contact page', () => {
        renderAtRoute(<Navbar />, '/')

        expect(screen.getByRole('link', { name: 'Get a quote' })).toHaveAttribute('href', '/contact')
    })

    it('turns solid once the page scrolls, so it stays readable over light sections', () => {
        renderAtRoute(<Navbar />, '/')
        Object.defineProperty(window, 'scrollY', { value: 200, configurable: true })

        fireEvent.scroll(window)

        expect(screen.getByRole('banner')).toHaveAttribute('data-scrolled', 'true')
        Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
    })
})
