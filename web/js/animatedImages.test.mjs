import test from 'node:test';
import assert from 'node:assert/strict';
import { sniffAnimated } from './animatedImages.js';

const chunk = (type, size = 0) => {
  const b = Buffer.alloc(12 + size);
  b.writeUInt32BE(size);
  b.write(type, 4, 'latin1');
  return b;
};
const png = (...chunks) => Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), ...chunks]);

test('formats are told apart by content, since server icons are all saved as .png', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  const sniff = (body) => { globalThis.fetch = async () => new Response(body); return sniffAnimated('/uploads/servericons/1-a.png'); };
  assert.equal(await sniff(Buffer.from('GIF89a....')), true);
  assert.equal(await sniff(png(chunk('IHDR', 13), chunk('IDAT', 4))), false);
  assert.equal(await sniff(png(chunk('IHDR', 13), chunk('acTL', 8), chunk('IDAT', 4))), true);
  assert.equal(await sniff(png(chunk('IHDR', 13), chunk('iCCP', 9000), chunk('acTL', 8), chunk('IDAT', 4))), true, 'a large colour profile before acTL');
  assert.equal(await sniff(Buffer.from('RIFF....WEBPVP8X..........ANIM', 'latin1')), true);
});
