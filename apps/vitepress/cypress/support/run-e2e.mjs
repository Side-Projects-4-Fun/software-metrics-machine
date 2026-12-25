import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const repositoryRoot = path.resolve(projectRoot, '../..');
const browserMarker = path.join(repositoryRoot, 'tmp/chrome/default-browser-path');
const port = Number(process.env.E2E_VITEPRESS_PORT ?? 5180);
const serverOrigin = `http://127.0.0.1:${port}`;
const siteUrl = `${serverOrigin}/software-metrics-machine/`;
const readinessTimeoutMs = 120_000;
const readinessIntervalMs = 1_000;
const vitepressBin = path.join(
  path.dirname(require.resolve('vitepress/package.json')),
  'bin/vitepress.js',
);

function log(message) {
  console.log(`[vitepress-e2e] ${message}`);
}

function resolveBrowser() {
  if (process.env.E2E_CHROME_PATH) {
    return process.env.E2E_CHROME_PATH;
  }

  if (process.env.E2E_BROWSER) {
    return process.env.E2E_BROWSER;
  }

  if (existsSync(browserMarker)) {
    const executablePath = readFileSync(browserMarker, 'utf8').trim();

    if (executablePath && existsSync(executablePath)) {
      return executablePath;
    }
  }

  return undefined;
}

function delay(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function waitForSite() {
  const deadline = Date.now() + readinessTimeoutMs;

  while (Date.now() < deadline) {
    try {
      const response = await fetch(siteUrl, { redirect: 'manual' });

      if (response.status < 500) {
        return;
      }
    } catch {}

    await delay(readinessIntervalMs);
  }

  throw new Error(`VitePress did not become ready at ${siteUrl} within ${readinessTimeoutMs}ms`);
}

function stopProcess(child, name) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const forceKillTimer = setTimeout(() => {
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    }, 5_000);

    child.once('exit', () => {
      clearTimeout(forceKillTimer);
      resolve();
    });

    log(`stopping ${name}`);

    try {
      process.kill(-child.pid, 'SIGTERM');
    } catch {
      child.kill('SIGTERM');
    }
  });
}

function startVitepress() {
  const child = spawn(
    process.execPath,
    [vitepressBin, 'dev', '--host', '127.0.0.1', '--port', String(port)],
    {
      cwd: projectRoot,
      detached: true,
      env: {
        ...process.env,
        NODE_ENV: 'development',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );

  const prefixLines = (stream, label) => {
    stream.setEncoding('utf8');
    stream.on('data', (chunk) => {
      for (const line of chunk.split('\n').filter(Boolean)) {
        log(`${label} ${line}`);
      }
    });
  };

  prefixLines(child.stdout, '[vitepress]');
  prefixLines(child.stderr, '[vitepress:err]');

  return child;
}

async function run() {
  const cypress = (await import('cypress')).default;
  const browser = resolveBrowser();
  let vitepress;

  const cleanup = async () => {
    await stopProcess(vitepress, 'vitepress');
  };

  const signalHandler = () => {
    void cleanup().then(() => {
      process.exit(130);
    });
  };

  process.once('SIGINT', signalHandler);
  process.once('SIGTERM', signalHandler);

  try {
    log(`Starting VitePress on ${serverOrigin}`);
    vitepress = startVitepress();

    const exitedEarly = new Promise((_, reject) => {
      vitepress.once('exit', (code) => {
        reject(new Error(`VitePress dev server exited before becoming ready (code ${code}).`));
      });
    });

    await Promise.race([waitForSite(), exitedEarly]);
    log(`VitePress ready at ${siteUrl}`);
    log(`Browser: ${browser ?? 'chrome-for-testing (from cypress.config.ts)'}`);

    const result = await cypress.run({
      config: { baseUrl: serverOrigin },
      spec: process.argv[2],
      ...(browser ? { browser } : {}),
    });

    const failures = result.totalFailed ?? 0;
    const passed = result.totalPassed ?? 0;

    log(`Cypress finished: ${passed} passed, ${failures} failed`);

    await cleanup();
    process.exitCode = failures > 0 || result.status === 'failed' ? 1 : 0;
  } catch (error) {
    console.error('[vitepress-e2e] run failed', error);
    await cleanup();
    process.exitCode = 1;
  } finally {
    process.removeListener('SIGINT', signalHandler);
    process.removeListener('SIGTERM', signalHandler);
  }
}

void run();
