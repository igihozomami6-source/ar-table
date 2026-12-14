// Конвертер .glb → .usdz для iPhone (Quick Look): node tools/glb-to-usdz.mjs in.glb out.usdz (нужен npm i three)
import fs from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { USDZExporter } from 'three/examples/jsm/exporters/USDZExporter.js';
const [,, inp, out] = process.argv;
const buf = fs.readFileSync(inp);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
new GLTFLoader().parse(ab, '', async (gltf) => {
  const data = await new USDZExporter().parseAsync(gltf.scene);
  fs.writeFileSync(out, Buffer.from(data));
  console.log(out, data.byteLength);
}, (e) => { console.error(e); process.exit(1); });
