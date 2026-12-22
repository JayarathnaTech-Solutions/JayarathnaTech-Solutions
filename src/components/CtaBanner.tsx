import { Link } from 'react-router'
import { Reveal } from './motion'
import { sitePhotos } from '../lib/sitePhotos'
import { containerClass, nightOutlineButtonClass, primaryButtonClass } from '../lib/ui'

export const CtaBanner = () => (
  <section className="relative isolate h-[46rem] overflow-hidden bg-night text-white sm:h-[44rem]">
    <img
      src={sitePhotos.violetSkyline.src}
      srcSet={sitePhotos.violetSkyline.srcSet}
      sizes="100vw"
      alt=""
      loading="lazy"
      // Taller than the section, so the skyline sits below the buttons and the empty water is cropped.
      className="absolute inset-x-0 top-0 -z-10 h-[64rem] w-full object-cover object-[52%_50%] sm:h-[56rem]"
    />
    <div className="absolute inset-0 -z-10 bg-linear-to-t from-night via-transparent to-night/30" />

    <div className={`${containerClass} pt-20`}>
      <Reveal>
        <h2 className="max-w-3xl text-4xl leading-none font-bold tracking-[-0.04em] text-balance sm:text-6xl">
          Tell us what you want to build
        </h2>
        <p className="mt-6 max-w-lg text-lg text-white/80">
          Share the idea, the problem or the rough brief. We will come back with a clear scope and quote.
        </p>
        <div className="mt-9 flex flex-wrap gap-3">
          <Link to="/contact" className={primaryButtonClass}>
            Get a quote
          </Link>
          <Link to="/projects" className={nightOutlineButtonClass}>
            See our work
          </Link>
        </div>
      </Reveal>
    </div>
  </section>
)
