import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { ZodError } from 'zod';
import { CLIENT_DIST, DB_PATH, HOST, PORT } from './config.ts';
import './db.ts';
import { HttpError } from './http.ts';
import daysRouter from './routes/days.ts';
import miscRouter from './routes/misc.ts';
import tripsRouter from './routes/trips.ts';
import { closeBrowser } from './services/pdf.ts';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '20mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});
app.use('/api', tripsRouter, daysRouter, miscRouter);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Rota não encontrada' });
});

// Em produção (npm run build), o próprio backend serve o frontend.
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: err.issues.map((i) => (i.path.length ? `${i.path.join('.')}: ${i.message}` : i.message)).join('; '),
    });
    return;
  }
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err && typeof err === 'object' && 'type' in err && err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'JSON inválido' });
    return;
  }
  console.error(err);
  res.status(500).json({ error: `Erro interno: ${(err as Error)?.message ?? 'desconhecido'}` });
});

app.listen(PORT, HOST, () => {
  console.log(`✈️  Trip Planner API em http://${HOST}:${PORT}`);
  console.log(`   Banco de dados: ${DB_PATH}`);
  if (fs.existsSync(CLIENT_DIST)) console.log(`   Abra http://localhost:${PORT} no navegador`);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    void closeBrowser().finally(() => process.exit(0));
  });
}
