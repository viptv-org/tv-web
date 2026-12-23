import { spawn, spawnSync } from 'node:child_process';
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, symlinkSync, unlinkSync } from 'node:fs';
import https from 'node:https';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const PORT = 18562;
const options = { shard: null, jsonOutput: null, copyServerLog: null };
const root = process.cwd();
let logPath = '';

const FAILED_STATUSES = ['failed', 'timedOut', 'interrupted'];
const ANSI = /\x1b\[[0-9;]*m/g;

export function firstErrorLine(message) {
  for (const raw of String(message ?? '').split(/\r?\n/)) {
    const line = raw.replace(ANSI, '').trim();
    if (line && !/^(Error:|expect\(|Call Log:|at )/.test(line)) return line.slice(0, 300);
  }
  return '';
}

export function failedTestEntries(report) {
  const entries = new Map();
  const walk = (suite, inheritedFile) => {
    const file = suite.file ?? inheritedFile ?? 'unknown';
    for (const spec of suite.specs ?? []) {
      const specFile = spec.file ?? file;
      const title = spec.title ?? 'unknown';
      for (const test of spec.tests ?? []) {
        const result = (test.results ?? []).find(candidate => FAILED_STATUSES.includes(candidate.status));
        if (!result) continue;
        const key = `${specFile} :: ${title}`;
        if (!entries.has(key))
          entries.set(key, { file: specFile, title, message: firstErrorLine(result.errors?.[0]?.message ?? '') });
      }
    }
    for (const child of suite.suites ?? []) walk(child, file);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return [...entries.values()];
}

export function failedTestLines(report) {
  return failedTestEntries(report).map(entry => `${entry.file} :: ${entry.title}${entry.message ? ` — ${entry.message}` : ''}`);
}

function parseArgs(rawArgs) {
  const parsed = { shard: null, jsonOutput: null, copyServerLog: null };
  let index = 0;
  while (rawArgs[index]?.startsWith('--')) {
    const flag = rawArgs[index];
    const value = rawArgs[index + 1];
    if (!value) {
      console.error(`missing value for ${flag}`);
      process.exit(2);
    }
    if (flag === '--shard') parsed.shard = value;
    else if (flag === '--json-output') parsed.jsonOutput = value;
    else if (flag === '--copy-server-log') parsed.copyServerLog = value;
    else {
      console.error(`unknown option ${flag}`);
      process.exit(2);
    }
    index += 2;
  }
  const [tlsDir, log, ...configs] = rawArgs.slice(index);
  if (!tlsDir || !log || configs.length === 0) {
    console.error('usage: run-browser-configs.mjs [--shard n/m] [--json-output file] [--copy-server-log file] <tls-dir> <server-log> <config>...');
    process.exit(2);
  }
  return { tlsDir, logPath: log, configs, options: parsed };
}

class FixtureFailure extends Error {
  constructor(message, detail = '') {
    super(message);
    this.detail = detail;
  }
}

function fail(message, detail = '') {
  throw new FixtureFailure(message, detail);
}

function serverLogTail() {
  try {
    const lines = readFileSync(logPath, 'utf8').trimEnd().split('\n');
    return lines.slice(-20).join('\n');
  } catch {
    return '';
  }
}

function prepareFixture(tlsDir) {
  mkdirSync(resolve(root, tlsDir), { recursive: true });
  const cert = resolve(root, tlsDir, 'viptv.local.test.crt');
  const key = resolve(root, tlsDir, 'viptv.local.test.key');
  const openssl = spawnSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=127.0.0.1', '-keyout', key, '-out', cert,
  ], { encoding: 'utf8' });
  if (openssl.status !== 0) {
    fail('Could not create the disposable HTTPS certificate for the fixture server', openssl.stderr);
  }
  const workspace = process.env.GITHUB_WORKSPACE;
  if (workspace) {
    const designSource = resolve(workspace, 'design');
    const designLink = resolve(workspace, '..', 'design');
    if (existsSync(designSource)) {
      try {
        unlinkSync(designLink);
      } catch {}
      symlinkSync(designSource, designLink, 'dir');
    }
  }
}

function pingFixture() {
  return new Promise(done => {
    const request = https.get({
      host: '127.0.0.1',
      port: PORT,
      path: '/tv/solid.html',
      rejectUnauthorized: false,
      timeout: 1000,
    }, response => {
      response.resume();
      done(response.statusCode === 200);
    });
    request.on('error', () => done(false));
    request.on('timeout', () => {
      request.destroy();
      done(false);
    });
  });
}

const sleep = milliseconds => new Promise(done => setTimeout(done, milliseconds));

function fixtureExit(exit) {
  return `code ${exit.code ?? 'none'}, signal ${exit.signal ?? 'none'}`;
}

async function runConfig(config, server, currentExit) {
  return new Promise(done => {
    const playwrightArgs = ['playwright', 'test', '--config', `playwright.${config}.config.ts`];
    if (options.shard) playwrightArgs.push('--shard', options.shard);
    playwrightArgs.push(options.jsonOutput ? '--reporter=json' : '--reporter=line');
    let outputFd = null;
    if (options.jsonOutput) {
      mkdirSync(dirname(resolve(root, options.jsonOutput)), { recursive: true });
      outputFd = openSync(resolve(root, options.jsonOutput), 'w');
    }
    const child = spawn('npx', playwrightArgs, {
      cwd: root,
      stdio: ['inherit', outputFd ?? 'inherit', 'inherit'],
    });
    let fixtureDied = null;
    let killTimer = null;
    const onServerExit = (code, signal) => {
      fixtureDied = { code, signal };
      child.kill('SIGTERM');
      killTimer = setTimeout(() => child.kill('SIGKILL'), 5000);
      killTimer.unref();
    };
    server.on('exit', onServerExit);
    if (currentExit) onServerExit(currentExit.code, currentExit.signal);
    child.once('exit', (code, signal) => {
      server.off('exit', onServerExit);
      if (killTimer) clearTimeout(killTimer);
      if (outputFd !== null) closeSync(outputFd);
      done({ code, signal, fixtureDied });
    });
  });
}

async function main(tlsDir, configs) {
  prepareFixture(tlsDir);

  const logFd = openSync(logPath, 'a');
  const server = spawn(process.execPath, ['tests/preview/https-static.mjs', tlsDir, String(PORT)], {
    cwd: root,
    stdio: ['ignore', logFd, logFd],
  });
  let serverExit = null;
  server.on('exit', (code, signal) => {
    serverExit = { code, signal };
  });

  try {
    let ready = false;
    for (let attempt = 1; attempt <= 30 && !serverExit; attempt += 1) {
      if (await pingFixture()) {
        ready = true;
        break;
      }
      await sleep(1000);
    }
    if (serverExit) {
      fail(`Fixture server exited before it became ready (${fixtureExit(serverExit)})`);
    }
    if (!ready) {
      fail(`Fixture server did not become ready at https://127.0.0.1:${PORT}/tv/solid.html`);
    }

    let status = 0;
    for (const config of configs) {
      if (serverExit) {
        fail(`Fixture server exited (${fixtureExit(serverExit)}) before playwright.${config}.config.ts started; tests were not run`);
      }
      if (!(await pingFixture())) {
        fail(`Fixture server stopped responding before playwright.${config}.config.ts started; tests were not run`);
      }
      const result = await runConfig(config, server, serverExit);
      if (result.fixtureDied) {
        fail(`Fixture server exited (${fixtureExit(result.fixtureDied)}) during playwright.${config}.config.ts; stopped the browser tests instead of reporting connection failures`);
      }
      if (result.code !== 0) {
        console.error(`playwright.${config}.config.ts failed with ${result.signal ? `signal ${result.signal}` : `exit code ${result.code}`}`);
        for (const line of failureLines()) console.error(`  ${line}`);
        status = 1;
      }
      if (serverExit) {
        fail(`Fixture server exited (${fixtureExit(serverExit)}) during playwright.${config}.config.ts`);
      }
    }
    process.exitCode = status;
  } finally {
    if (!serverExit) server.kill('SIGTERM');
  }
}

function failureLines() {
  if (!options.jsonOutput) return [];
  try {
    return failedTestLines(JSON.parse(readFileSync(resolve(root, options.jsonOutput), 'utf8')));
  } catch {
    return [];
  }
}

function copyServerLog() {
  if (!options.copyServerLog) return;
  try {
    const target = resolve(root, options.copyServerLog);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(resolve(root, logPath), target);
  } catch {}
}

async function cli(rawArgs) {
  const parsed = parseArgs(rawArgs);
  Object.assign(options, parsed.options);
  logPath = parsed.logPath;
  try {
    await main(parsed.tlsDir, parsed.configs);
  } catch (error) {
    if (!(error instanceof FixtureFailure)) throw error;
    console.error(`::error::${error.message}`);
    const log = serverLogTail();
    if (log) console.error(`Fixture server log (${logPath}):\n${log}`);
    if (error.detail) console.error(error.detail);
    process.exitCode = 1;
  } finally {
    copyServerLog();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await cli(process.argv.slice(2));
}
