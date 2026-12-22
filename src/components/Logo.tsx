import type { ILogoProps } from '../types'
import logo from '../assets/logo.png'
import logoDark from '../assets/logo-dark.png'

// "auto" is the blue/black lockup for light surfaces (printed documents).
// "dark" is the blue/white lockup for the public site and the admin panel.
export const Logo = ({ variant = 'auto', className = 'h-11 w-auto' }: ILogoProps) => (
  <img src={variant === 'dark' ? logoDark : logo} alt="JayarathnaTech Solutions" className={className} />
)
