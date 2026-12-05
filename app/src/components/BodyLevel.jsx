// A small standing figure with water up to a body band: replaces emoji on the report buttons,
// so the choice reads as "how high on a person", the way residents describe floods.
const HEIGHT = { buku_lali: 0.1, lutut: 0.3, pinggang: 0.5, dada: 0.68, kepala: 0.95 };

export default function BodyLevel({ band, size = 44 }) {
  const level = HEIGHT[band] ?? 0;
  const top = 62 - level * 58; // y of the water surface in the 40x64 box
  const id = `bl-${band}`;
  return (
    <svg width={size * 0.625} height={size} viewBox="0 0 40 64" aria-hidden="true" className="body-level">
      <defs>
        <clipPath id={id}>
          <circle cx="20" cy="9" r="6" />
          <rect x="12" y="17" width="16" height="22" rx="6" />
          <rect x="13" y="34" width="6" height="27" rx="3" />
          <rect x="21" y="34" width="6" height="27" rx="3" />
        </clipPath>
      </defs>
      <g fill="currentColor" opacity="0.28">
        <circle cx="20" cy="9" r="6" />
        <rect x="12" y="17" width="16" height="22" rx="6" />
        <rect x="13" y="34" width="6" height="27" rx="3" />
        <rect x="21" y="34" width="6" height="27" rx="3" />
      </g>
      <rect x="0" y={top} width="40" height={64 - top} fill="var(--water, #2f80c4)" clipPath={`url(#${id})`} />
      <line x1="2" x2="38" y1={top} y2={top} stroke="var(--water, #2f80c4)" strokeWidth="1.2" strokeDasharray="2 2" />
    </svg>
  );
}
