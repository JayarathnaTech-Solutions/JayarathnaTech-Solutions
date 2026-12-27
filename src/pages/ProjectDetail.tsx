import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase/config'
import { projectFromDoc } from '../lib/firestore'
import { Seo } from '../components/Seo'
import { JsonLd } from '../components/JsonLd'
import { Reveal } from '../components/motion'
import { PageHero } from '../components/PageHero'
import { ProjectScreenshots } from '../components/ProjectScreenshots'
import { buildBreadcrumbSchema } from '../lib/siteInfo'
import { containerClass, primaryButtonClass } from '../lib/ui'
import type { IProjectViewProps, Project } from '../types'

function useProject(projectId: string | undefined) {
    const [project, setProject] = useState<Project | null | undefined>(undefined)

    useEffect(() => {
        if (!projectId) return
        let cancelled = false

        getDoc(doc(db, 'projects', projectId))
            .then((snapshot) => {
                if (cancelled) return
                setProject(snapshot.exists() ? projectFromDoc(snapshot) : null)
            })
            .catch(() => {
                if (!cancelled) setProject(null)
            })

        return () => {
            cancelled = true
        }
    }, [projectId])

    return project
}

function ProjectInfo({ project }: { project: Project }) {
    return (
        <div className="rounded-2xl bg-white p-7">
            <h3 className="text-xl font-semibold">Project info</h3>

            <dl className="mt-4 space-y-5">
                {project.client && (
                    <div>
                        <dt className="text-dusk">Client</dt>
                        <dd className="mt-1 font-medium">{project.client}</dd>
                    </div>
                )}
                {project.category && (
                    <div>
                        <dt className="text-dusk">Category</dt>
                        <dd className="mt-1 font-medium">{project.category}</dd>
                    </div>
                )}
                {project.technologies && project.technologies.length > 0 && (
                    <div>
                        <dt className="text-dusk">Technologies</dt>
                        <dd className="mt-2 flex flex-wrap gap-2">
                            {project.technologies.map((tech) => (
                                <span
                                    key={tech}
                                    className="rounded-full bg-ink/7 px-3 py-1 text-sm"
                                >
                                    {tech}
                                </span>
                            ))}
                        </dd>
                    </div>
                )}
            </dl>
        </div>
    )
}

const QuoteCta = () => (
    <div className="rounded-2xl bg-night p-7 text-white">
        <h3 className="text-xl font-semibold">Have a similar project?</h3>
        <p className="mt-2 text-white/75">Tell us what you&rsquo;re building.</p>
        <Link to="/contact" className={`mt-6 ${primaryButtonClass}`}>
            Get a quote
        </Link>
    </div>
)

function ProjectBody({ project }: { project: Project }) {
    return (
        <div className="space-y-12">
            <div>
                <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Overview</h2>
                <p className="mt-4 text-lg leading-relaxed text-dusk">{project.description}</p>
            </div>

            {project.challenge && (
                <div>
                    <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">The challenge</h2>
                    <p className="mt-4 text-lg leading-relaxed text-dusk">{project.challenge}</p>
                </div>
            )}

            {project.solution && (
                <div>
                    <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Our solution</h2>
                    <p className="mt-4 text-lg leading-relaxed text-dusk">{project.solution}</p>
                </div>
            )}

            {project.keyFeatures && project.keyFeatures.length > 0 && (
                <div>
                    <h2 className="text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">Key features</h2>
                    <ul className="mt-3 space-y-2.5">
                        {project.keyFeatures.map((feature) => (
                            <li key={feature} className="flex items-start gap-2.5 text-dusk">
                                <svg
                                    width="20"
                                    height="20"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.75"
                                    className="mt-0.5 shrink-0 text-iris"
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
                                </svg>
                                {feature}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    )
}

const ProjectView = ({ project }: IProjectViewProps) => (
    <>
        <section className="bg-night pb-40 text-white sm:pb-64">
            <Reveal className={`${containerClass} pt-[calc(var(--nav-bottom)+3rem)]`}>
                <Link to="/projects" className="text-white/75 underline-offset-4 hover:text-white hover:underline">
                    All projects
                </Link>
                <h1 className="mt-6 max-w-4xl text-4xl leading-none font-bold tracking-[-0.04em] text-balance sm:text-7xl">
                    {project.title}
                </h1>
                {project.category && <p className="mt-5 text-lg text-white/75">{project.category}</p>}
            </Reveal>
        </section>

        <section className={`${containerClass} -mt-28 pb-20 sm:-mt-52 sm:pb-28`}>
            <div className="aspect-video overflow-hidden rounded-2xl bg-night-raised">
                {project.coverImageUrl && (
                    <img src={project.coverImageUrl} alt="" className="h-full w-full object-cover" />
                )}
            </div>

            <div className="mt-14 grid gap-12 lg:grid-cols-3">
                <Reveal className="lg:col-span-2">
                    <ProjectBody project={project} />
                </Reveal>

                <Reveal delay={0.1} className="space-y-6">
                    <ProjectInfo project={project} />
                    <QuoteCta />
                </Reveal>
            </div>

            {project.screenshots && project.screenshots.length > 0 && (
                <ProjectScreenshots key={project.id} title={project.title} screenshots={project.screenshots} />
            )}
        </section>
    </>
)

const NotFound = () => (
    <PageHero title="Project not found" description="This project may have been removed or the link is incorrect.">
        <Link to="/projects" className={`mt-9 ${primaryButtonClass}`}>
            Back to projects
        </Link>
    </PageHero>
)

const Loading = () => (
    <section className="bg-night">
        <div className={`${containerClass} pt-[calc(var(--nav-bottom)+3rem)] pb-20`}>
            <div className="h-12 w-72 max-w-full animate-pulse rounded-lg bg-white/10" />
            <div className="mt-10 aspect-video animate-pulse rounded-2xl bg-white/10" />
        </div>
    </section>
)

export function ProjectDetail() {
    const { projectId } = useParams()
    const project = useProject(projectId)

    return (
        <>
            <Seo
                title={project ? `${project.title} — JayarathnaTech Solutions` : 'Project — JayarathnaTech Solutions'}
                description={project?.description ?? 'A project delivered by JayarathnaTech Solutions.'}
                image={project?.coverImageUrl}
                noindex={project === null}
            />
            {project && (
                <JsonLd
                    id="breadcrumb"
                    data={buildBreadcrumbSchema([
                        { name: 'Home', url: '/' },
                        { name: 'Projects', url: '/projects' },
                        { name: project.title, url: `/projects/${project.id}` },
                    ])}
                />
            )}

            {project === undefined ? <Loading /> : project === null ? <NotFound /> : <ProjectView project={project} />}
        </>
    )
}
