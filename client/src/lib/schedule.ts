import type { Activity, Day } from '@shared/types';

export interface ActivityTiming {
  /** Horário estimado de chegada (saída anterior + deslocamento) */
  arrival: number | null;
  /** Horário de término (início ou chegada + duração) */
  end: number | null;
  /** Minutos de atraso previstos (chega depois do horário marcado) */
  conflict: number;
  /** Minutos livres antes de começar */
  free: number;
}

export function departureMin(day: Pick<Day, 'wake_min' | 'prep_minutes'>): number | null {
  return day.wake_min != null ? day.wake_min + day.prep_minutes : null;
}

/** Analisa a sequência do dia: chegadas, conflitos de horário e folgas. */
export function analyzeDay(day: Pick<Day, 'wake_min' | 'prep_minutes'>, acts: Activity[]): Map<number, ActivityTiming> {
  const out = new Map<number, ActivityTiming>();
  let prevEnd = departureMin(day);
  for (const a of acts) {
    const arrival = prevEnd != null ? prevEnd + (a.travel_min ?? 0) : null;
    let conflict = 0;
    let free = 0;
    if (a.start_min != null && arrival != null) {
      const diff = a.start_min - arrival;
      if (diff < 0) conflict = -diff;
      else free = diff;
    }
    const start = a.start_min ?? arrival;
    const end = start != null ? start + (a.duration_min ?? 0) : null;
    out.set(a.id, { arrival, end, conflict, free });
    prevEnd = end ?? prevEnd;
  }
  return out;
}

export function dayTimeSpan(acts: Activity[]): { first: number | null; last: number | null } {
  const timed = acts.filter((a) => a.start_min != null);
  if (!timed.length) return { first: null, last: null };
  const first = Math.min(...timed.map((a) => a.start_min!));
  const last = Math.max(...timed.map((a) => a.start_min! + (a.duration_min ?? 0)));
  return { first, last };
}
