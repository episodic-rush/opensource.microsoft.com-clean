//
// Copyright (c) Microsoft.
// Licensed under the MIT license. See LICENSE file in the project root for full license information.
//

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import request from 'supertest';

export interface TestClient {
  post(path: string): request.Test;
  get(path: string): request.Test;
  patch(path: string): request.Test;
  put(path: string): request.Test;
  delete(path: string): request.Test;
  close(): Promise<void>;
}

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT_DIR = path.join(REPO_ROOT, 'out');

// Deployed mode: hit a real URL over HTTP
class RemoteClient implements TestClient {
  constructor(private baseUrl: string) {}
  post(path: string) { return request(this.baseUrl).post(path); }
  get(path: string) { return request(this.baseUrl).get(path); }
  patch(path: string) { return request(this.baseUrl).patch(path); }
  put(path: string) { return request(this.baseUrl).put(path); }
  delete(path: string) { return request(this.baseUrl).delete(path); }
  async close() {}
}

const CONTENT_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.eot': 'application/vnd.ms-fontobject',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.otf': 'font/otf',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml',
};

// Local mode: build the Next.js static export (same artifact the container
// serves via nginx) and serve it in-process on an ephemeral port.
class LocalClient implements TestClient {
  private server: http.Server | undefined;

  async init() {
    this.ensureBuild();
    this.server = http.createServer((req, res) => this.handle(req, res));
    await new Promise<void>((resolve) => {
      this.server!.listen(0, '127.0.0.1', () => resolve());
    });
  }

  private ensureBuild() {
    if (fs.existsSync(path.join(OUT_DIR, 'index.html'))) {
      return;
    }
    // `next build` with NODE_ENV=production performs `output: 'export'`
    execFileSync('npx', ['--no-install', 'next', 'build'], {
      cwd: REPO_ROOT,
      env: { ...process.env, NODE_ENV: 'production' },
      stdio: 'inherit',
    });
    if (!fs.existsSync(path.join(OUT_DIR, 'index.html'))) {
      throw new Error(`Static export missing after build: ${OUT_DIR}`);
    }
  }

  // Mirrors the static hosting behavior of the production nginx container:
  // trailing-slash directories resolve to their index.html, unknown paths 404.
  private resolveFile(urlPath: string): string | undefined {
    let decoded: string;
    try {
      decoded = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
    } catch {
      return undefined;
    }
    const normalized = path.posix.normalize(decoded);
    if (normalized.includes('..')) {
      return undefined;
    }
    const relative = normalized.replace(/^\/+/, '');
    const target = path.join(OUT_DIR, relative);
    if (!target.startsWith(OUT_DIR)) {
      return undefined;
    }
    const candidates = normalized.endsWith('/')
      ? [path.join(target, 'index.html')]
      : [target, `${target}.html`, path.join(target, 'index.html')];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
    return undefined;
  }

  private handle(req: http.IncomingMessage, res: http.ServerResponse) {
    const method = (req.method || 'GET').toUpperCase();
    const file = this.resolveFile(req.url || '/');
    if (!file) {
      const notFound = path.join(OUT_DIR, '404.html');
      const body = fs.existsSync(notFound) ? fs.readFileSync(notFound) : Buffer.from('Not Found');
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8', 'content-length': body.length });
      res.end(method === 'HEAD' ? undefined : body);
      return;
    }
    if (method !== 'GET' && method !== 'HEAD') {
      // A static host does not accept mutations
      res.writeHead(405, { allow: 'GET, HEAD' });
      res.end();
      return;
    }
    const body = fs.readFileSync(file);
    res.writeHead(200, {
      'content-type': CONTENT_TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'content-length': body.length,
    });
    res.end(method === 'HEAD' ? undefined : body);
  }

  post(path: string) { return request(this.server!).post(path); }
  get(path: string) { return request(this.server!).get(path); }
  patch(path: string) { return request(this.server!).patch(path); }
  put(path: string) { return request(this.server!).put(path); }
  delete(path: string) { return request(this.server!).delete(path); }

  async close() {
    if (!this.server) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      this.server!.close((error) => (error ? reject(error) : resolve()));
    });
    this.server = undefined;
  }
}

export async function createClient(): Promise<TestClient> {
  const appUrl = process.env.APP_URL;
  if (appUrl) {
    console.log(`[test] Running against deployed app: ${appUrl}`);
    return new RemoteClient(appUrl.replace(/\/+$/, ''));
  }
  console.log('[test] Running locally with in-memory mocks');
  const client = new LocalClient();
  await client.init();
  return client;
}
