import { createContext, type ReactNode, useCallback, useContext, useState } from 'react';
import { Button, Modal } from './ui';

export interface AskChoice<T> {
  label: string;
  value: T;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}

export interface AskOptions<T> {
  title: string;
  message?: ReactNode;
  choices: AskChoice<T>[];
}

type AskFn = <T>(opts: AskOptions<T>) => Promise<T | null>;

const AskContext = createContext<AskFn>(() => Promise.resolve(null));

interface Pending {
  opts: AskOptions<unknown>;
  resolve: (v: unknown) => void;
}

/** Diálogos de confirmação/escolha baseados em Promise. */
export function DialogProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);

  const ask = useCallback<AskFn>(
    <T,>(opts: AskOptions<T>) =>
      new Promise<T | null>((resolve) => {
        setPending({ opts: opts as AskOptions<unknown>, resolve: resolve as (v: unknown) => void });
      }),
    [],
  );

  const close = (value: unknown) => {
    pending?.resolve(value);
    setPending(null);
  };

  return (
    <AskContext.Provider value={ask}>
      {children}
      {pending && (
        <Modal
          title={pending.opts.title}
          size="sm"
          onClose={() => close(null)}
          footer={pending.opts.choices.map((c, i) => (
            <Button key={i} variant={c.variant ?? 'secondary'} onClick={() => close(c.value)} autoFocus={i === pending.opts.choices.length - 1}>
              {c.label}
            </Button>
          ))}
        >
          <div className="text-sm leading-relaxed text-slate-600">{pending.opts.message}</div>
        </Modal>
      )}
    </AskContext.Provider>
  );
}

export function useAsk(): AskFn {
  return useContext(AskContext);
}

export function useConfirm() {
  const ask = useAsk();
  return useCallback(
    async (title: string, message?: ReactNode, opts: { confirmLabel?: string; danger?: boolean } = {}) =>
      (await ask({
        title,
        message,
        choices: [
          { label: 'Cancelar', value: false, variant: 'ghost' },
          { label: opts.confirmLabel ?? 'Confirmar', value: true, variant: opts.danger ? 'danger' : 'primary' },
        ],
      })) === true,
    [ask],
  );
}
