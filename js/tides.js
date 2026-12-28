// Tábua de marés por dia com a API marinha do Open-Meteo (grátis, sem chave, direto do navegador).
// Variável sea_level_height_msl: nível do mar com as marés (modelo global, referência — não serve para navegação).
// Cobre ~16 dias à frente; mais longe, o dia avisa quando as marés vão aparecer. Cache por 6 horas, por local.

const KEY = 'roteiro:tides';
const TTL = 6 * 60 * 60 * 1000;
export const TIDE_RANGE_DAYS = 16;

let cache = null;
const load = () => {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { cache = {}; }
  return cache;
};
const persist = () => {
  const c = load();
  for (const k of Object.keys(c)) if (Date.now() - (c[k].t || 0) > 8 * TTL) delete c[k];
  try { localStorage.setItem(KEY, JSON.stringify(c)); } catch {}
};
const locKey = (p) => `${(+p.lat).toFixed(2)},${(+p.lng).toFixed(2)}`;

export function tideInRange(date, today) {
  const diff = (Date.parse(`${date}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000;
  return diff >= -1 && diff < TIDE_RANGE_DAYS;
}

const inflight = new Map();
/** Busca as alturas hora a hora de um local. Resolve true se trouxe dados novos. */
export async function fetchTides(pos) {
  const k = locKey(pos);
  const hit = load()[k];
  if (hit && Date.now() - hit.t < TTL) return false;
  if (inflight.has(k)) return inflight.get(k);
  const url = 'https://marine-api.open-meteo.com/v1/marine'
    + `?latitude=${(+pos.lat).toFixed(3)}&longitude=${(+pos.lng).toFixed(3)}`
    + '&hourly=sea_level_height_msl&cell_selection=sea'
    + `&timezone=auto&past_days=1&forecast_days=${TIDE_RANGE_DAYS}`;
  const p = (async () => {
    try {
      const r = await fetch(url);
      if (!r.ok) return false;
      const data = await r.json();
      const hr = data.hourly || {};
      const days = {};
      (hr.time || []).forEach((iso, i) => {
        const [date, hm] = String(iso).split('T');
        const hour = parseInt(hm, 10);
        const v = hr.sea_level_height_msl?.[i];
        if (!Number.isFinite(hour) || !Number.isFinite(v)) return;
        (days[date] ||= [])[hour] = Math.round(v * 100) / 100;
      });
      load()[k] = { t: Date.now(), days, none: !Object.keys(days).length };
      persist();
      return true;
    } catch {
      return false; // sem internet: segue sem marés
    } finally {
      inflight.delete(k);
    }
  })();
  inflight.set(k, p);
  return p;
}

/** O local não tem dados de maré (longe do mar)? */
export const noTideData = (pos) => !!(pos && load()[locKey(pos)]?.none);

/**
 * Marés de um dia: {hours: [24 alturas], extremes: [{type:'alta'|'baixa', min (minuto do dia), h}], range} ou null.
 * Os picos usam a hora anterior e a seguinte (também do dia vizinho) e um ajuste de parábola para o minuto.
 */
export function tidesAt(pos, date) {
  if (!pos) return null;
  const days = load()[locKey(pos)]?.days;
  const today = days?.[date];
  if (!today || today.filter(Number.isFinite).length < 12) return null;
  return tideExtremes(days, date);
}
export function tideExtremes(days, date) {
  const prevDate = new Date(`${date}T12:00:00Z`); prevDate.setUTCDate(prevDate.getUTCDate() - 1);
  const nextDate = new Date(`${date}T12:00:00Z`); nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const prev = days[prevDate.toISOString().slice(0, 10)] || [];
  const next = days[nextDate.toISOString().slice(0, 10)] || [];
  const hours = days[date];
  const series = [prev[23], ...Array.from({ length: 24 }, (_, i) => hours[i]), next[0]]; // índice 1..24 = 0h..23h
  const extremes = [];
  for (let i = 1; i <= 24; i++) {
    const a = series[i - 1], b = series[i], c = series[i + 1];
    if (![a, b, c].every(Number.isFinite)) continue;
    const isMax = b > a && b >= c, isMin = b < a && b <= c;
    if (!isMax && !isMin) continue;
    const den = a - 2 * b + c;
    const off = den ? Math.max(-0.5, Math.min(0.5, (a - c) / (2 * den))) : 0;
    const min = Math.round((i - 1 + off) * 60);
    if (min < 0 || min >= 1440) continue;
    extremes.push({ type: isMax ? 'alta' : 'baixa', min, h: Math.round((b - (a - c) * off / 4) * 100) / 100 });
  }
  const vals = hours.filter(Number.isFinite);
  return { hours, extremes, range: Math.round((Math.max(...vals) - Math.min(...vals)) * 100) / 100 };
}
export const minTxt = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
