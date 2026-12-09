import type { TripFull } from '@shared/types';
import { useQueryClient } from '@tanstack/react-query';
import { clsx } from 'clsx';
import {
  ArrowLeft,
  BedDouble,
  CalendarDays,
  CalendarPlus,
  Copy,
  Download,
  EllipsisVertical,
  FileDown,
  ListChecks,
  Map as MapIcon,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { NotFound } from '../App';
import { api, downloadFile } from '../api/client';
import { useTrip, useTripAction } from '../api/hooks';
import { AccommodationsTab } from '../components/AccommodationsTab';
import { BudgetTab } from '../components/BudgetTab';
import { ChecklistTab } from '../components/ChecklistTab';
import { DayView } from '../components/DayView';
import { useConfirm } from '../components/dialogs';
import { OverviewTab } from '../components/OverviewTab';
import { PdfDialog } from '../components/PdfDialog';
import { TripFormModal } from '../components/TripFormModal';
import { Button, FullPageSpinner, Menu } from '../components/ui';
import { dayColor } from '../lib/categories';
import { formatDateRange, formatDateShort, todayISO, tripStatus } from '../lib/time';

const TABS = [
  { id: 'roteiro', label: 'Roteiro', icon: CalendarDays },
  { id: 'mapa', label: 'Mapa geral', icon: MapIcon },
  { id: 'hospedagem', label: 'Hospedagem', icon: BedDouble },
  { id: 'orcamento', label: 'Orçamento', icon: Wallet },
  { id: 'checklist', label: 'Checklist', icon: ListChecks },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function TripPage() {
  const id = Number(useParams().id);
  const { data, isLoading, error } = useTrip(id);
  if (isLoading) return <FullPageSpinner />;
  if (error || !data) return <NotFound message={error ? (error as Error).message : 'Viagem não encontrada'} />;
  return <TripScreen full={data} />;
}

function TripScreen({ full }: { full: TripFull }) {
  const { trip, days } = full;
  const [sp, setSp] = useSearchParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { run } = useTripAction(trip.id);
  const [editingTrip, setEditingTrip] = useState(false);
  const [pdfOpen, setPdfOpen] = useState(false);

  const tab = (TABS.some((t) => t.id === sp.get('tab')) ? sp.get('tab') : 'roteiro') as TabId;
  const dayParam = Number(sp.get('day'));

  const selectedDay = useMemo(() => {
    const byParam = days.find((d) => d.id === dayParam);
    if (byParam) return byParam;
    const today = todayISO();
    return days.find((d) => d.date === today) ?? days[0] ?? null;
  }, [days, dayParam]);
  const dayIndex = selectedDay ? days.findIndex((d) => d.id === selectedDay.id) : -1;

  useEffect(() => {
    document.title = `${trip.name} · Planejador de Viagens`;
  }, [trip.name]);

  const go = (next: { tab?: TabId; day?: number | null }) => {
    const p = new URLSearchParams(sp);
    if (next.tab) p.set('tab', next.tab);
    if (next.day !== undefined) {
      if (next.day == null) p.delete('day');
      else p.set('day', String(next.day));
    }
    setSp(p, { replace: true });
  };

  async function addDay() {
    const res = await run(() => api.post<TripFull>(`/trips/${trip.id}/days`, {}));
    if (res?.created_id) {
      go({ tab: 'roteiro', day: res.created_id });
      toast.success('Dia adicionado');
    }
  }

  async function duplicateTrip() {
    try {
      const res = await api.post<{ id: number }>(`/trips/${trip.id}/duplicate`, {});
      await qc.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Viagem duplicada');
      navigate(`/trips/${res.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function deleteTrip() {
    const ok = await confirm('Excluir viagem', `Excluir "${trip.name}" com todos os dias, atividades e hospedagens? Não dá para desfazer — faça um backup antes, se quiser.`, {
      confirmLabel: 'Excluir viagem',
      danger: true,
    });
    if (!ok) return;
    try {
      await api.del(`/trips/${trip.id}`);
      qc.removeQueries({ queryKey: ['trip', trip.id] });
      await qc.invalidateQueries({ queryKey: ['trips'] });
      toast.success('Viagem excluída');
      navigate('/');
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const download = (path: string, name: string) => downloadFile(`/api/trips/${trip.id}/${path}`, name).catch((e: Error) => toast.error(e.message));
  const status = tripStatus(trip.start_date, trip.end_date);

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <Link to="/" className="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100" title="Minhas viagens">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div className="h-10 w-1.5 rounded-full" style={{ background: trip.color }} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-bold text-slate-900">{trip.name}</h1>
              <p className="truncate text-sm text-slate-500">
                {[trip.destination, formatDateRange(trip.start_date, trip.end_date), status.tone !== 'none' ? status.label : null].filter(Boolean).join(' · ')}
              </p>
            </div>
            <Button variant="primary" icon={FileDown} onClick={() => setPdfOpen(true)}>
              Exportar PDF
            </Button>
            <Menu
              trigger={EllipsisVertical}
              label="Opções da viagem"
              items={[
                { label: 'Editar viagem', icon: Pencil, onClick: () => setEditingTrip(true) },
                { label: 'Exportar para o calendário (.ics)', icon: CalendarPlus, onClick: () => void download('ics', 'roteiro.ics'), hint: 'Lembretes no celular para acordar e sair' },
                { label: 'Baixar backup (JSON)', icon: Download, onClick: () => void download('export', 'backup.json') },
                { label: 'Duplicar viagem', icon: Copy, onClick: () => void duplicateTrip() },
                'divider',
                { label: 'Excluir viagem', icon: Trash2, onClick: () => void deleteTrip(), danger: true },
              ]}
            />
          </div>
          <nav className="scroll-thin mt-3 -mb-px flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => go({ tab: t.id })}
                className={clsx(
                  'inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors',
                  tab === t.id ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-500 hover:text-slate-800',
                )}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5">
        {tab === 'roteiro' && (
          <div className="space-y-4">
            <div className="scroll-thin -mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
              {days.map((d, i) => {
                const active = selectedDay?.id === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => go({ day: d.id })}
                    className={clsx(
                      'relative min-w-[112px] shrink-0 overflow-hidden rounded-xl border px-3 py-2 text-left transition',
                      active ? 'border-indigo-500 bg-indigo-50 ring-1 ring-indigo-500' : 'border-slate-200 bg-white hover:border-slate-300',
                    )}
                  >
                    <span className="absolute inset-x-0 top-0 h-1" style={{ background: dayColor(i) }} />
                    <div className="text-[11px] font-semibold text-slate-500 uppercase">Dia {i + 1}</div>
                    <div className="text-sm font-semibold whitespace-nowrap text-slate-800">{d.date ? formatDateShort(d.date) : d.title || 'Sem data'}</div>
                    <div className="text-[11px] text-slate-500">
                      {d.activities.length} {d.activities.length === 1 ? 'atividade' : 'atividades'}
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => void addDay()}
                className="flex min-w-[96px] shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-500 hover:border-indigo-400 hover:text-indigo-600"
              >
                <Plus className="h-4 w-4" />
                Dia
              </button>
            </div>
            {selectedDay ? (
              <DayView key={selectedDay.id} full={full} day={selectedDay} index={dayIndex} onSelectDay={(dayId) => go({ day: dayId })} />
            ) : (
              <p className="text-sm text-slate-500">Nenhum dia. Clique em “+ Dia” para começar.</p>
            )}
          </div>
        )}
        {tab === 'mapa' && <OverviewTab full={full} onOpenDay={(dayId) => go({ tab: 'roteiro', day: dayId })} />}
        {tab === 'hospedagem' && <AccommodationsTab full={full} />}
        {tab === 'orcamento' && <BudgetTab full={full} />}
        {tab === 'checklist' && <ChecklistTab full={full} />}
      </main>

      {editingTrip && (
        <TripFormModal
          trip={trip}
          onClose={() => setEditingTrip(false)}
          onSaved={(updated) => {
            qc.setQueryData(['trip', trip.id], updated);
            void qc.invalidateQueries({ queryKey: ['trips'] });
            setEditingTrip(false);
            toast.success('Viagem atualizada');
          }}
        />
      )}
      {pdfOpen && <PdfDialog trip={trip} onClose={() => setPdfOpen(false)} />}
    </div>
  );
}
