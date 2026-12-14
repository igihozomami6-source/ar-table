// Генерирует демо-модели (фургон и дом) с анимацией «открыть».
// Запуск: node tools/build-models.mjs  → public/models/*.glb
import { Document, NodeIO } from '@gltf-transform/core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/models');

// ---------- геометрия: треугольники с плоскими нормалями ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

function geo() { return { pos: [], nrm: [] }; }
function tri(g, a, b, c) {
  const n = norm(cross(sub(b, a), sub(c, a)));
  g.pos ??= []; g.nrm ??= [];
  for (const p of [a, b, c]) { g.pos.push(...p); g.nrm.push(...n); }
}
const quad = (g, a, b, c, d) => { tri(g, a, b, c); tri(g, a, c, d); };

// Коробка по центру (cx,cy,cz) с размерами (w,h,d)
function box(g, cx, cy, cz, w, h, d) {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  quad(g, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); // +z
  quad(g, [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]); // -z
  quad(g, [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); // +x
  quad(g, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); // -x
  quad(g, [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); // +y
  quad(g, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]); // -y
}

// Цилиндр вдоль оси Z (колесо): центр, радиус, толщина
function cylZ(g, cx, cy, cz, r, t, seg = 20) {
  const z0 = cz - t / 2, z1 = cz + t / 2;
  for (let i = 0; i < seg; i++) {
    const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (a, z) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r, z];
    quad(g, p(a0, z0), p(a1, z0), p(a1, z1), p(a0, z1));
    tri(g, [cx, cy, z1], p(a0, z1), p(a1, z1));
    tri(g, [cx, cy, z0], p(a1, z0), p(a0, z0));
  }
}

// Двускатная крыша: длина по X, ширина по Z, конёк по X
function gable(g, cx, cy, cz, len, wid, h, over = 0) {
  const x0 = cx - len / 2 - over, x1 = cx + len / 2 + over;
  const zf = cz + wid / 2 + over, zb = cz - wid / 2 - over, top = cy + h;
  quad(g, [x0, cy, zf], [x1, cy, zf], [x1, top, cz], [x0, top, cz]);
  quad(g, [x1, cy, zb], [x0, cy, zb], [x0, top, cz], [x1, top, cz]);
  tri(g, [x1, cy, zf], [x1, cy, zb], [x1, top, cz]);
  tri(g, [x0, cy, zb], [x0, cy, zf], [x0, top, cz]);
  quad(g, [x0, cy, zb], [x1, cy, zb], [x1, cy, zf], [x0, cy, zf]);
}

// ---------- сборка документа ----------
function makeDoc() {
  const doc = new Document();
  const buf = doc.createBuffer();
  const scene = doc.createScene('Scene');
  const mats = {};
  const mat = (name, hex, rough = 0.6, metal = 0) => {
    if (!mats[name]) {
      const c = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => (v / 255) ** 2.2);
      mats[name] = doc.createMaterial(name).setBaseColorFactor([...c, 1]).setRoughnessFactor(rough).setMetallicFactor(metal);
    }
    return mats[name];
  };
  // node с мешем из набора геометрий по материалам
  const meshNode = (name, parts, t = [0, 0, 0]) => {
    const mesh = doc.createMesh(name);
    for (const [m, g] of parts) {
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.pos)).setBuffer(buf))
        .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(g.nrm)).setBuffer(buf))
        .setMaterial(m);
      mesh.addPrimitive(prim);
    }
    return doc.createNode(name).setMesh(mesh).setTranslation(t);
  };
  const animO = doc.createAnimation('Открыть'), animC = doc.createAnimation('Закрыть');
  // Добавляет канал в «Открыть» и обратный ему в «Закрыть»
  const channel = (node, pathName, t, vals, size) => {
    const n = vals.length / size, rev = [];
    for (let i = n - 1; i >= 0; i--) rev.push(...vals.slice(i * size, (i + 1) * size));
    for (const [anim, v] of [[animO, vals], [animC, rev]]) {
      const out = doc.createAccessor().setType(size === 4 ? 'VEC4' : 'VEC3').setArray(new Float32Array(v)).setBuffer(buf);
      const s = doc.createAnimationSampler().setInput(t).setOutput(out).setInterpolation('LINEAR');
      anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(node).setTargetPath(pathName).setSampler(s));
    }
  };
  const q = (axis, deg) => {
    const a = (deg * Math.PI) / 360, s = Math.sin(a);
    return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(a)];
  };
  const times = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 1])).setBuffer(buf);
  // Поворот узла-петли из 0 в deg градусов вокруг axis
  const animRot = (node, axis, deg, delay = 0) => {
    const t = delay ? doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, delay, 1 + delay])).setBuffer(buf) : times;
    const vals = delay ? [...q(axis, 0), ...q(axis, 0), ...q(axis, deg)] : [...q(axis, 0), ...q(axis, deg)];
    channel(node, 'rotation', t, vals, 4);
  };
  const animMove = (node, from, to, delay = 0) => {
    const t = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, delay, 1 + delay])).setBuffer(buf);
    channel(node, 'translation', t, [...from, ...from, ...to], 3);
  };
  return { doc, scene, mat, meshNode, animRot, animMove };
}

// ---------- Фургон (тип «Газель»), длина ≈ 0.55 м — размер для стола ----------
async function van() {
  const { doc, scene, mat, meshNode, animRot } = makeDoc();
  const white = mat('Кузов', 0xf2f2f0, 0.35, 0.1), glass = mat('Стекло', 0x1c2a38, 0.05, 0.3);
  const dark = mat('Шина', 0x1a1a1a, 0.9), rim = mat('Диск', 0xb8bcc2, 0.3, 0.8);
  const grey = mat('Бампер', 0x3a3d42, 0.7), light = mat('Фара', 0xfff4c8, 0.2);
  const red = mat('Фонарь', 0xc0272d, 0.3), cargo = mat('Грузовой отсек', 0x6b5a45, 0.9);
  const stripe = mat('Полоса', 0x1f5fbf, 0.4);
  const root = doc.createNode('Фургон');
  scene.addChild(root);
  // X — длина (перед в +X), Y — вверх, Z — ширина. Пол на y=0.
  const W = 0.2, cabL = 0.14, boxL = 0.36, x0 = -0.27; // задний край
  const xCab = x0 + boxL; // граница кабины
  const y0 = 0.045; // клиренс
  // рама/шасси
  const body = [], bodyGlass = [], tires = [], rims = [], bump = [], lamps = [], tails = [], inner = [], strip = [];
  // грузовой отсек: стенки (пустой внутри, чтобы при открытии было видно)
  const bh = 0.2, by = y0 + 0.02 + bh / 2, t = 0.006;
  box(body, x0 + boxL / 2, y0 + 0.02 + t / 2, 0, boxL, t, W);          // пол
  box(body, x0 + boxL / 2, y0 + 0.02 + bh - t / 2, 0, boxL, t, W);     // крыша
  box(body, x0 + boxL / 2, by, W / 2 - t / 2, boxL, bh, t);            // борт
  box(body, x0 + boxL / 2, by, -W / 2 + t / 2, boxL, bh, t);           // борт
  box(body, xCab - t / 2, by, 0, t, bh, W);                            // перегородка
  box(inner, x0 + boxL / 2, y0 + 0.02 + t + 0.001, 0, boxL - 0.02, 0.002, W - 0.02); // настил
  box(strip, x0 + boxL / 2, by - 0.03, W / 2 + 0.0005, boxL - 0.02, 0.018, 0.002);
  box(strip, x0 + boxL / 2, by - 0.03, -W / 2 - 0.0005, boxL - 0.02, 0.018, 0.002);
  // кабина: нижняя часть + капот
  const cabH = 0.17, cy0 = y0 + 0.02;
  box(body, xCab + cabL / 2, cy0 + 0.035, 0, cabL, 0.07, W - 0.004);     // низ кабины (под дверями)
  box(body, xCab + cabL / 2 - 0.01, cy0 + cabH - 0.01, 0, cabL - 0.02, 0.02, W - 0.004); // крыша кабины
  box(body, xCab + cabL + 0.045, cy0 + 0.04, 0, 0.09, 0.08, W - 0.01);   // моторный отсек
  // лобовое стекло (наклонная плоскость)
  {
    const xa = xCab + cabL - 0.02, xb = xCab + cabL + 0.03, ya = cy0 + cabH - 0.02, yb = cy0 + 0.08, z = W / 2 - 0.006;
    quad(bodyGlass, [xb, yb, z], [xb, yb, -z], [xa, ya, -z], [xa, ya, z]);
    quad(bodyGlass, [xa, ya, z], [xa, ya, -z], [xb, yb, -z], [xb, yb, z]);
    // стойки по бокам
    tri(body, [xCab + cabL - 0.02, yb, z + 0.004], [xb, yb, z + 0.004], [xa, ya, z + 0.004]);
    tri(body, [xb, yb, -z - 0.004], [xCab + cabL - 0.02, yb, -z - 0.004], [xa, ya, -z - 0.004]);
  }
  box(bump, xCab + cabL + 0.094, cy0 + 0.012, 0, 0.012, 0.03, W + 0.004); // передний бампер
  box(bump, x0 - 0.006, cy0 + 0.005, 0, 0.012, 0.02, W);                 // задний бампер
  box(bump, xCab + cabL + 0.0905, cy0 + 0.05, 0, 0.003, 0.03, 0.09);     // решётка
  box(lamps, xCab + cabL + 0.0905, cy0 + 0.055, 0.07, 0.004, 0.022, 0.035);
  box(lamps, xCab + cabL + 0.0905, cy0 + 0.055, -0.07, 0.004, 0.022, 0.035);
  box(tails, x0 - 0.001, cy0 + 0.04, 0.085, 0.004, 0.04, 0.02);
  box(tails, x0 - 0.001, cy0 + 0.04, -0.085, 0.004, 0.04, 0.02);
  // колёса
  const r = 0.042;
  for (const wx of [x0 + 0.08, xCab + cabL + 0.03]) for (const s of [1, -1]) {
    cylZ(tires, wx, r, s * (W / 2 - 0.012), r, 0.03);
    cylZ(rims, wx, r, s * (W / 2 + 0.0035), r * 0.55, 0.002);
  }
  root.addChild(meshNode('Кузов', [[white, body], [glass, bodyGlass], [dark, tires], [rim, rims], [grey, bump], [light, lamps], [red, tails], [cargo, inner], [stripe, strip]]));

  // двери кабины: петля у переднего края, поворот вокруг Y
  for (const s of [1, -1]) {
    const dw = cabL - 0.03, dh = cabH - 0.07;
    const hinge = doc.createNode(s > 0 ? 'Дверь_правая' : 'Дверь_левая').setTranslation([xCab + cabL - 0.02, cy0 + 0.07, s * (W / 2)]);
    const d = [], dg = [];
    box(d, -dw / 2, 0.02, 0, dw, 0.04, 0.006);
    box(d, -dw + 0.004, dh / 2, 0, 0.008, dh, 0.006);
    box(dg, -dw / 2 + 0.004, 0.04 + (dh - 0.04) / 2, 0, dw - 0.008, dh - 0.04, 0.003);
    hinge.addChild(meshNode('панель', [[white, d], [glass, dg]]));
    root.addChild(hinge);
    animRot(hinge, [0, 1, 0], s * 70);
  }
  // задние распашные двери
  for (const s of [1, -1]) {
    const dw = W / 2, dh = bh - 0.004;
    const hinge = doc.createNode(s > 0 ? 'Задняя_дверь_1' : 'Задняя_дверь_2').setTranslation([x0, by, s * (W / 2)]);
    const d = [], h = [];
    box(d, -0.003, 0, -s * dw / 2, 0.006, dh, dw - 0.002);
    box(h, -0.008, 0, -s * (dw - 0.015), 0.004, 0.03, 0.006);
    hinge.addChild(meshNode('створка', [[white, d], [grey, h]]));
    root.addChild(hinge);
    animRot(hinge, [0, 1, 0], s * 100, 0.2);
  }
  await new NodeIO().write(path.join(out, 'gazelle.glb'), doc);
}

// ---------- Дом, ширина ≈ 0.4 м ----------
async function house() {
  const { doc, scene, mat, meshNode, animRot, animMove } = makeDoc();
  const wall = mat('Стены', 0xe9dcc3, 0.85), roofM = mat('Крыша', 0x9c3b2b, 0.7), wood = mat('Дерево', 0x7a4e2d, 0.8);
  const glass = mat('Окна', 0x8fc6e8, 0.1, 0.2), base = mat('Цоколь', 0x8a8580, 0.9), grass = mat('Газон', 0x6fa04a, 0.95);
  const floorM = mat('Пол', 0xc79a64, 0.7), sofa = mat('Диван', 0x2f6f8f, 0.8), brick = mat('Труба', 0x7b4a3a, 0.9);
  const root = doc.createNode('Дом'); scene.addChild(root);
  const L = 0.36, D = 0.26, H = 0.16, t = 0.008, y0 = 0.012;
  const w = [], wins = [], b = [], gr = [], fl = [], so = [], wd = [];
  box(gr, 0, 0.003, 0, L + 0.12, 0.006, D + 0.14);               // участок
  box(b, 0, y0 / 2 + 0.003, 0, L + 0.01, y0, D + 0.01);            // цоколь
  box(fl, 0, y0 + 0.002, 0, L - 2 * t, 0.004, D - 2 * t);          // пол
  const cy = y0 + H / 2;
  box(w, 0, cy, -D / 2 + t / 2, L, H, t);                          // задняя стена
  box(w, L / 2 - t / 2, cy, 0, t, H, D);                           // правая
  box(w, -L / 2 + t / 2, cy, 0, t, H, D);                          // левая
  // фасад с проёмом двери (ширина 0.05, высота 0.1) и окнами
  const zf = D / 2 - t / 2, dw = 0.05, dh = 0.1;
  box(w, -(L / 4 + dw / 4), cy, zf, L / 2 - dw / 2, H, t);
  box(w, (L / 4 + dw / 4), cy, zf, L / 2 - dw / 2, H, t);
  box(w, 0, y0 + dh + (H - dh) / 2, zf, dw, H - dh, t);
  for (const x of [-0.11, 0.11]) {
    box(wins, x, cy + 0.01, D / 2 + 0.001, 0.06, 0.05, 0.002);
    box(wd, x, cy + 0.01, D / 2 + 0.0025, 0.004, 0.05, 0.002);
    box(wd, x, cy - 0.018, D / 2 + 0.004, 0.07, 0.006, 0.008);
  }
  for (const z of [-0.05, 0.05]) box(wins, L / 2 + 0.001, cy + 0.01, z, 0.002, 0.05, 0.05);
  // мебель внутри — видна, когда снимается крыша
  box(so, -0.08, y0 + 0.02, -0.07, 0.12, 0.03, 0.05);
  box(so, -0.08, y0 + 0.045, -0.092, 0.12, 0.03, 0.01);
  box(wd, 0.07, y0 + 0.03, -0.02, 0.08, 0.006, 0.05);
  for (const [x, z] of [[0.035, -0.04], [0.105, -0.04], [0.035, 0], [0.105, 0]]) box(wd, x, y0 + 0.015, z, 0.005, 0.03, 0.005);
  box(wd, 0, y0 + 0.004, D / 2 + 0.03, 0.07, 0.006, 0.05);          // крыльцо
  root.addChild(meshNode('Стены', [[grass, gr], [base, b], [floorM, fl], [wall, w], [glass, wins], [wood, wd], [sofa, so]]));

  // крыша — поднимается и уезжает назад
  const roof = doc.createNode('Крыша').setTranslation([0, 0, 0]);
  const rg = [], ch = [];
  gable(rg, 0, y0 + H, 0, L, D, 0.1, 0.02);
  box(ch, 0.1, y0 + H + 0.08, -0.05, 0.03, 0.08, 0.03);
  roof.addChild(meshNode('скаты', [[roofM, rg], [brick, ch]]));
  root.addChild(roof);
  animMove(roof, [0, 0, 0], [0, 0.2, -0.32], 0.3);

  // входная дверь, петля слева от проёма
  const hinge = doc.createNode('Входная_дверь').setTranslation([-dw / 2, y0, D / 2 - t / 2]);
  const dg = [], knob = [];
  box(dg, dw / 2, dh / 2, 0, dw - 0.002, dh - 0.002, 0.006);
  box(knob, dw - 0.008, dh / 2, 0.005, 0.005, 0.005, 0.005);
  hinge.addChild(meshNode('полотно', [[wood, dg], [brick, knob]]));
  root.addChild(hinge);
  animRot(hinge, [0, 1, 0], -100);

  await new NodeIO().write(path.join(out, 'house.glb'), doc);
}

await van();
await house();
console.log('ok');
