import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type React from 'react';

export { assert };

// ============================================================================
// Core E2E Contracts (SCOPE.md)
// ============================================================================

export type TierNumber = 1 | 2 | 3 | 4;

export type FeatureId =
  | 'F1'
  | 'F2'
  | 'F3'
  | 'F4'
  | 'F5'
  | 'F6'
  | 'F7'
  | 'F8'
  | 'F9'
  | 'F10'
  | 'F11'
  | 'F12';

export const ALL_TIERS: readonly TierNumber[] = [1, 2, 3, 4];

export const ALL_FEATURES: readonly FeatureId[] = [
  'F1',
  'F2',
  'F3',
  'F4',
  'F5',
  'F6',
  'F7',
  'F8',
  'F9',
  'F10',
  'F11',
  'F12'
];

export interface E2ETestCase {
  id: string;
  tier: TierNumber;
  features: FeatureId[];
  name: string;
  run: () => Promise<void> | void;
}

export interface E2ETestResult {
  id: string;
  tier: TierNumber;
  features: FeatureId[];
  name: string;
  status: 'PASS' | 'FAIL';
  durationMs: number;
  error?: string;
}

export interface TierSummary {
  tier: TierNumber;
  total: number;
  passed: number;
  failed: number;
  results: E2ETestResult[];
}

export interface SuiteSummary {
  tiers: TierSummary[];
  total: number;
  passed: number;
  failed: number;
  durationMs: number;
}

// ============================================================================
// Project Paths & Signal Cleanup Registry
// ============================================================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const PROJECT_ROOT = path.resolve(__dirname, '../..');

const activeCleanups = new Set<() => Promise<void> | void>();
let signalHandlersRegistered = false;

function ensureSignalCleanupHandlers(): void {
  if (signalHandlersRegistered) return;
  signalHandlersRegistered = true;

  const runCleanupsAndExit = (signal: NodeJS.Signals) => {
    const cleanups = Array.from(activeCleanups);
    Promise.allSettled(cleanups.map((fn) => Promise.resolve().then(() => fn()))).finally(() => {
      process.exit(signal === 'SIGINT' ? 130 : 143);
    });
  };

  process.once('SIGINT', () => runCleanupsAndExit('SIGINT'));
  process.once('SIGTERM', () => runCleanupsAndExit('SIGTERM'));
}

function registerCleanup(fn: () => Promise<void> | void): () => void {
  ensureSignalCleanupHandlers();
  activeCleanups.add(fn);
  return () => {
    activeCleanups.delete(fn);
  };
}

// ============================================================================
// Runner & Assertion Helpers
// ============================================================================

const VALID_TIER_SET = new Set<number>(ALL_TIERS);
const VALID_FEATURE_SET = new Set<string>(ALL_FEATURES);

function validateTestCases(cases: E2ETestCase[]): void {
  const seenIds = new Set<string>();
  for (const tc of cases) {
    if (!tc.id || typeof tc.id !== 'string' || tc.id.trim().length === 0) {
      throw new Error('Invalid E2ETestCase: "id" must be a non-empty string');
    }
    if (seenIds.has(tc.id)) {
      throw new Error(`Duplicate E2ETestCase id detected: "${tc.id}"`);
    }
    seenIds.add(tc.id);

    if (!VALID_TIER_SET.has(tc.tier)) {
      throw new Error(`Invalid tier "${String(tc.tier)}" on test "${tc.id}"`);
    }
    if (!Array.isArray(tc.features) || tc.features.length === 0) {
      throw new Error(`Test "${tc.id}" must declare at least one FeatureId`);
    }
    for (const feat of tc.features) {
      if (!VALID_FEATURE_SET.has(feat)) {
        throw new Error(`Invalid FeatureId "${String(feat)}" on test "${tc.id}"`);
      }
    }
    if (!tc.name || typeof tc.name !== 'string' || tc.name.trim().length === 0) {
      throw new Error(`Test "${tc.id}" must have a non-empty name`);
    }
    if (typeof tc.run !== 'function') {
      throw new Error(`Test "${tc.id}" must define a run() function`);
    }
  }
}

export async function runTestSuite(
  cases: E2ETestCase[],
  selectedTiers?: TierNumber[],
  options?: { onResult?: (result: E2ETestResult) => void }
): Promise<SuiteSummary> {
  validateTestCases(cases);

  const suiteStart = performance.now();

  const tiersToRun: TierNumber[] =
    selectedTiers && selectedTiers.length > 0
      ? Array.from(new Set(selectedTiers)).sort((a, b) => a - b)
      : [...ALL_TIERS];

  const tierSet = new Set<TierNumber>(tiersToRun);
  const filteredCases = cases.filter((c) => tierSet.has(c.tier));

  const resultsByTier = new Map<TierNumber, E2ETestResult[]>();
  for (const t of tiersToRun) {
    resultsByTier.set(t, []);
  }

  for (const tc of filteredCases) {
    const start = performance.now();
    let result: E2ETestResult;
    try {
      await tc.run();
      const durationMs = Number((performance.now() - start).toFixed(2));
      result = {
        id: tc.id,
        tier: tc.tier,
        features: [...tc.features],
        name: tc.name,
        status: 'PASS',
        durationMs
      };
    } catch (err: unknown) {
      const durationMs = Number((performance.now() - start).toFixed(2));
      const errorText =
        err instanceof Error ? err.stack || `${err.name}: ${err.message}` : String(err);
      result = {
        id: tc.id,
        tier: tc.tier,
        features: [...tc.features],
        name: tc.name,
        status: 'FAIL',
        durationMs,
        error: errorText
      };
    }
    resultsByTier.get(tc.tier)!.push(result);
    options?.onResult?.(result);
  }

  const tiers: TierSummary[] = tiersToRun.map((tier) => {
    const results = resultsByTier.get(tier) ?? [];
    const passed = results.filter((r) => r.status === 'PASS').length;
    const failed = results.length - passed;
    return {
      tier,
      total: results.length,
      passed,
      failed,
      results
    };
  });

  const total = tiers.reduce((acc, t) => acc + t.total, 0);
  const passed = tiers.reduce((acc, t) => acc + t.passed, 0);
  const failed = tiers.reduce((acc, t) => acc + t.failed, 0);
  const durationMs = Number((performance.now() - suiteStart).toFixed(2));

  return {
    tiers,
    total,
    passed,
    failed,
    durationMs
  };
}

export function assertIncludes(haystack: string, needle: string, message?: string): void {
  if (!haystack.includes(needle)) {
    const preview =
      haystack.length > 300 ? `${haystack.slice(0, 300)}... [len=${haystack.length}]` : haystack;
    assert.fail(
      message ?? `Expected string to include ${JSON.stringify(needle)}, got: ${JSON.stringify(preview)}`
    );
  }
}

export function assertNotIncludes(haystack: string, needle: string, message?: string): void {
  if (haystack.includes(needle)) {
    assert.fail(
      message ?? `Expected string NOT to include ${JSON.stringify(needle)}, but it was found.`
    );
  }
}

export function assertStatus(
  actualOrResponse: number | { status: number },
  expectedStatus: number | number[],
  message?: string
): void {
  const actual = typeof actualOrResponse === 'number' ? actualOrResponse : actualOrResponse.status;
  const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  if (!allowed.includes(actual)) {
    assert.fail(
      message ??
        `Expected HTTP status ${allowed.join(' | ')}, got ${actual}`
    );
  }
}

export function stripSsrComments(html: string): string {
  return html.replace(/<!--[\s\S]*?-->/g, '');
}

// ============================================================================
// Temp Directory & node:sqlite Helpers
// ============================================================================

function removeDirSafe(dirPath: string): void {
  if (!fs.existsSync(dirPath)) return;
  try {
    fs.rmSync(dirPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  } catch {
    // Best effort cleanup on Windows if an external file handle lingers briefly
  }
}

export async function withTempDir<T>(
  prefix: string,
  fn: (dir: string) => Promise<T> | T
): Promise<T> {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const unregister = registerCleanup(() => removeDirSafe(tempDir));
  try {
    return await fn(tempDir);
  } finally {
    unregister();
    removeDirSafe(tempDir);
  }
}

export type SqliteParam = null | number | bigint | string | NodeJS.ArrayBufferView;

export interface TempSqliteDbHandle {
  tempDir: string;
  dbPath: string;
  db: DatabaseSync;
  execSql: (sql: string) => void;
  queryAll: <T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    ...params: SqliteParam[]
  ) => T[];
  queryOne: <T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    ...params: SqliteParam[]
  ) => T | undefined;
  cleanup: () => void;
}

export function openTempSqliteDb(options?: {
  schemaPath?: string | null | false;
  prefix?: string;
}): TempSqliteDbHandle {
  const prefix = options?.prefix ?? 'unihub-e2e-db-';
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const dbPath = path.join(tempDir, 'unihub-test.db');

  let db: DatabaseSync | null = null;
  let cleanedUp = false;

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    unregister();
    if (db) {
      try {
        db.close();
      } catch {
        // Ignore if already closed
      }
      db = null;
    }
    removeDirSafe(tempDir);
  };

  const unregister = registerCleanup(cleanup);

  try {
    let schemaSql: string | null = null;
    if (options?.schemaPath !== null && options?.schemaPath !== false) {
      const resolvedSchemaPath = path.resolve(PROJECT_ROOT, options?.schemaPath ?? 'server/schema.sql');
      if (!fs.existsSync(resolvedSchemaPath)) {
        throw new Error(`SQLite schema file not found: ${resolvedSchemaPath}`);
      }
      schemaSql = fs.readFileSync(resolvedSchemaPath, 'utf-8');
    }

    db = new DatabaseSync(dbPath);
    db.exec('PRAGMA foreign_keys = ON;');
    if (schemaSql !== null) {
      db.exec(schemaSql);
    }
  } catch (err) {
    cleanup();
    throw err;
  }

  const activeDb = db;

  return {
    tempDir,
    dbPath,
    db: activeDb,
    execSql: (sql: string) => {
      activeDb.exec(sql);
    },
    queryAll: <T extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      ...params: SqliteParam[]
    ): T[] => {
      const stmt = activeDb.prepare(sql);
      const rows = stmt.all(...params) as Array<Record<string, unknown>>;
      return rows.map((row) => ({ ...row }) as T);
    },
    queryOne: <T extends Record<string, unknown> = Record<string, unknown>>(
      sql: string,
      ...params: SqliteParam[]
    ): T | undefined => {
      const stmt = activeDb.prepare(sql);
      const row = stmt.get(...params) as Record<string, unknown> | undefined;
      return row ? ({ ...row } as T) : undefined;
    },
    cleanup
  };
}

// ============================================================================
// Dual-Mode Isolated Express/HTTP Server Helper
// ============================================================================

export async function getEphemeralPort(): Promise<number> {
  return await new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address();
      if (!address || typeof address === 'string') {
        srv.close(() => reject(new Error('Failed to allocate ephemeral TCP port')));
        return;
      }
      const { port } = address;
      srv.close((closeErr) => {
        if (closeErr) reject(closeErr);
        else resolve(port);
      });
    });
  });
}

export interface TestServerHandle {
  baseUrl: string;
  port: number;
  dbPath: string;
  tempDir: string;
  mode: 'createApp' | 'spawn';
  stop: () => Promise<void>;
}

export interface StartTestServerOptions {
  dbPath?: string;
  mode?: 'auto' | 'createApp' | 'spawn';
  createAppOptions?: Record<string, unknown>;
  env?: Record<string, string>;
  startupTimeoutMs?: number;
}

function serverExportsCreateApp(): boolean {
  const serverIndexPath = path.resolve(PROJECT_ROOT, 'server/index.ts');
  if (!fs.existsSync(serverIndexPath)) return false;
  const source = fs.readFileSync(serverIndexPath, 'utf-8');
  return (
    /export\s+(?:async\s+)?function\s+createApp\b/.test(source) ||
    /export\s+(?:const|let|var)\s+createApp\b/.test(source) ||
    /export\s*\{[^}]*\bcreateApp\b/.test(source)
  );
}

async function killChildProcessTree(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return;

  const exited = new Promise<void>((resolve) => {
    child.once('exit', () => resolve());
    child.once('close', () => resolve());
  });

  try {
    child.kill('SIGTERM');
  } catch {
    // Ignore if already exited
  }

  const timedOut = await Promise.race([
    exited.then(() => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 1500))
  ]);

  if (timedOut && child.exitCode === null && child.pid) {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore'
      });
    } else {
      try {
        child.kill('SIGKILL');
      } catch {
        // Ignore
      }
    }
    await Promise.race([
      exited,
      new Promise<void>((resolve) => setTimeout(resolve, 1500))
    ]);
  }
}

export async function startTestServer(
  options?: StartTestServerOptions
): Promise<TestServerHandle> {
  const ownsTempDir = !options?.dbPath;
  const tempDir = ownsTempDir
    ? fs.mkdtempSync(path.join(os.tmpdir(), 'unihub-e2e-srv-'))
    : path.dirname(path.resolve(options!.dbPath!));
  const dbPath = options?.dbPath
    ? path.resolve(options.dbPath)
    : path.join(tempDir, 'unihub-server.db');

  const requestedMode = options?.mode ?? 'auto';
  const hasCreateApp = serverExportsCreateApp();

  if (requestedMode === 'createApp' && !hasCreateApp) {
    if (ownsTempDir) removeDirSafe(tempDir);
    throw new Error('server/index.ts does not export createApp yet (requested mode="createApp")');
  }

  if (hasCreateApp && requestedMode !== 'spawn') {
    const serverIndexUrl = pathToFileURL(path.resolve(PROJECT_ROOT, 'server/index.ts')).href;
    let mod: Record<string, unknown>;
    try {
      mod = (await import(serverIndexUrl)) as Record<string, unknown>;
    } catch (err) {
      if (ownsTempDir) removeDirSafe(tempDir);
      throw err;
    }

    if (typeof mod.createApp !== 'function') {
      if (ownsTempDir) removeDirSafe(tempDir);
      throw new Error('server/index.ts createApp export is not a function');
    }

    const appFactory = mod.createApp as (opts?: Record<string, unknown>) => unknown | Promise<unknown>;
    let httpServer: http.Server | null = null;
    let stopped = false;

    const stop = async () => {
      if (stopped) return;
      stopped = true;
      unregister();
      try {
        if (httpServer) {
          await new Promise<void>((resolve) => {
            httpServer!.close(() => resolve());
            httpServer!.closeAllConnections?.();
          });
          httpServer = null;
        }
      } finally {
        if (ownsTempDir) removeDirSafe(tempDir);
      }
    };

    const unregister = registerCleanup(stop);

    try {
      const appOrResult = await appFactory({
        dbPath,
        ...(options?.createAppOptions ?? {})
      });
      const requestListener =
        typeof appOrResult === 'function'
          ? (appOrResult as http.RequestListener)
          : ((appOrResult as { app?: http.RequestListener })?.app as http.RequestListener);
      if (typeof requestListener !== 'function') {
        throw new Error('createApp() did not return an Express application or { app } object');
      }

      httpServer = http.createServer(requestListener);
      await new Promise<void>((resolve, reject) => {
        httpServer!.once('error', reject);
        httpServer!.listen(0, '127.0.0.1', () => resolve());
      });

      const addr = httpServer.address();
      if (!addr || typeof addr === 'string') {
        throw new Error('Unable to determine bound port for in-process test server');
      }

      return {
        baseUrl: `http://127.0.0.1:${addr.port}`,
        port: addr.port,
        dbPath,
        tempDir,
        mode: 'createApp',
        stop
      };
    } catch (err) {
      await stop();
      throw err;
    }
  }

  // Spawn mode: executes server/index.ts in an isolated child process on an ephemeral port
  const port = await getEphemeralPort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tsxCli = path.resolve(PROJECT_ROOT, 'node_modules/tsx/dist/cli.mjs');
  const serverEntry = path.resolve(PROJECT_ROOT, 'server/index.ts');

  if (!fs.existsSync(tsxCli)) {
    if (ownsTempDir) removeDirSafe(tempDir);
    throw new Error(`tsx CLI entrypoint not found at ${tsxCli}`);
  }

  const child = spawn(process.execPath, [tsxCli, serverEntry], {
    cwd: PROJECT_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(port),
      DB_PATH: dbPath,
      UNIHUB_DB_PATH: dbPath,
      NODE_ENV: process.env.NODE_ENV ?? 'test',
      ...(options?.env ?? {})
    }
  });

  let stdoutLog = '';
  let stderrLog = '';
  child.stdout?.on('data', (chunk: Buffer) => {
    stdoutLog += chunk.toString('utf-8');
    if (stdoutLog.length > 8192) stdoutLog = stdoutLog.slice(-8192);
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    stderrLog += chunk.toString('utf-8');
    if (stderrLog.length > 8192) stderrLog = stderrLog.slice(-8192);
  });

  let earlyExitReason: string | null = null;
  child.once('error', (err) => {
    earlyExitReason = `Child process error: ${err.message}`;
  });
  child.once('exit', (code, signal) => {
    earlyExitReason = `Server process exited early (code=${String(code)}, signal=${String(signal)})`;
  });

  let stopped = false;
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    unregister();
    try {
      await killChildProcessTree(child);
    } finally {
      if (ownsTempDir) removeDirSafe(tempDir);
    }
  };

  const unregister = registerCleanup(stop);

  const timeoutMs = options?.startupTimeoutMs ?? 12_000;
  const deadline = Date.now() + timeoutMs;

  try {
    while (Date.now() < deadline) {
      if (earlyExitReason) {
        throw new Error(
          `${earlyExitReason}\n--- stdout ---\n${stdoutLog}\n--- stderr ---\n${stderrLog}`
        );
      }
      try {
        const res = await fetch(`${baseUrl}/api/health`, {
          signal: AbortSignal.timeout(1000)
        });
        if (res.status === 200) {
          return {
            baseUrl,
            port,
            dbPath,
            tempDir,
            mode: 'spawn',
            stop
          };
        }
      } catch {
        // Server still starting up
      }
      await new Promise((r) => setTimeout(r, 100));
    }

    throw new Error(
      `Timed out after ${timeoutMs}ms waiting for ${baseUrl}/api/health\n--- stdout ---\n${stdoutLog}\n--- stderr ---\n${stderrLog}`
    );
  } catch (err) {
    await stop();
    throw err;
  }
}

// ============================================================================
// HTTP Client Helpers
// ============================================================================

export interface HttpRequestOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  token?: string;
  timeoutMs?: number;
}

export interface HttpResponse<T = unknown> {
  status: number;
  headers: Headers;
  text: string;
  json: T | null;
}

export async function httpRequest<T = unknown>(
  baseUrl: string,
  reqPath: string,
  options?: HttpRequestOptions
): Promise<HttpResponse<T>> {
  const method = (options?.method ?? 'GET').toUpperCase();
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  const normalizedPath = reqPath.startsWith('/') ? reqPath : `/${reqPath}`;
  const url = reqPath.startsWith('http://') || reqPath.startsWith('https://')
    ? reqPath
    : `${normalizedBase}${normalizedPath}`;

  const headers: Record<string, string> = { ...(options?.headers ?? {}) };
  if (options?.token && !Object.keys(headers).some((k) => k.toLowerCase() === 'authorization')) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  let bodyPayload: string | undefined;
  if (options?.body !== undefined) {
    if (typeof options.body === 'string') {
      bodyPayload = options.body;
    } else {
      bodyPayload = JSON.stringify(options.body);
      if (!Object.keys(headers).some((k) => k.toLowerCase() === 'content-type')) {
        headers['Content-Type'] = 'application/json';
      }
    }
  }

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers,
      body: bodyPayload,
      signal: AbortSignal.timeout(options?.timeoutMs ?? 10_000)
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`HTTP ${method} ${url} failed: ${msg}`);
  }

  const text = await res.text();
  let json: T | null = null;
  const contentType = res.headers.get('content-type') ?? '';
  const trimmed = text.trim();
  if (
    trimmed.length > 0 &&
    (contentType.includes('application/json') ||
      contentType.includes('+json') ||
      trimmed.startsWith('{') ||
      trimmed.startsWith('['))
  ) {
    try {
      json = JSON.parse(trimmed) as T;
    } catch {
      json = null;
    }
  }

  return {
    status: res.status,
    headers: res.headers,
    text,
    json
  };
}

export async function fetchJson<T = unknown>(
  baseUrl: string,
  reqPath: string,
  options?: HttpRequestOptions
): Promise<HttpResponse<T>> {
  return await httpRequest<T>(baseUrl, reqPath, options);
}

export async function fetchText(
  baseUrl: string,
  reqPath: string,
  options?: HttpRequestOptions
): Promise<HttpResponse<unknown>> {
  return await httpRequest<unknown>(baseUrl, reqPath, options);
}

// ============================================================================
// Build Artifact, HTML Ref, Manifest & SW Inspection Helpers
// ============================================================================

export type DistDirName = 'dist' | 'dist-chrome' | 'dist-firefox';

export function resolveProjectPath(...segments: string[]): string {
  return path.resolve(PROJECT_ROOT, ...segments);
}

export function projectFileExists(relPath: string): boolean {
  return fs.existsSync(resolveProjectPath(relPath));
}

export function readProjectFile(relPath: string): string {
  const fullPath = resolveProjectPath(relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Project file does not exist: ${fullPath}`);
  }
  return fs.readFileSync(fullPath, 'utf-8');
}

export function distFileExists(dir: DistDirName, relPath: string): boolean {
  const cleanRel = relPath.replace(/^\/+/, '');
  return fs.existsSync(path.resolve(PROJECT_ROOT, dir, cleanRel));
}

export function readDistFile(dir: DistDirName, relPath: string): string {
  const cleanRel = relPath.replace(/^\/+/, '');
  const fullPath = path.resolve(PROJECT_ROOT, dir, cleanRel);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Dist file does not exist: ${fullPath}`);
  }
  return fs.readFileSync(fullPath, 'utf-8');
}

export function readJsonFile<T = unknown>(relOrAbsPath: string): T {
  const fullPath = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : resolveProjectPath(relOrAbsPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`JSON file does not exist: ${fullPath}`);
  }
  return JSON.parse(fs.readFileSync(fullPath, 'utf-8')) as T;
}

export interface HtmlAssetInspection {
  htmlPath: string;
  scripts: string[];
  stylesheets: string[];
  manifests: string[];
  icons: string[];
  modulePreloads: string[];
  localRefs: string[];
  missingLocalRefs: string[];
}

function parseTagAttributes(tagHtml: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z0-9:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tagHtml)) !== null) {
    const key = match[1].toLowerCase();
    const val = match[2] ?? match[3] ?? match[4] ?? '';
    attrs[key] = val;
  }
  return attrs;
}

function isLocalAssetRef(ref: string): boolean {
  const trimmed = ref.trim();
  if (!trimmed) return false;
  return !(
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:')
  );
}

function normalizeDistRef(ref: string): string {
  return ref.split('?')[0].split('#')[0].replace(/^\/+/, '');
}

export function inspectHtmlAssets(
  distDir: DistDirName,
  htmlRelPath?: string,
  options?: { verifyExists?: boolean }
): HtmlAssetInspection {
  const resolvedHtmlRel = htmlRelPath ?? (distDir === 'dist' ? 'index.html' : 'sidepanel.html');
  const htmlPath = path.resolve(PROJECT_ROOT, distDir, resolvedHtmlRel);
  const html = readDistFile(distDir, resolvedHtmlRel);

  const scripts: string[] = [];
  const stylesheets: string[] = [];
  const manifests: string[] = [];
  const icons: string[] = [];
  const modulePreloads: string[] = [];

  const tagRegex = /<(script|link)\b((?:[^>"']|"[^"]*"|'[^']*')*)>/gi;
  let tagMatch: RegExpExecArray | null;
  while ((tagMatch = tagRegex.exec(html)) !== null) {
    const tagName = tagMatch[1].toLowerCase();
    const attrs = parseTagAttributes(tagMatch[2]);

    if (tagName === 'script') {
      if (attrs.src) {
        scripts.push(attrs.src);
      }
      continue;
    }

    const relTokens = (attrs.rel ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const href = attrs.href;
    if (!href) continue;

    if (relTokens.includes('stylesheet')) {
      stylesheets.push(href);
    } else if (relTokens.includes('manifest')) {
      manifests.push(href);
    } else if (relTokens.includes('icon') || relTokens.includes('apple-touch-icon')) {
      icons.push(href);
    } else if (relTokens.includes('modulepreload')) {
      modulePreloads.push(href);
    }
  }

  const allRefs = [...scripts, ...stylesheets, ...manifests, ...icons, ...modulePreloads];
  const localRefs = Array.from(new Set(allRefs.filter(isLocalAssetRef)));
  const missingLocalRefs: string[] = [];

  for (const ref of localRefs) {
    const relAsset = normalizeDistRef(ref);
    if (!distFileExists(distDir, relAsset)) {
      missingLocalRefs.push(ref);
    }
  }

  if (options?.verifyExists !== false && missingLocalRefs.length > 0) {
    assert.fail(
      `HTML "${distDir}/${resolvedHtmlRel}" references missing local assets: ${missingLocalRefs.join(', ')}`
    );
  }

  return {
    htmlPath,
    scripts,
    stylesheets,
    manifests,
    icons,
    modulePreloads,
    localRefs,
    missingLocalRefs
  };
}

export function readDistCss(distDir: DistDirName, htmlRelPath?: string): string {
  const inspection = inspectHtmlAssets(distDir, htmlRelPath, { verifyExists: false });
  const localStyles = inspection.stylesheets.filter(isLocalAssetRef);
  if (localStyles.length > 0) {
    return localStyles
      .map((href) => {
        const clean = normalizeDistRef(href);
        return distFileExists(distDir, clean) ? readDistFile(distDir, clean) : '';
      })
      .join('\n');
  }

  const assetsDir = path.resolve(PROJECT_ROOT, distDir, 'assets');
  if (!fs.existsSync(assetsDir)) return '';
  const cssFiles = fs
    .readdirSync(assetsDir)
    .filter((file) => file.endsWith('.css'))
    .sort();
  return cssFiles.map((file) => fs.readFileSync(path.join(assetsDir, file), 'utf-8')).join('\n');
}

export function assertExtensionBuildIsolation(distDir: 'dist-chrome' | 'dist-firefox'): void {
  const forbiddenFiles = ['manifest.webmanifest', 'sw.js'];
  for (const forbidden of forbiddenFiles) {
    assert.equal(
      distFileExists(distDir, forbidden),
      false,
      `Extension build "${distDir}" must NOT contain web-only PWA file "${forbidden}"`
    );
  }

  const requiredFiles = ['manifest.json', 'sidepanel.html', 'background.js', 'content.js'];
  for (const required of requiredFiles) {
    assert.equal(
      distFileExists(distDir, required),
      true,
      `Extension build "${distDir}" is missing required extension file "${required}"`
    );
  }

  const sidepanelHtml = readDistFile(distDir, 'sidepanel.html');
  assertNotIncludes(
    sidepanelHtml,
    'manifest.webmanifest',
    `Extension "${distDir}/sidepanel.html" must not reference manifest.webmanifest`
  );
  assertNotIncludes(
    sidepanelHtml,
    'sw.js',
    `Extension "${distDir}/sidepanel.html" must not reference sw.js`
  );

  const manifest = readJsonFile<{ manifest_version?: number }>(
    path.resolve(PROJECT_ROOT, distDir, 'manifest.json')
  );
  assert.equal(
    manifest.manifest_version,
    3,
    `Extension "${distDir}/manifest.json" must declare manifest_version: 3`
  );

  inspectHtmlAssets(distDir, 'sidepanel.html', { verifyExists: true });
}

// ============================================================================
// React SSR, Browser-Global Isolation & Layout/CSS Helpers
// ============================================================================

export interface BrowserGlobalsOptions {
  localStorageData?: Record<string, string>;
  innerWidth?: number;
  matchMediaMatches?: boolean;
  locationProtocol?: string;
  locationSearch?: string;
  locationHref?: string;
  userAgent?: string;
}

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  constructor(initial?: Record<string, string>) {
    if (initial) {
      for (const [k, v] of Object.entries(initial)) {
        this.store.set(k, String(v));
      }
    }
  }

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

export async function withBrowserGlobals<T>(
  opts: BrowserGlobalsOptions | undefined,
  fn: () => Promise<T> | T
): Promise<T> {
  const keys = ['localStorage', 'window', 'document', 'navigator', 'matchMedia'] as const;
  const savedDescriptors = new Map<string, PropertyDescriptor | undefined>();
  for (const key of keys) {
    savedDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }

  const memoryStorage = new MemoryStorage(opts?.localStorageData);
  const protocol = opts?.locationProtocol ?? 'http:';
  const search = opts?.locationSearch ?? '';
  const href = opts?.locationHref ?? `${protocol}//localhost/${search}`;
  const innerWidth = opts?.innerWidth ?? 1280;
  const defaultMatchMedia = opts?.matchMediaMatches ?? innerWidth < 768;
  const userAgent =
    opts?.userAgent ??
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 UniHubE2E/1.0';

  const matchMediaMock = (query: string) => {
    let matches = defaultMatchMedia;
    if (opts?.matchMediaMatches === undefined) {
      const maxWidthMatch = /max-width\s*:\s*(\d+)px/i.exec(query);
      if (maxWidthMatch) {
        matches = innerWidth <= Number(maxWidthMatch[1]);
      } else if (/display-mode\s*:\s*standalone/i.test(query)) {
        matches = false;
      }
    }
    return {
      matches,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false
    };
  };

  const fakeNavigator = {
    userAgent,
    language: 'it-IT',
    languages: ['it-IT', 'it', 'en']
  };

  const fakeClassList = {
    add: () => {},
    remove: () => {},
    toggle: () => false,
    contains: () => false
  };

  const fakeDocument = {
    title: 'UniHub',
    documentElement: { classList: fakeClassList, style: {} },
    body: { classList: fakeClassList, style: {} },
    head: { appendChild: () => {} },
    createElement: () => ({
      setAttribute: () => {},
      style: {},
      classList: fakeClassList,
      appendChild: () => {}
    }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };

  const fakeWindow = {
    innerWidth,
    innerHeight: 800,
    localStorage: memoryStorage,
    matchMedia: matchMediaMock,
    navigator: fakeNavigator,
    document: fakeDocument,
    location: {
      protocol,
      search,
      href,
      pathname: '/',
      origin: `${protocol}//localhost`,
      hostname: 'localhost',
      host: 'localhost'
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false
  };

  const setGlobalProp = (key: string, value: unknown) => {
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
      enumerable: true
    });
  };

  try {
    setGlobalProp('localStorage', memoryStorage);
    setGlobalProp('matchMedia', matchMediaMock);
    setGlobalProp('navigator', fakeNavigator);
    setGlobalProp('document', fakeDocument);
    setGlobalProp('window', fakeWindow);

    return await fn();
  } finally {
    for (const key of keys) {
      const desc = savedDescriptors.get(key);
      if (desc) {
        Object.defineProperty(globalThis, key, desc);
      } else {
        delete (globalThis as Record<string, unknown>)[key];
      }
    }
  }
}

export async function renderComponentToHtml(
  element: React.ReactElement,
  options?: { browserGlobals?: BrowserGlobalsOptions; stripComments?: boolean }
): Promise<string> {
  const ReactDOMServer = await import('react-dom/server');
  const html = await withBrowserGlobals(options?.browserGlobals, () =>
    ReactDOMServer.renderToString(element)
  );
  return options?.stripComments ? stripSsrComments(html) : html;
}

// ============================================================================
// Windows-Safe Command Runner
// ============================================================================

export interface CommandResult {
  status: number;
  stdout: string;
  stderr: string;
}

export async function runWorkspaceCommand(
  command: string,
  args: string[],
  options?: { cwd?: string; env?: Record<string, string>; timeoutMs?: number }
): Promise<CommandResult> {
  const cwd = options?.cwd ?? PROJECT_ROOT;
  const env = options?.env ? { ...process.env, ...options.env } : process.env;
  const timeoutMs = options?.timeoutMs ?? 60_000;

  let execCommand = command;
  let execArgs = args;

  const lower = command.toLowerCase();
  if (lower === 'tsx' || lower.endsWith('tsx.cmd')) {
    const tsxCli = path.resolve(PROJECT_ROOT, 'node_modules/tsx/dist/cli.mjs');
    if (fs.existsSync(tsxCli)) {
      execCommand = process.execPath;
      execArgs = [tsxCli, ...args];
    }
  } else if (
    process.platform === 'win32' &&
    (lower.endsWith('.cmd') || lower.endsWith('.bat') || lower === 'npm' || lower === 'npx')
  ) {
    execCommand = process.env.ComSpec || 'cmd.exe';
    execArgs = ['/d', '/s', '/c', command, ...args];
  }

  return await new Promise<CommandResult>((resolve, reject) => {
    const child = spawn(execCommand, execArgs, {
      cwd,
      env,
      stdio: ['ignore', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf-8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      void killChildProcessTree(child).finally(() => {
        reject(
          new Error(
            `Command "${command} ${args.join(' ')}" timed out after ${timeoutMs}ms\n--- stdout ---\n${stdout}\n--- stderr ---\n${stderr}`
          )
        );
      });
    }, timeoutMs);

    child.once('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.once('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        status: code ?? 1,
        stdout,
        stderr
      });
    });
  });
}
