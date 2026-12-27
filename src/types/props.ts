import type { ReactNode } from 'react'
import type { BlogPost } from './blog'
import type { IProjectScreenshot, IScreenshotDraft, Project } from './project'
import type { Testimonial } from './testimonial'

/** A photo from `src/assets/photos`, in both generated widths. */
export interface ISitePhoto {
    src: string
    srcSet: string
}

export interface IPageHeroProps {
    title: ReactNode
    description?: ReactNode
    photo?: ISitePhoto
    children?: ReactNode
}

export interface ISectionHeadingProps {
    title: string
    description?: string
    link?: IActionLink
}

export interface IActionLink {
    label: string
    to: string
}

export interface IEmptyStateProps {
    icon: ReactNode
    title: string
    message: string
    action?: IActionLink
}

export interface IProjectCardProps {
    project: Project
    className?: string
}

export interface IFeaturedProjectsProps {
    projects: Project[] | null
}

export interface IFeaturedTestimonialsProps {
    testimonials: Testimonial[] | null
}

export interface IFilterPillsProps {
    options: string[]
    active: string
    onSelect: (option: string) => void
}

export interface ILogoProps {
    variant?: 'auto' | 'dark'
    className?: string
}

export interface IPostCardProps {
    post: BlogPost
}

export interface IRelatedPostsProps {
    slug: string
}

export interface IProjectViewProps {
    project: Project
}

export interface IProjectScreenshotsProps {
    title: string
    screenshots: IProjectScreenshot[]
}

export interface IScreenshotViewerProps {
    pictures: IProjectScreenshot[]
    index: number
    onSelect: (index: number) => void
    onClose: () => void
}

export interface IViewerPictureProps {
    src: string
    alt: string
}

export interface IScreenshotsUploadProps {
    view: IProjectScreenshot['view']
    drafts: IScreenshotDraft[]
    skipped: number
    onAdd: (files: File[]) => void
    onCaption: (key: string, caption: string) => void
    onMove: (key: string, step: -1 | 1) => void
    onRemove: (key: string) => void
}
