import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import '../landing-carousel.css';

const AUTOPLAY_MS = 5000;

// slides: [{ src, title: {en, ms}, caption: {en, ms} }]
export default function Carousel({ slides, lang, labels }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const count = slides.length;

  const go = useCallback((i) => setIndex(((i % count) + count) % count), [count]);

  // Autoplay: stops on hover or focus, and never runs with reduced motion.
  useEffect(() => {
    if (paused || reduce) return undefined;
    const id = setInterval(() => setIndex((i) => (i + 1) % count), AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [paused, reduce, count]);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(index + 1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(index - 1);
    }
  };

  const slide = slides[index];

  return (
    <section
      className="cs"
      aria-roledescription="carousel"
      aria-label={labels.region}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={onKeyDown}
    >
      <div className="cs-viewport">
        <AnimatePresence mode="wait" initial={false}>
          <motion.figure
            key={index}
            className="cs-slide"
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} / ${count}`}
            initial={reduce ? false : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? undefined : { opacity: 0, scale: 1.02 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <SlideImage src={slide.src} alt={slide.title[lang]} fallback={slide.title[lang]} placeholder={labels.placeholder} />
            <figcaption>
              <strong>{slide.title[lang]}</strong>
              <span>{slide.caption[lang]}</span>
            </figcaption>
          </motion.figure>
        </AnimatePresence>
      </div>

      {!reduce && (
        <div className="cs-progress-track" aria-hidden="true">
          <div
            key={`${index}-${paused}`}
            className="cs-progress"
            style={{
              animationDuration: `${AUTOPLAY_MS}ms`,
              animationPlayState: paused ? 'paused' : 'running',
            }}
          />
        </div>
      )}

      <div className="cs-controls">
        <button type="button" className="cs-arrow" onClick={() => go(index - 1)} aria-label={labels.prev}>
          ←
        </button>
        <div className="cs-dots" role="group" aria-label={labels.dots}>
          {slides.map((s, i) => (
            <button
              key={s.src}
              type="button"
              className={i === index ? 'cs-dot on' : 'cs-dot'}
              onClick={() => go(i)}
              aria-label={`${labels.goTo} ${i + 1}`}
              aria-current={i === index ? 'true' : undefined}
            />
          ))}
        </div>
        <button type="button" className="cs-arrow" onClick={() => go(index + 1)} aria-label={labels.next}>
          →
        </button>
      </div>
    </section>
  );
}

// Shows the screenshot if it exists, otherwise a labelled placeholder.
function SlideImage({ src, alt, fallback, placeholder }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <div className="cs-placeholder" role="img" aria-label={alt}>
        <span>{placeholder}</span>
        <strong>{fallback}</strong>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      width="1200"
      height="750"
      loading="lazy"
      onError={() => setBroken(true)}
    />
  );
}
