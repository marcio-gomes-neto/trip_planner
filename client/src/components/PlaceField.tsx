import type { GeoResult } from '@shared/types';
import { clsx } from 'clsx';
import { Crosshair, Link2, MapPin, Pencil, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { shortAddress } from '../lib/format';
import { PickerMap } from './PickerMap';
import { Button, inputCls, Spinner } from './ui';

export interface PlaceValue {
  place_name: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
}

export const emptyPlace: PlaceValue = { place_name: null, address: null, lat: null, lng: null };

type Mode = 'search' | 'map' | 'link';
type Bias = { lat: number; lng: number } | null | undefined;

interface Props {
  value: PlaceValue;
  onChange: (v: PlaceValue) => void;
  bias?: Bias;
  autoFocus?: boolean;
  searchPlaceholder?: string;
}

export function PlaceField({ value, onChange, bias, autoFocus, searchPlaceholder }: Props) {
  const hasPlace = value.lat != null || !!value.place_name;
  const [editing, setEditing] = useState(!hasPlace);
  const [mode, setMode] = useState<Mode>('search');

  if (!editing && hasPlace) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
        <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-indigo-100 text-indigo-600">
          <MapPin className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-800">{value.place_name || 'Local marcado'}</div>
          {value.address && <div className="text-xs text-slate-500">{shortAddress(value.address, 5)}</div>}
          {value.lat == null && <div className="mt-0.5 text-xs text-amber-600">Sem coordenadas — não aparece no mapa.</div>}
        </div>
        <div className="flex shrink-0 gap-1">
          <Button size="sm" variant="ghost" icon={Crosshair} onClick={() => { setMode('map'); setEditing(true); }}>
            Ajustar
          </Button>
          <Button size="sm" variant="ghost" icon={Pencil} onClick={() => { setMode('search'); setEditing(true); }}>
            Trocar
          </Button>
          <Button size="sm" variant="ghost" icon={X} onClick={() => { onChange(emptyPlace); setMode('search'); setEditing(true); }} title="Remover local" />
        </div>
      </div>
    );
  }

  const tabs: { id: Mode; label: string; icon: typeof Search }[] = [
    { id: 'search', label: 'Buscar', icon: Search },
    { id: 'map', label: 'Marcar no mapa', icon: Crosshair },
    { id: 'link', label: 'Link do Google Maps', icon: Link2 },
  ];

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex flex-wrap items-center gap-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMode(t.id)}
            className={clsx(
              'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium',
              mode === t.id ? 'bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200' : 'text-slate-500 hover:text-slate-800',
            )}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
        {hasPlace && (
          <button type="button" onClick={() => setEditing(false)} className="ml-auto text-xs text-slate-500 hover:text-slate-800">
            Cancelar
          </button>
        )}
      </div>

      {mode === 'search' && (
        <SearchBox
          bias={bias}
          autoFocus={autoFocus}
          placeholder={searchPlaceholder}
          onSelect={(r) => {
            onChange({ place_name: r.name, address: r.address || null, lat: r.lat, lng: r.lng });
            setEditing(false);
          }}
        />
      )}
      {mode === 'map' && <MapPick value={value} bias={bias} onChange={onChange} onDone={() => setEditing(false)} />}
      {mode === 'link' && (
        <LinkBox
          onResolved={(r) => {
            onChange({ place_name: r.name, address: r.address || null, lat: r.lat, lng: r.lng });
            setEditing(false);
          }}
        />
      )}
    </div>
  );
}

function SearchBox({ bias, onSelect, autoFocus, placeholder }: { bias: Bias; onSelect: (r: GeoResult) => void; autoFocus?: boolean; placeholder?: string }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState<GeoResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState('');
  const reqId = useRef(0);
  const biasLat = bias?.lat;
  const biasLng = bias?.lng;

  const search = useCallback(
    async (text: string) => {
      const t = text.trim();
      if (t.length < 3) {
        setResults([]);
        setSearched('');
        return;
      }
      const id = ++reqId.current;
      setLoading(true);
      try {
        const params = new URLSearchParams({ q: t });
        if (biasLat != null && biasLng != null) {
          params.set('lat', String(biasLat));
          params.set('lng', String(biasLng));
        }
        const r = await api.get<GeoResult[]>(`/geo/search?${params}`);
        if (id === reqId.current) {
          setResults(r);
          setSearched(t);
        }
      } catch (e) {
        if (id === reqId.current) toast.error((e as Error).message);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [biasLat, biasLng],
  );

  useEffect(() => {
    const t = setTimeout(() => void search(q), 550);
    return () => clearTimeout(t);
  }, [q, search]);

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          className={clsx(inputCls, 'pl-9')}
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void search(q);
            }
          }}
          placeholder={placeholder ?? 'Ex.: Torre Eiffel, Rua Augusta 100, Museu do Louvre…'}
        />
        {loading && <Spinner className="absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2" />}
      </div>
      {results.length > 0 && (
        <ul className="mt-2 max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 bg-white">
          {results.map((r, i) => (
            <li key={`${r.lat},${r.lng},${i}`}>
              <button type="button" onClick={() => onSelect(r)} className="flex w-full items-start gap-2.5 px-3 py-2 text-left hover:bg-indigo-50">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-indigo-500" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium text-slate-800">{r.name}</span>
                  {r.address && <span className="block truncate text-xs text-slate-500">{r.address}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!loading && searched && searched === q.trim() && results.length === 0 && (
        <p className="mt-2 text-xs text-slate-500">Nada encontrado. Tente outro termo, marque no mapa ou cole um link do Google Maps.</p>
      )}
    </div>
  );
}

function MapPick({ value, bias, onChange, onDone }: { value: PlaceValue; bias: Bias; onChange: (v: PlaceValue) => void; onDone: () => void }) {
  const [loading, setLoading] = useState(false);
  const coords = value.lat != null && value.lng != null ? { lat: value.lat, lng: value.lng } : null;
  const reqId = useRef(0);

  async function pick(lat: number, lng: number) {
    onChange({ ...value, lat, lng });
    const id = ++reqId.current;
    setLoading(true);
    try {
      const r = await api.get<GeoResult>(`/geo/reverse?lat=${lat}&lng=${lng}`);
      if (id === reqId.current) onChange({ place_name: value.place_name || r.name, address: r.address || null, lat, lng });
    } catch {
      /* mantém só as coordenadas */
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <PickerMap value={coords} center={bias} onPick={pick} className="h-64" />
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-xs text-slate-500">
          {loading ? 'Buscando endereço…' : coords ? value.place_name || shortAddress(value.address) || 'Ponto marcado' : 'Clique no mapa para marcar (arraste o marcador para ajustar).'}
        </span>
        <Button size="sm" variant="primary" disabled={!coords} onClick={onDone}>
          Usar este ponto
        </Button>
      </div>
    </div>
  );
}

function LinkBox({ onResolved }: { onResolved: (r: GeoResult) => void }) {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);

  async function resolve() {
    if (!url.trim()) return;
    setLoading(true);
    try {
      onResolved(await api.post<GeoResult>('/geo/resolve-link', { url: url.trim() }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <input
          className={inputCls}
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void resolve();
            }
          }}
          placeholder="https://maps.app.goo.gl/…"
        />
        <Button variant="primary" loading={loading} onClick={resolve}>
          Buscar
        </Button>
      </div>
      <p className="text-xs text-slate-500">No Google Maps, abra o lugar → Compartilhar → Copiar link, e cole aqui.</p>
    </div>
  );
}
