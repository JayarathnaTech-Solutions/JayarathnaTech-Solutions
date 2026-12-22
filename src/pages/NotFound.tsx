import { Link } from 'react-router'
import { PageHero } from '../components/PageHero'
import { Seo } from '../components/Seo'
import { sitePhotos } from '../lib/sitePhotos'
import { primaryButtonClass } from '../lib/ui'

export const NotFound = () => (
    <>
        <Seo
            title="Page Not Found — JayarathnaTech Solutions"
            description="The page you're looking for doesn't exist or has been moved."
            noindex
        />

        <PageHero
            photo={sitePhotos.moonlitBridge}
            title="Page not found"
            description="Error 404. This page doesn’t exist or has been moved."
        >
            <Link to="/" className={`mt-9 ${primaryButtonClass}`}>
                Back to home
            </Link>
        </PageHero>
    </>
)
