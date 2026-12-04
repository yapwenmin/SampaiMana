import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import Carousel from './Carousel.jsx';
import '../landing.css';

// NEW TEXT: all copy below is new and needs review before the pitch.
// Malay (ms) wording needs a native or teacher check.
const COPY = {
  en: {
    eyebrow: 'Flood estimates for your street',
    title: 'How far will the flood reach?',
    lede:
      'SampaiMana estimates how deep the water may get at your house, and roughly when. It uses river gauge levels, past floods at the same spots, and one-tap reports from neighbours upstream.',
    sample:
      'Demo only. Every place, gauge, street and flood depth shown is sample data made up for this demo. Do not use it to make decisions.',
    cta: 'Open the dashboard',
    carouselRegion: 'Screenshots of the app',
    carouselLabels: {
      prev: 'Previous slide',
      next: 'Next slide',
      dots: 'Choose slide',
      goTo: 'Go to slide',
      placeholder: 'Screenshot placeholder',
    },
    howTitle: 'How it works',
    steps: [
      ['River gauge', 'The current river level and how fast it is rising.'],
      ['Past floods', 'What depth followed the same gauge level at each street before.'],
      ['Neighbour reports', 'One-tap reports from upstream neighbours. Counted when several agree.'],
      ['Official warning', 'The official warning level is always shown next to the estimate.'],
    ],
    footerNote: 'Not an official flood warning. Always follow JPS and local authority alerts.',
    live: 'Live app',
    repo: 'Source code',
  },
  ms: {
    eyebrow: 'Anggaran banjir untuk jalan anda',
    title: 'Banjir sampai mana?',
    lede:
      'SampaiMana menganggarkan sedalam mana air mungkin naik di rumah anda, dan bila kira-kira. Ia menggunakan paras stesen sungai, banjir lepas di tempat yang sama, dan laporan jiran di hulu.',
    sample:
      'Demo sahaja. Semua tempat, stesen, jalan dan kedalaman banjir yang dipaparkan ialah data contoh. Jangan gunakannya untuk membuat keputusan.',
    cta: 'Buka papan pemuka',
    carouselRegion: 'Tangkapan skrin aplikasi',
    carouselLabels: {
      prev: 'Slaid sebelumnya',
      next: 'Slaid seterusnya',
      dots: 'Pilih slaid',
      goTo: 'Pergi ke slaid',
      placeholder: 'Tempat tangkapan skrin',
    },
    howTitle: 'Cara ia berfungsi',
    steps: [
      ['Stesen sungai', 'Paras sungai semasa dan kadar kenaikannya.'],
      ['Banjir lepas', 'Kedalaman yang berlaku pada paras stesen yang sama di setiap jalan sebelum ini.'],
      ['Laporan jiran', 'Laporan satu ketukan daripada jiran di hulu. Dikira apabila beberapa laporan sepakat.'],
      ['Amaran rasmi', 'Tahap amaran rasmi sentiasa dipaparkan bersama anggaran.'],
    ],
    footerNote: 'Bukan amaran banjir rasmi. Sentiasa ikut amaran JPS dan pihak berkuasa tempatan.',
    live: 'Aplikasi langsung',
    repo: 'Kod sumber',
  },
};

// NEW TEXT: slide titles and captions. Screenshots go in app/public/landing/.
const SLIDES = [
  {
    src: '/landing/slide-1.webp',
    title: { en: 'House forecast', ms: 'Ramalan rumah' },
    caption: {
      en: 'Depth and time at your house, as a range with a confidence level.',
      ms: 'Kedalaman dan masa di rumah anda, sebagai julat dengan tahap keyakinan.',
    },
  },
  {
    src: '/landing/slide-2.webp',
    title: { en: 'Flood map', ms: 'Peta banjir' },
    caption: {
      en: 'Each street coloured by the expected flood level.',
      ms: 'Setiap jalan diwarnakan mengikut paras banjir yang dijangka.',
    },
  },
  {
    src: '/landing/slide-3.webp',
    title: { en: 'Neighbour reports', ms: 'Laporan jiran' },
    caption: {
      en: 'One tap from upstream neighbours updates the forecast downstream.',
      ms: 'Satu ketukan daripada jiran di hulu mengemas kini ramalan di hilir.',
    },
  },
];

export default function Landing({ onStart }) {
  const [lang, setLang] = useState('en');
  const reduce = useReducedMotion();
  const t = COPY[lang];

  // Entrance and scroll reveals. With reduced motion, content shows at once.
  const fadeUp = reduce
    ? {}
    : { initial: { opacity: 0, y: 16 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: 0.2 } };

  return (
    <div className="lp">
      <header className="lp-nav">
        <span className="lp-brand">SampaiMana</span>
        <button
          type="button"
          className="lp-lang"
          onClick={() => setLang(lang === 'en' ? 'ms' : 'en')}
          aria-label={lang === 'en' ? 'Tukar ke Bahasa Melayu' : 'Switch to English'}
        >
          {lang === 'en' ? 'BM' : 'EN'}
        </button>
      </header>

      <main>
        <section className="lp-hero">
          <motion.p className="lp-eyebrow" {...fadeUp}>
            {t.eyebrow}
          </motion.p>
          <motion.h1 {...fadeUp} transition={{ duration: 0.6, ease: 'easeOut' }}>
            {t.title}
          </motion.h1>
          <motion.p className="lp-lede" {...fadeUp}>
            {t.lede}
          </motion.p>
          <motion.div className="lp-notice" role="note" {...fadeUp}>
            {t.sample}
          </motion.div>
          <motion.button type="button" className="lp-cta" onClick={onStart} {...fadeUp}>
            {t.cta}
          </motion.button>
        </section>

        <motion.div className="lp-carousel" {...fadeUp}>
          <Carousel slides={SLIDES} lang={lang} labels={{ region: t.carouselRegion, ...t.carouselLabels }} />
        </motion.div>

        <motion.section className="lp-steps" aria-labelledby="lp-how" {...fadeUp}>
          <h2 id="lp-how">{t.howTitle}</h2>
          <ol>
            {t.steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </motion.section>
      </main>

      <footer className="lp-footer">
        <p>{t.footerNote}</p>
        <nav aria-label="Links">
          <a href="https://sampaimana.vercel.app" target="_blank" rel="noreferrer">
            {t.live}
          </a>
          <a href="https://github.com/yapwenmin/SampaiMana" target="_blank" rel="noreferrer">
            {t.repo}
          </a>
        </nav>
      </footer>
    </div>
  );
}
