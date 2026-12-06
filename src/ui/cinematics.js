import * as THREE from 'three';
import { DESKS, PENS, RIVALS } from '../data/catalog.js';
import { SoundEngine } from '../audio/synth.js';
import { renderPortrait } from './portraits.js';

const SKIP_ERR = Symbol('skip');
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const esc = s =>
  String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

class CinePlayer {
  constructor() {
    this.el = document.getElementById('cine');
    this.skipped = false;
    this.timers = new Set();
    this.el.querySelector('.cine-skip').onclick = () => this.skip();
  }

  open(skippable) {
    this.skipped = false;
    this.el.classList.add('on');
    this.el.classList.toggle('skippable', !!skippable);
    document.body.classList.add('cine-on');
  }

  close() {
    this.el.classList.remove('on', 'card', 'sub', 'rival');
    document.body.classList.remove('cine-on');
  }

  hud(show) {
    document.body.classList.toggle('cine-on', !show);
  }

  skip() {
    this.skipped = true;
    for (const cancel of this.timers) cancel();
    this.timers.clear();
  }

  wait(sec) {
    return new Promise((resolve, reject) => {
      if (this.skipped) return reject(SKIP_ERR);
      const id = setTimeout(() => {
        this.timers.delete(cancel);
        resolve();
      }, (sec * 1000) / (window.__cineSpeed || 1));
      const cancel = () => {
        clearTimeout(id);
        reject(SKIP_ERR);
      };
      this.timers.add(cancel);
    });
  }

  async card(lines, hold = 2.4) {
    const box = this.el.querySelector('.cine-lines');
    box.innerHTML = lines.map((l, i) => `<div class="cl" style="animation-delay:${i * 0.9}s">${l}</div>`).join('');
    this.el.classList.add('card');
    await this.wait(lines.length * 0.9 + hold);
    this.el.classList.remove('card');
    await this.wait(0.6);
  }

  async sub(text, hold = 3) {
    const span = this.el.querySelector('.cine-sub span');
    const m = text.match(/^([A-Z][A-Z ]+):\s*(.*)$/);
    const speaker = m && { KABIR: 'kabir' }[m[1].trim()];
    span.innerHTML = m
      ? `${speaker ? `<i class="sub-face">${renderPortrait(speaker, { plain: true, zoom: 1.6 })}</i>` : ''}<b>${esc(m[1])}</b>${esc(m[2])}`
      : esc(text);
    this.el.classList.add('sub');
    span.classList.remove('in');
    void span.offsetWidth;
    span.classList.add('in');
    await this.wait(hold);
  }

  hideSub() {
    this.el.classList.remove('sub');
  }

  async rival(r, hold = 3.4) {
    const box = this.el.querySelector('.cine-rival');
    box.innerHTML = `
      <div class="rv-art"><div class="rv-rank">#${String(r.rank).padStart(2, '0')}</div><div class="rv-face">${renderPortrait(r.id)}</div></div>
      <div class="rv-body">
        <div class="rv-kicker">The List · challenger</div>
        <div class="rv-name">${esc(r.name)}</div>
        <div class="rv-title">${esc(r.title)}</div>
        <p class="rv-bio">${esc(r.bio)}</p>
        <div class="rv-pen"><span>Fights with</span> ${esc(PENS[r.pen].name)}</div>
      </div>`;
    box.style.setProperty('--oc', r.color);
    this.el.classList.add('rival');
    SoundEngine.rivalIntro();
    await this.wait(hold);
    this.el.classList.remove('rival');
    await this.wait(0.4);
  }
}

function makeGumGroup(rotY, oozeSide = -1) {
  const gumMat = new THREE.MeshPhysicalMaterial({
    color: '#f07fb0',
    roughness: 0.52,
    sheen: 0.65,
    sheenColor: new THREE.Color('#ffd0e4')
  });
  const group = new THREE.Group();
  const gumMain = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 12), gumMat);
  gumMain.scale.set(1.75, 0.38, 1.1);
  gumMain.position.set(0, 0.13, 0);
  const gumOoze = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), gumMat);
  gumOoze.scale.set(1.35, 0.34, 1.05);
  gumOoze.position.set(0.25, 0.11, 0.3 * oozeSide);
  group.add(gumMain, gumOoze);
  group.rotation.y = rotY;
  return group;
}

export async function playPrologue({ stage, ui, save, startMatch, onDone }) {
  const cine = new CinePlayer();
  cine.open(true);
  ui.hide();

  const name = save.data.name || 'You';
  let match = null;
  let gumMesh = null;
  let showcaseGum = null;

  const finish = () => {
    if (showcaseGum) stage.scene.remove(showcaseGum);
    if (gumMesh) stage.scene.remove(gumMesh);
    if (match) {
      match.destroy();
      ui.match = null;
      document.body.classList.remove('in-match');
    }
    SoundEngine.ambience(false);
    save.data.prologueDone = true;
    save.data.pens = {};
    save.data.needStarter = true;
    save.data.rank = 11;
    save.write();
    cine.close();
    onDone();
  };

  try {
    stage.setDesk(DESKS.classic, 'classic');
    stage.setShowcase([]);
    stage.letterbox = true;
    SoundEngine.ambience(true);

    await cine.card(['CLASS 10-B', 'Last period. Friday.'], 1.6);

    stage.setShowcase([{ id: 'montblanc', x: -7, z: 3, yaw: Math.PI / 2 + 0.35, roll: 0.15 }]);
    stage.aperture = 9e-5;
    stage.rig.shot(v3(40, 3.5, 20), v3(-7, 0.6, 3), { snap: true, fov: 24 });
    stage.rig.shot(v3(4, 5, 17), v3(-7, 0.6, 3), { lambda: 0.45, fov: 24 });

    await cine.sub('Every bench in this school keeps a list.', 3);
    await cine.sub('For two years, the top of it said one name.', 2.6);
    cine.hideSub();

    await cine.card([`#1 &nbsp; ${esc(name.toUpperCase())}`, '<small>Montblanc Meisterstück 146 · undefeated</small>'], 1.4);

    stage.rig.orbitAround(v3(-7, 0.6, 3), 16, 5, 0.18, 24);
    await cine.sub("Nana's Montblanc. 25.9 grams of black resin and gold.", 3.2);

    const parkerYaw = Math.PI / 2 - 0.2;
    stage.setShowcase([
      { id: 'montblanc', x: -8, z: 2, yaw: Math.PI / 2 + 0.25, roll: 0.15 },
      { id: 'parker', x: 8, z: 0, yaw: parkerYaw, roll: -0.3 }
    ]);
    const parkerMesh = stage.showcase[1];
    if (parkerMesh) {
      const capOff = 10.4 - parkerMesh.userData.P.zc;
      showcaseGum = makeGumGroup(parkerYaw, 1);
      showcaseGum.position.set(8 + Math.cos(parkerYaw) * capOff, 0, -Math.sin(parkerYaw) * capOff);
      stage.scene.add(showcaseGum);
    }
    stage.aperture = 4e-5;
    const aspect = stage.view.w / Math.max(1, stage.view.h);
    const distScale = aspect < 1.35 ? 1.35 / Math.max(0.75, aspect) : 1;
    stage.rig.shot(v3(22 * distScale, 10 * distScale, 28 * distScale), v3(0.5, 0, 0), { lambda: 1.2, fov: 28 });

    await cine.sub('Then the new kid put a pen down across from yours.', 3);
    await cine.sub('KABIR: Winner takes the pen. Rules are rules.', 3);
    cine.hideSub();

    if (showcaseGum) {
      stage.scene.remove(showcaseGum);
      showcaseGum = null;
    }
    stage.setShowcase([]);
    stage.aperture = null;
    cine.hud(true);

    let phase = 1;
    await new Promise((resolve, reject) => {
      cine.timers.add(() => reject(SKIP_ERR));
      const W = DESKS.classic.W;
      const H = DESKS.classic.H;

      match = startMatch({
        mode: 'story',
        desk: 'classic',
        aimGuide: save.data.settings.aimGuide,
        showHint: true,
        script: {
          roundTitle: 'Defend #1',
          setup(m, world) {
            const [mine, kabir] = world.bodies;
            mine.x = W * 0.38;
            mine.y = H * 0.56;
            mine.a = Math.PI / 2 + 0.12;
            kabir.x = W * 0.6;
            kabir.y = H * 0.48;
            kabir.a = Math.PI / 2 - 0.1;
            kabir.glued = true;
            m.starter = 0;

            gumMesh = makeGumGroup(-kabir.a);
            const [gx, gy] = kabir.pointAt(kabir.t1 - 2.2);
            gumMesh.position.set(gx - W / 2, 0, gy - H / 2);
            stage.scene.add(gumMesh);

            setTimeout(() => {
              if (m.state === 'aim') m.toast('Flick his pen off the desk');
            }, 2300);
          },
          afterTurn(m) {
            if (phase === 1) {
              phase = 2;
              afterFirstFlick(m).catch(reject);
              return true;
            }
            if (phase === 3) {
              phase = 4;
              afterKnockOff(m).then(resolve, reject);
            }
            return true;
          }
        },
        players: [
          { name, penId: 'montblanc', initials: name.slice(0, 2).toUpperCase(), color: '#5fe0a8' },
          { name: 'Kabir', penId: 'parker', ai: RIVALS[9].ai, initials: 'KB', color: '#e23b2e' }
        ]
      });
    });

    async function afterFirstFlick(m) {
      m.state = 'cutscene';
      cine.hud(false);
      const [mine, kabir] = m.world.bodies;
      stage.letterbox = true;
      await cine.wait(0.5);

      const kPos = v3(kabir.x - m.W2(), 0, kabir.y - m.H2());
      stage.aperture = 1e-4;
      stage.rig.shot(kPos.clone().add(v3(9, 2.2, 11)), kPos, { lambda: 3, fov: 26 });
      await cine.sub("It didn't move. Not a millimetre.", 2.6);

      const [gx, gy] = kabir.pointAt(kabir.t1 - 2.2);
      const gumPos = v3(gx - m.W2(), 0.18, gy - m.H2());
      const penAxis = v3(Math.cos(kabir.a), 0, Math.sin(kabir.a));
      const camSide = v3(Math.sin(kabir.a), 0, -Math.cos(kabir.a));
      stage.rig.shot(
        gumPos.clone().addScaledVector(camSide, 6.2).addScaledVector(penAxis, 3.2).add(v3(0, 1.15, 0)),
        gumPos,
        { lambda: 2.8, fov: 22 }
      );
      SoundEngine.mod('gum');
      await cine.sub('Chewing gum. Under his cap.', 2.8);
      cine.hideSub();

      if (mine.state !== 'alive') {
        phase = 3;
        m.lastShooter = 1;
        m.state = 'moving';
        m.moveT = 0;
        return;
      }

      stage.aperture = null;
      m.frameAim();
      await cine.sub('And while you stared at it, his friend leaned on the desk.', 2.4);
      cine.hideSub();

      const W = m.world.W;
      const H = m.world.H;
      const dists = [mine.x, W - mine.x, mine.y, H - mine.y];
      const nearest = dists.indexOf(Math.min(...dists));
      const dir = [[-1, 0], [1, 0], [0, -1], [0, 1]][nearest];
      const spd = Math.sqrt(500.4 * (dists[nearest] + 3)) + 35;

      mine.vx = dir[0] * spd;
      mine.vy = dir[1] * spd;
      mine.w = (Math.random() - 0.5) * 6;
      stage.rig.shake = 3.2;
      SoundEngine.floor(380, 'wood');
      m.lastShooter = 1;
      m.turn = 1;
      phase = 3;
      m.state = 'moving';
      m.moveT = 0;
    }

    async function afterKnockOff(m) {
      m.state = 'cutscene';
      const mine = m.world.bodies[0];
      m.koCam = null;
      stage.letterbox = true;
      await cine.wait(0.6);

      const mesh = stage.pens.get(mine);
      const f = mine.fall;
      const lookAt = f ? v3(f.x - m.W2(), -75, f.z - m.H2()) : v3(0, -75, 30);
      if (mesh && f) {
        mesh.visible = true;
        mine.state = 'held';
      }
      stage.aperture = 6e-5;
      stage.rig.shot(lookAt.clone().add(v3(16, 9, 18)), lookAt, { lambda: 3, fov: 28 });
      await cine.sub('KABIR: Out. Winner takes the pen.', 2.8);

      if (mesh && f) {
        const startT = performance.now();
        const startY = f.y;
        await new Promise(res => {
          const step = () => {
            const p = (performance.now() - startT) / 1600;
            f.y = startY + Math.min(1, p) ** 2 * 90;
            f.ay = Math.min(0.6, f.ay + 0.01);
            if (p < 1 && !cine.skipped) requestAnimationFrame(step);
            else res();
          };
          step();
        });
      }

      await cine.sub('He picked it up off the floor like it had always been his.', 2.8);
      cine.hideSub();
      m.destroy();
      ui.match = null;
      document.body.classList.remove('in-match');
      match = null;
      if (gumMesh) {
        stage.scene.remove(gumMesh);
        gumMesh = null;
      }

      await cine.card(['By Monday, Kabir was #1.', "Your name wasn't on the list at all."], 1.8);
      await cine.card(['Mummy gave you ₹10 for a new pen.', '<small>"Don\'t lose this one."</small>'], 1.8);
      await cine.card(['Ten names between you and that pen.', 'Get it back.'], 2);
    }

    finish();
  } catch (err) {
    if (err !== SKIP_ERR) console.error(err);
    finish();
  }
}

export async function playRivalIntro(rival) {
  const cine = new CinePlayer();
  cine.open(true);
  try {
    await cine.rival(rival);
  } catch {}
  cine.close();
}

export async function playFinale({ stage, save, onDone }) {
  const cine = new CinePlayer();
  cine.open(true);
  try {
    stage.setDesk(DESKS.classic, 'classic');
    stage.setShowcase([{ id: 'montblanc', x: 0, z: 0, yaw: Math.PI / 2 + 0.3, roll: 0.15, spin: 0.15 }]);
    stage.aperture = 1e-4;
    stage.rig.shot(v3(10, 6, 16), v3(0, 0.6, 0), { snap: true, fov: 24 });
    stage.rig.orbitAround(v3(0, 0.6, 0), 15, 5, 0.2, 24);
    await cine.sub("Nana's Montblanc. Back where it belongs.", 3.2);
    cine.hideSub();
    await cine.card([`#1 &nbsp; ${esc((save.data.name || 'You').toUpperCase())}`, '<small>Back on top of the list</small>'], 2.2);
  } catch {}
  cine.close();
  onDone();
}
