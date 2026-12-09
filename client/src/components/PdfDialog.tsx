import type { Trip } from '@shared/types';
import { Eye, FileDown, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { downloadFile } from '../api/client';
import { Button, Modal } from './ui';

const OPTIONS = [
  { key: 'maps', label: 'Mapas de cada dia', hint: 'Com os locais numerados e o trajeto' },
  { key: 'desc', label: 'Descrições e dicas das atividades' },
  { key: 'costs', label: 'Custos' },
  { key: 'hotels', label: 'Página de hospedagens', hint: 'Check-in/out, códigos de reserva e telefone' },
  { key: 'budget', label: 'Resumo do orçamento' },
  { key: 'checklist', label: 'Checklist (mala e pendências)' },
] as const;

type Key = (typeof OPTIONS)[number]['key'];

export function PdfDialog({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const [opts, setOpts] = useState<Record<Key, boolean>>({ maps: true, desc: true, costs: true, hotels: true, budget: false, checklist: false });
  const [loading, setLoading] = useState(false);
  const params = new URLSearchParams(Object.entries(opts).map(([k, v]) => [k, v ? '1' : '0']));

  async function download() {
    setLoading(true);
    try {
      params.set('origin', window.location.origin);
      await downloadFile(`/api/trips/${trip.id}/pdf?${params}`, 'roteiro.pdf');
      toast.success('PDF gerado! Envie para o celular (WhatsApp, Drive, e-mail…).');
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Modal
      title="Exportar roteiro em PDF"
      onClose={onClose}
      footer={
        <>
          <Button icon={Eye} onClick={() => window.open(`/trips/${trip.id}/print?${params}`, '_blank')}>
            Pré-visualizar
          </Button>
          <Button variant="primary" icon={FileDown} loading={loading} onClick={download}>
            {loading ? 'Gerando…' : 'Baixar PDF'}
          </Button>
        </>
      }
    >
      <div className="flex gap-3 rounded-xl bg-indigo-50 p-3 text-sm text-indigo-900">
        <Smartphone className="mt-0.5 h-5 w-5 shrink-0" />
        <p>
          O PDF tem formato de tela de celular. Cada atividade tem um botão <b>“Traçar rota”</b> que abre o Google Maps já roteirizando da sua localização atual até o local. A capa tem um índice
          clicável para pular direto para cada dia.
        </p>
      </div>
      <div className="mt-4 space-y-2">
        {OPTIONS.map((o) => (
          <label key={o.key} className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-indigo-600" checked={opts[o.key]} onChange={(e) => setOpts((p) => ({ ...p, [o.key]: e.target.checked }))} />
            <span className="text-sm">
              <span className="font-medium text-slate-800">{o.label}</span>
              {'hint' in o && o.hint && <span className="block text-xs text-slate-500">{o.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {loading && <p className="mt-3 text-xs text-slate-500">Montando as páginas e carregando os mapas — pode levar alguns segundos.</p>}
    </Modal>
  );
}
