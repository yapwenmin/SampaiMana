import { useState } from 'react';

const LAST_BANDS = ['kering', 'buku_lali', 'lutut', 'pinggang', 'dada'];

/** Set-up: pin, steps up from the road, optional last flood height (also training data). */
export default function HouseSetup({ house, meta, pickMode, setPickMode, onSave, lang }) {
  const [steps, setSteps] = useState(house.steps ?? 0);
  const [label, setLabel] = useState(house.label ?? '');
  const [last, setLast] = useState(house.last_band ?? null);

  return (
    <section className="card setup">
      <h3>{lang === 'en' ? 'My house' : 'Rumah saya'}</h3>
      <button type="button" className={pickMode ? '' : 'secondary'} onClick={() => setPickMode(!pickMode)}>
        📌 {pickMode ? (lang === 'en' ? 'Tap the map…' : 'Ketik peta…') : lang === 'en' ? 'Move pin on map' : 'Alih pin di peta'}
      </button>
      <label>
        {lang === 'en' ? 'Name (e.g. "Mak\'s house")' : 'Nama (cth. "Rumah Mak")'}
        <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <label>
        {lang === 'en' ? 'How many steps up is your floor from the road?' : 'Berapa anak tangga lantai rumah dari jalan?'}
        <div className="row">
          <input type="range" min="0" max="12" value={steps} onChange={(e) => setSteps(Number(e.target.value))} />
          <strong>
            {steps} ({steps * meta.step_cm} cm)
          </strong>
        </div>
      </label>
      <div>
        {lang === 'en' ? 'How high did the water reach in your house last time? (optional)' : 'Air sampai mana dalam rumah kali lepas? (pilihan)'}
        <div className="chips">
          {LAST_BANDS.map((k) => {
            const b = meta.bands.find((x) => x.key === k);
            return (
              <button type="button" key={k} className={last === k ? 'chip on' : 'chip'} onClick={() => setLast(last === k ? null : k)}>
                {lang === 'en' ? b.en : b.ms.replace('Paras ', '')}
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" onClick={() => onSave({ ...house, steps, label: label.trim(), last_band: last })}>
        {lang === 'en' ? 'Save' : 'Simpan'}
      </button>
    </section>
  );
}
