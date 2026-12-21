import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

/** Cerca un Chromium: variabile d'ambiente, poi la headless shell di Playwright, poi i browser di sistema. */
export function findChromium(): string | undefined {
  const root = process.env.PLAYWRIGHT_BROWSERS_PATH ?? '/opt/pw-browsers';
  const shells = existsSync(root)
    ? readdirSync(root).filter((d) => d.startsWith('chromium_headless_shell-')).map((d) => `${root}/${d}/chrome-headless-shell-linux64/chrome-headless-shell`)
    : [];
  return [process.env.CHROMIUM_PATH, ...shells, `${root}/chromium`, '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
}

export const GL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--no-sandbox'];

/** Avvia `vite preview` (build già fatta) su una porta; `stop()` chiude tutto il gruppo di processi. */
export async function startPreview(port: number): Promise<{ url: string; stop: () => void }> {
  const url = `http://127.0.0.1:${port}/`;
  const server: ChildProcess = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { stdio: 'ignore', detached: true });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(url)).ok) break; } catch { /* non ancora su */ }
    await new Promise((r) => setTimeout(r, 200));
    if (i === 99) throw new Error('il server di anteprima non risponde');
  }
  return { url, stop: () => { if (server.pid) { try { process.kill(-server.pid); } catch { /* già chiuso */ } } } };
}
