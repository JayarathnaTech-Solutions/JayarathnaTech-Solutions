import { useLayoutEffect } from 'react'
import { Outlet, useLocation } from 'react-router'
import { motion, MotionConfig } from 'motion/react'
import { Navbar } from './Navbar'
import { Footer } from './Footer'
import { JsonLd } from './JsonLd'
import { ChatWidget } from './ChatWidget'
import { StickyMobileCta } from './StickyMobileCta'
import { buildOrganizationSchema } from '../lib/siteInfo'

export function PublicLayout() {
  const location = useLocation()

  // On a fast reload the browser restores the old scroll position after the
  // jump to the top below, leaving the hero cut off by a few pixels.
  useLayoutEffect(() => {
    window.history.scrollRestoration = 'manual'
    return () => {
      window.history.scrollRestoration = 'auto'
    }
  }, [])

  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative flex min-h-screen flex-col bg-mist text-ink">
        <JsonLd id="organization" data={buildOrganizationSchema()} />
        <Navbar />
        <motion.main
          key={location.pathname}
          className="flex-1"
          // Fade only: sliding the page would show a light strip above its dark header.
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
        >
          <Outlet />
        </motion.main>
        <Footer />
        <ChatWidget />
        <StickyMobileCta />
      </div>
    </MotionConfig>
  )
}
