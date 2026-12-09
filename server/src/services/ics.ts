import { googleDirectionsUrl } from '../../../shared/google.ts';
import type { TripFull } from '../../../shared/types.ts';
import { addDaysISO } from './trips.ts';

const pad = (n: number) => String(n).padStart(2, '0');

function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Data/hora "flutuante" (sem fuso): o celular interpreta no horário local de onde você estiver. */
function localStamp(date: string, minutes: number): string {
  const d = addDaysISO(date, Math.floor(minutes / 1440));
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${d.replace(/-/g, '')}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`;
}

/** Quebra linhas em até 75 octetos, como pede a RFC 5545. */
function fold(line: string): string {
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const b = Buffer.byteLength(ch);
    if (bytes + b > 74) {
      out.push(current);
      current = ' ';
      bytes = 1;
    }
    current += ch;
    bytes += b;
  }
  out.push(current);
  return out.join('\r\n');
}

export function buildIcs(full: TripFull): string {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Trip Planner//Roteiro//PT-BR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(full.trip.name)}`,
  ];

  for (const day of full.days) {
    if (!day.date) continue;

    if (day.wake_min != null) {
      const dep = (day.wake_min + day.prep_minutes) % 1440;
      lines.push(
        'BEGIN:VEVENT',
        `UID:wake-${day.id}@trip-planner.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${localStamp(day.date, day.wake_min)}`,
        `DTEND:${localStamp(day.date, day.wake_min + 10)}`,
        `SUMMARY:${esc(`⏰ Acordar — ${full.trip.name}`)}`,
        `DESCRIPTION:${esc(`Saída prevista: ${pad(Math.floor(dep / 60))}:${pad(dep % 60)}`)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        'DESCRIPTION:Hora de acordar',
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
      );
    }

    for (const a of day.activities) {
      if (a.start_min == null) continue;
      const route = googleDirectionsUrl(a, a.travel_mode);
      const description = [
        a.description,
        a.confirmation_code ? `Reserva: ${a.confirmation_code}` : null,
        a.url ? `Link: ${a.url}` : null,
        route ? `Rota: ${route}` : null,
      ]
        .filter(Boolean)
        .join('\n');
      const location = [a.place_name, a.address].filter(Boolean).join(', ');
      const leadMinutes = (a.travel_min ?? 0) + 10;

      lines.push(
        'BEGIN:VEVENT',
        `UID:activity-${a.id}@trip-planner.local`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${localStamp(day.date, a.start_min)}`,
        `DTEND:${localStamp(day.date, a.start_min + (a.duration_min || 60))}`,
        `SUMMARY:${esc(a.title)}`,
      );
      if (location) lines.push(`LOCATION:${esc(location)}`);
      if (a.lat != null && a.lng != null) lines.push(`GEO:${a.lat};${a.lng}`);
      if (description) lines.push(`DESCRIPTION:${esc(description)}`);
      if (route) lines.push(`URL:${route}`);
      lines.push(
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${esc(`Hora de sair para: ${a.title}`)}`,
        `TRIGGER:-PT${leadMinutes}M`,
        'END:VALARM',
        'END:VEVENT',
      );
    }
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
