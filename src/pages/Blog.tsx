import { useState } from 'react'
import { Seo } from '../components/Seo'
import { JsonLd } from '../components/JsonLd'
import { CtaBanner } from '../components/CtaBanner'
import { EmptyState } from '../components/EmptyState'
import { FilterPills } from '../components/FilterPills'
import { PageHero } from '../components/PageHero'
import { StaggerGroup } from '../components/motion'
import { MotionLink } from '../components/MotionLink'
import { staggerItem, itemTransition } from '../lib/motion'
import { buildBreadcrumbSchema } from '../lib/siteInfo'
import { getAllPosts, getAllTags } from '../lib/blog'
import { chunk } from '../lib/chunk'
import { sitePhotos } from '../lib/sitePhotos'
import { containerClass, lightOutlineButtonClass } from '../lib/ui'
import type { IPostCardProps } from '../types'

const PAGE_SIZE = 12

function formatDate(iso: string) {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
    })
}

function BookIcon() {
    return (
        <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 6.25C10.5 5 8.5 4.25 6.25 4.25c-1 0-2 .15-2.9.43a.5.5 0 0 0-.35.48v13a.5.5 0 0 0 .68.47c.8-.28 1.66-.42 2.57-.42 2.25 0 4.25.75 5.75 2m0-16c1.5-1.25 3.5-2 5.75-2 1 0 2 .15 2.9.43a.5.5 0 0 1 .35.48v13a.5.5 0 0 1-.68.47c-.8-.28-1.66-.42-2.57-.42-2.25 0-4.25.75-5.75 2m0-16v16"
        />
    )
}

const PostCard = ({ post }: IPostCardProps) => (
    <MotionLink
        to={`/blog/${post.slug}`}
        variants={staggerItem}
        transition={itemTransition}
        className="group flex flex-col border-t border-ink/20 pt-5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-iris"
    >
        <p className="flex flex-wrap justify-between gap-x-4 text-sm text-dusk">
            <span>{post.tags[0]}</span>
            <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
        </p>
        <h2 className="mt-4 text-xl leading-snug font-semibold tracking-[-0.01em] underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">
            {post.title}
        </h2>
        <p className="mt-3 line-clamp-3 text-dusk">{post.description}</p>
    </MotionLink>
)

function BlogGrid() {
    const allPosts = getAllPosts()
    const tags = getAllTags()
    const [activeTag, setActiveTag] = useState('All')
    const [page, setPage] = useState(1)

    const filteredPosts = activeTag === 'All' ? allPosts : allPosts.filter((post) => post.tags.includes(activeTag))
    const visiblePosts = filteredPosts.slice(0, page * PAGE_SIZE)
    const hasMore = visiblePosts.length < filteredPosts.length

    const handleSelectTag = (tag: string) => {
        setActiveTag(tag)
        setPage(1)
    }

    return (
        <section className={`${containerClass} py-16 sm:py-20`}>
            {allPosts.length > 0 && <FilterPills options={['All', ...tags]} active={activeTag} onSelect={handleSelectTag} />}

            {allPosts.length === 0 ? (
                <EmptyState
                    icon={<BookIcon />}
                    title="New articles coming soon"
                    message="We're putting together our first posts. Check back soon, or get in touch if there's a topic you'd like us to cover."
                    action={{ label: 'Get in Touch', to: '/contact' }}
                />
            ) : filteredPosts.length === 0 ? (
                <EmptyState
                    icon={<BookIcon />}
                    title={`No posts tagged "${activeTag}" yet`}
                    message="Try a different tag, or check back soon as we publish more articles."
                />
            ) : (
                <div className="mt-12 space-y-12">
                    {chunk(visiblePosts, PAGE_SIZE).map((postsPage, pageIndex) => (
                        <StaggerGroup
                            key={`${activeTag}-${pageIndex}`}
                            immediate={pageIndex > 0}
                            className="grid gap-x-8 gap-y-12 md:grid-cols-3"
                        >
                            {postsPage.map((post) => (
                                <PostCard key={post.slug} post={post} />
                            ))}
                        </StaggerGroup>
                    ))}
                </div>
            )}

            {hasMore && (
                <div className="mt-16 flex justify-center">
                    <button
                        type="button"
                        onClick={() => setPage((p) => p + 1)}
                        className={lightOutlineButtonClass}
                    >
                        Load more articles
                    </button>
                </div>
            )}
        </section>
    )
}

export function Blog() {
    return (
        <>
            <Seo
                title="Blog — Web Development & Software Insights | JayarathnaTech Solutions"
                description="Guides, tips, and perspectives on web development, e-commerce, mobile apps, and software delivery from JayarathnaTech Solutions, a software company serving Sri Lanka and international clients."
            />
            <JsonLd
                id="breadcrumb"
                data={buildBreadcrumbSchema([
                    { name: 'Home', url: '/' },
                    { name: 'Blog', url: '/blog' },
                ])}
            />

            <PageHero
                photo={sitePhotos.nightRoad}
                title="Notes on building software"
                description="Practical guides on web development, e-commerce, mobile apps and working with clients in Sri Lanka and around the world."
            />
            <BlogGrid />
            <CtaBanner />
        </>
    )
}
