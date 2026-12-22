import { StaggerGroup } from './motion'
import { EmptyState } from './EmptyState'
import { ProjectCard } from './ProjectCard'
import { SectionHeading } from './SectionHeading'
import { containerClass } from '../lib/ui'
import type { IFeaturedProjectsProps } from '../types'

const FULL_ROW = 3

export const FeaturedProjects = ({ projects }: IFeaturedProjectsProps) => (
    <section className="bg-white">
        <div className={`${containerClass} py-20 sm:py-28`}>
            <SectionHeading title="Recent projects" link={{ label: 'All projects', to: '/projects' }} />

            {projects === null ? (
                <div className="mt-12 grid gap-8 md:grid-cols-3">
                    {[0, 1, 2].map((i) => (
                        <div key={i} className="aspect-video animate-pulse rounded-2xl bg-ink/10" />
                    ))}
                </div>
            ) : projects.length === 0 ? (
                <EmptyState
                    icon={
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M5 6h14a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1ZM3 11h18"
                        />
                    }
                    title="Projects coming soon"
                    message="We're just getting started — new work will appear here as we ship it."
                />
            ) : (
                <StaggerGroup
                    className={`mt-12 grid gap-x-8 gap-y-12 ${projects.length === FULL_ROW ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}
                >
                    {projects.map((project, index) => (
                        <ProjectCard
                            key={project.id}
                            project={project}
                            // The newest project leads: large, with the other two stacked beside it.
                            className={index === 0 && projects.length === FULL_ROW ? 'md:col-span-2 md:row-span-2' : ''}
                        />
                    ))}
                </StaggerGroup>
            )}
        </div>
    </section>
)
