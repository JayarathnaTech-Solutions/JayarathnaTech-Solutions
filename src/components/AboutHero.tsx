import { PageHero } from './PageHero'
import { sitePhotos } from '../lib/sitePhotos'

export const AboutHero = () => (
    <PageHero
        photo={sitePhotos.palmsSunset}
        title="A software team from Sri Lanka"
        description="We are developers, designers and problem solvers helping businesses here and abroad turn ideas into digital products."
    />
)
