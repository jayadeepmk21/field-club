import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);
const defaultDist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

// Only the large uncompressed model needs sidecars. PNG/font assets already
// have compressed formats and should not be processed a second time.
export async function compressAssets(distRoot = defaultDist) {
  const modelPath = join(distRoot, 'assets', 'racehorse.glb');
  const source = await readFile(modelPath);
  const [br, gz] = await Promise.all([
    brotli(source, { params: {
      [constants.BROTLI_PARAM_QUALITY]: 9,
      [constants.BROTLI_PARAM_SIZE_HINT]: source.length,
    } }),
    gzipAsync(source, { level: 9 }),
  ]);
  await Promise.all([writeFile(`${modelPath}.br`, br), writeFile(`${modelPath}.gz`, gz)]);
  return { sourceBytes: source.length, brotliBytes: br.length, gzipBytes: gz.length };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const sizes = await compressAssets();
  console.log(`Race model: ${sizes.sourceBytes.toLocaleString()} bytes → Brotli ${sizes.brotliBytes.toLocaleString()} / gzip ${sizes.gzipBytes.toLocaleString()} bytes`);
}
