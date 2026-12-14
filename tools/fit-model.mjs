// Подгоняет модель под стол: длина → targetLen метров, низ на уровне пола, центр в нуле.
// node tools/fit-model.mjs in.glb out.glb [targetLen=0.6]
import { NodeIO, getBounds } from '@gltf-transform/core';
import { weld, normals } from '@gltf-transform/functions';
const [, , inp, out, len = '0.6'] = process.argv;
const io = new NodeIO();
const doc = await io.read(inp);
const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0];
const { min, max } = getBounds(scene);
const k = Number(len) / Math.max(max[0] - min[0], max[2] - min[2]);
const wrap = doc.createNode('fit').setScale([k, k, k])
  .setTranslation([-(min[0] + max[0]) / 2 * k, -min[1] * k, -(min[2] + max[2]) / 2 * k]);
for (const n of scene.listChildren()) { scene.removeChild(n); wrap.addChild(n); }
scene.addChild(wrap);
// нормали нужны iPhone (Quick Look), иначе модель выглядит плоской
await doc.transform(weld(), normals({ overwrite: false }));
await io.write(out, doc);
console.log('scale', k.toFixed(3), JSON.stringify(getBounds(scene)));
