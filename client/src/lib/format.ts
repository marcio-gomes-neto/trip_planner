export const CURRENCIES = [
  'BRL',
  'USD',
  'EUR',
  'GBP',
  'ARS',
  'CLP',
  'UYU',
  'PYG',
  'COP',
  'PEN',
  'MXN',
  'CAD',
  'AUD',
  'NZD',
  'JPY',
  'CNY',
  'KRW',
  'THB',
  'CHF',
  'ZAR',
  'AED',
  'TRY',
];

export function formatMoney(v: number, currency: string): string {
  const whole = Math.abs(v % 1) < 0.005;
  try {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency,
      minimumFractionDigits: whole ? 0 : 2,
      maximumFractionDigits: whole ? 0 : 2,
    }).format(v);
  } catch {
    return `${currency} ${v.toFixed(2)}`;
  }
}

export function parseMoney(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const normalized = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  const n = Number(normalized.replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function formatDistance(m: number | null | undefined): string {
  if (m == null) return '';
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} km`;
}

/** Soma valores agrupando por moeda */
export function sumByCurrency(items: { cost: number | null; currency: string | null }[], fallback: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const it of items) {
    if (it.cost == null) continue;
    const cur = it.currency ?? fallback;
    out.set(cur, (out.get(cur) ?? 0) + it.cost);
  }
  return out;
}

export function formatTotals(totals: Map<string, number>): string {
  return [...totals.entries()].map(([c, v]) => formatMoney(v, c)).join(' + ');
}

export function esc(s: string | null | undefined): string {
  return (s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Endereços do OSM podem ser enormes: mantém só as primeiras partes. */
export function shortAddress(address: string | null | undefined, parts = 3): string {
  if (!address) return '';
  return address
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .slice(0, parts)
    .join(', ');
}

export const TRIP_COLORS = ['#4f46e5', '#2563eb', '#0891b2', '#059669', '#65a30d', '#d97706', '#ea580c', '#dc2626', '#db2777', '#9333ea', '#475569'];
