import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

import { PENS } from '../data/catalog.js';
import { renderPortrait } from '../ui/portraits.js';
import { buildPenMesh, getPenMaterial } from './penMesh.js';
import {
  makeChalkboardTexture,
  makeDeskTextures,
  makeFloorTextures,
  makeGeometryBoxTextures,
  makeWallTexture,
  seededRandom
} from './textures.js';

const FLOOR_Y = -76;
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const pickPlane = new THREE.Plane();

const LensShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    vignette: { value: 0.32 },
    grain: { value: 0.035 },
    letterbox: { value: 0 },
    aspect: { value: 1.6 }
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time, vignette, grain, letterbox, aspect; varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec2 uv = vUv; vec2 c = uv - 0.5;
      float d = length(c * vec2(aspect, 1.0)) / aspect * 1.6;
      float ca = 0.0012 * d * d;
      vec3 col = vec3(
        texture2D(tDiffuse, uv + c * ca).r,
        texture2D(tDiffuse, uv).g,
        texture2D(tDiffuse, uv - c * ca).b
      );
      col *= 1.0 - vignette * smoothstep(0.25, 1.1, d);
      col += (hash(uv * 1000.0 + time) - 0.5) * grain;
      float lb = letterbox * 0.11;
      if (uv.y < lb || uv.y > 1.0 - lb) col = vec3(0.0);
      gl_FragColor = vec4(col, 1.0);
    }`
};

export class CameraRig {
  constructor() {
    this.pos = new THREE.Vector3(0, 60, 90);
    this.tgt = new THREE.Vector3();
    this.dPos = this.pos.clone();
    this.dTgt = this.tgt.clone();
    this.up = new THREE.Vector3(0, 1, 0);
    this.dUp = new THREE.Vector3(0, 1, 0);
    this.topAng = null;
    this.dTopAng = null;
    this.fov = 30;
    this.dFov = 30;
    this.lambda = 3;
    this.shake = 0;
    this.t = 0;
    this.handheld = 0.5;
    this.orbit = null;
  }

  shot(pos, tgt, opts = {}) {
    this.orbit = null;
    this.dPos.copy(pos);
    this.dTgt.copy(tgt);
    if (opts.topAng !== undefined) {
      if (this.dTopAng === null) this.topAng = opts.topAng;
      this.dTopAng = opts.topAng;
      this.dUp.set(-Math.sin(this.dTopAng), 0, -Math.cos(this.dTopAng));
    } else {
      this.dTopAng = null;
      this.dUp.set(0, 1, 0);
    }
    if (opts.fov) this.dFov = opts.fov;
    this.lambda = opts.lambda ?? 3;
    if (opts.snap) {
      this.pos.copy(pos);
      this.tgt.copy(tgt);
      this.topAng = this.dTopAng;
      this.up.copy(this.dUp);
      this.fov = this.dFov;
    }
  }

  orbitAround(center, radius, height, speed, fov) {
    this.dTopAng = null;
    this.dUp.set(0, 1, 0);
    this.orbit = {
      center: center.clone(),
      radius,
      height,
      speed,
      ang: this.orbit ? this.orbit.ang : Math.atan2(this.pos.x - center.x, this.pos.z - center.z)
    };
    this.dFov = fov || this.dFov;
    this.lambda = 1.6;
  }

  update(dt) {
    this.t += dt;
    if (this.orbit) {
      const o = this.orbit;
      o.ang += o.speed * dt;
      this.dPos.set(
        o.center.x + Math.sin(o.ang) * o.radius,
        o.center.y + o.height,
        o.center.z + Math.cos(o.ang) * o.radius
      );
      this.dTgt.copy(o.center);
    }
    const alpha = 1 - Math.exp(-this.lambda * dt);
    this.pos.lerp(this.dPos, alpha);
    this.tgt.lerp(this.dTgt, alpha);
    if (this.dTopAng !== null) {
      if (this.topAng === null) this.topAng = this.dTopAng;
      this.topAng += (this.dTopAng - this.topAng) * Math.min(1, alpha * 1.4);
      this.dUp.set(-Math.sin(this.topAng), 0, -Math.cos(this.topAng));
    } else {
      this.topAng = null;
    }
    this.up.lerp(this.dUp, alpha);
    if (this.up.lengthSq() < 1e-4) this.up.set(0, 1, 0);
    else this.up.normalize();
    this.fov += (this.dFov - this.fov) * alpha;
    this.shake *= Math.exp(-dt * 7);
  }

  apply(cam) {
    const t = this.t;
    const hh = this.dTopAng !== null ? 0 : this.handheld;
    const dx = (Math.sin(t * 0.7) * 0.12 + Math.sin(t * 1.9) * 0.05) * hh;
    const dy = (Math.sin(t * 0.9 + 1) * 0.1 + Math.sin(t * 2.3) * 0.04) * hh;
    const sh = this.dTopAng !== null ? 0 : this.shake;
    cam.position.set(
      this.pos.x + dx + (Math.random() - 0.5) * sh,
      this.pos.y + dy + (Math.random() - 0.5) * sh,
      this.pos.z + (Math.random() - 0.5) * sh
    );
    cam.up.copy(this.up);
    cam.lookAt(this.tgt.x + dx * 0.3, this.tgt.y, this.tgt.z);
    if (Math.abs(cam.fov - this.fov) > 0.01) {
      cam.fov = this.fov;
      cam.updateProjectionMatrix();
    }
  }
}

function makePortraitTexture(id) {
  const svg = renderPortrait(id, { plain: true, zoom: 1.4 });
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  const img = new Image();
  img.onload = () => {
    tex.image = img;
    tex.needsUpdate = true;
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return tex;
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || Math.min(innerWidth, innerHeight) < 600;
    this.quality = isMobile ? 'low' : 'high';
    window.__penQuality = this.quality;

    const renderer = (this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance'
    }));
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.quality === 'high' ? 2 : 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#15171a');
    this.camera = new THREE.PerspectiveCamera(30, 1, 2, 4000);
    this.rig = new CameraRig();

    const pmrem = new THREE.PMREMGenerator(renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.22;
    pmrem.dispose();

    this.buildLights();
    this.buildRoom();
    this.buildGizmos();
    this.buildComposer();

    this.pens = new Map();
    this.showcase = [];
    this.boxPens = [];
    this.boxLid = null;
    this.boxClose = null;
    this.boxDismissing = null;
    this.deskId = null;
    this.time = 0;
    this.frameTimes = [];
    this.letterbox = false;
    this.aperture = null;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  buildLights() {
    const sun = (this.sun = new THREE.DirectionalLight('#ffe0b8', 3.4));
    sun.position.set(-240, 190, -70);
    sun.target.position.set(0, 0, 0);
    sun.castShadow = true;
    const sc = sun.shadow;
    const sz = this.quality === 'high' ? 2048 : 1024;
    sc.mapSize.set(sz, sz);
    sc.camera.left = -70;
    sc.camera.right = 70;
    sc.camera.top = 55;
    sc.camera.bottom = -55;
    sc.camera.near = 50;
    sc.camera.far = 700;
    sc.bias = -0.0004;
    sc.normalBias = 0.025;
    this.scene.add(sun, sun.target);

    this.scene.add(new THREE.HemisphereLight('#d6e2ff', '#5e4b3a', 0.32));
    const fill = new THREE.DirectionalLight('#fff1dc', 0.3);
    fill.position.set(40, 120, 160);
    this.scene.add(fill);
  }

  buildRoom() {
    const room = (this.room = new THREE.Group());
    this.scene.add(room);

    const floorTex = makeFloorTextures();
    floorTex.map.repeat.set(24, 24);
    floorTex.roughnessMap.repeat.set(24, 24);
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(1600, 1600),
      new THREE.MeshPhysicalMaterial({
        map: floorTex.map,
        roughnessMap: floorTex.roughnessMap,
        roughness: 0.55,
        clearcoat: 0.35,
        clearcoatRoughness: 0.18
      })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    room.add(floor);

    const wallTex = makeWallTexture('#6f9584', '#e9e2d1');
    const wallMat = rep => {
      const t = wallTex.clone();
      t.needsUpdate = true;
      t.repeat.set(rep, 1);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 });
    };

    const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(1000, 320), wallMat(4));
    frontWall.position.set(0, FLOOR_Y + 160, -520);
    room.add(frontWall);

    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(1000, 320), wallMat(4));
    backWall.position.set(0, FLOOR_Y + 160, 300);
    backWall.rotation.y = Math.PI;
    room.add(backWall);

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(900, 320), wallMat(4));
    rightWall.position.set(380, FLOOR_Y + 160, -110);
    rightWall.rotation.y = -Math.PI / 2;
    room.add(rightWall);

    const ceiling = new THREE.Mesh(
      new THREE.PlaneGeometry(1000, 900),
      new THREE.MeshStandardMaterial({ color: '#efece4', roughness: 1 })
    );
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, FLOOR_Y + 320, -110);
    room.add(ceiling);

    // Window wall with sunlight shafts
    const winWall = new THREE.Group();
    room.add(winWall);
    const winZs = [-380, -180, 20, 210];
    const sillY = FLOOR_Y + 100;
    const winMat = wallMat(1);
    const addStrip = (z0, z1, y0, y1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, y1 - y0), winMat);
      m.position.set(-360, (y0 + y1) / 2, (z0 + z1) / 2);
      m.rotation.y = Math.PI / 2;
      winWall.add(m);
    };
    let curZ = -560;
    for (const wz of winZs) {
      addStrip(curZ, wz - 65, FLOOR_Y, FLOOR_Y + 320);
      addStrip(wz - 65, wz + 65, FLOOR_Y, sillY);
      addStrip(wz - 65, wz + 65, sillY + 160, FLOOR_Y + 320);
      curZ = wz + 65;
    }
    addStrip(curZ, 340, FLOOR_Y, FLOOR_Y + 320);

    const skyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff6e6').multiplyScalar(2.6) });
    const grilleMat = new THREE.MeshStandardMaterial({ color: '#2d4b3c', roughness: 0.6, metalness: 0.3 });
    for (const wz of winZs) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(130, 160), skyMat);
      pane.position.set(-366, sillY + 80, wz);
      pane.rotation.y = Math.PI / 2;
      winWall.add(pane);
      for (let b = 1; b < 6; b++) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2, 160, 1.6), grilleMat);
        bar.position.set(-361, sillY + 80, wz - 65 + (b * 130) / 6);
        winWall.add(bar);
      }
      for (const h of [0, 80, 160]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 130), grilleMat);
        rail.position.set(-361, sillY + h, wz);
        winWall.add(rail);
      }
    }

    // Light shafts
    const shaftTex = (() => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 256;
      const ctx = c.getContext('2d');
      const g1 = ctx.createLinearGradient(0, 0, 0, 256);
      g1.addColorStop(0, 'rgba(255,240,215,0.9)');
      g1.addColorStop(1, 'rgba(255,240,215,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, 64, 256);
      const g2 = ctx.createLinearGradient(0, 0, 64, 0);
      g2.addColorStop(0, 'rgba(0,0,0,1)');
      g2.addColorStop(0.2, 'rgba(0,0,0,0)');
      g2.addColorStop(0.8, 'rgba(0,0,0,0)');
      g2.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, 64, 256);
      return new THREE.CanvasTexture(c);
    })();
    const shaftMat = new THREE.MeshBasicMaterial({
      map: shaftTex,
      transparent: true,
      opacity: 0.07,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const rayDir = new THREE.Vector3(240, -190, 70).normalize();
    for (const wz of winZs) {
      for (let k = 0; k < 2; k++) {
        const shaft = new THREE.Mesh(new THREE.PlaneGeometry(117, 520), shaftMat);
        const origin = new THREE.Vector3(-355, sillY + 96, wz);
        shaft.position.copy(origin).addScaledVector(rayDir, 260);
        shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), rayDir);
        shaft.rotateY(k ? Math.PI / 2 : 0);
        room.add(shaft);
      }
    }

    // Floating dust motes
    const dustCount = this.quality === 'high' ? 700 : 300;
    const dustPos = new Float32Array(dustCount * 3);
    const rnd = seededRandom(3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = -260 + rnd() * 330;
      dustPos[i * 3 + 1] = FLOOR_Y + 20 + rnd() * 220;
      dustPos[i * 3 + 2] = -350 + rnd() * 420;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
      return new THREE.CanvasTexture(c);
    })();
    this.dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        size: 0.55,
        map: dustTex,
        transparent: true,
        opacity: 0.5,
        color: '#fff0d6',
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    room.add(this.dust);

    // Chalkboard + frame + chalk ledge + chalks
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(380, 152),
      new THREE.MeshStandardMaterial({ map: makeChalkboardTexture(), roughness: 0.85 })
    );
    board.position.set(0, FLOOR_Y + 150, -518);
    room.add(board);

    const frameMat = new THREE.MeshStandardMaterial({ color: '#5b3a20', roughness: 0.6 });
    for (const [w, h, x, y] of [
      [392, 6, 0, 76],
      [392, 6, 0, -76],
      [6, 158, -193, 0],
      [6, 158, 193, 0]
    ]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4), frameMat);
      m.position.set(x, FLOOR_Y + 150 + y, -516);
      room.add(m);
    }
    const ledge = new THREE.Mesh(new THREE.BoxGeometry(380, 2, 8), frameMat);
    ledge.position.set(0, FLOOR_Y + 72, -514);
    room.add(ledge);
    for (let i = 0; i < 4; i++) {
      const chalk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.5, 0.5, 6, 8),
        new THREE.MeshStandardMaterial({ color: '#f4f2ea', roughness: 1 })
      );
      chalk.rotation.z = Math.PI / 2;
      chalk.position.set(-120 + i * 14, FLOOR_Y + 73.5, -512);
      room.add(chalk);
    }

    // Ceiling fluorescent tubes
    const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#f4fbff').multiplyScalar(1.6) });
    for (const z of [-350, -150, 50]) {
      for (const x of [-120, 120]) {
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 120, 12), tubeMat);
        tube.rotation.z = Math.PI / 2;
        tube.position.set(x, FLOOR_Y + 320 - 6, z);
        room.add(tube);
      }
    }

    // Teacher desk + surrounding student desks
    const teacherDesk = new THREE.Mesh(
      new RoundedBoxGeometry(150, 6, 70, 2, 1),
      new THREE.MeshStandardMaterial({ color: '#6b4325', roughness: 0.45 })
    );
    teacherDesk.position.set(110, FLOOR_Y + 78, -440);
    teacherDesk.castShadow = true;
    room.add(teacherDesk);

    this.otherDesks = new THREE.Group();
    room.add(this.otherDesks);
    for (const [z] of [[-150, -1], [-280, -1], [-410, 1]]) {
      for (const x of [-120, 0, 120]) {
        if (x !== 0 || z !== 0) this.otherDesks.add(this.simpleDesk(x, z));
      }
    }
    for (const x of [-120, 120]) this.otherDesks.add(this.simpleDesk(x, 0));

    // School bag, stacked notebooks, pen cup, pencil box
    const bag = new THREE.Mesh(
      new RoundedBoxGeometry(32, 40, 16, 4, 5),
      new THREE.MeshStandardMaterial({ color: '#23324f', roughness: 0.9 })
    );
    bag.position.set(62, FLOOR_Y + 20, 40);
    bag.rotation.y = 0.4;
    bag.castShadow = true;
    room.add(bag);

    const bookMat = new THREE.MeshStandardMaterial({ color: '#b98d5d', roughness: 0.85 });
    for (let i = 0; i < 3; i++) {
      const nb = new THREE.Mesh(new THREE.BoxGeometry(17, 0.8, 24), bookMat);
      nb.position.set(-118 + i * 1.2, 0.4 + i * 0.85, -4 + i * 0.6);
      nb.rotation.y = 0.15 * i - 0.2;
      nb.castShadow = true;
      nb.receiveShadow = true;
      room.add(nb);
      const label = new THREE.Mesh(
        new THREE.PlaneGeometry(9, 4),
        new THREE.MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.9 })
      );
      label.rotation.x = -Math.PI / 2;
      label.position.set(0, 0.41, -5);
      nb.add(label);
    }

    const bottle = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.6, 24, 32), getPenMaterial('steel'));
    bottle.position.set(108, 12, -10);
    bottle.castShadow = true;
    room.add(bottle);

    const bottleCap = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 3, 32), getPenMaterial('gloss:#1b4fae'));
    bottleCap.position.set(108, 25.5, -10);
    room.add(bottleCap);

    const redBox = new THREE.Mesh(
      new RoundedBoxGeometry(18, 2.2, 9, 2, 0.6),
      new THREE.MeshPhysicalMaterial({ color: '#c0392b', metalness: 0.6, roughness: 0.35, clearcoat: 1 })
    );
    redBox.position.set(-130, 1.1, 12);
    redBox.rotation.y = -0.3;
    redBox.castShadow = true;
    room.add(redBox);
  }

  simpleDesk(x, z) {
    const g = new THREE.Group();
    if (!this._deskMat) {
      const tex = makeDeskTextures({ W: 84, H: 46, seed: 99, tone: 2 }, 512);
      this._deskMat = new THREE.MeshPhysicalMaterial({ map: tex.map, roughness: 0.5, clearcoat: 0.3 });
      this._frameMat = new THREE.MeshStandardMaterial({ color: '#2f4a3b', roughness: 0.55, metalness: 0.35 });
    }
    const top = new THREE.Mesh(new RoundedBoxGeometry(84, 3, 46, 2, 0.6), this._deskMat);
    top.position.y = -1.5;
    top.castShadow = top.receiveShadow = true;
    g.add(top);
    this.frame(g, 84, 46, this._frameMat, 'classic');
    g.position.set(x, 0, z);
    return g;
  }

  frame(group, W, H, mat, style = 'classic') {
    if (style === 'library') {
      const legGeo = new THREE.BoxGeometry(3.6, 73, 3.6);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(legGeo, mat);
          leg.position.set(sx * (W / 2 - 5), FLOOR_Y + 36.5, sz * (H / 2 - 5));
          leg.castShadow = true;
          group.add(leg);
        }
      }
      const apronFront = new THREE.BoxGeometry(W - 10, 5.2, 1.8);
      for (const sz of [-1, 1]) {
        const apron = new THREE.Mesh(apronFront, mat);
        apron.position.set(0, -5.6, sz * (H / 2 - 5));
        group.add(apron);
      }
      const apronSide = new THREE.BoxGeometry(1.8, 5.2, H - 10);
      for (const sx of [-1, 1]) {
        const apron = new THREE.Mesh(apronSide, mat);
        apron.position.set(sx * (W / 2 - 5), -5.6, 0);
        group.add(apron);
      }
      return;
    }

    if (style === 'staffroom') {
      const legGeo = new THREE.CylinderGeometry(1.5, 1.3, 73, 12);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const leg = new THREE.Mesh(legGeo, mat);
          leg.position.set(sx * (W / 2 - 4.5), FLOOR_Y + 36.5, sz * (H / 2 - 4.5));
          leg.castShadow = true;
          group.add(leg);
        }
      }
      const darkApronMat = new THREE.MeshStandardMaterial({ color: '#2b2d30', roughness: 0.55, metalness: 0.2 });
      const apron = new THREE.Mesh(new THREE.BoxGeometry(W - 10, 4, H - 10), darkApronMat);
      apron.position.set(0, -5, 0);
      group.add(apron);
      return;
    }

    if (style === 'double') {
      const halfW = W / 2 - 1;
      for (const hx of [-W / 4, W / 4]) {
        const sub = new THREE.Group();
        sub.position.x = hx;
        this.frame(sub, halfW, H, mat, 'classic');
        group.add(sub);
      }
      return;
    }

    const legGeo = new THREE.CylinderGeometry(1.4, 1.4, 73, 10);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, mat);
        leg.position.set(sx * (W / 2 - 4), FLOOR_Y + 36.5, sz * (H / 2 - 4));
        leg.castShadow = true;
        group.add(leg);
      }
    }
    const railGeo = new THREE.CylinderGeometry(1, 1, W - 8, 10);
    for (const sz of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, mat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, FLOOR_Y + 14, sz * (H / 2 - 4));
      group.add(rail);
    }
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(W - 6, 1.2, H - 12), mat);
    shelf.position.set(0, -16, -3);
    shelf.receiveShadow = true;
    group.add(shelf);

    if (style === 'exam') {
      const backLip = new THREE.Mesh(new THREE.BoxGeometry(W + 0.2, 0.7, 0.7), mat);
      backLip.position.set(0, 0.25, -H / 2 + 0.35);
      backLip.castShadow = true;
      group.add(backLip);
    }

    const bench = new THREE.Mesh(new RoundedBoxGeometry(W, 3, 26, 2, 0.6), this._benchMat || this._deskMat || mat);
    bench.position.set(0, FLOOR_Y + 44, H / 2 + 24);
    bench.castShadow = bench.receiveShadow = true;
    group.add(bench);
    for (const sx of [-1, 1]) {
      const bl = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 43, 8), mat);
      bl.position.set(sx * (W / 2 - 5), FLOOR_Y + 21.5, H / 2 + 24);
      group.add(bl);
    }
  }

  setDesk(desk, id) {
    if (this.deskId === id) return;
    this.deskId = id;
    if (this.desk) this.room.remove(this.desk);

    const style = desk.style || 'classic';
    const g = (this.desk = new THREE.Group());
    const cacheKey = `${id}:${this.quality}`;
    this._deskTexCache = this._deskTexCache || new Map();
    let tex = this._deskTexCache.get(cacheKey);
    if (!tex) {
      tex = makeDeskTextures(desk, this.quality === 'high' ? 1792 : 1024);
      this._deskTexCache.set(cacheKey, tex);
    }
    const coat =
      style === 'library'
        ? { clearcoat: 0.94, clearcoatRoughness: 0.06, normal: 0.35 }
        : style === 'staffroom'
          ? { clearcoat: 0.75, clearcoatRoughness: 0.12, normal: 0.25 }
          : style === 'exam'
            ? { clearcoat: 0.12, clearcoatRoughness: 0.68, normal: 0.5 }
            : { clearcoat: 0.55, clearcoatRoughness: 0.2, normal: 0.7 };

    const surfaceMat = new THREE.MeshPhysicalMaterial({
      map: tex.map,
      roughnessMap: tex.roughnessMap,
      roughness: 1,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(coat.normal, coat.normal),
      clearcoat: coat.clearcoat,
      clearcoatRoughness: coat.clearcoatRoughness,
      clearcoatRoughnessMap: tex.roughnessMap
    });
    const topPlane = new THREE.Mesh(new THREE.PlaneGeometry(desk.W, desk.H), surfaceMat);
    topPlane.rotation.x = -Math.PI / 2;
    topPlane.receiveShadow = true;
    g.add(topPlane);

    const slabMat =
      style === 'library'
        ? new THREE.MeshPhysicalMaterial({ color: '#e6e1d7', roughness: 0.22, clearcoat: 0.75 })
        : style === 'staffroom'
          ? new THREE.MeshStandardMaterial({ color: '#b4bac3', roughness: 0.28, metalness: 0.75 })
          : new THREE.MeshPhysicalMaterial({ map: tex.map, roughness: 0.55, clearcoat: coat.clearcoat * 0.7 });

    if (style === 'double') {
      const halfW = desk.W / 2 - 0.1;
      for (const hx of [-desk.W / 4, desk.W / 4]) {
        const halfSlab = new THREE.Mesh(new RoundedBoxGeometry(halfW + 0.2, 3, desk.H + 0.3, 3, 0.7), slabMat);
        halfSlab.position.set(hx, -1.52, 0);
        halfSlab.castShadow = halfSlab.receiveShadow = true;
        g.add(halfSlab);
      }
    } else {
      const slab = new THREE.Mesh(new RoundedBoxGeometry(desk.W + 0.3, 3, desk.H + 0.3, 3, 0.7), slabMat);
      slab.position.y = -1.52;
      slab.castShadow = true;
      slab.receiveShadow = true;
      g.add(slab);
    }

    this._deskMat = this._deskMat || slabMat;
    if (!this._benchMat && style === 'classic') this._benchMat = slabMat;
    this._frameMat = this._frameMat || new THREE.MeshStandardMaterial({ color: '#2f4a3b', roughness: 0.55, metalness: 0.35 });

    const frameMat =
      style === 'exam'
        ? new THREE.MeshStandardMaterial({ color: '#737a82', roughness: 0.58, metalness: 0.38 })
        : style === 'library'
          ? new THREE.MeshStandardMaterial({ color: '#3b2214', roughness: 0.48, metalness: 0.05 })
          : style === 'staffroom'
            ? new THREE.MeshStandardMaterial({ color: '#b8bec7', roughness: 0.28, metalness: 0.75 })
            : this._frameMat;

    this.frame(g, desk.W, desk.H, frameMat, style);
    this.room.add(g);
    this.W = desk.W;
    this.H = desk.H;

    const sc = this.sun.shadow.camera;
    sc.left = -desk.W * 0.75;
    sc.right = desk.W * 0.75;
    sc.top = desk.H * 1.1;
    sc.bottom = -desk.H * 1.1;
    sc.updateProjectionMatrix();

    this.otherDesks.children.forEach(d => {
      d.visible = !(Math.abs(d.position.z) < 10 && Math.abs(d.position.x) < desk.W / 2 + 46);
    });
  }

  penMesh(body) {
    let mesh = this.pens.get(body);
    if (!mesh) {
      mesh = buildPenMesh(body.def);
      mesh.add(this.contactShadow(body.P));
      this.pens.set(body, mesh);
      this.scene.add(mesh);
    }
    return mesh;
  }

  contactShadow(phys) {
    if (!this._aoTex) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 64;
      const ctx = c.getContext('2d');
      ctx.filter = 'blur(10px)';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      ctx.beginPath();
      ctx.roundRect(24, 22, 208, 20, 10);
      ctx.fill();
      this._aoTex = new THREE.CanvasTexture(c);
    }
    const w = phys.rmax * 2 + 1.4;
    const geo = new THREE.PlaneGeometry(phys.L * 1.12, w * 2.2);
    geo.rotateX(-Math.PI / 2);
    geo.translate(phys.L / 2 - phys.zc, 0, 0);
    const m = new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        alphaMap: this._aoTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        toneMapped: false,
        color: 0x000000
      })
    );
    m.renderOrder = 1;
    m.name = 'ao';
    return m;
  }

  clearPens() {
    this.confiscations = null;
    for (const mesh of this.pens.values()) this.scene.remove(mesh);
    this.pens.clear();
  }

  confiscatePens(bodies, onGrab) {
    const items = bodies
      .map((b, idx) => {
        const mesh = this.pens.get(b);
        if (!mesh || !mesh.visible) return null;
        const ao = mesh.userData.ao || mesh.getObjectByName('ao');
        if (ao) ao.visible = false;
        return {
          mesh,
          delay: idx * 0.17,
          t: 0,
          dur: 0.3,
          grabbed: false,
          sx: mesh.position.x,
          sy: mesh.position.y,
          sz: mesh.position.z
        };
      })
      .filter(Boolean);
    if (!items.length) return Promise.resolve();
    return new Promise(resolve => {
      this.confiscations = { items, elapsed: 0, onGrab, resolve };
    });
  }

  syncPen(body) {
    const mesh = this.penMesh(body);
    const ud = mesh.userData;
    if (body.state === 'alive') {
      mesh.visible = true;
      ud.ao ||= mesh.getObjectByName('ao');
      if (ud.ao) {
        ud.ao.visible = true;
        ud.ao.position.y = 0.03 - ud.baseY;
      }
      mesh.position.set(body.x - this.W / 2, ud.baseY, body.y - this.H / 2);
      mesh.quaternion.setFromAxisAngle(Y_AXIS, -body.a);
      ud.tilt.rotation.z = ud.tilt.userData.base ?? (ud.tilt.userData.base = ud.tilt.rotation.z);
      ud.roll.rotation.x = body.rollA;
    } else if (body.fall) {
      const f = body.fall;
      mesh.position.set(f.x - this.W / 2, f.y, f.z - this.H / 2);
      tmpV.set(f.ax, f.ay, f.az).normalize();
      mesh.quaternion.setFromUnitVectors(X_AXIS, tmpV);
      if (ud.ao) ud.ao.visible = false;
      ud.tilt.rotation.z = 0;
      ud.roll.rotation.x = f.roll;
    } else if (body.state === 'out') {
      mesh.visible = false;
    }
  }

  setBox(items, ownerName) {
    if (this.box) {
      this.scene.remove(this.box);
      this.box = null;
    }
    this.boxPens = [];
    this.boxLid = null;
    this.boxClose = null;
    this.boxDismissing = null;
    if (!items) return;

    const g = (this.box = new THREE.Group());
    const count = items.length;
    const pitch = 1.04;
    const inD = count * pitch + 0.6;
    const depth = inD + 0.9;
    const boxW = 20.8;
    const inW = 19.6;
    const wallH = 1.65;
    const wallT = 0.24;
    const cornerR = 1.55;

    const owner = (ownerName || 'YOU').toUpperCase();
    if (!this._boxTex || this._boxTexOwner !== owner) {
      this._boxTex = makeGeometryBoxTextures(owner);
      this._boxTexOwner = owner;
    }
    const tex = this._boxTex;
    tex.foamMap.repeat.set(3, 3);
    tex.tinBumpMap.repeat.set(2, 2);
    tex.tinRimMap.repeat.set(6, 1);
    tex.tinRimRoughMap.repeat.set(6, 1);

    const tinMat = new THREE.MeshPhysicalMaterial({
      map: tex.tinMap,
      roughnessMap: tex.tinRoughMap,
      bumpMap: tex.tinBumpMap,
      bumpScale: 0.032,
      roughness: 0.88,
      metalness: 0.24,
      clearcoat: 0.28,
      clearcoatRoughness: 0.36
    });
    const tinRimMat = new THREE.MeshPhysicalMaterial({
      map: tex.tinRimMap,
      roughnessMap: tex.tinRimRoughMap,
      bumpMap: tex.tinBumpMap,
      bumpScale: 0.024,
      metalness: 0.58,
      roughness: 0.85,
      clearcoat: 0.34,
      clearcoatRoughness: 0.28
    });
    const brassMat = new THREE.MeshPhysicalMaterial({
      color: '#a38968',
      metalness: 0.84,
      roughness: 0.34
    });
    const pinMat = new THREE.MeshStandardMaterial({
      color: '#2d3035',
      metalness: 0.85,
      roughness: 0.42
    });
    const foamMat = new THREE.MeshStandardMaterial({
      map: tex.foamMap,
      roughness: 0.95,
      metalness: 0.02
    });
    const lidArtMat = new THREE.MeshPhysicalMaterial({
      map: tex.lidArtMap,
      roughnessMap: tex.tinRoughMap,
      bumpMap: tex.tinBumpMap,
      bumpScale: 0.032,
      roughness: 0.84,
      metalness: 0.16,
      clearcoat: 0.22,
      clearcoatRoughness: 0.38
    });
    const lidOuterMat = new THREE.MeshPhysicalMaterial({
      map: tex.lidOuterArtMap,
      roughnessMap: tex.tinRoughMap,
      bumpMap: tex.tinBumpMap,
      bumpScale: 0.032,
      roughness: 0.82,
      metalness: 0.18,
      clearcoat: 0.24,
      clearcoatRoughness: 0.36
    });

    const roundedRect = (w, d, r) => {
      const hw = w / 2;
      const hd = d / 2;
      const rr = Math.min(r, hw * 0.9, hd * 0.9);
      const s = new THREE.Shape();
      s.moveTo(-hw + rr, -hd);
      s.lineTo(hw - rr, -hd);
      s.quadraticCurveTo(hw, -hd, hw, -hd + rr);
      s.lineTo(hw, hd - rr);
      s.quadraticCurveTo(hw, hd, hw - rr, hd);
      s.lineTo(-hw + rr, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - rr);
      s.lineTo(-hw, -hd + rr);
      s.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
      return s;
    };

    const normalizePlanarUV = (geo, w, d, flipV = false) => {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, pos.getX(i) / w + 0.5, flipV ? 0.5 - pos.getZ(i) / d : pos.getZ(i) / d + 0.5);
      }
      uv.needsUpdate = true;
    };

    const makeBeadGeo = (w, d, r, tubeR, segs = 128) => {
      const pts = roundedRect(w, d, r)
        .getSpacedPoints(segs)
        .slice(0, -1)
        .map(p => new THREE.Vector3(p.x, 0, -p.y));
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), segs, tubeR, 12, true);
    };

    const makeTinShell = (w, d, h, r, t) => {
      const shell = new THREE.Group();
      const baseGeo = new THREE.ExtrudeGeometry(roundedRect(w, d, r), {
        depth: t,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.06,
        bevelSegments: 3,
        curveSegments: 14
      });
      baseGeo.rotateX(-Math.PI / 2);
      normalizePlanarUV(baseGeo, w, d);
      const base = new THREE.Mesh(baseGeo, tinMat);
      base.castShadow = base.receiveShadow = true;
      shell.add(base);

      const wallShape = roundedRect(w, d, r);
      wallShape.holes.push(roundedRect(w - t * 2, d - t * 2, Math.max(0.2, r - t)));
      const wallGeo = new THREE.ExtrudeGeometry(wallShape, {
        depth: h,
        bevelEnabled: false,
        curveSegments: 14
      });
      wallGeo.rotateX(-Math.PI / 2);
      normalizePlanarUV(wallGeo, w, d);
      const wall = new THREE.Mesh(wallGeo, tinMat);
      wall.position.y = t * 0.5;
      wall.castShadow = wall.receiveShadow = true;
      shell.add(wall);

      // Stepped inner pressed metal rib + outer curled rolled rim bead
      const innerBead = new THREE.Mesh(
        makeBeadGeo(w - t * 2.0, d - t * 2.0, Math.max(0.2, r - t), 0.075, 112),
        tinMat
      );
      innerBead.position.y = h + t * 0.45 - 0.03;
      innerBead.receiveShadow = true;
      shell.add(innerBead);

      const outerBead = new THREE.Mesh(
        makeBeadGeo(w - t * 0.45, d - t * 0.45, Math.max(0.25, r - t * 0.25), 0.2, 128),
        tinRimMat
      );
      outerBead.position.y = h + t * 0.45 + 0.08;
      outerBead.castShadow = outerBead.receiveShadow = true;
      shell.add(outerBead);
      return shell;
    };

    // Bottom tin tray
    g.add(makeTinShell(boxW, depth, wallH - 0.15, cornerR, wallT));

    // Molded dark charcoal foam insert with concave rounded grooves
    const foamTop = 1.28;
    const grooveFloor = 0.54;
    const grooveR = 0.44;
    const foamShape = new THREE.Shape();
    foamShape.moveTo(-inD / 2, 0);
    foamShape.lineTo(-inD / 2, foamTop);
    for (let i = 0; i < count; i++) {
      const zc = -inD / 2 + 0.3 + pitch * (i + 0.5);
      const zL = zc - grooveR;
      const zR = zc + grooveR;
      foamShape.lineTo(zL, foamTop);
      for (let s = 1; s <= 12; s++) {
        const a = Math.PI + (s / 12) * Math.PI;
        foamShape.lineTo(zc + Math.cos(a) * grooveR, foamTop + Math.sin(a) * (foamTop - grooveFloor));
      }
      foamShape.lineTo(zR, foamTop);
    }
    foamShape.lineTo(inD / 2, foamTop);
    foamShape.lineTo(inD / 2, 0);
    foamShape.closePath();

    const foamGeo = new THREE.ExtrudeGeometry(foamShape, {
      depth: inW - 1.0,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2
    });
    foamGeo.translate(0, 0, -(inW - 1.0) / 2);
    foamGeo.rotateY(-Math.PI / 2);
    const foamMesh = new THREE.Mesh(foamGeo, foamMat);
    foamMesh.position.y = 0.18;
    foamMesh.castShadow = foamMesh.receiveShadow = true;
    g.add(foamMesh);

    // Rounded foam perimeter frame so the corners sit flush inside the tin
    const foamBorderShape = roundedRect(boxW - wallT * 2.2, depth - wallT * 2.2, cornerR - wallT);
    foamBorderShape.holes.push(roundedRect(inW - 1.04, inD - 0.04, 0.25));
    const foamBorderGeo = new THREE.ExtrudeGeometry(foamBorderShape, {
      depth: foamTop - 0.02,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
      curveSegments: 14
    });
    foamBorderGeo.rotateX(-Math.PI / 2);
    const foamBorder = new THREE.Mesh(foamBorderGeo, foamMat);
    foamBorder.position.y = 0.18;
    foamBorder.receiveShadow = true;
    g.add(foamBorder);

    const trayRimY = (wallH - 0.15) + wallT * 0.45 + 0.28;
    const lidH = 0.92;
    const lidRimLocalY = lidH + wallT * 0.45 + 0.28;
    const hingeZ = -depth / 2 - 0.24;

    // Two 3-knuckle rolled tin hinges on the rear seam + front latch clasp
    for (const hx of [-5.6, 5.6]) {
      const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.02, 12), pinMat);
      pin.rotation.z = Math.PI / 2;
      pin.position.set(hx, trayRimY, hingeZ);
      g.add(pin);
      for (const [ox, len] of [[-0.68, 0.58], [0, 0.66], [0.68, 0.58]]) {
        const kn = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, len, 16), tinRimMat);
        kn.rotation.z = Math.PI / 2;
        kn.position.set(hx + ox, trayRimY, hingeZ);
        kn.castShadow = kn.receiveShadow = true;
        g.add(kn);
      }
    }
    const frontLatch = new THREE.Mesh(new RoundedBoxGeometry(2.0, 0.52, 0.26, 2, 0.06), brassMat);
    frontLatch.position.set(0, wallH - 0.12, depth / 2 + 0.18);
    frontLatch.castShadow = true;
    g.add(frontLatch);

    // Hinged open orange-rust tin lid with "PEN FIGHT" illustration inside
    const lid = (this.boxLid = new THREE.Group());
    lid.position.set(0, trayRimY, hingeZ);
    lid.rotation.x = 0.14;

    const lidBody = new THREE.Group();
    lidBody.position.set(0, -lidRimLocalY, hingeZ);
    lid.add(lidBody);

    const lidShell = makeTinShell(boxW, depth, lidH, cornerR, wallT);
    lidBody.add(lidShell);

    const artW = boxW - wallT * 2.1;
    const artD = depth - wallT * 2.1;
    const artShape = roundedRect(artW, artD, Math.max(0.2, cornerR - wallT));
    const artGeo = new THREE.ShapeGeometry(artShape, 14);
    artGeo.rotateX(-Math.PI / 2);
    normalizePlanarUV(artGeo, artW, artD, true);
    const artMesh = new THREE.Mesh(artGeo, lidArtMat);
    artMesh.position.set(0, wallT + 0.11, 0);
    artMesh.receiveShadow = true;
    lidBody.add(artMesh);

    const outerW = boxW - 1.1;
    const outerD = depth - 1.1;
    const outerGeo = new THREE.ShapeGeometry(roundedRect(outerW, outerD, Math.max(0.25, cornerR - 0.45)), 14);
    outerGeo.rotateX(Math.PI / 2);
    normalizePlanarUV(outerGeo, outerW, outerD, false);
    const outerMesh = new THREE.Mesh(outerGeo, lidOuterMat);
    outerMesh.position.set(0, -0.095, 0);
    outerMesh.castShadow = outerMesh.receiveShadow = true;
    lidBody.add(outerMesh);

    const lidLatch = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.36, 0.28, 2, 0.06), brassMat);
    lidLatch.position.set(0, lidH + 0.08, -depth / 2 - 0.18);
    lidBody.add(lidLatch);

    g.add(lid);

    // Seat pens and rival trophy cards inside the charcoal foam grooves
    items.forEach((item, idx) => {
      const z = -inD / 2 + 0.3 + pitch * (idx + 0.5);
      if (!item.owned) return;

      const pm = buildPenMesh(item.def);
      const P = pm.userData.P;
      pm.position.set(-0.9 - (P.L / 2 - P.zc), 0.18 + grooveFloor + pm.userData.baseY, z);
      pm.userData.roll.rotation.x = 0.25;
      pm.userData.slot = { id: item.id, y: pm.position.y };
      pm.traverse(obj => {
        if (obj.isMesh) obj.userData.penRoot = pm;
      });
      g.add(pm);
      this.boxPens.push(pm);

      if (item.trophy) {
        const cardBack = new THREE.Mesh(
          new THREE.PlaneGeometry(0.98, 0.98),
          new THREE.MeshStandardMaterial({ color: '#efe9db', roughness: 0.9 })
        );
        cardBack.rotation.x = -Math.PI / 2;
        cardBack.position.set(8.4, 0.18 + grooveFloor + 0.02, z);
        const cardFace = new THREE.Mesh(
          new THREE.PlaneGeometry(0.84, 0.84),
          new THREE.MeshStandardMaterial({ map: makePortraitTexture(item.trophy), roughness: 0.8 })
        );
        cardFace.rotation.x = -Math.PI / 2;
        cardFace.position.set(8.4, 0.18 + grooveFloor + 0.03, z);
        g.add(cardBack, cardFace);
      }
    });

    g.position.set(0, 0, 7);
    this.boxDepth = depth;
    this.scene.add(g);
  }

  pickBox(clientX, clientY) {
    if (!this.box) return null;
    const rect = this.canvas.getBoundingClientRect();
    tmpV2.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(tmpV2, this.camera);
    const hit = raycaster.intersectObjects(this.boxPens, true)[0];
    return hit ? hit.object.userData.penRoot : null;
  }

  liftBox(selected) {
    for (const pm of this.boxPens) {
      pm.userData.target = pm === selected ? pm.userData.slot.y + 1.4 : pm.userData.slot.y;
    }
  }

  closeBox(onSnap) {
    if (!this.box || !this.boxLid) return Promise.resolve();
    this.liftBox(null);
    return new Promise(resolve => {
      this.boxClose = {
        from: this.boxLid.rotation.x,
        to: Math.PI,
        t: 0,
        dur: 0.44,
        hold: 0.28,
        snapped: false,
        onSnap,
        resolve
      };
    });
  }

  dismissBox(dur = 0.64, clearAt = 0.3) {
    if (!this.box) return Promise.resolve();
    return new Promise(resolve => {
      this.boxDismissing = {
        t: 0,
        dur,
        clearAt,
        cleared: false,
        sx: this.box.position.x,
        sz: this.box.position.z,
        srot: this.box.rotation.y,
        resolve
      };
    });
  }

  setShowcase(list) {
    for (const m of this.showcase) this.scene.remove(m);
    this.showcase = [];
    for (const item of list) {
      const m = buildPenMesh(item.def || PENS[item.id]);
      const ao = this.contactShadow(m.userData.P);
      ao.position.y = 0.03 - m.userData.baseY;
      m.add(ao);
      m.position.set(item.x, m.userData.baseY, item.z);
      m.quaternion.setFromAxisAngle(Y_AXIS, item.yaw || 0);
      m.userData.roll.rotation.x = item.roll || 0;
      m.userData.spin = item.spin || 0;
      this.scene.add(m);
      this.showcase.push(m);
    }
  }

  buildGizmos() {
    const g = (this.giz = new THREE.Group());
    this.scene.add(g);

    const gizMat = (col, op) =>
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, toneMapped: false });

    const arrowShape = new THREE.Shape();
    arrowShape.moveTo(0, -0.12);
    arrowShape.lineTo(0.78, -0.12);
    arrowShape.lineTo(0.78, -0.34);
    arrowShape.lineTo(1, 0);
    arrowShape.lineTo(0.78, 0.34);
    arrowShape.lineTo(0.78, 0.12);
    arrowShape.lineTo(0, 0.12);
    arrowShape.closePath();

    const arrowGeo = new THREE.ShapeGeometry(arrowShape);
    arrowGeo.rotateX(-Math.PI / 2);
    this.arrow = new THREE.Mesh(arrowGeo, gizMat('#ffffff', 0.9));
    this.arrow.renderOrder = 10;
    g.add(this.arrow);

    const bandGeo = new THREE.PlaneGeometry(1, 0.1);
    bandGeo.rotateX(-Math.PI / 2);
    bandGeo.translate(0.5, 0, 0);
    this.band = new THREE.Mesh(bandGeo, gizMat('#ffffff', 0.35));
    this.band.renderOrder = 10;
    g.add(this.band);

    this.tip = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.75, 32).rotateX(-Math.PI / 2),
      gizMat('#ffffff', 0.7)
    );
    this.tip.renderOrder = 10;
    g.add(this.tip);

    this.dots = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.2, 12).rotateX(-Math.PI / 2),
      gizMat('#ffffff', 0.75),
      90
    );
    this.dots.renderOrder = 10;
    this.dots.count = 0;
    g.add(this.dots);

    this.ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 40), gizMat('#ffffff', 0.95));
    this.ring.renderOrder = 11;
    g.add(this.ring);

    this.spinArc = new THREE.Mesh(new THREE.BufferGeometry(), gizMat('#b9a6ff', 0.85));
    this.spinArc.renderOrder = 10;
    g.add(this.spinArc);

    this.slipCone = new THREE.Mesh(new THREE.BufferGeometry(), gizMat('#ff6b6b', 0.16));
    this.slipCone.renderOrder = 9;
    g.add(this.slipCone);

    this.coms = [0, 1, 2, 3, 4].map(() => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.42, 24).rotateX(-Math.PI / 2),
        gizMat('#ffffff', 0.75)
      );
      m.renderOrder = 10;
      m.visible = false;
      g.add(m);
      return m;
    });

    const glowTex = (() => {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 32;
      const ctx = c.getContext('2d');
      const g1 = ctx.createLinearGradient(0, 32, 0, 0);
      g1.addColorStop(0, 'rgba(255,70,60,0.95)');
      g1.addColorStop(1, 'rgba(255,70,60,0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, 128, 32);
      const g2 = ctx.createLinearGradient(0, 0, 128, 0);
      g2.addColorStop(0, 'rgba(0,0,0,1)');
      g2.addColorStop(0.3, 'rgba(0,0,0,0)');
      g2.addColorStop(0.7, 'rgba(0,0,0,0)');
      g2.addColorStop(1, 'rgba(0,0,0,1)');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, 128, 32);
      return new THREE.CanvasTexture(c);
    })();
    this.glows = [0, 1, 2, 3, 4].map(() => {
      const geo = new THREE.PlaneGeometry(16, 3);
      geo.rotateX(-Math.PI / 2);
      geo.translate(0, 0, -1.5);
      const m = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          map: glowTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending
        })
      );
      m.renderOrder = 9;
      this.scene.add(m);
      return m;
    });

    this.hideAim();
  }

  hideAim() {
    for (const obj of [this.arrow, this.band, this.tip, this.dots, this.ring, this.spinArc, this.slipCone]) {
      obj.visible = false;
    }
  }

  showComs(bodies, visible) {
    this.coms.forEach((c, idx) => {
      const b = bodies[idx];
      c.visible = !!(visible && b && b.state === 'alive');
      if (c.visible) c.position.set(b.x - this.W / 2, 0.06, b.y - this.H / 2);
    });
  }

  edgeGlow(idx, body, alpha) {
    const g = this.glows[idx];
    if (!g) return;
    if (!body || body.state !== 'alive' || alpha <= 0) {
      g.material.opacity = 0;
      return;
    }
    const W = this.W;
    const H = this.H;
    const dists = [body.x, W - body.x, body.y, H - body.y];
    const side = dists.indexOf(Math.min(...dists));
    const cx = body.x - W / 2;
    const cz = body.y - H / 2;
    if (side === 0) { g.position.set(-W / 2, 0.08, cz); g.rotation.y = -Math.PI / 2; }
    else if (side === 1) { g.position.set(W / 2, 0.08, cz); g.rotation.y = Math.PI / 2; }
    else if (side === 2) { g.position.set(cx, 0.08, -H / 2); g.rotation.y = Math.PI; }
    else { g.position.set(cx, 0.08, H / 2); g.rotation.y = 0; }
    g.material.opacity = alpha;
  }

  showAim(opts) {
    const W2 = this.W / 2;
    const H2 = this.H / 2;
    const y = 0.07;
    const col = new THREE.Color(opts.color);
    const arrowLen = 2.5 + opts.power * 12;

    this.arrow.visible = true;
    this.arrow.material.color.copy(col);
    this.arrow.position.set(opts.px - W2, 0.08, opts.py - H2);
    this.arrow.rotation.set(0, -opts.dir, 0);
    this.arrow.scale.set(arrowLen, 1, 1 + opts.power * 0.6);

    if (opts.fx != null) {
      const dx = opts.fx - opts.px;
      const dy = opts.fy - opts.py;
      const dist = Math.hypot(dx, dy);
      this.band.visible = dist > 0.3;
      this.band.position.set(opts.px - W2, y, opts.py - H2);
      this.band.rotation.set(0, -Math.atan2(dy, dx), 0);
      this.band.scale.set(dist, 1, 1);
      this.tip.visible = true;
      this.tip.position.set(opts.fx - W2, y, opts.fy - H2);
    } else {
      this.band.visible = false;
      this.tip.visible = false;
    }

    const body = opts.body;
    const ringR = body.P.rmax + 0.1;
    this.ring.visible = true;
    this.ring.scale.setScalar(ringR);
    this.ring.material.color.copy(col);
    const bodyMesh = this.pens.get(body);
    this.ring.position.set(opts.px - W2, bodyMesh ? bodyMesh.userData.baseY : ringR, opts.py - H2);
    this.ring.rotation.set(0, Math.PI / 2 - body.a, 0);

    // Instanced trajectory dots
    const path = opts.path || [];
    let count = 0;
    const dummy = new THREE.Object3D();
    let accLen = 0;
    let nextDot = 0;
    for (let i = 1; i < path.length && count < 90; i++) {
      const segLen = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      while (nextDot <= accLen + segLen && count < 90 && nextDot <= (opts.pathLimit ?? Infinity)) {
        const frac = segLen ? (nextDot - accLen) / segLen : 0;
        dummy.position.set(
          path[i - 1][0] + (path[i][0] - path[i - 1][0]) * frac - W2,
          y,
          path[i - 1][1] + (path[i][1] - path[i - 1][1]) * frac - H2
        );
        const s = 1 - (nextDot / Math.max(1, opts.pathLimit || 60)) * 0.6;
        dummy.scale.setScalar(Math.max(0.3, s));
        dummy.updateMatrix();
        this.dots.setMatrixAt(count++, dummy.matrix);
        nextDot += 1.3;
      }
      accLen += segLen;
    }
    this.dots.count = count;
    this.dots.visible = count > 0;
    this.dots.instanceMatrix.needsUpdate = true;

    if (Math.abs(opts.omega || 0) > 1.5) {
      const arcAng = Math.min(Math.PI * 1.6, Math.abs(opts.omega) / 12);
      const rad = body.L * 0.34;
      this.spinArc.geometry.dispose();
      const baseAng = -body.a + Math.PI / 2;
      const geo = new THREE.RingGeometry(rad - 0.12, rad + 0.12, 48, 1, opts.omega > 0 ? baseAng - arcAng : baseAng, arcAng);
      geo.rotateX(-Math.PI / 2);
      this.spinArc.geometry = geo;
      this.spinArc.position.set(body.x - W2, y, body.y - H2);
      this.spinArc.visible = true;
    } else {
      this.spinArc.visible = false;
    }

    if (opts.slip > 0.01) {
      this.slipCone.geometry.dispose();
      const geo = new THREE.CircleGeometry(6 + opts.power * 12, 24, -opts.dir - opts.slip * 2, opts.slip * 4);
      geo.rotateX(-Math.PI / 2);
      this.slipCone.geometry = geo;
      this.slipCone.position.set(opts.px - W2, 0.06, opts.py - H2);
      this.slipCone.visible = true;
    } else {
      this.slipCone.visible = false;
    }
  }

  buildComposer() {
    const composer = (this.composer = new EffectComposer(this.renderer));
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.bokeh = new BokehPass(this.scene, this.camera, { focus: 80, aperture: 18e-6, maxblur: 0.007 });
    composer.addPass(this.bokeh);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.16, 0.5, 0.97);
    composer.addPass(this.bloom);
    composer.addPass(new OutputPass());
    this.final = new ShaderPass(LensShader);
    composer.addPass(this.final);
    this.applyQuality();
  }

  applyQuality() {
    const q = this.quality;
    const high = q === 'high';
    window.__penQuality = q;
    this.bokeh.enabled = high;
    this.bloom.enabled = high;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 1.75 : q === 'medium' ? 1.5 : 1.25));
    this.renderer.shadowMap.type = q === 'low' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    this.resize();
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.final) this.final.uniforms.aspect.value = w / h;
    this.view = { w, h };
  }

  ray(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    tmpV2.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(tmpV2, this.camera);
    return raycaster.ray;
  }

  pick(clientX, clientY, yPlane = 0.45) {
    const r = this.ray(clientX, clientY);
    pickPlane.set(Y_AXIS, -yPlane);
    return r.intersectPlane(pickPlane, tmpV) ? [tmpV.x + this.W / 2, tmpV.z + this.H / 2] : null;
  }

  toScreen(wx, wy, y = 0.45) {
    tmpV.set(wx - this.W / 2, y, wy - this.H / 2).project(this.camera);
    return [(tmpV.x * 0.5 + 0.5) * this.view.w, (-tmpV.y * 0.5 + 0.5) * this.view.h];
  }

  cmPerPx(dist) {
    return (2 * dist * Math.tan((this.camera.fov * Math.PI) / 360)) / this.view.h;
  }

  render(dt) {
    this.time += dt;
    this.rig.update(dt);
    this.rig.apply(this.camera);
    if (this.bokeh.enabled) {
      this.bokeh.uniforms.focus.value = this.camera.position.distanceTo(this.rig.tgt);
      this.bokeh.uniforms.aperture.value = this.aperture ?? 18e-6;
    }
    this.final.uniforms.time.value = this.time;
    const targetLb = +!!this.letterbox;
    this.final.uniforms.letterbox.value += (targetLb - this.final.uniforms.letterbox.value) * Math.min(1, dt * 5);

    const dustAttr = this.dust.geometry.attributes.position;
    for (let i = 0; i < dustAttr.count; i++) {
      dustAttr.array[i * 3 + 1] += Math.sin(this.time * 0.3 + i) * 0.006;
      dustAttr.array[i * 3] += Math.cos(this.time * 0.2 + i * 1.7) * 0.005;
    }
    dustAttr.needsUpdate = true;

    for (const m of this.showcase) {
      if (m.userData.spin) m.rotateY(m.userData.spin * dt);
    }
    for (const pm of this.boxPens) {
      if (pm.userData.target != null) {
        pm.position.y += (pm.userData.target - pm.position.y) * Math.min(1, dt * 10);
      }
    }
    if (this.boxClose && this.boxLid) {
      const c = this.boxClose;
      c.t += dt;
      const p = Math.min(1, c.t / c.dur);
      const ease = p * p * (1.8 - 0.8 * p);
      this.boxLid.rotation.x = c.from + (c.to - c.from) * ease;
      if (p >= 1) {
        const post = c.t - c.dur;
        const bounce = post < 0.08 ? Math.sin((post / 0.08) * Math.PI) * 0.028 : 0;
        this.boxLid.rotation.x = c.to - bounce;
        if (!c.snapped) {
          c.snapped = true;
          c.onSnap?.();
        }
        if (post >= c.hold) {
          this.boxClose = null;
          c.resolve();
        }
      }
    }
    if (this.boxDismissing && this.box) {
      const d = this.boxDismissing;
      d.t += dt;
      const p = Math.min(1, d.t / d.dur);
      const ease = 1 - Math.pow(1 - p, 2.6);
      this.box.position.x = d.sx - 40 * ease;
      this.box.position.z = d.sz - 11 * ease;
      this.box.rotation.y = d.srot + 0.24 * ease;
      if (!d.cleared && p >= d.clearAt) {
        d.cleared = true;
        d.resolve();
      }
      if (p >= 1) {
        this.boxDismissing = null;
        this.scene.remove(this.box);
        this.box = null;
        this.boxLid = null;
        this.boxPens = [];
      }
    }
    if (this.confiscations) {
      const cf = this.confiscations;
      cf.elapsed += dt;
      let doneAll = true;
      for (const it of cf.items) {
        if (cf.elapsed < it.delay) {
          doneAll = false;
          continue;
        }
        if (!it.grabbed) {
          it.grabbed = true;
          cf.onGrab?.();
        }
        it.t += dt;
        const p = Math.min(1, it.t / it.dur);
        const ease = p * p * p;
        it.mesh.position.set(it.sx + ease * 8, it.sy + ease * 26, it.sz - ease * 32);
        it.mesh.rotation.x += dt * 7;
        it.mesh.rotation.z += dt * 5;
        if (p >= 1) it.mesh.visible = false;
        else doneAll = false;
      }
      if (doneAll) {
        this.confiscations = null;
        cf.resolve();
      }
    }

    this.composer.render(dt);
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 120) {
      const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
      this.frameTimes = [];
      if (avg > 1 / 48 && this.quality === 'high') {
        this.quality = 'medium';
        this.applyQuality();
      } else if (avg > 1 / 36 && this.quality === 'medium') {
        this.quality = 'low';
        this.applyQuality();
      }
    }
  }

  thumbnails(penIds, w = 300, h = 84) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(2);
    renderer.setSize(w, h, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.8;
    pmrem.dispose();

    const light = new THREE.DirectionalLight('#ffffff', 2.2);
    light.position.set(-20, 40, 30);
    scene.add(light);

    const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 100);
    cam.position.set(0, 30, 6);
    cam.lookAt(0, 0, 0);

    const out = {};
    for (const id of penIds) {
      const m = buildPenMesh(PENS[id]);
      const P = m.userData.P;
      const scale = (w * 0.9) / (P.L * Math.cos(0.16) + 0.5);
      cam.left = -w / 2 / scale;
      cam.right = w / 2 / scale;
      cam.top = h / 2 / scale;
      cam.bottom = -h / 2 / scale;
      cam.updateProjectionMatrix();

      m.position.set(-(P.L / 2 - P.zc), 0, 0);
      m.userData.tilt.rotation.z = 0;
      m.userData.roll.rotation.x = -0.35;
      m.rotation.y = 0.16;
      scene.add(m);
      renderer.render(scene, cam);
      out[id] = renderer.domElement.toDataURL('image/png');
      scene.remove(m);
    }
    renderer.dispose();
    return out;
  }
}
