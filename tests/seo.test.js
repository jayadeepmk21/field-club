import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const head = html.match(/<head>([\s\S]*?)<\/head>/i)?.[1] ?? '';
const canonicalLinks = [...head.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?>/gi)];
const meta = Object.fromEntries([...head.matchAll(/<meta\s+(?:name|property)="([^"]+)"\s+content="([^"]*)"\s*\/?>/gi)].map(match => [match[1], match[2]]));

test('search and social metadata agree on one HTTPS canonical and share image', () => {
  assert.equal(canonicalLinks.length, 1);
  const metaKeys = [...head.matchAll(/<meta\s+(?:name|property)="([^"]+)"\s+content=/gi)].map(match => match[1]);
  assert.equal(new Set(metaKeys).size, metaKeys.length, 'metadata keys must be unique');
  assert.equal([...head.matchAll(/<title>/gi)].length, 1);
  const canonical = canonicalLinks[0][1];
  const url = new URL(canonical);
  assert.equal(url.protocol, 'https:');
  assert.equal(url.pathname, '/');
  assert.equal(url.search + url.hash, '');
  assert.equal(meta['og:url'], canonical);
  assert.equal(meta['og:image'], new URL('social-preview.png', canonical).href);
  assert.equal(meta['twitter:image'], meta['og:image']);
  assert.equal(meta['twitter:card'], 'summary_large_image');
  assert.equal(meta['og:title'], head.match(/<title>(.*?)<\/title>/i)?.[1]);
  assert.equal(meta['twitter:title'], meta['og:title']);
  assert.equal(meta['og:description'], meta.description);
  assert.equal(meta['twitter:description'], meta.description);
  assert.ok(meta['robots'].includes('index'));
  assert.ok(!meta['robots'].includes('noindex'));
});

test('crawler discovery and structured data use the same public identity', async () => {
  const canonical = canonicalLinks[0][1];
  const schemaScripts = [...head.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
  assert.equal(schemaScripts.length, 1);
  const schema = JSON.parse(schemaScripts[0][1]);
  assert.equal(schema['@context'], 'https://schema.org');
  const website = schema['@graph'].find(node => node['@type'] === 'WebSite');
  const game = schema['@graph'].find(node => node['@type'].includes('VideoGame'));
  assert.ok(game['@type'].includes('WebApplication'));
  assert.equal(website.url, canonical);
  assert.equal(game.url, canonical);
  assert.equal(website.about['@id'], game['@id']);
  assert.equal(game.isPartOf['@id'], website['@id']);
  assert.equal(game.image, meta['og:image']);
  assert.equal(game.description, meta.description);
  assert.equal(game.offers.price, 0);
  assert.equal(game.aggregateRating, undefined);
  assert.equal(game.review, undefined);

  const [robots, sitemap] = await Promise.all([
    readFile(new URL('../public/robots.txt', import.meta.url), 'utf8'),
    readFile(new URL('../public/sitemap.xml', import.meta.url), 'utf8')
  ]);
  assert.equal(robots.match(/^Sitemap:\s*(\S+)$/m)?.[1], new URL('sitemap.xml', canonical).href);
  assert.deepEqual([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]), [canonical]);
  assert.ok(!robots.includes('Disallow: /assets'));
});

test('social and browser icon PNG assets match their advertised dimensions', async () => {
  for (const [file, width, height] of [
    ['social-preview.png', 1200, 630],
    ['favicon-96.png', 96, 96],
    ['apple-touch-icon.png', 180, 180]
  ]) {
    const png = await readFile(new URL(`../public/${file}`, import.meta.url));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file);
    assert.equal(png.toString('ascii', 12, 16), 'IHDR', file);
    assert.equal(png.readUInt32BE(16), width, file);
    assert.equal(png.readUInt32BE(20), height, file);
  }
  assert.equal(Number(meta['og:image:width']), 1200);
  assert.equal(Number(meta['og:image:height']), 630);
  assert.equal(meta['og:image:type'], 'image/png');
  assert.match(head, /<link rel="icon" href="\/favicon-96\.png"[^>]*sizes="96x96"/);
  assert.match(head, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png"[^>]*sizes="180x180"/);
});
