import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { bandOf, rangeText } from '../lib/forecast.js';

export const BAND_COLOURS = {
  kering: '#9fb3a8',
  buku_lali: '#8ecae6',
  lutut: '#219ebc',
  pinggang: '#fb8500',
  dada: '#d62828',
  kepala: '#6a040f',
};

const houseIcon = L.divIcon({ className: 'pin pin-house', html: '🏠', iconSize: [28, 28], iconAnchor: [14, 14] });
const centreIcon = L.divIcon({ className: 'pin pin-centre', html: '⛺', iconSize: [24, 24], iconAnchor: [12, 12] });
const reportIcon = L.divIcon({ className: 'pin pin-report', html: '💧', iconSize: [20, 20], iconAnchor: [10, 20] });

function ClickToPick({ active, onPick }) {
  useMapEvents({
    click(e) {
      if (active) onPick({ lat: e.latlng.lat, lon: e.latlng.lng });
    },
  });
  return null;
}

export default function FloodMap({ meta, spotForecasts, reports, house, pickMode, onPick, lang }) {
  const centre = meta.spots[Math.floor(meta.spots.length / 2)];
  return (
    <MapContainer center={[centre.lat, centre.lon]} zoom={14} className={`map ${pickMode ? 'picking' : ''}`}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickToPick active={pickMode} onPick={onPick} />
      <Polyline positions={meta.river_line} pathOptions={{ color: '#4a6fa5', weight: 6, opacity: 0.6 }} />
      {meta.spots.map((s) => {
        const f = spotForecasts[s.id];
        const band = bandOf(meta.bands, f.mid);
        return (
          <CircleMarker
            key={s.id}
            center={[s.lat, s.lon]}
            radius={f.reportsUsed ? 16 : 13}
            pathOptions={{
              color: f.reportsUsed ? '#111' : '#fff',
              weight: f.reportsUsed ? 3 : 2,
              fillColor: BAND_COLOURS[band.key],
              fillOpacity: 0.9,
            }}
          >
            <Tooltip direction="top" permanent={false}>
              <strong>{s.name}</strong>
              <br />
              {rangeText(meta.bands, f.lo, f.hi, lang)}
              {f.reportsUsed ? (
                <>
                  <br />
                  {lang === 'en' ? `updated by ${f.reportsUsed} report(s)` : `dikemas kini oleh ${f.reportsUsed} laporan`}
                </>
              ) : null}
            </Tooltip>
          </CircleMarker>
        );
      })}
      {reports.map((r) => {
        const s = meta.spots.find((x) => x.id === r.spot);
        if (!s) return null;
        const b = meta.bands.find((x) => x.key === r.band);
        return (
          <Marker key={r.id ?? `${r.spot}-${r.t}`} position={[s.lat + 0.0012, s.lon + 0.0012]} icon={reportIcon}>
            <Tooltip>{lang === 'en' ? `Report: ${b?.en}` : `Laporan: ${b?.ms}`}</Tooltip>
          </Marker>
        );
      })}
      {meta.relief_centres?.map((c) => (
        <Marker key={c.name} position={[c.lat, c.lon]} icon={centreIcon}>
          <Tooltip>{c.name}</Tooltip>
        </Marker>
      ))}
      {house && <Marker position={[house.lat, house.lon]} icon={houseIcon} />}
    </MapContainer>
  );
}
