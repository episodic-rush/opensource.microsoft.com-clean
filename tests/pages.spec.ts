//
// Copyright (c) Microsoft.
// Licensed under the MIT license. See LICENSE file in the project root for full license information.
//

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createClient, TestClient } from './utils/client';
import { isHtml, PAGE_ROUTES } from './utils/routes';

describe('server-rendered pages', () => {
  let client: TestClient;

  beforeAll(async () => { client = await createClient(); });
  afterAll(async () => { await client.close(); });

  it('GET / returns HTML for the homepage', async () => {
    const res = await client.get('/');
    expect(res.status).toBe(200);
    expect(isHtml(res.headers['content-type'])).toBe(true);
    expect(res.text).toContain('<!DOCTYPE html>');
    expect(res.text).toMatch(/<html[^>]*lang="en"/);
    expect(res.text).toContain('Microsoft Open Source');
  });

  it('GET / renders the shared layout chrome (header, main, footer)', async () => {
    const res = await client.get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('id="content"');
    expect(res.text).toMatch(/<main[^>]*>/);
    expect(res.text).toContain('skip-to-content');
    expect(res.text).toContain('site-footer');
  });

  it.each(PAGE_ROUTES)('GET %s returns 200 HTML with a heading', async (route) => {
    const res = await client.get(route);
    expect(res.status).toBe(200);
    expect(isHtml(res.headers['content-type'])).toBe(true);
    expect(res.text.length).toBeGreaterThan(500);
    expect(res.text).toMatch(/<h1[^>]*>/);
    expect(res.text).toMatch(/<main[^>]*id="content"/);
  });

  it.each(PAGE_ROUTES)('GET %s has a non-empty document title', async (route) => {
    const res = await client.get(route);
    expect(res.status).toBe(200);
    const match = res.text.match(/<title>([^<]*)<\/title>/);
    expect(match).not.toBeNull();
    expect(typeof match![1]).toBe('string');
    expect(match![1].trim().length).toBeGreaterThan(0);
  });

  it('page content differs between distinct routes', async () => {
    const [home, program] = await Promise.all([
      client.get('/'),
      client.get('/program/'),
    ]);
    expect(home.status).toBe(200);
    expect(program.status).toBe(200);
    expect(home.text).not.toEqual(program.text);
  });

  it('unknown routes are not served as successful pages', async () => {
    const res = await client.get(`/definitely-not-a-real-page-${Date.now()}/`);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});
