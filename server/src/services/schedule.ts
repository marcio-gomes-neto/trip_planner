import type { TimeScope } from '../../../shared/types.ts';
import { run, transaction } from '../db.ts';
import { HttpError } from '../http.ts';
import { getAccommodation, getActivities, getDay, requireDay } from '../repo.ts';
import { estimateLeg, type Point } from './routing.ts';

const roundUp5 = (m: number) => Math.ceil(m / 5) * 5;

/**
 * Recalcula o deslocamento até cada atividade do dia (a partir da hospedagem do dia
 * ou da atividade anterior com localização).
 */
export async function recomputeTravel(dayId: number): Promise<void> {
  const day = getDay(dayId);
  if (!day) return;
  const acts = getActivities(dayId);
  const hotel = day.accommodation_id ? getAccommodation(day.accommodation_id) : undefined;
  let prev: Point | null = hotel && hotel.lat != null && hotel.lng != null ? { lat: hotel.lat, lng: hotel.lng } : null;

  for (const a of acts) {
    const here: Point | null = a.lat != null && a.lng != null ? { lat: a.lat, lng: a.lng } : null;
    if (here && prev) {
      const leg = await estimateLeg(prev, here, a.travel_mode);
      if (a.travel_manual) {
        // Tempo digitado pelo usuário: só atualiza distância e traçado do mapa.
        if (leg.distance_m !== a.travel_distance_m || leg.geometry !== a.travel_geometry) {
          run('UPDATE activities SET travel_distance_m = ?, travel_geometry = ? WHERE id = ?', leg.distance_m, leg.geometry, a.id);
        }
      } else if (
        leg.minutes !== a.travel_min ||
        leg.distance_m !== a.travel_distance_m ||
        leg.geometry !== a.travel_geometry ||
        leg.approx !== a.travel_approx
      ) {
        run(
          'UPDATE activities SET travel_min = ?, travel_distance_m = ?, travel_geometry = ?, travel_approx = ? WHERE id = ?',
          leg.minutes,
          leg.distance_m,
          leg.geometry,
          leg.approx,
          a.id,
        );
      }
    } else if (!a.travel_manual && (a.travel_min != null || a.travel_geometry != null || a.travel_distance_m != null)) {
      run(
        'UPDATE activities SET travel_min = NULL, travel_distance_m = NULL, travel_geometry = NULL, travel_approx = 0 WHERE id = ?',
        a.id,
      );
    } else if (a.travel_manual && (a.travel_geometry != null || a.travel_distance_m != null) && !(here && prev)) {
      run('UPDATE activities SET travel_distance_m = NULL, travel_geometry = NULL WHERE id = ?', a.id);
    }
    if (here) prev = here;
  }
}

/** Desloca o horário de uma atividade (ou dela e de todas as seguintes) em `delta` minutos. */
export function shiftActivities(dayId: number, activityId: number, delta: number, scope: TimeScope): void {
  const acts = getActivities(dayId);
  const idx = acts.findIndex((a) => a.id === activityId);
  if (idx < 0) throw new HttpError(404, 'Atividade não encontrada neste dia');
  const targets = scope === 'one' ? [acts[idx]] : acts.slice(idx);
  transaction(() => {
    for (const a of targets) {
      if (a.start_min != null) run('UPDATE activities SET start_min = ? WHERE id = ?', Math.max(0, a.start_min + delta), a.id);
    }
  });
}

/** Desloca todas as atividades do dia (usado quando muda o horário de acordar). */
export function shiftWholeDay(dayId: number, delta: number): void {
  transaction(() => {
    for (const a of getActivities(dayId)) {
      if (a.start_min != null) run('UPDATE activities SET start_min = ? WHERE id = ?', Math.max(0, a.start_min + delta), a.id);
    }
  });
}

/**
 * "Encaixa" os horários em sequência: cada atividade começa quando a anterior termina
 * + o tempo de deslocamento (arredondado para múltiplos de 5 min).
 * Sem `fromId`: começa pela saída do dia (acordar + preparo).
 * Com `fromId`: mantém essa atividade e reorganiza as seguintes.
 */
export function packDay(dayId: number, fromId: number | null): void {
  const day = requireDay(dayId);
  const acts = getActivities(dayId);
  if (acts.length === 0) return;

  let i0: number;
  let cursor: number;
  if (fromId == null) {
    if (day.wake_min != null) {
      cursor = day.wake_min + day.prep_minutes;
      i0 = 0;
    } else {
      const first = acts.findIndex((a) => a.start_min != null);
      if (first < 0) throw new HttpError(400, 'Defina o horário de acordar ou o horário da primeira atividade');
      cursor = acts[first].start_min! + (acts[first].duration_min ?? 0);
      i0 = first + 1;
    }
  } else {
    const idx = acts.findIndex((a) => a.id === fromId);
    if (idx < 0) throw new HttpError(404, 'Atividade não encontrada neste dia');
    const a = acts[idx];
    if (a.start_min == null) throw new HttpError(400, 'Essa atividade precisa ter um horário de início');
    cursor = a.start_min + (a.duration_min ?? 0);
    i0 = idx + 1;
  }

  transaction(() => {
    for (let i = i0; i < acts.length; i++) {
      const a = acts[i];
      const start = roundUp5(cursor + (a.travel_min ?? 0));
      run('UPDATE activities SET start_min = ? WHERE id = ?', start, a.id);
      cursor = start + (a.duration_min ?? 0);
    }
  });
}

/** Reordena as atividades pelo horário de início (sem horário vão para o fim). */
export function sortByTime(dayId: number): void {
  const acts = getActivities(dayId);
  const sorted = [...acts].sort((a, b) => {
    const sa = a.start_min ?? Number.POSITIVE_INFINITY;
    const sb = b.start_min ?? Number.POSITIVE_INFINITY;
    return sa - sb || a.position - b.position;
  });
  transaction(() => sorted.forEach((a, i) => run('UPDATE activities SET position = ? WHERE id = ?', i, a.id)));
}
