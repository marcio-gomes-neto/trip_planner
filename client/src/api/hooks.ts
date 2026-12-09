import type { TripFull, TripSummary } from '@shared/types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { toast } from 'sonner';
import { api } from './client';

export function useTrips() {
  return useQuery({ queryKey: ['trips'], queryFn: () => api.get<TripSummary[]>('/trips') });
}

export function useTrip(id: number) {
  return useQuery({
    queryKey: ['trip', id],
    queryFn: () => api.get<TripFull>(`/trips/${id}`),
    enabled: Number.isFinite(id) && id > 0,
  });
}

function isTripFull(v: unknown): v is TripFull {
  return !!v && typeof v === 'object' && 'trip' in v && 'days' in v;
}

/**
 * Executa uma alteração na viagem. Quando a API devolve a viagem completa,
 * o cache é atualizado na hora; erros viram toast.
 */
export function useTripAction(tripId: number) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: (data) => {
      if (isTripFull(data)) qc.setQueryData(['trip', tripId], data);
      else void qc.invalidateQueries({ queryKey: ['trip', tripId] });
      void qc.invalidateQueries({ queryKey: ['trips'] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
    },
  });
  const { mutateAsync } = m;
  const run = useCallback(
    <T>(fn: () => Promise<T>): Promise<T | undefined> =>
      mutateAsync(fn as () => Promise<unknown>)
        .then((r) => r as T)
        .catch(() => undefined),
    [mutateAsync],
  );
  return { run, pending: m.isPending };
}
