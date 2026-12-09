import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export function hhmmToMin(v: string): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(v.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return h * 60 + mi;
}

export function minToHHMM(min: number | null | undefined): string {
  if (min == null) return '';
  const t = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** "09:30" ou "01:00 (+1)" quando passa da meia-noite */
export function formatTime(min: number | null | undefined): string {
  if (min == null) return '';
  const s = minToHHMM(min);
  return min >= 1440 ? `${s} (+1)` : s;
}

export function formatDuration(min: number | null | undefined): string {
  if (min == null) return '';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export function formatDelta(min: number): string {
  const sign = min >= 0 ? '+' : '−';
  return `${sign}${formatDuration(Math.abs(min))}`;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "Quarta-feira, 17 de março" */
export function formatDateLong(d: string): string {
  return cap(format(parseISO(d), "EEEE, d 'de' MMMM", { locale: ptBR }));
}

/** "Qua, 17/03" */
export function formatDateShort(d: string): string {
  return cap(format(parseISO(d), 'EEE, dd/MM', { locale: ptBR }));
}

/** "17 de mar." */
export function formatDateMedium(d: string): string {
  return format(parseISO(d), "d 'de' MMM", { locale: ptBR });
}

export function formatDateRange(start: string | null, end: string | null): string {
  if (!start) return '';
  const s = parseISO(start);
  if (!end || end === start) return format(s, "d 'de' MMMM 'de' yyyy", { locale: ptBR });
  const e = parseISO(end);
  if (s.getFullYear() !== e.getFullYear()) {
    return `${format(s, "d 'de' MMM 'de' yyyy", { locale: ptBR })} – ${format(e, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`;
  }
  if (s.getMonth() !== e.getMonth()) {
    return `${format(s, "d 'de' MMM", { locale: ptBR })} – ${format(e, "d 'de' MMM 'de' yyyy", { locale: ptBR })}`;
  }
  return `${format(s, 'd', { locale: ptBR })} – ${format(e, "d 'de' MMMM 'de' yyyy", { locale: ptBR })}`;
}

export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function daysUntil(d: string): number {
  return differenceInCalendarDays(parseISO(d), new Date());
}

export function addDaysISO(d: string, n: number): string {
  return format(addDays(parseISO(d), n), 'yyyy-MM-dd');
}

export function diffDaysISO(from: string, to: string): number {
  return differenceInCalendarDays(parseISO(to), parseISO(from));
}

/** Situação da viagem em relação a hoje */
export function tripStatus(start: string | null, end: string | null): { label: string; tone: 'future' | 'now' | 'past' | 'none' } {
  if (!start) return { label: 'Sem datas', tone: 'none' };
  const until = daysUntil(start);
  const untilEnd = daysUntil(end ?? start);
  if (until > 1) return { label: `Faltam ${until} dias`, tone: 'future' };
  if (until === 1) return { label: 'Começa amanhã!', tone: 'future' };
  if (until <= 0 && untilEnd >= 0) return { label: `Em andamento · dia ${1 - until}`, tone: 'now' };
  return { label: 'Concluída', tone: 'past' };
}
