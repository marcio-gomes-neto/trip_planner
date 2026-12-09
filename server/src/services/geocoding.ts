import type { GeoResult } from '../../../shared/types.ts';
import { USER_AGENT } from '../config.ts';
import { HttpError } from '../http.ts';

/*
 * Busca de lugares usando serviços gratuitos do ecossistema OpenStreetMap:
 *  - Photon (komoot): busca rápida, boa para pontos turísticos.
 *  - Nominatim: endereço reverso (clique no mapa) e fallback da busca. Limite: 1 requisição/s.
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchJson<T>(url: string, timeout = 8000): Promise<T> {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8' },
    signal: AbortSignal.timeout(timeout),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${new URL(url).host}`);
  return (await res.json()) as T;
}

let nominatimNextSlot = 0;
async function nominatim<T>(pathAndQuery: string): Promise<T> {
  const now = Date.now();
  const wait = Math.max(0, nominatimNextSlot - now);
  nominatimNextSlot = Math.max(now, nominatimNextSlot) + 1100;
  if (wait) await sleep(wait);
  return fetchJson<T>(`https://nominatim.openstreetmap.org/${pathAndQuery}`);
}

interface PhotonFeature {
  geometry: { coordinates: [number, number] };
  properties: Record<string, string | undefined>;
}

interface NominatimResult {
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  type?: string;
}

function uniq(parts: (string | undefined | null)[]): string[] {
  const out: string[] = [];
  for (const p of parts) if (p && !out.includes(p)) out.push(p);
  return out;
}

function photonToResult(f: PhotonFeature): GeoResult {
  const p = f.properties;
  const street = [p.street, p.housenumber].filter(Boolean).join(', ');
  const city = p.city ?? p.town ?? p.village ?? p.locality;
  const name = p.name ?? (street || city || 'Local');
  const address = uniq([street, p.district, city, p.state, p.country])
    .filter((x) => x !== name)
    .join(', ');
  return { name, address, lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], kind: p.osm_value ?? null };
}

function nominatimToResult(r: NominatimResult): GeoResult {
  const first = r.display_name.split(',')[0].trim();
  const name = r.name || first;
  const address = r.display_name.startsWith(name) ? r.display_name.slice(name.length).replace(/^,\s*/, '') : r.display_name;
  return { name, address, lat: Number(r.lat), lng: Number(r.lon), kind: r.type ?? null };
}

/** Texto em alfabeto latino (com acentos)? */
const isLatin = (s: string | undefined) => !s || !/[^\p{Script=Latin}\p{N}\p{P}\p{S}\p{Z}]/u.test(s);

/**
 * O Photon não tem português: busca nomes locais ("Mosteiro dos Jerónimos") e,
 * quando o nome local não é latino (ex.: japonês), usa a versão em inglês.
 */
async function photonSearch(params: URLSearchParams): Promise<GeoResult[]> {
  const withLang = (lang: string) => {
    const p = new URLSearchParams(params);
    p.set('lang', lang);
    return fetchJson<{ features: PhotonFeature[] }>(`https://photon.komoot.io/api/?${p}`);
  };
  const [local, en] = await Promise.all([withLang('default'), withLang('en').catch(() => ({ features: [] as PhotonFeature[] }))]);
  const id = (f: PhotonFeature) => `${f.properties.osm_type}${f.properties.osm_id}`;
  const english = new Map(en.features.map((f) => [id(f), f]));
  return local.features.map((f) => {
    const p = f.properties;
    const latin = isLatin(p.name) && isLatin(p.city) && isLatin(p.street);
    return photonToResult(latin ? f : (english.get(id(f)) ?? f));
  });
}

export async function searchPlaces(q: string, lat?: number | null, lng?: number | null): Promise<GeoResult[]> {
  const params = new URLSearchParams({ q, limit: '8' });
  if (lat != null && lng != null) {
    params.set('lat', String(lat));
    params.set('lon', String(lng));
  }
  try {
    const results = await photonSearch(params);
    if (results.length) return results;
  } catch (e) {
    console.warn('[geo] Photon falhou, usando Nominatim:', (e as Error).message);
  }

  const np = new URLSearchParams({ q, format: 'jsonv2', limit: '8', 'accept-language': 'pt-BR' });
  if (lat != null && lng != null) {
    np.set('viewbox', `${lng - 0.6},${lat + 0.6},${lng + 0.6},${lat - 0.6}`);
  }
  try {
    const data = await nominatim<NominatimResult[]>(`search?${np}`);
    return data.map(nominatimToResult);
  } catch (e) {
    throw new HttpError(502, `Não foi possível buscar lugares agora (${(e as Error).message})`);
  }
}

export async function reverseGeocode(lat: number, lng: number): Promise<GeoResult> {
  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lng),
      format: 'jsonv2',
      zoom: '18',
      'accept-language': 'pt-BR',
    });
    const r = await nominatim<NominatimResult & { error?: string }>(`reverse?${params}`);
    if (r && !r.error && r.display_name) return { ...nominatimToResult(r), lat, lng };
  } catch (e) {
    console.warn('[geo] reverse Nominatim falhou:', (e as Error).message);
  }
  try {
    const data = await fetchJson<{ features: PhotonFeature[] }>(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}`);
    if (data.features[0]) return { ...photonToResult(data.features[0]), lat, lng };
  } catch {
    /* ignora */
  }
  return { name: `${lat.toFixed(5)}, ${lng.toFixed(5)}`, address: '', lat, lng };
}

// ---------- links do Google Maps ----------
const SHORT_HOSTS = ['maps.app.goo.gl', 'goo.gl', 'g.co'];
const isGoogleHost = (h: string) => /(^|\.)google\.[a-z.]{2,8}$/.test(h) || SHORT_HOSTS.includes(h);
const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

async function expandShortLink(url: URL): Promise<URL> {
  let current = url;
  for (let i = 0; i < 6 && SHORT_HOSTS.includes(current.hostname); i++) {
    const res = await fetch(current, {
      redirect: 'manual',
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(8000),
    });
    const loc = res.headers.get('location');
    if (loc) {
      const next = new URL(loc, current);
      if (!isGoogleHost(next.hostname)) break;
      current = next;
      continue;
    }
    // Algumas respostas trazem o link final no corpo da página.
    const body = await res.text();
    const m = body.match(/https:\/\/(?:www\.)?google\.[a-z.]+\/maps[^"'\s<>\\]*/);
    if (m) current = new URL(m[0].replace(/&amp;/g, '&'));
    break;
  }
  if (current.hostname.startsWith('consent.')) {
    const cont = current.searchParams.get('continue');
    if (cont) current = new URL(cont);
  }
  return current;
}

export async function resolveGoogleLink(input: string): Promise<GeoResult> {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new HttpError(400, 'Link inválido');
  }
  if (!isGoogleHost(url.hostname)) throw new HttpError(400, 'Cole um link do Google Maps');

  try {
    url = await expandShortLink(url);
  } catch {
    throw new HttpError(502, 'Não consegui abrir esse link curto do Google Maps');
  }

  const href = safeDecode(url.href);
  let lat: number | null = null;
  let lng: number | null = null;
  const patterns = [
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, // ponto exato do lugar
    /[?&](?:q|query|ll|destination|center|daddr|sll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/,
    /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/, // centro do mapa
  ];
  for (const re of patterns) {
    const m = href.match(re);
    if (m) {
      lat = Number(m[1]);
      lng = Number(m[2]);
      break;
    }
  }

  let name: string | null = null;
  const pm = url.pathname.match(/\/place\/([^/]+)/);
  if (pm) name = safeDecode(pm[1].replace(/\+/g, ' '));
  if (!name) {
    const q = url.searchParams.get('q') ?? url.searchParams.get('query');
    if (q && !/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/.test(q)) name = q;
  }

  if (lat == null || lng == null) {
    if (name) {
      const results = await searchPlaces(name);
      if (results[0]) return { ...results[0], name };
    }
    throw new HttpError(422, 'Não consegui extrair a localização desse link');
  }

  const rev = await reverseGeocode(lat, lng).catch(() => null);
  return { name: name ?? rev?.name ?? 'Local', address: rev?.address ?? '', lat, lng, kind: rev?.kind ?? null };
}
