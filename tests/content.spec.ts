//
// Copyright (c) Microsoft.
// Licensed under the MIT license. See LICENSE file in the project root for full license information.
//

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createClient, TestClient } from './utils/client';

describe('page content built from markdown/data sources', () => {
  let client: TestClient;

  beforeAll(async () => { client = await createClient(); });
  afterAll(async () => { await client.close(); });

  it('/projects/ lists featured project entries with links', async () => {
    const res = await client.get('/projects/');
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/Featured Projects/i);
    const links = res.text.match(/href="[^"]+"/g) ?? [];
    expect(links.length).toBeGreaterThan(5);
  });

  it('/ecosystem/ renders ecosystem content sections', async () => {
    const res = await client.get('/ecosystem/');
    expect(res.status).toBe(200);
    expect(res.text.length).toBeGreaterThan(2000);
    expect(res.text).toMatch(/<section|<article/);
  });

  it('/thanks/ renders open source dependency acknowledgements', async () => {
    const res = await client.get('/thanks/');
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/Next\.js/);
    expect(res.text).toMatch(/React/);
  });

  it('/codeofconduct/ and its FAQ sub-route are both available', async () => {
    const [coc, faq] = await Promise.all([
      client.get('/codeofconduct/'),
      client.get('/codeofconduct/faq/'),
    ]);
    expect(coc.status).toBe(200);
    expect(faq.status).toBe(200);
    expect(coc.text).toMatch(/[Cc]ode of [Cc]onduct/);
    expect(faq.text).not.toEqual(coc.text);
  });

  it('navigation links in the header point at real pages', async () => {
    const res = await client.get('/');
    expect(res.status).toBe(200);
    const internal = Array.from(
      new Set(Array.from(res.text.matchAll(/href="(\/[a-z0-9\-/]*)"/g), (m) => m[1])),
    ).filter((href) => !href.startsWith('/_next/') && !href.includes('.'));
    expect(internal.length).toBeGreaterThan(0);
    for (const href of internal.slice(0, 8)) {
      const page = await client.get(href);
      expect([200, 301, 302, 308], `unexpected status for ${href}: ${page.status}`).toContain(page.status);
    }
  });

  it('serves consistent responses for repeated requests', async () => {
    const first = await client.get('/collaborate/');
    const second = await client.get('/collaborate/');
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.text).toEqual(first.text);
  });
});
