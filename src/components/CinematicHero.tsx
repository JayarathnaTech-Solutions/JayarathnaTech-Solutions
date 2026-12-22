import { useRef, useState } from 'react'
import { useInView } from 'motion/react'
import { Link } from 'react-router'
import { heroImageUrls, prefersCalmHero } from '../lib/heroMedia'
import { primaryButtonClass } from '../lib/ui'
import { useHeroIntro } from '../lib/useHeroIntro'
import { HeroRain } from './HeroRain'
import './CinematicHero.css'

const KICKER = 'Software for'
const WORD = 'Growth'
const PITCH = 'We design and build websites, web apps and business systems'

export const CinematicHero = () => {
    const sceneRef = useRef<HTMLElement>(null)
    const [images] = useState(heroImageUrls)
    const [imageUrls] = useState(() => Object.values(images))
    const [isCalm] = useState(prefersCalmHero)
    const phase = useHeroIntro({ sceneRef, imageUrls, isCalm })
    // Decoding videos nobody can see drains phone batteries.
    const isInView = useInView(sceneRef, { initial: true })

    const isIntro = phase !== 'done'
    const hasLoaded = phase !== 'loading'
    const doorStyle = { backgroundImage: `url("${images.doors}")` }

    return (
        <section ref={sceneRef} className="hero" data-testid="hero" data-phase={phase}>
            <div className="hero__stage">
                <div className="hero__layer hero__layer--back" data-track="back">
                    <img className="hero__media" src={images.back} alt="" fetchPriority="high" />
                    {!isCalm && <HeroRain canLoad={hasLoaded} isPlaying={hasLoaded && isInView} />}
                    <div className="hero__shade" data-track="shade" />
                </div>

                <div className="hero__headline" data-track="headline">
                    <h1 aria-label={`${KICKER} ${WORD}`}>
                        <span className="hero__kicker" aria-hidden="true">
                            <span className="hero__kicker-text" data-track="kicker">
                                {KICKER}
                            </span>
                        </span>
                        <span className="hero__word" aria-hidden="true">
                            {Array.from(WORD, (letter, index) => (
                                <span key={index} className="hero__letter" data-track="letter">
                                    {letter}
                                </span>
                            ))}
                        </span>
                    </h1>
                </div>

                <div className="hero__layer hero__layer--mid" data-track="mid">
                    <img className="hero__media" src={images.mid} alt="" />
                </div>

                <div className="hero__layer hero__layer--front" data-track="front">
                    <div className="hero__glass" />
                    <img className="hero__media" src={images.front} alt="" />
                </div>
            </div>

            <div className="hero__pitch waits-for-hero">
                <p>{PITCH}</p>
                <Link to="/projects" className={primaryButtonClass}>
                    See our work
                </Link>
            </div>

            {isIntro && (
                <div className="hero__doors" data-testid="hero-doors">
                    <div className="hero__door hero__door--left" data-track="doorLeft" style={doorStyle} />
                    <div className="hero__door hero__door--right" data-track="doorRight" style={doorStyle} />
                </div>
            )}
        </section>
    )
}
