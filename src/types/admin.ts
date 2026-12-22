import type { LucideIcon } from 'lucide-react'
import type { StaffRole } from './staff'

export interface IAdminNavItem {
  to: string
  label: string
  /** Match the path exactly, for `/admin`, which every other path starts with. */
  end?: boolean
  visibleTo: StaffRole[]
  icon: LucideIcon
}

export interface IAdminNavGroup {
  heading: string
  items: IAdminNavItem[]
}
