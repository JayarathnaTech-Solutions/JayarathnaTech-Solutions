import { useEffect, useState } from 'react'
import { Link, NavLink } from 'react-router'
import { Logo } from './Logo'
import { navLinks } from '../lib/siteInfo'
import './Navbar.css'

const SOLID_AFTER_PX = 24

const isPastTop = () => window.scrollY > SOLID_AFTER_PX

export const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(isPastTop)

  useEffect(() => {
    const handleScroll = () => setIsScrolled(isPastTop())
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <header className="site-nav waits-for-hero" data-scrolled={isScrolled}>
      <div className="site-nav__bar">
        <Link to="/" className="site-nav__logo">
          <Logo variant="dark" />
        </Link>

        <nav className="site-nav__pages" aria-label="Main">
          {navLinks.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} className="site-nav__page">
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="site-nav__actions">
          <Link to="/portal/login" className="site-nav__account">
            Account
          </Link>
          <Link to="/contact" className="site-nav__quote">
            Get a quote
          </Link>
        </div>
      </div>
    </header>
  )
}
