import { googleDirectionsUrl } from '@shared/google';
import type { Accommodation, TripFull } from '@shared/types';
import { BedDouble, CalendarDays, ExternalLink, Navigation, Pencil, Phone, Plus, Ticket, Trash2, Wallet } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useTripAction } from '../api/hooks';
import { CURRENCIES, formatMoney, parseMoney, shortAddress } from '../lib/format';
import { diffDaysISO, formatDateShort } from '../lib/time';
import { useConfirm } from './dialogs';
import { PlaceField, type PlaceValue } from './PlaceField';
import { Button, Chip, EmptyState, Field, IconButton, inputCls, Modal } from './ui';

export function AccommodationsTab({ full }: { full: TripFull }) {
  const [editing, setEditing] = useState<Accommodation | 'new' | null>(null);
  const { run } = useTripAction(full.trip.id);
  const confirm = useConfirm();

  async function remove(h: Accommodation) {
    if (await confirm('Excluir hospedagem', `Excluir "${h.name}"? Os dias que saíam dela ficarão sem hospedagem.`, { confirmLabel: 'Excluir', danger: true })) {
      await run(() => api.del(`/accommodations/${h.id}`));
    }
  }

  const dayNumbers = (h: Accommodation) =>
    full.days.map((d, i) => (d.accommodation_id === h.id ? i + 1 : null)).filter((n): n is number => n != null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Cada dia começa na hospedagem escolhida — ela é usada para calcular o deslocamento até a primeira atividade.</p>
        <Button variant="primary" icon={Plus} onClick={() => setEditing('new')}>
          Adicionar hospedagem
        </Button>
      </div>

      {full.accommodations.length === 0 ? (
        <EmptyState icon={BedDouble} title="Nenhuma hospedagem cadastrada">
          Cadastre hotéis, Airbnbs ou casas de amigos com datas de check-in e check-out. Os dias são vinculados automaticamente pelas datas.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {full.accommodations.map((h) => {
            const route = googleDirectionsUrl(h);
            const nights = h.check_in_date && h.check_out_date ? diffDaysISO(h.check_in_date, h.check_out_date) : null;
            const days = dayNumbers(h);
            return (
              <div key={h.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-900 text-white">
                    <BedDouble className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-slate-900">{h.name}</h3>
                    {h.address && <p className="text-xs text-slate-500">{shortAddress(h.address, 4)}</p>}
                  </div>
                  <IconButton icon={Pencil} label="Editar" onClick={() => setEditing(h)} />
                  <IconButton icon={Trash2} label="Excluir" onClick={() => void remove(h)} className="hover:text-red-600" />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div className="rounded-lg bg-slate-50 p-2">
                    <div className="text-[11px] font-medium text-slate-500 uppercase">Check-in</div>
                    <div className="font-medium">{h.check_in_date ? formatDateShort(h.check_in_date) : '—'} {h.check_in_time ?? ''}</div>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2">
                    <div className="text-[11px] font-medium text-slate-500 uppercase">Check-out</div>
                    <div className="font-medium">{h.check_out_date ? formatDateShort(h.check_out_date) : '—'} {h.check_out_time ?? ''}</div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {nights != null && <Chip icon={CalendarDays}>{nights} {nights === 1 ? 'noite' : 'noites'}</Chip>}
                  {days.length > 0 && <Chip>Base dos dias {days.join(', ')}</Chip>}
                  {h.confirmation_code && <Chip icon={Ticket}>Reserva {h.confirmation_code}</Chip>}
                  {h.cost != null && <Chip icon={Wallet}>{formatMoney(h.cost, h.currency ?? full.trip.currency)}</Chip>}
                  {h.phone && (
                    <a href={`tel:${h.phone}`}>
                      <Chip icon={Phone}>{h.phone}</Chip>
                    </a>
                  )}
                  {h.url && (
                    <a href={h.url} target="_blank" rel="noreferrer">
                      <Chip icon={ExternalLink} className="bg-indigo-50 text-indigo-700">
                        Reserva / site
                      </Chip>
                    </a>
                  )}
                </div>
                {h.notes && <p className="mt-3 text-sm whitespace-pre-line text-slate-600">{h.notes}</p>}
                {route && (
                  <a href={route} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:underline">
                    <Navigation className="h-4 w-4" /> Rota no Google Maps
                  </a>
                )}
              </div>
            );
          })}
        </div>
      )}

      {editing && <AccommodationForm full={full} accommodation={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function AccommodationForm({ full, accommodation: h, onClose }: { full: TripFull; accommodation: Accommodation | null; onClose: () => void }) {
  const { trip } = full;
  const { run, pending } = useTripAction(trip.id);
  const [f, setF] = useState({
    name: h?.name ?? '',
    place: { place_name: h?.name ?? null, address: h?.address ?? null, lat: h?.lat ?? null, lng: h?.lng ?? null } as PlaceValue,
    check_in_date: h?.check_in_date ?? trip.start_date ?? '',
    check_in_time: h?.check_in_time ?? '15:00',
    check_out_date: h?.check_out_date ?? trip.end_date ?? '',
    check_out_time: h?.check_out_time ?? '11:00',
    confirmation_code: h?.confirmation_code ?? '',
    url: h?.url ?? '',
    phone: h?.phone ?? '',
    cost: h?.cost != null ? String(h.cost).replace('.', ',') : '',
    currency: h?.currency ?? trip.currency,
    notes: h?.notes ?? '',
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const bias = trip.dest_lat != null && trip.dest_lng != null ? { lat: trip.dest_lat, lng: trip.dest_lng } : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    const name = f.name.trim() || f.place.place_name?.trim();
    if (!name) {
      toast.error('Informe o nome da hospedagem');
      return;
    }
    const cost = parseMoney(f.cost);
    const payload = {
      name,
      address: f.place.address,
      lat: f.place.lat,
      lng: f.place.lng,
      check_in_date: f.check_in_date || null,
      check_in_time: f.check_in_time || null,
      check_out_date: f.check_out_date || null,
      check_out_time: f.check_out_time || null,
      confirmation_code: f.confirmation_code.trim() || null,
      url: f.url.trim() || null,
      phone: f.phone.trim() || null,
      cost,
      currency: cost != null ? f.currency : null,
      notes: f.notes.trim() || null,
    };
    const res = await run(() => (h ? api.patch(`/accommodations/${h.id}`, payload) : api.post(`/trips/${trip.id}/accommodations`, payload)));
    if (res) {
      toast.success(h ? 'Hospedagem atualizada' : 'Hospedagem adicionada');
      onClose();
    }
  }

  return (
    <Modal
      title={h ? 'Editar hospedagem' : 'Nova hospedagem'}
      size="lg"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="acc-form" loading={pending}>
            Salvar
          </Button>
        </>
      }
    >
      <form id="acc-form" onSubmit={submit} className="space-y-4">
        <div>
          <span className="mb-1 block text-xs font-medium text-slate-600">Local</span>
          <PlaceField
            value={f.place}
            bias={bias}
            autoFocus={!h}
            searchPlaceholder="Busque o hotel ou o endereço"
            onChange={(p) => setF((prev) => ({ ...prev, place: p, name: prev.name || p.place_name || '' }))}
          />
        </div>
        <Field label="Nome">
          <input className={inputCls} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="Ex.: Hotel Avenida Palace" />
        </Field>
        <div className="grid gap-3 sm:grid-cols-[1fr_120px_1fr_120px]">
          <Field label="Check-in">
            <input type="date" className={inputCls} value={f.check_in_date} onChange={(e) => set('check_in_date', e.target.value)} />
          </Field>
          <Field label="Hora">
            <input type="time" className={inputCls} value={f.check_in_time} onChange={(e) => set('check_in_time', e.target.value)} />
          </Field>
          <Field label="Check-out">
            <input type="date" className={inputCls} value={f.check_out_date} min={f.check_in_date || undefined} onChange={(e) => set('check_out_date', e.target.value)} />
          </Field>
          <Field label="Hora">
            <input type="time" className={inputCls} value={f.check_out_time} onChange={(e) => set('check_out_time', e.target.value)} />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Código da reserva">
            <input className={inputCls} value={f.confirmation_code} onChange={(e) => set('confirmation_code', e.target.value)} />
          </Field>
          <Field label="Telefone">
            <input className={inputCls} value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="+351 …" />
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
          <Field label="Custo total">
            <input className={inputCls} inputMode="decimal" value={f.cost} onChange={(e) => set('cost', e.target.value)} placeholder="0,00" />
          </Field>
          <Field label="Moeda">
            <select className={inputCls} value={f.currency} onChange={(e) => set('currency', e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Link da reserva">
          <input className={inputCls} value={f.url} onChange={(e) => set('url', e.target.value)} placeholder="https://…" />
        </Field>
        <Field label="Observações">
          <textarea className={inputCls} rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Senha do Wi-Fi, como pegar a chave, café da manhã incluso…" />
        </Field>
      </form>
    </Modal>
  );
}
