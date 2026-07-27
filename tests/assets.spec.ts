//
// Copyright (c) Microsoft.
// Licensed under the MIT license. See LICENSE file in the project root for full license information.
//

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createClient, TestClient } from './utils/client';

function extractAttributes(html: string, attribute: 'href' | 'src', prefix: string) {
  const pattern = new RegExp(`${attribute}="(${prefix}[^"]*)"`, 'g');
  return Array.from(new Set(Array.from(html.matchAll(pattern), (m) => m[1])));
}

describe('static assets', () => {
  let client: TestClient;
  let homepage: string;

  beforeAll(async () => {
    client = await createClient();
    const res = await client.get('/');
    expect(res.status).toBe(200);
    homepage = res.text;
  });
  afterAll(async () => { await client.close(); });

  it('serves the JS bundles referenced by the homepage', async () => {
    const scripts = extractAttributes(homepage, 'src', '/_next/static/');
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts.slice(0, 5)) {
      const res = await client.get(script);
      expect(res.status, `expected 200 for ${script}`).toBe(200);
      expect(res.headers['content-type']).toMatch(/javascript/);
    }
  });

  it('serves the stylesheets referenced by the homepage', async () => {
    const styles = extractAttributes(homepage, 'href', '/_next/static/').filter((h) => h.endsWith('.css'));
    expect(styles.length).toBeGreaterThan(0);
    for (const style of styles.slice(0, 5)) {
      const res = await client.get(style);
      expect(res.status, `expected 200 for ${style}`).toBe(200);
      expect(res.headers['content-type']).toMatch(/css/);
    }
  });

  it('serves public image assets', async () => {
    const res = await client.get('/images/favicons/favicon-32x32.png');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/image\/png/);
    expect(Number(res.headers['content-length'] ?? 1)).toBeGreaterThan(0);
  });

  it('serves robots.txt as plain text', async () => {
    const res = await client.get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/plain/);
  });

  it('serves the CLA PDF linked from /cla/', async () => {
    const res = await client.get('/pdf/microsoft-contribution-license-agreement.pdf');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/pdf/);
  });

  it('returns a client error for a missing asset', async () => {
    const res = await client.get(`/_next/static/chunks/missing-${Date.now()}.js`);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});
