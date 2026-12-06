let ctx = null;
let masterGain = null;
let dryGain = null;
let wetGain = null;
let noiseBuf = null;
let ambienceNode = null;
let ambienceWanted = false;
let classroomBuf = null;
let classroomReq = null;
let muted = false;
let roomEnabled = true;

const ROOM_GAIN = 0.28;
const CLIP_URLS = ['/audio/react-self.wav', '/audio/react-edge-1.wav', '/audio/react-edge-2.wav', '/audio/react-ko.wav', '/audio/classroom.wav'];
const clipBufs = new Map();
const clipReqs = new Map();

function loadClipBuffer(url) {
  if (clipBufs.has(url)) return Promise.resolve(clipBufs.get(url));
  if (clipReqs.has(url)) return clipReqs.get(url);
  const req = fetch(url)
    .then(r => (r.ok ? r.arrayBuffer() : null))
    .then(buf => (buf && ctx ? ctx.decodeAudioData(buf) : null))
    .then(decoded => {
      if (decoded) {
        clipBufs.set(url, decoded);
      } else {
        clipReqs.delete(url);
      }
      return decoded || null;
    })
    .catch(() => {
      clipReqs.delete(url);
      return null;
    });
  clipReqs.set(url, req);
  return req;
}

function playClip(url, gain = 0.65) {
  if (!ensureAudio() || muted) return;
  const playBuf = buf => {
    if (!buf || !ctx || muted) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const amp = ctx.createGain();
    amp.gain.value = gain;
    src.connect(amp);
    sendToBus(amp, 0.25);
    src.start(ctx.currentTime);
  };
  const cached = clipBufs.get(url);
  if (cached) playBuf(cached);
  else loadClipBuffer(url).then(playBuf);
}

function loadClassroomBuffer() {
  if (classroomBuf) return Promise.resolve(classroomBuf);
  if (classroomReq) return classroomReq;
  classroomReq = loadClipBuffer('/audio/classroom.wav').then(decoded => {
    if (decoded) classroomBuf = decoded;
    else classroomReq = null;
    return classroomBuf;
  });
  return classroomReq;
}
let lastHitTime = 0;

function ensureAudio() {
  if (ctx) return ctx;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  ctx = new AudioCtx();
  ctx.onstatechange = () => {
    if (ctx && ctx.state === 'running') SoundEngine.syncAmbience();
  };
  masterGain = ctx.createGain();
  masterGain.gain.value = muted ? 0 : 0.8;
  masterGain.connect(ctx.destination);

  dryGain = ctx.createGain();
  dryGain.gain.value = 1;
  dryGain.connect(masterGain);

  const convolver = ctx.createConvolver();
  const len = ctx.sampleRate * 1.3;
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / ctx.sampleRate;
      data[i] =
        (Math.random() * 2 - 1) *
        (1 - i / len) ** 3.2 *
        (t < 0.012 ? 0 : 1) *
        (1 + (t < 0.06 ? 1.5 * Math.random() : 0));
    }
  }
  convolver.buffer = ir;
  wetGain = ctx.createGain();
  wetGain.gain.value = 0.22;
  convolver.connect(wetGain);
  wetGain.connect(masterGain);
  dryGain.conv = convolver;

  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noiseBuf.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  return ctx;
}

function sendToBus(node, wetLevel = 1) {
  node.connect(dryGain);
  const send = ctx.createGain();
  send.gain.value = wetLevel;
  node.connect(send);
  send.connect(dryGain.conv);
}

function burstNoise(t, dur, freq, q, gain, filterType = 'bandpass', wet = 1) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(1e-4, t + dur);
  src.connect(filter);
  filter.connect(amp);
  sendToBus(amp, wet);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

function pingOsc(t, freq, dur, gain, type = 'sine', wet = 1) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(1e-4, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.003);
  amp.gain.exponentialRampToValueAtTime(1e-4, t + dur);
  osc.connect(amp);
  sendToBus(amp, wet);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

const MATERIAL_SYNTH = {
  plastic(t, intensity, pitch) {
    burstNoise(t, 0.03 + intensity * 0.02, 2400 * pitch, 2.5, 0.25 + intensity * 0.7);
    pingOsc(t, 1700 * pitch, 0.045, 0.07 * (0.3 + intensity), 'triangle');
    pingOsc(t, 3900 * pitch, 0.025, 0.03 * intensity, 'sine');
  },
  rubber(t, intensity) {
    burstNoise(t, 0.05, 520, 1.2, 0.35 + intensity * 0.6, 'lowpass');
    pingOsc(t, 180, 0.06, 0.1 * (0.3 + intensity));
  },
  metal(t, intensity, pitch) {
    burstNoise(t, 0.02, 5200, 4, 0.3 + intensity * 0.5);
    [1, 2.76, 5.4, 8.93].forEach((m, idx) => {
      pingOsc(t, 1850 * pitch * m, 0.5 / (idx + 1), (0.09 * (0.3 + intensity)) / (idx + 1));
    });
  },
  resin(t, intensity, pitch) {
    burstNoise(t, 0.04, 1500 * pitch, 2, 0.3 + intensity * 0.6);
    pingOsc(t, 900 * pitch, 0.09, 0.08 * (0.3 + intensity), 'triangle');
  },
  wood(t, intensity, pitch) {
    burstNoise(t, 0.04, 1100 * pitch, 3, 0.3 + intensity * 0.6);
    pingOsc(t, 620 * pitch, 0.08, 0.1 * (0.3 + intensity), 'triangle');
  }
};

export const SoundEngine = {
  unlock() {
    const c = ensureAudio();
    if (!c) return;
    if (c.state !== 'running') {
      try {
        const res = c.resume();
        if (res && typeof res.then === 'function') res.then(() => this.syncAmbience()).catch(() => {});
      } catch {}
    } else {
      this.syncAmbience();
    }
    CLIP_URLS.forEach(u => loadClipBuffer(u));
  },
  get muted() {
    return muted;
  },
  setMuted(val) {
    muted = !!val;
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.8;
    if (!muted) this.syncAmbience();
  },
  get room() {
    return roomEnabled;
  },
  setRoom(val) {
    roomEnabled = !!val;
    if (!roomEnabled) this.stopAmbience();
    else this.syncAmbience();
  },
  hit(impulse, catA, catB, massA, massB) {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    if (t - lastHitTime < 0.025) return;
    lastHitTime = t;
    const intensity = Math.min(1, impulse / 2600);
    const pitch = (8 / Math.max(massA || 8, massB || 8)) ** 0.25;
    (MATERIAL_SYNTH[catA] || MATERIAL_SYNTH.plastic)(t, intensity, pitch);
    if (catB !== catA) {
      (MATERIAL_SYNTH[catB] || MATERIAL_SYNTH.plastic)(t + 0.002, intensity * 0.7, pitch * 1.05);
    }
  },
  flick(power) {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    burstNoise(t, 0.02, 3200, 3, 0.3 + power * 0.6);
    pingOsc(t, 230 + power * 120, 0.05, 0.18 * (0.3 + power));
  },
  clip(level) {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    burstNoise(t, 0.025, 3400, 5, 0.15 * level);
    pingOsc(t, 2600, 0.04, 0.03 * level, 'triangle');
  },
  roll(level) {
    if (ensureAudio() && !muted) burstNoise(ctx.currentTime, 0.05, 700, 0.8, 0.04 * level, 'lowpass');
  },
  floor(vel, cat) {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    const intensity = Math.min(1, vel / 450);
    burstNoise(t, 0.035, cat === 'metal' ? 5200 : 3000, 3, 0.4 + intensity * 0.8, 'bandpass', 1.8);
    if (cat === 'metal') {
      [1, 2.76, 5.4].forEach((m, idx) => {
        pingOsc(t, 2100 * m, 0.7 / (idx + 1), (0.12 * intensity) / (idx + 1), 'sine', 1.8);
      });
    } else {
      pingOsc(t, 1900 + Math.random() * 400, 0.06, 0.12 * intensity, 'triangle', 1.8);
    }
  },
  whoosh() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.7;
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.6);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(1e-4, t);
    amp.gain.exponentialRampToValueAtTime(0.12, t + 0.4);
    amp.gain.exponentialRampToValueAtTime(1e-4, t + 0.9);
    src.connect(filter);
    filter.connect(amp);
    sendToBus(amp, 1);
    src.start(t);
    src.stop(t + 1);
  },
  bell() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 26; i++) {
      pingOsc(t + i * 0.045, 1180, 0.05, 0.08, 'square', 1.2);
      pingOsc(t + i * 0.045, 2360, 0.04, 0.03, 'square', 1.2);
    }
  },
  ui() {
    if (ensureAudio() && !muted) burstNoise(ctx.currentTime, 0.015, 2600, 4, 0.12);
  },
  boxClose() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    const bodyOsc = (f0, f1, dur, gain) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(1e-4, t);
      amp.gain.exponentialRampToValueAtTime(gain, t + 0.002);
      amp.gain.exponentialRampToValueAtTime(1e-4, t + dur);
      osc.connect(amp);
      sendToBus(amp, 0.35);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    };
    bodyOsc(268, 212, 0.042, 0.38);
    bodyOsc(318, 256, 0.032, 0.2);
    pingOsc(t, 188, 0.036, 0.14, 'sine', 0.25);
    burstNoise(t, 0.018, 1250, 2.0, 0.38, 'bandpass', 0.25);
    burstNoise(t + 0.001, 0.014, 2850, 3.2, 0.2, 'bandpass', 0.2);
    pingOsc(t + 0.022, 420, 0.02, 0.07, 'triangle', 0.2);
    burstNoise(t + 0.022, 0.01, 2100, 3.5, 0.09, 'bandpass', 0.15);
  },
  penLift(cat = 'plastic') {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    burstNoise(t, 0.025, 1100, 1.4, 0.14, 'bandpass', 0.3);
    const f = cat === 'metal' ? 2400 : cat === 'wood' ? 880 : 1550;
    pingOsc(t + 0.006, f, 0.045, 0.09, cat === 'metal' ? 'sine' : 'triangle', 0.5);
  },
  penTap(cat = 'plastic') {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    if (cat === 'metal') {
      burstNoise(t, 0.014, 4200, 4, 0.14, 'bandpass', 0.5);
      pingOsc(t, 2200, 0.09, 0.06, 'sine', 0.6);
    } else if (cat === 'wood') {
      burstNoise(t, 0.02, 1200, 3, 0.16, 'bandpass', 0.4);
      pingOsc(t, 640, 0.04, 0.07, 'triangle', 0.4);
    } else {
      burstNoise(t, 0.016, 2200, 2.8, 0.15, 'bandpass', 0.4);
      pingOsc(t, 1450, 0.03, 0.06, 'triangle', 0.4);
    }
  },
  paper() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    burstNoise(t, 0.045, 1650, 1.3, 0.18, 'bandpass', 0.35);
    burstNoise(t + 0.012, 0.032, 3200, 1.8, 0.08, 'highpass', 0.3);
  },
  mod(id = '') {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    if (/gum|sticky/i.test(id)) {
      burstNoise(t, 0.04, 680, 2.5, 0.22, 'bandpass', 0.3);
      pingOsc(t, 210, 0.055, 0.12, 'sine', 0.25);
    } else if (/copper|lead|brass|weight|steel/i.test(id)) {
      burstNoise(t, 0.015, 4600, 4.5, 0.22, 'bandpass', 0.6);
      pingOsc(t, 2600, 0.14, 0.08, 'sine', 0.7);
      pingOsc(t + 0.01, 3900, 0.09, 0.04, 'sine', 0.7);
    } else if (/tape|grip|rubber/i.test(id)) {
      burstNoise(t, 0.055, 1900, 1.5, 0.2, 'bandpass', 0.35);
      pingOsc(t, 320, 0.04, 0.09, 'triangle', 0.25);
    } else {
      burstNoise(t, 0.025, 2500, 3, 0.18, 'bandpass', 0.45);
      pingOsc(t, 1200, 0.05, 0.08, 'triangle', 0.4);
    }
  },
  aimTick(power = 0.5) {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    const f = 1400 + power * 1100;
    burstNoise(t, 0.008, f * 1.4, 4, 0.06, 'bandpass', 0.15);
    pingOsc(t, f, 0.016, 0.035, 'triangle', 0.1);
  },
  rivalIntro() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    burstNoise(t, 0.05, 950, 1.2, 0.26, 'bandpass', 0.6);
    pingOsc(t, 130, 0.18, 0.22, 'triangle', 0.5);
    pingOsc(t + 0.04, 330, 0.45, 0.08, 'triangle', 1.2);
    pingOsc(t + 0.04, 494, 0.45, 0.05, 'sine', 1.2);
  },
  maamSteps() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    // Heavy approaching corridor footsteps + crisp heel clicks, then ruler slam on desk
    [0.12, 0.48, 0.84, 1.2].forEach((off, idx) => {
      const vol = 0.12 + idx * 0.05;
      burstNoise(t + off, 0.04, 420 + idx * 90, 1.4, vol, 'lowpass', 0.9);
      burstNoise(t + off + 0.004, 0.018, 2200, 3.2, vol * 0.55, 'bandpass', 0.9);
      pingOsc(t + off, 115 + idx * 8, 0.07, vol * 0.75, 'triangle', 0.7);
    });
    // Loud wooden ruler slam + stern double-tone sting
    const slam = t + 1.58;
    burstNoise(slam, 0.09, 980, 1.2, 0.55, 'bandpass', 1.3);
    burstNoise(slam, 0.04, 3400, 2.2, 0.35, 'highpass', 1.1);
    pingOsc(slam, 140, 0.2, 0.32, 'triangle', 1.1);
    pingOsc(slam + 0.02, 440, 0.35, 0.08, 'sawtooth', 0.8);
    pingOsc(slam + 0.02, 233, 0.38, 0.09, 'triangle', 0.8);
  },
  grab() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(600, t);
    bp.frequency.exponentialRampToValueAtTime(2800, t + 0.14);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.01, t);
    amp.gain.exponentialRampToValueAtTime(0.26, t + 0.04);
    amp.gain.exponentialRampToValueAtTime(1e-4, t + 0.18);
    src.connect(bp);
    bp.connect(amp);
    sendToBus(amp, 0.7);
    src.start(t);
    src.stop(t + 0.22);
    pingOsc(t + 0.02, 1650, 0.04, 0.09, 'triangle', 0.4);
  },
  edgeSave() {
    if (!roomEnabled) return;
    this._edgeAlt = !this._edgeAlt;
    playClip(this._edgeAlt ? '/audio/react-edge-1.wav' : '/audio/react-edge-2.wav', 0.72);
  },
  knockCheer() {
    if (!roomEnabled) return;
    playClip('/audio/react-ko.wav', 0.78);
  },
  selfFall() {
    if (!roomEnabled) return;
    playClip('/audio/react-self.wav', 0.78);
  },
  sting(win) {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    const notes = win ? [392, 523, 659, 784] : [392, 349, 311, 262];
    notes.forEach((freq, idx) => {
      pingOsc(t + idx * 0.09, freq, 0.9, 0.06, 'triangle', 1.5);
      pingOsc(t + idx * 0.09, freq * 2, 0.5, 0.02, 'sine', 1.5);
    });
  },
  coin() {
    if (!ensureAudio() || muted) return;
    const t = ctx.currentTime;
    pingOsc(t, 1568, 0.12, 0.07, 'sine', 0.8);
    pingOsc(t + 0.07, 2093, 0.35, 0.07, 'sine', 0.8);
  },
  syncAmbience() {
    if (!ambienceWanted || !roomEnabled || muted) return;
    if (!ensureAudio() || ctx.state !== 'running') return;
    if (!ambienceNode) this.startAmbience();
  },
  startAmbience() {
    if (!ambienceWanted || !roomEnabled || muted || ambienceNode) return;
    if (!ensureAudio() || ctx.state !== 'running') return;
    const node = (ambienceNode = { roomSrc: null, roomGain: null });
    loadClassroomBuffer().then(buf => {
      if (ambienceNode !== node) return;
      if (!buf || !ctx || ctx.state !== 'running' || !ambienceWanted || !roomEnabled || muted) {
        ambienceNode = null;
        return;
      }
      const roomSrc = ctx.createBufferSource();
      roomSrc.buffer = buf;
      roomSrc.loop = true;
      const roomLp = ctx.createBiquadFilter();
      roomLp.type = 'lowpass';
      roomLp.frequency.value = 3600;
      const roomGain = ctx.createGain();
      const now = ctx.currentTime;
      roomGain.gain.setValueAtTime(0, now);
      roomGain.gain.linearRampToValueAtTime(ROOM_GAIN, now + 1.8);
      roomSrc.connect(roomLp);
      roomLp.connect(roomGain);
      roomGain.connect(masterGain);
      roomSrc.start(0, Math.random() * Math.max(0.1, buf.duration - 1));
      node.roomSrc = roomSrc;
      node.roomGain = roomGain;
    });
  },
  stopAmbience() {
    if (!ambienceNode) return;
    const prev = ambienceNode;
    ambienceNode = null;
    if (prev.roomGain && ctx) {
      const now = ctx.currentTime;
      const g = prev.roomGain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + 0.5);
    }
    setTimeout(() => {
      try { prev.roomSrc?.stop(); } catch {}
    }, 600);
  },
  ambience(on) {
    ambienceWanted = !!on;
    if (ambienceWanted) {
      if (roomEnabled && !muted) this.startAmbience();
    } else {
      this.stopAmbience();
    }
  }
};
