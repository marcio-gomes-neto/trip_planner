import type { Category, TripFull } from '@shared/types';
import { BedDouble, Wallet } from 'lucide-react';
import { useMemo } from 'react';
import { CATEGORIES, dayColor } from '../lib/categories';
import { formatMoney, formatTotals, sumByCurrency } from '../lib/format';
import { formatDateShort } from '../lib/time';
import { EmptyState } from './ui';

export function BudgetTab({ full }: { full: TripFull }) {
  const { trip } = full;
  const cur = trip.currency;

  const data = useMemo(() => {
    const acts = full.days.flatMap((d) => d.activities);
    const all = [...acts, ...full.accommodations];
    const total = sumByCurrency(all, cur);
    const byCategory = new Map<Category, Map<string, number>>();
    for (const a of acts) {
      if (a.cost == null) continue;
      const m = byCategory.get(a.category) ?? new Map<string, number>();
      const c = a.currency ?? cur;
      m.set(c, (m.get(c) ?? 0) + a.cost);
      byCategory.set(a.category, m);
    }
    const lodging = sumByCurrency(full.accommodations, cur);
    const byDay = full.days.map((d) => sumByCurrency(d.activities, cur));
    const mainTotal = total.get(cur) ?? 0;
    const maxCat = Math.max(1, ...[...byCategory.values()].map((m) => m.get(cur) ?? 0), lodging.get(cur) ?? 0);
    return { total, byCategory, lodging, byDay, mainTotal, maxCat };
  }, [full, cur]);

  if (data.total.size === 0) {
    return (
      <EmptyState icon={Wallet} title="Nenhum custo cadastrado">
        Informe o custo estimado nas atividades e hospedagens para acompanhar o orçamento da viagem{trip.budget ? ` (${formatMoney(trip.budget, cur)})` : ''}.
      </EmptyState>
    );
  }

  const pct = trip.budget ? Math.min(100, (data.mainTotal / trip.budget) * 100) : null;
  const over = trip.budget != null && data.mainTotal > trip.budget;
  const otherCurrencies = [...data.total.keys()].filter((c) => c !== cur);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-500">Total estimado</h3>
          <div className="mt-1 text-3xl font-bold text-slate-900">{formatTotals(data.total)}</div>
          {trip.budget != null && pct != null && (
            <div className="mt-4">
              <div className="flex justify-between text-xs text-slate-500">
                <span>Orçamento: {formatMoney(trip.budget, cur)}</span>
                <span className={over ? 'font-semibold text-red-600' : ''}>
                  {over ? `Estourou ${formatMoney(data.mainTotal - trip.budget, cur)}` : `Sobram ${formatMoney(trip.budget - data.mainTotal, cur)}`}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${over ? 'bg-red-500' : pct > 85 ? 'bg-amber-500' : 'bg-emerald-500'}`} style={{ width: `${pct}%` }} />
              </div>
              {otherCurrencies.length > 0 && (
                <p className="mt-2 text-xs text-slate-500">Valores em {otherCurrencies.join(', ')} não entram na comparação com o orçamento.</p>
              )}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-3 text-sm font-semibold text-slate-700">Por categoria</h3>
          <div className="space-y-3">
            {data.lodging.size > 0 && <Bar icon={BedDouble} label="Hospedagem" color="#0f172a" totals={data.lodging} cur={cur} max={data.maxCat} />}
            {[...data.byCategory.entries()]
              .sort((a, b) => (b[1].get(cur) ?? 0) - (a[1].get(cur) ?? 0))
              .map(([cat, totals]) => (
                <Bar key={cat} icon={CATEGORIES[cat].icon} label={CATEGORIES[cat].label} color={CATEGORIES[cat].color} totals={totals} cur={cur} max={data.maxCat} />
              ))}
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold text-slate-700">Por dia (atividades)</h3>
        <ul className="divide-y divide-slate-100">
          {full.days.map((d, i) => (
            <li key={d.id} className="flex items-center gap-3 py-2 text-sm">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs font-bold text-white" style={{ background: dayColor(i) }}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-slate-600">
                {d.date ? formatDateShort(d.date) : `Dia ${i + 1}`}
                {d.title ? ` — ${d.title}` : ''}
              </span>
              <span className="font-medium text-slate-800">{data.byDay[i].size ? formatTotals(data.byDay[i]) : '—'}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Bar({ icon: Icon, label, color, totals, cur, max }: { icon: typeof Wallet; label: string; color: string; totals: Map<string, number>; cur: string; max: number }) {
  const main = totals.get(cur) ?? 0;
  return (
    <div>
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 text-slate-700">
          <Icon className="h-4 w-4" style={{ color }} /> {label}
        </span>
        <span className="font-medium text-slate-800">{formatTotals(totals)}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, (main / max) * 100)}%`, background: color }} />
      </div>
    </div>
  );
}
