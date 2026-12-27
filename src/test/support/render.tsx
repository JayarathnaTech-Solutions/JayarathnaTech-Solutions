import type { ReactElement } from 'react'
import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { BrowserBack } from './BrowserBack'

// Renders `ui` inside a router already navigated to `route`. Pass `path` when
// the component reads route params (e.g. `/testimonial/:token`), so it is
// mounted under a matching <Route> the way App.tsx mounts it.
export const renderAtRoute = (ui: ReactElement, route = '/', path?: string) =>
    render(
        <MemoryRouter initialEntries={[route]}>
            {path ? (
                <Routes>
                    <Route path={path} element={ui} />
                </Routes>
            ) : (
                ui
            )}
        </MemoryRouter>,
    )

// For Back-button behaviour: `ui` is at `route`, reached from a page that shows
// "Previous page", and "Browser back" stands in for the browser's button.
export const renderWithHistory = (ui: ReactElement, route: string, path: string) =>
    render(
        <MemoryRouter initialEntries={['/previous', route]} initialIndex={1}>
            <BrowserBack />
            <Routes>
                <Route path="/previous" element={<p>Previous page</p>} />
                <Route path={path} element={ui} />
            </Routes>
        </MemoryRouter>,
    )
