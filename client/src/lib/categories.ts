import type { Category, TravelMode } from '@shared/types';
import {
  Bike,
  Car,
  Coffee,
  Footprints,
  Landmark,
  type LucideIcon,
  MapPin,
  Palette,
  ShoppingBag,
  Ticket,
  TrainFront,
  TramFront,
  Trees,
  UtensilsCrossed,
  Wine,
} from 'lucide-react';

export const CATEGORIES: Record<Category, { label: string; color: string; icon: LucideIcon }> = {
  attraction: { label: 'Atração', color: '#2563eb', icon: Landmark },
  museum: { label: 'Museu', color: '#7c3aed', icon: Palette },
  food: { label: 'Restaurante', color: '#ea580c', icon: UtensilsCrossed },
  cafe: { label: 'Café', color: '#a16207', icon: Coffee },
  nightlife: { label: 'Vida noturna', color: '#db2777', icon: Wine },
  shopping: { label: 'Compras', color: '#0891b2', icon: ShoppingBag },
  nature: { label: 'Natureza', color: '#16a34a', icon: Trees },
  transport: { label: 'Transporte', color: '#475569', icon: TrainFront },
  event: { label: 'Evento / show', color: '#dc2626', icon: Ticket },
  other: { label: 'Outro', color: '#64748b', icon: MapPin },
};

export const CATEGORY_LIST = Object.entries(CATEGORIES) as [Category, (typeof CATEGORIES)[Category]][];

export const TRAVEL_MODES: Record<TravelMode, { label: string; short: string; icon: LucideIcon; color: string }> = {
  walking: { label: 'A pé', short: 'a pé', icon: Footprints, color: '#2563eb' },
  driving: { label: 'Carro / táxi / app', short: 'de carro', icon: Car, color: '#334155' },
  transit: { label: 'Transporte público', short: 'de transporte público', icon: TramFront, color: '#9333ea' },
  bicycling: { label: 'Bicicleta', short: 'de bicicleta', icon: Bike, color: '#16a34a' },
};

export const TRAVEL_MODE_LIST = Object.entries(TRAVEL_MODES) as [TravelMode, (typeof TRAVEL_MODES)[TravelMode]][];

/** Cores usadas para diferenciar os dias no mapa geral */
export const DAY_COLORS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#db2777', '#65a30d', '#4f46e5', '#b45309', '#0f766e', '#be123c'];
export const dayColor = (index: number) => DAY_COLORS[index % DAY_COLORS.length];
