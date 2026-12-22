import { MotionLink } from './MotionLink'
import { itemTransition, staggerItem } from '../lib/motion'
import type { IProjectCardProps } from '../types'

export const ProjectCard = ({ project, className = '' }: IProjectCardProps) => (
    <MotionLink
        to={`/projects/${project.id}`}
        variants={staggerItem}
        transition={itemTransition}
        className={`group flex flex-col rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-iris ${className}`}
    >
        <div className="aspect-video overflow-hidden rounded-2xl bg-ink/10">
            {project.coverImageUrl && (
                <img
                    src={project.coverImageUrl}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover transition-opacity duration-300 group-hover:opacity-90"
                />
            )}
        </div>
        <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="text-xl font-semibold tracking-[-0.01em] underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">
                {project.title}
            </h3>
            {project.category && <span className="text-sm text-dusk">{project.category}</span>}
        </div>
        <p className="mt-2 line-clamp-2 text-dusk">{project.description}</p>
    </MotionLink>
)
