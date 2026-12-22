import { useEffect, useState } from 'react'
import {
    collection,
    getDocs,
    limit,
    orderBy,
    query,
    startAfter,
    type QueryDocumentSnapshot,
    type DocumentData,
    type QuerySnapshot,
} from 'firebase/firestore'
import { db } from '../firebase/config'
import { projectFromDoc } from '../lib/firestore'
import { Seo } from '../components/Seo'
import { JsonLd } from '../components/JsonLd'
import { buildBreadcrumbSchema } from '../lib/siteInfo'
import { CtaBanner } from '../components/CtaBanner'
import { EmptyState } from '../components/EmptyState'
import { StaggerGroup } from '../components/motion'
import { FilterPills } from '../components/FilterPills'
import { PageHero } from '../components/PageHero'
import { ProjectCard } from '../components/ProjectCard'
import { sitePhotos } from '../lib/sitePhotos'
import { containerClass, lightOutlineButtonClass } from '../lib/ui'
import { chunk } from '../lib/chunk'
import type { Project } from '../types'

const PAGE_SIZE = 6

// Every request asks for one project more than a page shows. Whether that
// extra one comes back is the only way to know there is a next page: a full
// page on its own can also be the last one.
const REQUEST_SIZE = PAGE_SIZE + 1

const toProjectsPage = (snapshot: QuerySnapshot<DocumentData>) => {
    const pageDocs = snapshot.docs.slice(0, PAGE_SIZE)

    return {
        projects: pageDocs.map(projectFromDoc),
        cursor: pageDocs.at(-1) ?? null,
        hasMore: snapshot.docs.length > PAGE_SIZE,
    }
}

function BriefcaseIcon() {
    return (
        <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 6V4a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M5 6h14a1 1 0 0 1 1 1v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a1 1 0 0 1 1-1ZM3 11h18"
        />
    )
}

function useProjects() {
    const [projects, setProjects] = useState<Project[] | null>(null)
    const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null)
    const [hasMore, setHasMore] = useState(true)
    const [loadingMore, setLoadingMore] = useState(false)

    useEffect(() => {
        let cancelled = false

        getDocs(query(collection(db, 'projects'), orderBy('createdAt', 'desc'), limit(REQUEST_SIZE)))
            .then((snapshot) => {
                if (cancelled) return
                const page = toProjectsPage(snapshot)
                setProjects(page.projects)
                setCursor(page.cursor)
                setHasMore(page.hasMore)
            })
            .catch(() => {
                if (!cancelled) {
                    setProjects([])
                    setHasMore(false)
                }
            })

        return () => {
            cancelled = true
        }
    }, [])

    const loadMore = () => {
        if (!cursor || loadingMore) return
        setLoadingMore(true)

        getDocs(query(collection(db, 'projects'), orderBy('createdAt', 'desc'), startAfter(cursor), limit(REQUEST_SIZE)))
            .then((snapshot) => {
                const page = toProjectsPage(snapshot)
                setProjects((prev) => [...(prev ?? []), ...page.projects])
                setCursor(page.cursor)
                setHasMore(page.hasMore)
            })
            .catch(() => setHasMore(false))
            .finally(() => setLoadingMore(false))
    }

    return { projects, hasMore, loadingMore, loadMore }
}

function ProjectsGrid() {
    const { projects, hasMore, loadingMore, loadMore } = useProjects()
    const [activeCategory, setActiveCategory] = useState('All')

    const categories = Array.from(
        new Set((projects ?? []).map((project) => project.category).filter((value): value is string => Boolean(value))),
    )

    const visibleProjects =
        activeCategory === 'All' ? projects : (projects ?? []).filter((project) => project.category === activeCategory)

    return (
        <section className={`${containerClass} py-16 sm:py-20`}>
            {projects !== null && projects.length > 0 && (
                <FilterPills options={['All', ...categories]} active={activeCategory} onSelect={setActiveCategory} />
            )}

            {projects === null ? (
                <div className="mt-10 grid gap-8 md:grid-cols-2">
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                        <div key={i} className="aspect-video animate-pulse rounded-2xl bg-ink/10" />
                    ))}
                </div>
            ) : projects.length === 0 ? (
                <EmptyState
                    icon={<BriefcaseIcon />}
                    title="New projects coming soon"
                    message="We're currently building out our portfolio. Check back soon, or get in touch to be one of our first case studies."
                    action={{ label: 'Get in Touch', to: '/contact' }}
                />
            ) : visibleProjects && visibleProjects.length === 0 ? (
                <EmptyState
                    icon={<BriefcaseIcon />}
                    title={`No ${activeCategory} projects yet`}
                    message="Try a different category, or check back soon as we publish more work."
                />
            ) : (
                <div className="mt-10 space-y-14">
                    {chunk(visibleProjects ?? [], PAGE_SIZE).map((projectsPage, pageIndex) => (
                        <StaggerGroup
                            key={pageIndex}
                            immediate={pageIndex > 0}
                            className="grid gap-x-8 gap-y-14 md:grid-cols-2"
                        >
                            {projectsPage.map((project) => (
                                <ProjectCard key={project.id} project={project} />
                            ))}
                        </StaggerGroup>
                    ))}
                </div>
            )}

            {projects !== null && projects.length > 0 && activeCategory === 'All' && hasMore && (
                <div className="mt-16 flex justify-center">
                    <button
                        type="button"
                        onClick={loadMore}
                        disabled={loadingMore}
                        className={lightOutlineButtonClass}
                    >
                        {loadingMore ? 'Loading…' : 'Load more projects'}
                    </button>
                </div>
            )}
        </section>
    )
}

export function Projects() {
    return (
        <>
            <Seo
                title="Our Projects — Software Company in Sri Lanka | JayarathnaTech Solutions"
                description="Explore web applications, e-commerce platforms, and digital products delivered by JayarathnaTech Solutions for clients in Sri Lanka and internationally."
            />
            <JsonLd
                id="breadcrumb"
                data={buildBreadcrumbSchema([
                    { name: 'Home', url: '/' },
                    { name: 'Projects', url: '/projects' },
                ])}
            />

            <PageHero
                photo={sitePhotos.violetBridge}
                title="Projects we&rsquo;ve delivered"
                description="Digital products we have designed, built and shipped for our clients."
            />
            <ProjectsGrid />
            <CtaBanner />
        </>
    )
}
