import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { DB_PATH } from './config.ts';

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

const MIGRATIONS: string[] = [
  `
  CREATE TABLE trips (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    destination TEXT,
    dest_lat REAL,
    dest_lng REAL,
    start_date TEXT,
    end_date TEXT,
    currency TEXT NOT NULL DEFAULT 'BRL',
    budget REAL,
    notes TEXT,
    color TEXT NOT NULL DEFAULT '#4f46e5',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE accommodations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    address TEXT,
    lat REAL,
    lng REAL,
    check_in_date TEXT,
    check_in_time TEXT,
    check_out_date TEXT,
    check_out_time TEXT,
    confirmation_code TEXT,
    url TEXT,
    phone TEXT,
    cost REAL,
    currency TEXT,
    notes TEXT
  );
  CREATE INDEX idx_accommodations_trip ON accommodations(trip_id);

  CREATE TABLE days (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    date TEXT,
    title TEXT,
    wake_min INTEGER,
    prep_minutes INTEGER NOT NULL DEFAULT 45,
    accommodation_id INTEGER REFERENCES accommodations(id) ON DELETE SET NULL,
    notes TEXT,
    position INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_days_trip ON days(trip_id);

  CREATE TABLE activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day_id INTEGER NOT NULL REFERENCES days(id) ON DELETE CASCADE,
    position INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'attraction',
    start_min INTEGER,
    duration_min INTEGER,
    place_name TEXT,
    address TEXT,
    lat REAL,
    lng REAL,
    description TEXT,
    cost REAL,
    currency TEXT,
    confirmation_code TEXT,
    url TEXT,
    travel_mode TEXT NOT NULL DEFAULT 'walking',
    travel_min INTEGER,
    travel_distance_m INTEGER,
    travel_geometry TEXT,
    travel_manual INTEGER NOT NULL DEFAULT 0,
    travel_approx INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_activities_day ON activities(day_id);

  CREATE TABLE checklist_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
    text TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'packing',
    done INTEGER NOT NULL DEFAULT 0,
    position INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX idx_checklist_trip ON checklist_items(trip_id);

  CREATE TABLE route_cache (
    key TEXT PRIMARY KEY,
    minutes INTEGER NOT NULL,
    distance_m INTEGER NOT NULL,
    geometry TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  `,
];

export type SqlValue = string | number | bigint | null | Uint8Array;
export type SqlInput = SqlValue | boolean | undefined;

function toSql(v: SqlInput): SqlValue {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
}

const statements = new Map<string, StatementSync>();
function stmt(sql: string): StatementSync {
  let s = statements.get(sql);
  if (!s) {
    s = db.prepare(sql);
    statements.set(sql, s);
  }
  return s;
}

export function all<T>(sql: string, ...params: SqlInput[]): T[] {
  return stmt(sql).all(...params.map(toSql)) as T[];
}

export function get<T>(sql: string, ...params: SqlInput[]): T | undefined {
  return stmt(sql).get(...params.map(toSql)) as T | undefined;
}

export function run(sql: string, ...params: SqlInput[]): { changes: number; lastInsertRowid: number } {
  const r = stmt(sql).run(...params.map(toSql));
  return { changes: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid) };
}

let depth = 0;
/** Transação síncrona (reentrante). */
export function transaction<T>(fn: () => T): T {
  if (depth > 0) {
    depth++;
    try {
      return fn();
    } finally {
      depth--;
    }
  }
  db.exec('BEGIN');
  depth = 1;
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    depth = 0;
  }
}

const IDENT = /^[a-z_]+$/;
function assertIdent(...names: string[]) {
  for (const n of names) if (!IDENT.test(n)) throw new Error(`Identificador inválido: ${n}`);
}

export function insert(table: string, data: Record<string, SqlInput>): number {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  assertIdent(table, ...keys);
  const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`;
  return run(sql, ...keys.map((k) => data[k])).lastInsertRowid;
}

export function update(table: string, id: number, data: Record<string, SqlInput>): void {
  const keys = Object.keys(data).filter((k) => data[k] !== undefined);
  if (keys.length === 0) return;
  assertIdent(table, ...keys);
  const sql = `UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`;
  run(sql, ...keys.map((k) => data[k]), id);
}

function migrate() {
  const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    transaction(() => {
      db.exec(MIGRATIONS[v]);
      db.exec(`PRAGMA user_version = ${v + 1}`);
    });
  }
}

migrate();
