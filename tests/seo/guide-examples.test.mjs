import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const directory = new URL('../../public/examples/worked/', import.meta.url);
const results = JSON.parse(await readFile(new URL('results.json', directory), 'utf8'));
test('published worked-example measurements match the actual downloadable exports', async () => {
  for (const file of results.files) {
    const bytes = await readFile(new URL(file.name, directory));
    const metadata = await sharp(bytes).metadata();
    assert.equal(bytes.length, file.bytes, file.name);
    assert.deepEqual([metadata.width, metadata.height, metadata.format], [file.width, file.height, file.format], file.name);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256, file.name);
    const preview = await sharp(new URL(file.name.replace(/\.[^.]+$/, '-preview.webp'), directory).pathname).metadata();
    assert.equal(preview.width, Math.min(file.width, 480));
    assert.equal(preview.height, Math.round(file.height * preview.width / file.width));
  }
  const compression = results.files.find(file => file.name === 'compressed-100kb.jpg');
  assert.ok(compression.bytes <= 100000);
  assert.deepEqual([compression.width, compression.height], [1200, 800]);
  const form = results.files.find(file => file.name === 'form-final.jpg');
  assert.ok(form.bytes <= 50000);
  assert.deepEqual([form.width, form.height, form.format], [600, 800, 'jpeg']);
});
