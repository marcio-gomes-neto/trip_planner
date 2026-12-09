import type { ChecklistCategory, ChecklistItem, TripFull } from '@shared/types';
import { clsx } from 'clsx';
import { ClipboardList, Luggage, Plus, Sparkles, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';
import { api } from '../api/client';
import { useTripAction } from '../api/hooks';
import { Button, inputCls } from './ui';

const SUGGESTIONS: Record<ChecklistCategory, string[]> = {
  packing: [
    'Passaporte / RG',
    'Cartões e um pouco de dinheiro local',
    'Carregador de celular',
    'Adaptador de tomada',
    'Power bank',
    'Remédios de uso pessoal',
    'Roupas para o clima do destino',
    'Calçado confortável para caminhar',
    'Óculos de sol e protetor solar',
    'Itens de higiene',
    'Fone de ouvido',
    'Guarda-chuva / capa de chuva',
  ],
  todo: [
    'Contratar seguro viagem',
    'Avisar o banco / ativar cartão para uso no exterior',
    'Comprar chip ou eSIM internacional',
    'Conferir passaporte, visto e vacinas',
    'Confirmar hospedagens',
    'Comprar ingressos com antecedência',
    'Fazer check-in online do voo',
    'Baixar mapas offline no Google Maps',
    'Exportar o roteiro em PDF e salvar no celular',
    'Combinar transporte até o aeroporto',
  ],
};

export function ChecklistTab({ full }: { full: TripFull }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <ChecklistColumn full={full} category="packing" title="Mala" icon={Luggage} />
      <ChecklistColumn full={full} category="todo" title="Antes de viajar" icon={ClipboardList} />
    </div>
  );
}

function ChecklistColumn({ full, category, title, icon: Icon }: { full: TripFull; category: ChecklistCategory; title: string; icon: typeof Luggage }) {
  const { run } = useTripAction(full.trip.id);
  const [text, setText] = useState('');
  const items = full.checklist.filter((i) => i.category === category);
  const done = items.filter((i) => i.done).length;
  const missing = SUGGESTIONS[category].filter((s) => !items.some((i) => i.text.toLowerCase() === s.toLowerCase()));

  async function add(e: FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    const res = await run(() => api.post(`/trips/${full.trip.id}/checklist`, { items: [{ text: t, category }] }));
    if (res) setText('');
  }

  async function addSuggestions() {
    const res = await run(() => api.post(`/trips/${full.trip.id}/checklist`, { items: missing.map((t) => ({ text: t, category })) }));
    if (res) toast.success(`${missing.length} itens adicionados`);
  }

  const toggle = (item: ChecklistItem) => run(() => api.patch(`/checklist/${item.id}`, { done: !item.done }));

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center gap-2">
        <Icon className="h-5 w-5 text-indigo-500" />
        <h3 className="flex-1 font-semibold text-slate-800">{title}</h3>
        <span className="text-xs text-slate-500">
          {done}/{items.length}
        </span>
      </div>
      {items.length > 0 && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}

      <form onSubmit={add} className="mt-4 flex gap-2">
        <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="Adicionar item…" />
        <Button type="submit" variant="primary" icon={Plus} disabled={!text.trim()}>
          Adicionar
        </Button>
      </form>

      <ul className="mt-3 divide-y divide-slate-100">
        {items.map((item) => (
          <li key={item.id} className="group flex items-center gap-3 py-2">
            <input type="checkbox" checked={item.done} onChange={() => void toggle(item)} className="h-4 w-4 rounded accent-emerald-600" />
            <span className={clsx('flex-1 text-sm', item.done ? 'text-slate-400 line-through' : 'text-slate-700')}>{item.text}</span>
            <button
              type="button"
              onClick={() => void run(() => api.del(`/checklist/${item.id}`))}
              className="text-slate-300 opacity-0 group-hover:opacity-100 hover:text-red-500"
              aria-label="Remover item"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>

      {missing.length > 0 && (
        <Button variant="ghost" size="sm" icon={Sparkles} className="mt-3" onClick={addSuggestions}>
          {items.length === 0 ? `Começar com ${missing.length} sugestões` : `Adicionar sugestões que faltam (${missing.length})`}
        </Button>
      )}
    </section>
  );
}
