import fs from 'node:fs';
import puppeteer, { type Browser } from 'puppeteer';
import { HttpError } from '../http.ts';

let browserPromise: Promise<Browser> | null = null;

/** Navegadores do sistema usados se o Chrome do Puppeteer não estiver baixado. */
const SYSTEM_BROWSERS = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter((p): p is string => !!p);

async function launch(): Promise<Browser> {
  const args = ['--font-render-hinting=none'];
  try {
    return await puppeteer.launch({ headless: true, args });
  } catch (e) {
    const executablePath = SYSTEM_BROWSERS.find((p) => fs.existsSync(p));
    if (!executablePath) {
      throw new HttpError(
        500,
        'Nenhum navegador encontrado para gerar o PDF. Rode "npx puppeteer browsers install chrome" na pasta server.',
      );
    }
    console.warn(`[pdf] Chrome do Puppeteer indisponível (${(e as Error).message}); usando ${executablePath}`);
    return puppeteer.launch({ headless: true, args, executablePath });
  }
}

async function getBrowser(): Promise<Browser> {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    if (b && b.connected) return b;
  }
  browserPromise = launch();
  return browserPromise;
}

/**
 * Abre a página de impressão do frontend num Chrome headless e gera o PDF.
 * O tamanho da página (formato celular) vem do CSS @page da própria página.
 */
export async function renderPdf(url: string): Promise<Uint8Array> {
  const browser = await getBrowser();
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 420, height: 747, deviceScaleFactor: 2 });
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    try {
      await page.waitForSelector('[data-print-ready="true"]', { timeout: 60_000 });
    } catch {
      const hasRoot = await page.$('[data-print-root]');
      if (!hasRoot) throw new HttpError(502, `Não consegui abrir a página de impressão (${url}). O frontend está rodando?`);
      // Página carregou, mas algum mapa demorou: gera mesmo assim.
    }
    return await page.pdf({ printBackground: true, preferCSSPageSize: true });
  } finally {
    await page.close().catch(() => {});
  }
}

export async function closeBrowser(): Promise<void> {
  const b = await browserPromise?.catch(() => null);
  await b?.close().catch(() => {});
}
