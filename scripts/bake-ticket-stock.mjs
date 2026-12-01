// Usage: npm pack simplex-noise@4.0.3, extract it, then pass its dist/esm/simplex-noise.js here.
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {deflateSync} from 'node:zlib';

if (!process.argv[2]) throw Error('Pass the extracted simplex-noise 4.0.3 ES module path.');
const {createNoise2D} = await import(pathToFileURL(resolve(process.argv[2])).href);
let seed = 42713;
const random = () => {
 seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
 return seed / 4294967296;
};
const noise = createNoise2D(random);
const width = 192, height = 192;
const rows = Buffer.alloc((width * 2 + 1) * height);
for (let y = 0; y < height; y++) {
 for (let x = 0; x < width; x++) {
  const fine = noise((x + 11) * .56, (y + 33) * .68);
  const fiber = noise(x * .17 + y * .04, y * .58);
  const low = noise(x * .055, y * .068);
  const value = fine * .49 + fiber * .38 + low * .13;
  const offset = y * (width * 2 + 1) + 1 + x * 2;
  rows[offset] = value > 0 ? 248 : 24;
  rows[offset + 1] = Math.round(Math.abs(value) * 29);
 }
}
function chunk(name, bytes) {
 const payload = Buffer.concat([Buffer.from(name), bytes]);
 let crc = -1;
 for (const byte of payload) {
  crc ^= byte;
  for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
 }
 const size = Buffer.alloc(4), sum = Buffer.alloc(4);
 size.writeUInt32BE(bytes.length);
 sum.writeUInt32BE((~crc) >>> 0);
 return Buffer.concat([size, payload, sum]);
}
const header = Buffer.alloc(13);
header.writeUInt32BE(width);header.writeUInt32BE(height, 4);
header[8] = 8;header[9] = 4;
const png = Buffer.concat([
 Buffer.from([137,80,78,71,13,10,26,10]), chunk('IHDR', header),
 chunk('IDAT', deflateSync(rows, {level:9})), chunk('IEND', Buffer.alloc(0))
]);
writeFileSync(new URL('../dist/ticket-stock.css', import.meta.url),
 '/* Baked paper texture. See review/ticket-paper-license.txt. */\n:root{--ticket-paper:url("data:image/png;base64,'+png.toString('base64')+'")}\n');
console.log('Baked ticket texture: '+png.length+' bytes.');
