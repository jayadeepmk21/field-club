import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { get } from 'node:http';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { createGameServer } from '../server/index.js';
import { compressAssets } from '../scripts/compress-assets.mjs';

function request(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = get(url, options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    });
    req.on('error', reject);
  });
}

async function fixture(t, compressed = true) {
  const distRoot = await mkdtemp(join(tmpdir(), 'field-club-assets-'));
  t.after(() => rm(distRoot, { recursive: true, force: true }));
  await mkdir(join(distRoot, 'assets'));
  // A valid JSON-only GLB whose repeated metadata exposes meaningful savings.
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, extras: { note: 'Horse, saddle and six toy riders. '.repeat(3000) } }).padEnd(100000, ' '));
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(header.length + json.length, 8);
  header.writeUInt32LE(json.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  const source = Buffer.concat([header, json]);
  const html = '<!doctype html><title>Field Club</title><main>Ready to race</main>';
  await writeFile(join(distRoot, 'assets', 'racehorse.glb'), source);
  await writeFile(join(distRoot, 'index.html'), html);
  const sizes = compressed ? await compressAssets(distRoot) : null;
  const server = await createGameServer({ port: 0, host: '127.0.0.1', distRoot });
  const address = await server.listen();
  t.after(() => server.close());
  return { distRoot, source, sizes, html, url: address.url };
}

test('production GLB negotiates smaller Brotli/gzip bodies that decode to the exact model', async (t) => {
  const f = await fixture(t);
  assert.ok(f.sizes.brotliBytes < f.sizes.sourceBytes / 2);
  assert.ok(f.sizes.gzipBytes < f.sizes.sourceBytes / 2);
  for (const [accept, encoding, decompress, suffix] of [
    ['br, gzip', 'br', brotliDecompressSync, 'br'],
    ['br;q=0, gzip;q=1', 'gzip', gunzipSync, 'gz'],
  ]) {
    const response = await request(`${f.url}/assets/racehorse.glb`, { headers: { 'Accept-Encoding': accept } });
    assert.equal(response.status, 200);
    assert.equal(response.headers['content-type'], 'model/gltf-binary');
    assert.equal(response.headers['content-encoding'], encoding);
    assert.match(response.headers.vary, /Accept-Encoding/);
    assert.equal(Number(response.headers['content-length']), response.body.length);
    assert.deepEqual(response.body, await readFile(join(f.distRoot, 'assets', `racehorse.glb.${suffix}`)));
    assert.deepEqual(decompress(response.body), f.source);
    const head = await request(`${f.url}/assets/racehorse.glb`, { method: 'HEAD', headers: { 'Accept-Encoding': accept } });
    assert.equal(head.status, 200);
    assert.equal(head.headers['content-encoding'], encoding);
    assert.equal(head.headers['content-type'], response.headers['content-type']);
    assert.equal(head.headers['content-length'], response.headers['content-length']);
    assert.equal(head.body.length, 0);
  }
});

test('model delivery respects identity and available sidecars without changing the asset URL', async (t) => {
  const f = await fixture(t, false);
  for (const headers of [{}, { 'Accept-Encoding': 'br, gzip, identity' }]) {
    const response = await request(`${f.url}/assets/racehorse.glb`, { headers });
    assert.equal(response.status, 200);
    assert.equal(response.headers['content-encoding'], undefined);
    assert.match(response.headers.vary, /Accept-Encoding/);
    assert.deepEqual(response.body, f.source);
  }
  const unsupported = await request(`${f.url}/assets/racehorse.glb`, { headers: { 'Accept-Encoding': 'br, identity;q=0' } });
  assert.equal(unsupported.status, 406);
});

test('production frontend and health support normal GET/HEAD requests alongside compressed assets', async (t) => {
  const f = await fixture(t);
  for (const path of ['/', '/race/room-code']) {
    const response = await request(`${f.url}${path}`);
    assert.equal(response.status, 200);
    assert.equal(response.body.toString(), f.html);
    const head = await request(`${f.url}${path}`, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(head.headers['content-length'], response.headers['content-length']);
    assert.equal(head.body.length, 0);
  }
  const health = await request(`${f.url}/api/health`);
  assert.equal(JSON.parse(health.body).ok, true);
  const healthHead = await request(`${f.url}/api/health`, { method: 'HEAD' });
  assert.equal(healthHead.status, 200);
  assert.equal(healthHead.body.length, 0);
  const missingApi = await request(`${f.url}/api/missing`, { method: 'HEAD' });
  assert.equal(missingApi.status, 404);
});
