import { Link, useParams } from 'react-router'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Seo } from '../components/Seo'
import { JsonLd } from '../components/JsonLd'
import { CtaBanner } from '../components/CtaBanner'
import { Reveal } from '../components/motion'
import { PageHero } from '../components/PageHero'
import { SectionHeading } from '../components/SectionHeading'
import { buildBreadcrumbSchema, buildBlogPostingSchema, buildPageTitle } from '../lib/siteInfo'
import { getPostBySlug, getRelatedPosts } from '../lib/blog'
import { containerClass, primaryButtonClass } from '../lib/ui'
import type { IRelatedPostsProps } from '../types'

function formatDate(iso: string) {
    return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'UTC',
    })
}

const NotFound = () => (
    <PageHero title="Article not found" description="This article may have been removed or the link is incorrect.">
        <Link to="/blog" className={`mt-9 ${primaryButtonClass}`}>
            Back to the blog
        </Link>
    </PageHero>
)

const RelatedPosts = ({ slug }: IRelatedPostsProps) => {
    const related = getRelatedPosts(slug)
    if (related.length === 0) return null

    return (
        <section className="bg-white">
            <div className={`${containerClass} py-20`}>
                <SectionHeading title="Related articles" />
                <div className="mt-10 grid gap-x-8 gap-y-10 md:grid-cols-3">
                    {related.map((post) => (
                        <Link key={post.slug} to={`/blog/${post.slug}`} className="group border-t border-ink/20 pt-5">
                            <h3 className="text-lg leading-snug font-semibold underline decoration-transparent underline-offset-4 transition-colors group-hover:decoration-current">
                                {post.title}
                            </h3>
                            <p className="mt-2 line-clamp-2 text-dusk">{post.description}</p>
                        </Link>
                    ))}
                </div>
            </div>
        </section>
    )
}

export function BlogPost() {
    const { slug } = useParams()
    const post = slug ? getPostBySlug(slug) : undefined

    if (!post) {
        return (
            <>
                <Seo title="Article Not Found — JayarathnaTech Solutions" description="The article you're looking for doesn't exist or has been moved." noindex />
                <NotFound />
            </>
        )
    }

    return (
        <>
            <Seo
                title={buildPageTitle(post.title)}
                description={post.description}
            />
            <JsonLd
                id="breadcrumb"
                data={buildBreadcrumbSchema([
                    { name: 'Home', url: '/' },
                    { name: 'Blog', url: '/blog' },
                    { name: post.title, url: `/blog/${post.slug}` },
                ])}
            />
            <JsonLd id="blog-posting" data={buildBlogPostingSchema(post)} />

            <section className="bg-night text-white">
                <Reveal className="mx-auto max-w-3xl px-6 pt-[calc(var(--nav-bottom)+3rem)] pb-14 sm:pb-16">
                    <Link to="/blog" className="text-white/75 underline-offset-4 hover:text-white hover:underline">
                        All articles
                    </Link>
                    <h1 className="mt-6 text-4xl leading-[1.05] font-bold tracking-[-0.03em] text-balance sm:text-5xl">
                        {post.title}
                    </h1>
                    <p className="mt-6 flex flex-wrap gap-x-4 gap-y-1 text-white/75">
                        <time dateTime={post.publishedAt}>{formatDate(post.publishedAt)}</time>
                        <span>{post.tags.join(', ')}</span>
                    </p>
                </Reveal>
            </section>

            <div className="mx-auto max-w-3xl px-6 py-14 sm:py-20">
                <div className="prose prose-lg max-w-none text-ink/85 prose-headings:font-semibold prose-headings:tracking-[-0.02em] prose-headings:text-ink prose-strong:text-ink prose-a:text-ink prose-a:underline-offset-4">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>{post.content}</ReactMarkdown>
                </div>
            </div>

            <RelatedPosts slug={post.slug} />
            <CtaBanner />
        </>
    )
}
