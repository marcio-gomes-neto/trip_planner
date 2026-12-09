import type { TripSummary } from '@shared/types';
import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import { CalendarDays, MapPin, Plane, Plus, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useTrips } from '../api/hooks';
import { TripFormModal } from '../components/TripFormModal';
import { Button, EmptyState, Spinner } from '../components/ui';
import { formatDateRange, todayISO, tripStatus } from '../lib/time';

export default function TripsPage() {
  const { data, isLoading, error } = useTrips();
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const groups = useMemo(() => {
    const today = todayISO();
    const list = data ?? [];
    const upcoming = list.filter((t) => t.start_date && (t.end_date ?? t.start_date) >= today).sort((a, b) => a.start_date!.localeCompare(b.start_date!));
    const undated = list.filter((t) => !t.start_date);
    const past = list.filter((t) => t.start_date && (t.end_date ?? t.start_date) < today).sort((a, b) => b.start_date!.localeCompare(a.start_date!));
    return { upcoming, undated, past };
  }, [data]);

  async function handleImport(file: File) {
    try {
      const json = JSON.parse(await file.text());
      const res = await api.post<{ id: number }>('/trips/import', json);
      await qc.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Viagem importada!');
      navigate(`/trips/${res.id}`);
    } catch (e) {
      toast.error(e instanceof SyntaxError ? 'Arquivo não é um JSON válido' : (e as Error).message);
    }
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-5">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Plane className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <h1 className="text-xl font-bold text-slate-900">Minhas viagens</h1>
            <p className="text-sm text-slate-500">Planeje dia a dia e leve o roteiro no celular.</p>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleImport(file);
              e.target.value = '';
            }}
          />
          <Button icon={Upload} onClick={() => fileRef.current?.click()}>
            Importar backup
          </Button>
          <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
            Nova viagem
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-4 py-8">
        {isLoading && (
          <div className="grid place-items-center py-20">
            <Spinner className="h-8 w-8" />
          </div>
        )}
        {error && <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{(error as Error).message}</p>}
        {data && data.length === 0 && (
          <EmptyState
            icon={Plane}
            title="Nenhuma viagem ainda"
            action={
              <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
                Criar minha primeira viagem
              </Button>
            }
          >
            Cadastre uma viagem, adicione os dias e as atividades de cada dia. No final, exporte um PDF bonito com botões de rota para o Google Maps.
          </EmptyState>
        )}
        <TripGroup title="Próximas e em andamento" trips={groups.upcoming} />
        <TripGroup title="Sem data definida" trips={groups.undated} />
        <TripGroup title="Viagens passadas" trips={groups.past} muted />
      </main>

      {creating && (
        <TripFormModal
          onClose={() => setCreating(false)}
          onSaved={(full) => {
            void qc.invalidateQueries({ queryKey: ['trips'] });
            qc.setQueryData(['trip', full.trip.id], full);
            navigate(`/trips/${full.trip.id}`);
          }}
        />
      )}
    </div>
  );
}

function TripGroup({ title, trips, muted }: { title: string; trips: TripSummary[]; muted?: boolean }) {
  if (trips.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">{title}</h2>
      <div className={clsx('grid gap-4 sm:grid-cols-2 lg:grid-cols-3', muted && 'opacity-80')}>
        {trips.map((t) => (
          <TripCard key={t.id} trip={t} />
        ))}
      </div>
    </section>
  );
}

function TripCard({ trip }: { trip: TripSummary }) {
  const status = tripStatus(trip.start_date, trip.end_date);
  return (
    <Link to={`/trips/${trip.id}`} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="relative h-24 p-4 text-white" style={{ background: `linear-gradient(135deg, ${trip.color}, color-mix(in srgb, ${trip.color} 60%, #000))` }}>
        <Plane className="absolute right-4 bottom-3 h-12 w-12 opacity-15" />
        <span
          className={clsx(
            'inline-block rounded-full px-2 py-0.5 text-xs font-semibold',
            status.tone === 'now' ? 'bg-emerald-400 text-emerald-950' : 'bg-white/20 text-white',
          )}
        >
          {status.label}
        </span>
        <h3 className="mt-2 truncate text-lg font-bold">{trip.name}</h3>
      </div>
      <div className="space-y-1.5 p-4 text-sm text-slate-600">
        {trip.destination && (
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-slate-400" /> {trip.destination}
          </div>
        )}
        {trip.start_date && (
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-slate-400" /> {formatDateRange(trip.start_date, trip.end_date)}
          </div>
        )}
        <div className="pt-1 text-xs text-slate-500">
          {trip.day_count} {trip.day_count === 1 ? 'dia' : 'dias'} · {trip.activity_count} {trip.activity_count === 1 ? 'atividade' : 'atividades'}
        </div>
      </div>
    </Link>
  );
}
