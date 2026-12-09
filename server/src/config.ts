import path from 'node:path';

// API_PORT (e não PORT) para não colidir com ferramentas que definem PORT para o frontend.
export const PORT = Number(process.env.API_PORT ?? 3001);
export const HOST = process.env.API_HOST ?? '127.0.0.1';
export const ROOT_DIR = path.resolve(import.meta.dirname, '../..');
export const CLIENT_DIST = path.join(ROOT_DIR, 'client', 'dist');
export const DB_PATH = process.env.DB_PATH ?? path.join(ROOT_DIR, 'data', 'trip-planner.db');

/** Identificação enviada aos serviços gratuitos de mapas (exigência das políticas de uso). */
export const USER_AGENT = 'TripPlannerLocal/0.1 (personal single-user trip planner)';
