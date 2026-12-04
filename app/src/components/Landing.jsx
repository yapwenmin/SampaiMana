import { useState } from 'react';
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
    howTitle: 'How it works',
    steps: [
      ['River gauge', 'The current river level and how fast it is rising.'],
      ['Past floods', 'What depth followed the same gauge level at each street before.'],
      ['Neighbour reports', 'One-tap reports from upstream neighbours. Counted when several agree.'],
      ['Official warning', 'The official warning level is always shown next to the estimate.'],
    ],
    footerNote:
      'Not an official flood warning. Always follow JPS and local authority alerts.',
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

export default function Landing({ onStart }) {
  const [lang, setLang] = useState('en');
  const t = COPY[lang];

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
          <p className="lp-eyebrow">{t.eyebrow}</p>
          <h1>{t.title}</h1>
          <p className="lp-lede">{t.lede}</p>
          <div className="lp-notice" role="note">
            {t.sample}
          </div>
          <button type="button" className="lp-cta" onClick={onStart}>
            {t.cta}
          </button>
        </section>

        <section className="lp-steps" aria-labelledby="lp-how">
          <h2 id="lp-how">{t.howTitle}</h2>
          <ol>
            {t.steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </section>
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
