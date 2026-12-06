import * as THREE from 'three';
import { PENS } from '../data/catalog.js';
import { buildPenPhysics } from '../physics/world.js';
import { makeBarrelPatternTexture, makeInkWindowTexture, makePrintTexture } from './textures.js';

const LATHE_SEGS = 48;
const matCache = new Map();

export function getPenMaterial(spec) {
  const low = window.__penQuality === 'low';
  const key = (low ? 'L|' : '') + spec;
  if (matCache.has(key)) return matCache.get(key);
  const mat = buildPenMaterial(spec);
  if (low && mat.transmission > 0) {
    mat.transmission = 0;
    mat.transparent = true;
    mat.opacity = /^clear|^tint/.test(spec) ? 0.45 : 0.75;
    mat.depthWrite = false;
  }
  matCache.set(key, mat);
  return mat;
}

function buildPenMaterial(spec) {
  const [kind, arg] = spec.split(':');
  const col = arg && arg.startsWith('#') ? new THREE.Color(arg) : null;
  switch (kind) {
    case 'gloss':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.26, clearcoat: 0.6, clearcoatRoughness: 0.1 });
    case 'matte':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.72, sheen: 0.25, sheenRoughness: 0.9, sheenColor: new THREE.Color(0x555555) });
    case 'satin':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.3 });
    case 'metallic':
      return new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.55, roughness: 0.34, clearcoat: 0.8, clearcoatRoughness: 0.08 });
    case 'lacquer':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.12, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.02 });
    case 'clear':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.08, transmission: 1, thickness: 0.1, ior: 1.49, clearcoat: 0.5, transparent: true });
    case 'tint':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.1, transmission: 0.92, thickness: 0.25, ior: 1.49, attenuationColor: col, attenuationDistance: 0.35, clearcoat: 0.5, transparent: true });
    case 'milk':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.3, transmission: 0.45, thickness: 0.4, ior: 1.49, clearcoat: 0.4, transparent: true });
    case 'smoke':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.2, transmission: 0.55, thickness: 0.3, ior: 1.49, attenuationColor: col, attenuationDistance: 0.9, clearcoat: 0.6, transparent: true });
    case 'frost':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.45, transmission: 0.85, thickness: 0.15, ior: 1.49, transparent: true });
    case 'rubber':
      return new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.86, sheen: 0.5, sheenRoughness: 0.7, sheenColor: new THREE.Color(0x3a3a3a) });
    case 'chrome':
      return new THREE.MeshPhysicalMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.14, envMapIntensity: 0.7 });
    case 'steel':
      return new THREE.MeshPhysicalMaterial({ color: 0x9a9ea5, metalness: 1, roughness: 0.4, anisotropy: 0.5, envMapIntensity: 0.55 });
    case 'gold':
      return new THREE.MeshPhysicalMaterial({ color: 0xe2bd68, metalness: 1, roughness: 0.18, envMapIntensity: 0.8 });
    case 'resin':
      return new THREE.MeshPhysicalMaterial({ color: 0x050506, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.02 });
    case 'wood':
      return new THREE.MeshPhysicalMaterial({ color: 0xe0b27a, roughness: 0.78 });
    case 'graphite':
      return new THREE.MeshPhysicalMaterial({ color: 0x2c2c2e, metalness: 0.55, roughness: 0.35 });
    case 'hexstripe':
      return new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.12, flatShading: true });
    case 'white':
      return new THREE.MeshPhysicalMaterial({ color: 0xf6f6f2, roughness: 0.3, clearcoat: 0.8 });
    case 'tape':
      return new THREE.MeshPhysicalMaterial({ color: 0xece6d4, roughness: 0.35, transmission: 0.25, thickness: 0.02, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
    case 'tex': {
      const tex = makeBarrelPatternTexture(arg);
      const isMetal = arg === 'writometer';
      return new THREE.MeshPhysicalMaterial({ map: tex, roughness: isMetal ? 0.3 : 0.28, metalness: isMetal ? 0.35 : 0, clearcoat: 0.7, clearcoatRoughness: 0.08 });
    }
    default:
      return new THREE.MeshPhysicalMaterial({ color: col || 0x888888, roughness: 0.4 });
  }
}

function buildLathe(pts) {
  const geo = new THREE.LatheGeometry(
    pts.map(([r, z]) => new THREE.Vector2(Math.max(0, r), z)),
    LATHE_SEGS
  );
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    minY = Math.min(minY, pos.getY(i));
    maxY = Math.max(maxY, pos.getY(i));
  }
  for (let i = 0; i < pos.count; i++) {
    uv.setY(i, (pos.getY(i) - minY) / (maxY - minY || 1));
  }
  geo.rotateZ(-Math.PI / 2);
  return geo;
}

function profileForPart(part) {
  const r0 = part.r0;
  const r1 = part.r1 ?? part.r0;
  const z0 = part.z0;
  const z1 = part.z1;
  const pts = [];
  const bev = Math.min(0.06, (z1 - z0) * 0.2);

  if (part.k === 'end' && !part.front) {
    pts.push([0, z0]);
    for (let i = 0; i <= 7; i++) {
      const a = (i / 7) * (Math.PI / 2);
      pts.push([r0 * 0.3 + r0 * 0.7 * Math.sin(a), z0 + 0.16 * (1 - Math.cos(a))]);
    }
    pts.push([r1, z1 - bev], [r1 * 0.97, z1], [0, z1]);
    return pts;
  }

  if (part.k === 'end' && part.front) {
    const capH = Math.max(0.05, z1 - z0 - bev);
    pts.push([0, z0], [r0 * 0.97, z0], [r0, z0 + bev]);
    for (let i = 0; i <= 8; i++) {
      const a = (i / 8) * (Math.PI / 2);
      pts.push([Math.max(r1 * 0.2, r0 * Math.cos(a)), z1 - capH + capH * Math.sin(a)]);
    }
    pts.push([0, z1]);
    return pts;
  }

  if (part.k === 'cap') {
    pts.push([0, z0], [r0 - 0.035, z0], [r0 + 0.012, z0 + 0.05], [r0 + 0.012, z0 + 0.16], [r0, z0 + 0.2]);
    const dome = Math.min(0.5, r1 * 0.85);
    pts.push([r1, z1 - dome]);
    const squash = part.star ? 0.7 : 0.5;
    for (let i = 1; i <= 12; i++) {
      const a = (i / 12) * (Math.PI / 2);
      pts.push([r1 * Math.cos(a), z1 - dome + dome * Math.sin(a) * squash]);
    }
    pts.push([0, z1 - dome * (1 - squash)]);
    return pts;
  }

  if (part.k === 'ribbed') {
    pts.push([0, z0], [r0 - 0.05, z0], [r0 - 0.02, z0 + 0.05]);
    const ribs = Math.round((z1 - z0) / (part.soft ? 0.32 : 0.2));
    for (let i = 0; i <= ribs * 4; i++) {
      const t = i / (ribs * 4);
      pts.push([r0 - 0.03 + 0.03 * Math.abs(Math.sin(t * ribs * Math.PI)), z0 + 0.06 + t * (z1 - z0 - 0.12)]);
    }
    pts.push([r0 - 0.05, z1], [0, z1]);
    return pts;
  }

  if (part.k === 'ring') {
    return [[0, z0], [r0 - 0.02, z0], [r0, z0 + 0.025], [r0, z1 - 0.025], [r0 - 0.02, z1], [0, z1]];
  }
  if (part.k === 'cone') {
    return [[0, z0], [r0, z0], [(r0 + r1) / 2 + (r0 - r1) * 0.12, (z0 + z1) / 2], [r1, z1], [0, z1]];
  }
  return [[0, z0], [r0 * 0.97, z0], [r0, z0 + bev], [r1, z1 - bev], [r1 * 0.97, z1], [0, z1]];
}

function buildClip(clip, baseR) {
  const g = new THREE.Group();
  const mat = getPenMaterial(clip.m);
  const gap = clip.low ? 0.03 : clip.flat ? 0.035 : 0.06;
  const shape = new THREE.Shape();
  const hw = clip.w / 2;

  if (clip.arrow) {
    shape.moveTo(clip.z0, 0);
    shape.lineTo(clip.z0 + 0.55, hw * 1.35);
    shape.lineTo(clip.z0 + 0.5, hw * 0.55);
    shape.lineTo(clip.z1 - 0.9, hw * 0.55);
    shape.lineTo(clip.z1 - 0.5, hw * 1.25);
    shape.lineTo(clip.z1, hw * 1.25);
    shape.lineTo(clip.z1, -hw * 1.25);
    shape.lineTo(clip.z1 - 0.5, -hw * 1.25);
    shape.lineTo(clip.z1 - 0.9, -hw * 0.55);
    shape.lineTo(clip.z0 + 0.5, -hw * 0.55);
    shape.lineTo(clip.z0 + 0.55, -hw * 1.35);
    shape.closePath();
  } else {
    const r = hw * 0.8;
    shape.moveTo(clip.z0 + r, -r);
    shape.absarc(clip.z0 + r, 0, r, -Math.PI / 2, Math.PI / 2, true);
    shape.lineTo(clip.z1, hw);
    shape.lineTo(clip.z1, -hw);
    shape.closePath();
  }

  const ext = new THREE.ExtrudeGeometry(shape, {
    depth: clip.t,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.02,
    bevelSegments: 2,
    curveSegments: 10
  });
  ext.rotateX(-Math.PI / 2);
  const blade = new THREE.Mesh(ext, mat);
  blade.position.y = baseR + gap;
  g.add(blade);

  if (clip.stripe) {
    const st = new THREE.Mesh(
      new THREE.BoxGeometry((clip.z1 - clip.z0) * 0.7, 0.01, clip.w * 0.28),
      getPenMaterial('gloss:' + clip.stripe)
    );
    st.position.set(clip.z0 + (clip.z1 - clip.z0) * 0.55, baseR + gap + clip.t + 0.016, 0);
    g.add(st);
  }

  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.55, gap + 0.05, clip.w * 0.85), mat);
  foot.position.set(clip.z1 - 0.28, baseR + gap / 2 - 0.01, 0);
  g.add(foot);

  if (!clip.flat) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(clip.w * 0.32, 12, 8), mat);
    ball.position.set(clip.z0 + 0.22, baseR + gap * 0.4, 0);
    ball.scale.y = 0.6;
    g.add(ball);
  }

  g.traverse(obj => {
    if (obj.isMesh) obj.castShadow = true;
  });
  return g;
}

function buildSnowcapStar(radius, xPos) {
  const shape = new THREE.Shape();
  for (let i = 0; i <= 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const r = i % 2 ? radius * 0.55 : radius;
    i ? shape.lineTo(Math.cos(a) * r, Math.sin(a) * r) : shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.02,
    bevelEnabled: true,
    bevelSize: 0.03,
    bevelThickness: 0.01,
    bevelSegments: 2
  });
  geo.rotateY(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, getPenMaterial('white'));
  mesh.position.x = xPos;
  return mesh;
}

function buildHexPencilBody(part) {
  const r = part.r0 / Math.cos(Math.PI / 6);
  const len = part.z1 - part.z0;
  const geo = new THREE.CylinderGeometry(r, r, len, 6, 1, false).toNonIndexed();
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const red = new THREE.Color('#c3161d');
  const black = new THREE.Color('#111112');
  const wood = new THREE.Color('#e3b680');
  const halfLen = len / 2;

  for (let i = 0; i < pos.count; i += 3) {
    const mx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const mz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const isEndCap =
      Math.abs(pos.getY(i) - pos.getY(i + 1)) < 1e-4 &&
      Math.abs(pos.getY(i) - pos.getY(i + 2)) < 1e-4 &&
      Math.abs(Math.abs(pos.getY(i)) - halfLen) < 0.001;
    const col = isEndCap
      ? wood
      : Math.floor(((Math.atan2(mz, mx) + Math.PI) / (Math.PI * 2)) * 6 + 0.5) % 6 % 2
        ? red
        : black;
    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = col.r;
      colors[(i + k) * 3 + 1] = col.g;
      colors[(i + k) * 3 + 2] = col.b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.rotateZ(-Math.PI / 2);
  geo.translate((part.z0 + part.z1) / 2, 0, 0);
  geo.rotateX(Math.PI / 6);
  geo.computeVertexNormals();

  const g = new THREE.Group();
  g.add(new THREE.Mesh(geo, getPenMaterial('hexstripe')));
  const core = new THREE.Mesh(new THREE.CircleGeometry(0.1, 16), getPenMaterial('graphite'));
  core.rotation.y = -Math.PI / 2;
  core.position.x = part.z0 - 0.002;
  g.add(core);
  return g;
}

function buildTriBody(part) {
  const r = part.r0;
  const corner = Math.min(0.12, r * 0.4);
  const spread = 2 * (r - corner);
  const shape = new THREE.Shape();
  let first = true;
  for (const deg of [90, 210, 330]) {
    const rad = (deg * Math.PI) / 180;
    const cx = Math.cos(rad) * spread;
    const cy = Math.sin(rad) * spread;
    const a0 = ((deg - 60) * Math.PI) / 180;
    const a1 = ((deg + 60) * Math.PI) / 180;
    for (let i = 0; i <= 6; i++) {
      const a = a0 + ((a1 - a0) * i) / 6;
      const x = cx + Math.cos(a) * corner;
      const y = cy + Math.sin(a) * corner;
      if (first) {
        shape.moveTo(x, y);
        first = false;
      } else {
        shape.lineTo(x, y);
      }
    }
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: part.z1 - part.z0,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 6
  });
  geo.rotateY(Math.PI / 2);
  geo.translate(part.z0, 0, 0);
  return new THREE.Mesh(geo, getPenMaterial(part.m));
}

function buildCylPrint(part, r) {
  const pr = part.print;
  const tex = makePrintTexture(pr.text, pr.color, pr);
  const pad = pr.ring ? 0.02 : pr.short ? (part.z1 - part.z0) * 0.25 : 0.5;
  const geo = new THREE.LatheGeometry(
    [new THREE.Vector2(r, part.z0 + pad), new THREE.Vector2(r, part.z1 - pad)],
    LATHE_SEGS, 0, Math.PI * 2
  );
  geo.rotateZ(-Math.PI / 2);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({
      map: tex, transparent: true, roughness: 0.35, clearcoat: 0.4,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
    })
  );
  mesh.renderOrder = 2;
  return mesh;
}

function buildTriPrint(part) {
  const pr = part.print;
  const tex = makePrintTexture(pr.text, pr.color, { ...pr, flat: true });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry((part.z1 - part.z0) * 0.45, 0.3),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
  );
  mesh.rotation.x = -Math.PI / 6;
  mesh.position.set((part.z0 + part.z1) / 2, 0.5 * (part.r0 + 0.006), 0.866 * (part.r0 + 0.006));
  return mesh;
}

function buildCoinMod(part) {
  const g = new THREE.Group();
  const coin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.15, 40), getPenMaterial('steel'));
  coin.position.set((part.z0 + part.z1) / 2, part.r0 + 0.08, 0);
  g.add(coin);
  const tape = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1.5, 40, 1, true).rotateZ(-Math.PI / 2),
    getPenMaterial('tape')
  );
  tape.scale.set(1, part.r0 + 0.2, part.r0 + 0.08);
  tape.position.set((part.z0 + part.z1) / 2, 0.08, 0);
  g.add(tape);
  return g;
}

function buildBandMod(part) {
  const g = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const torus = new THREE.Mesh(new THREE.TorusGeometry(part.r0 - 0.03, 0.045, 8, 40), getPenMaterial(part.m));
    torus.rotation.y = Math.PI / 2;
    torus.position.x = part.z0 + 0.4 + i * 0.5;
    g.add(torus);
  }
  return g;
}

function buildEraserMod(part) {
  const g = new THREE.Group();
  const w = part.r0 * 2.1;
  const rubber = new THREE.Mesh(new THREE.BoxGeometry(part.z1 - part.z0, w, w), getPenMaterial(part.m));
  rubber.position.x = (part.z0 + part.z1) / 2;
  const sleeve = new THREE.Mesh(
    new THREE.BoxGeometry((part.z1 - part.z0) * 0.55, w + 0.02, w + 0.02),
    getPenMaterial('matte:#2c6fd6')
  );
  sleeve.position.x = part.z0 + (part.z1 - part.z0) * 0.7;
  g.add(rubber, sleeve);
  return g;
}

function buildPartObject(part) {
  if (part.k === 'hex') return buildHexPencilBody(part);
  if (part.k === 'tri') return buildTriBody(part);
  if (part.k === 'coin') return buildCoinMod(part);
  if (part.k === 'band') return buildBandMod(part);
  if (part.k === 'eraser') return buildEraserMod(part);
  if (part.k === 'brass') {
    return part.show
      ? new THREE.Mesh(
          new THREE.CylinderGeometry(part.r0, part.r0, part.z1 - part.z0, 16)
            .rotateZ(-Math.PI / 2)
            .translate((part.z0 + part.z1) / 2, 0, 0),
          getPenMaterial('gold')
        )
      : null;
  }
  return new THREE.Mesh(buildLathe(profileForPart(part)), getPenMaterial(part.m || 'clear:#f2f5f8'));
}

export function buildSinglePenAssembly(def) {
  const root = new THREE.Group();
  let mirrorGroup = null;

  for (const rawPart of def.parts) {
    let part = rawPart;
    let target = root;
    if (rawPart.mirror) {
      part = { ...rawPart, z0: rawPart.mirror.z0, z1: rawPart.mirror.z1, r0: rawPart.r1 ?? rawPart.r0, r1: rawPart.r0 };
      if (!mirrorGroup) {
        mirrorGroup = new THREE.Group();
        mirrorGroup.scale.x = -1;
        mirrorGroup.position.x = rawPart.mirror.A;
        root.add(mirrorGroup);
      }
      target = mirrorGroup;
    }

    const obj = buildPartObject(part);
    if (!obj) continue;
    obj.traverse(m => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    target.add(obj);

    const maxR = Math.max(part.r0, part.r1 ?? part.r0);
    if (part.refill) {
      const len = part.z1 - part.z0;
      const inkLen = len * 0.72;
      const ink = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, inkLen, 16).rotateZ(-Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ color: part.refill.ink, roughness: 0.25, transmission: 0.2, thickness: 0.2 })
      );
      ink.position.x = part.z0 + 0.6 + inkLen / 2;
      const empty = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, len - inkLen, 16).rotateZ(-Math.PI / 2),
        getPenMaterial('frost:#f4f4f4')
      );
      empty.position.x = part.z0 + 0.6 + inkLen + (len - inkLen) / 2 - 0.3;
      target.add(ink, empty);
    }

    if (part.k === 'window') {
      const len = part.z1 - part.z0;
      const win = new THREE.Mesh(
        new THREE.CylinderGeometry(maxR * 0.8, maxR * 0.8, len, 24).rotateZ(-Math.PI / 2),
        new THREE.MeshPhysicalMaterial({ map: makeInkWindowTexture(part.ink), roughness: 0.25 })
      );
      win.position.x = (part.z0 + part.z1) / 2;
      target.add(win);
    }

    if (part.print) {
      target.add(
        part.k === 'tri'
          ? buildTriPrint(part)
          : buildCylPrint({ ...part, print: { ...part.print, flip: !!rawPart.mirror } }, maxR + 0.004)
      );
    }
    if (part.clip) target.add(buildClip(part.clip, maxR));
    if (part.star) {
      target.add(buildSnowcapStar(0.17, part.z1 + 0.002 - Math.min(0.5, (part.r1 ?? part.r0) * 0.85) * 0.3));
    }
  }
  return root;
}

export function buildPenMesh(def) {
  const phys = buildPenPhysics(def);
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const roll = new THREE.Group();
  root.add(tilt);
  tilt.add(roll);

  let body;
  if (def.twin) {
    const baseDef = PENS[def.twin];
    body = new THREE.Group();
    const baseR = buildPenPhysics(baseDef).rmax;
    const left = buildSinglePenAssembly(baseDef);
    const right = buildSinglePenAssembly(baseDef);
    left.position.z = -baseR * 1.01;
    right.position.z = baseR * 1.01;
    right.rotation.x = 2.3;
    body.add(left, right);
    for (const tz of def.tape) {
      const tape = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 1.6, 40, 1, true).rotateZ(-Math.PI / 2),
        getPenMaterial('tape')
      );
      tape.scale.set(1, baseR * 1.06, baseR * 2.15);
      tape.position.x = tz;
      tape.castShadow = true;
      body.add(tape);
    }
  } else {
    body = buildSinglePenAssembly(def);
  }

  body.position.x = -phys.zc;
  roll.add(body);

  const tiltAngle = def.twin || def.section === 'tri' ? 0 : Math.atan2(phys.rFront - phys.rTail, phys.L * 0.85);
  tilt.rotation.z = tiltAngle;
  const baseY = def.twin
    ? buildPenPhysics(PENS[def.twin]).rmax
    : def.section === 'tri'
      ? phys.rmax - 0.06
      : phys.rTail + phys.zc * Math.tan(tiltAngle);

  root.userData = { tilt, roll, body, P: phys, def, baseY };
  return root;
}
