const INK = '#16110e';
export const SKINS = {
  light: '#eabf96',
  wheat: '#d9a275',
  medium: '#c48a5e',
  brown: '#a2693f',
  deep: '#7f4c2b'
};
const HAIRS = {
  black: '#1b1512',
  brown: '#3a2518',
  dark: '#120d0b'
};

export const AVATAR_OPTIONS = {
  gender: [
    ['boy', 'Boy'],
    ['girl', 'Girl']
  ],
  face: [
    ['oval', 'Oval'],
    ['round', 'Round'],
    ['square', 'Square'],
    ['heart', 'Heart'],
    ['long', 'Long']
  ],
  skin: Object.keys(SKINS),
  hair: [
    ['tousled', 'Tousled'],
    ['spiky', 'Spiky'],
    ['sidePart', 'Side part'],
    ['messy', 'Messy'],
    ['quiff', 'Quiff'],
    ['crop', 'Crop'],
    ['fringe', 'Fringe'],
    ['ponytail', 'Ponytail'],
    ['plaits', 'Plaits'],
    ['bobBand', 'Bob band'],
    ['helmet', 'Helmet']
  ],
  look: {
    grin: { label: 'Grin', eyes: 'round', brows: 'raised', mouth: 'bigGrin' },
    smirk: { label: 'Smirk', eyes: 'lazy', brows: 'cocky', mouth: 'smirk' },
    fierce: { label: 'Fierce', eyes: 'determined', brows: 'set', mouth: 'grit' },
    calm: { label: 'Calm', eyes: 'round', brows: 'flat', mouth: 'flat' },
    cheeky: { label: 'Cheeky', eyes: 'round', brows: 'raised', mouth: 'gapGrin' }
  },
  outfit: [
    ['shirt', 'Shirt'],
    ['sweater', 'Sweater'],
    ['pinafore', 'Pinafore'],
    ['sports', 'Sports'],
    ['blazer', 'Blazer'],
    ['hoodie', 'Hoodie']
  ],
  glasses: [
    ['none', 'None'],
    ['roundGlasses', 'Round'],
    ['squareGlasses', 'Square'],
    ['shades', 'Shades']
  ],
  bg: ['#5fe0a8', '#4fb6ff', '#ff6fae', '#ffb347', '#a28bff', '#ff5a5a', '#f5c542', '#58d6c9']
};

export const AVATAR_PRESETS = [
  { id: 'ace', label: 'Backbench', gender: 'boy', face: 'oval', skin: 'wheat', hair: 'tousled', look: 'fierce', outfit: 'shirt', glasses: 'none', bg: '#5fe0a8' },
  { id: 'blitz', label: 'Blitz', gender: 'boy', face: 'round', skin: 'medium', hair: 'spiky', look: 'grin', outfit: 'sports', glasses: 'none', bg: '#4fb6ff' },
  { id: 'prefect', label: 'Prefect', gender: 'boy', face: 'square', skin: 'light', hair: 'sidePart', look: 'calm', outfit: 'blazer', glasses: 'squareGlasses', bg: '#f5c542' },
  { id: 'shadow', label: 'Rebel', gender: 'boy', face: 'long', skin: 'deep', hair: 'fringe', look: 'smirk', outfit: 'hoodie', glasses: 'none', bg: '#ff5a5a' },
  { id: 'spark', label: 'Captain', gender: 'girl', face: 'oval', skin: 'wheat', hair: 'ponytail', look: 'fierce', outfit: 'sports', glasses: 'none', bg: '#ff6fae' },
  { id: 'scholar', label: 'Scholar', gender: 'girl', face: 'heart', skin: 'light', hair: 'bobBand', look: 'calm', outfit: 'sweater', glasses: 'roundGlasses', bg: '#a28bff' },
  { id: 'cheekyG', label: 'Ace', gender: 'girl', face: 'round', skin: 'medium', hair: 'plaits', look: 'cheeky', outfit: 'pinafore', glasses: 'none', bg: '#ffb347' },
  { id: 'coolG', label: 'Cool', gender: 'girl', face: 'long', skin: 'brown', hair: 'fringe', look: 'smirk', outfit: 'blazer', glasses: 'shades', bg: '#58d6c9' }
];

const FACE_SHAPES = ['oval', 'round', 'square', 'heart', 'long'];

export function avatarToLook(av = {}, name = 'You') {
  const lk = AVATAR_OPTIONS.look[av.look] || AVATAR_OPTIONS.look.fierce;
  const glasses = av.glasses && av.glasses !== 'none' ? [av.glasses] : [];
  const bg = AVATAR_OPTIONS.bg.includes(av.bg) ? av.bg : '#5fe0a8';
  const gender = av.gender === 'girl' ? 'girl' : 'boy';
  const face = FACE_SHAPES.includes(av.face) ? av.face : 'oval';
  return {
    name: name || 'You',
    gender,
    skin: SKINS[av.skin] ? av.skin : 'wheat',
    face,
    hair: av.hair || (gender === 'girl' ? 'ponytail' : 'tousled'),
    hairC: 'black',
    eyes: lk.eyes,
    brows: lk.brows,
    mouth: lk.mouth,
    outfit: av.outfit || (gender === 'girl' ? 'pinafore' : 'shirt'),
    pin: '#24305f',
    tee: bg,
    hood: '#24262b',
    tie: ['#22305e', '#c33a2e'],
    acc: glasses,
    bg
  };
}

export function applyAvatar(av, name) {
  Object.assign(CHARACTER_LOOKS.you, avatarToLook(av, name));
}

function tintHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const target = amt < 0 ? 0 : 255;
  const t = Math.abs(amt);
  r = Math.round((target - r) * t + r);
  g = Math.round((target - g) * t + g);
  b = Math.round((target - b) * t + b);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

const stroke = (w = 3) =>
  `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;

export const CHARACTER_LOOKS = {
  you: { name: 'You', skin: 'wheat', face: 'oval', hair: 'tousled', hairC: 'black', eyes: 'determined', brows: 'set', mouth: 'grit', outfit: 'shirt', tie: ['#22305e', '#c33a2e'], acc: ['plasterNose'], bg: '#5fe0a8' },
  chintu: { name: 'Chintu', skin: 'medium', face: 'round', small: true, hair: 'spiky', hairC: 'black', eyes: 'round', brows: 'raised', mouth: 'gapGrin', outfit: 'bigShirt', tie: ['#22305e', '#c33a2e'], acc: ['bigEars', 'bottleStrap', 'freckles'], bg: '#4fb6ff' },
  pinky: { name: 'Angel Priya', skin: 'light', face: 'heart', hair: 'plaits', hairC: 'brown', eyes: 'sparkle', brows: 'arched', mouth: 'smug', outfit: 'pinafore', pin: '#24305f', acc: ['ribbons', 'starClip', 'blush', 'penEar:#ff6aa8'], bg: '#ff6fae' },
  bunty: { name: 'Khusit', skin: 'brown', face: 'square', hair: 'messy', hairC: 'black', eyes: 'lazy', brows: 'lazy', mouth: 'capChew', outfit: 'loose', tie: ['#22305e', '#c33a2e'], acc: ['sweat'], bg: '#ffb347' },
  faizan: { name: 'Neeraj', skin: 'wheat', face: 'long', hair: 'sidePart', hairC: 'black', eyes: 'focus', brows: 'flat', mouth: 'flat', outfit: 'shirt', tie: ['#22305e', '#c33a2e'], acc: ['pencilEar', 'fuzz'], bg: '#58d6c9' },
  manav: { name: 'Nirvan', skin: 'medium', face: 'oval', hair: 'helmet', hairC: 'black', eyes: 'round', brows: 'stern', mouth: 'flat', outfit: 'sweater', tie: ['#22305e', '#c33a2e'], acc: ['squareGlasses', 'badge:MONITOR'], bg: '#7bd389' },
  tanya: { name: 'Tanya', skin: 'light', face: 'oval', hair: 'ponytail', hairC: 'dark', eyes: 'determined', brows: 'cocky', mouth: 'braces', outfit: 'pinafore', pin: '#24305f', acc: ['roundGlasses', 'inkHand'], bg: '#a28bff' },
  simran: { name: 'Ritik', skin: 'brown', face: 'oval', hair: 'spiky', hairC: 'black', eyes: 'determined', brows: 'set', mouth: 'bigGrin', outfit: 'sports', tee: '#ff8f3d', acc: ['whistle', 'plasterCheek', 'badge:CAPTAIN'], bg: '#ff8f3d' },
  rohan: { name: 'Rohan', skin: 'light', face: 'oval', hair: 'quiff', hairC: 'brown', eyes: 'lazy', brows: 'cocky', mouth: 'smirk', outfit: 'blazer', tie: ['#5a1530', '#e2b04a'], acc: ['shades', 'chain'], bg: '#f5c542' },
  vikram: { name: 'Shonti Bhaiyaa', skin: 'deep', face: 'long', big: true, hair: 'crop', hairC: 'black', eyes: 'narrow', brows: 'heavy', mouth: 'flat', outfit: 'loose', tie: ['#22305e', '#c33a2e'], acc: ['stubble', 'scar', 'tapeRoll'], bg: '#ff5a5a' },
  kabir: { name: 'Kabir', skin: 'wheat', face: 'oval', hair: 'fringe', hairC: 'dark', eyes: 'narrow', brows: 'cocky', mouth: 'gum', outfit: 'hoodie', hood: '#24262b', acc: [], bg: '#e23b2e' }
};

export function makeRandomLook(name, bgHex) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const pick = arr => arr[((h = (h * 0x41c64e6d + 12345) >>> 0) % arr.length)];
  const fem = /a$|i$|e$|ya$/i.test(name) && !/Harsh|Dev/.test(name);
  return {
    name,
    skin: pick(['light', 'wheat', 'medium', 'brown']),
    face: pick(['oval', 'round', 'heart', 'square']),
    hair: pick(fem ? ['plaits', 'ponytail', 'bobBand'] : ['tousled', 'sidePart', 'spiky', 'messy']),
    hairC: pick(['black', 'brown', 'dark']),
    eyes: pick(['round', 'determined', 'lazy']),
    brows: pick(['set', 'raised', 'flat']),
    mouth: pick(['smug', 'gapGrin', 'flat', 'bigGrin']),
    outfit: fem ? 'pinafore' : 'shirt',
    pin: '#24305f',
    tie: ['#22305e', '#c33a2e'],
    acc: fem ? ['ribbons'] : [],
    bg: bgHex || '#b9b4a8'
  };
}

let portraitSeq = 0;

export function renderPortrait(who, opts = {}) {
  const look = typeof who === 'string' ? CHARACTER_LOOKS[who] : who;
  if (!look) return '';

  const uid = 'pt' + (portraitSeq++).toString(36);
  const skin = SKINS[look.skin] || look.skin;
  const shadow = tintHex(skin, -0.2);
  const hi = tintHex(skin, 0.12);
  const hairCol = HAIRS[look.hairC] || look.hairC;
  const has = k => look.acc.some(a => a.split(':')[0] === k);
  const arg = k => (look.acc.find(a => a.startsWith(k + ':')) || '').split(':')[1];

  const sc = look.small ? 0.92 : look.big ? 1.06 : 1;
  const top = look.small ? 58 : 50;
  const halfW = ({ round: 39, oval: 35, heart: 35, square: 37, long: 33 }[look.face]) * sc;
  const chinY = top + ({ round: 86, oval: 94, heart: 90, square: 90, long: 102 }[look.face]) * sc;
  const jaw = { round: 0.78, oval: 0.62, heart: 0.42, square: 0.86, long: 0.6 }[look.face];
  const eyeY = top + 50 * sc;

  const facePath = `M100,${top} C${100 + halfW * 0.62},${top} ${100 + halfW},${top + 14} ${100 + halfW},${top + 42} C${100 + halfW},${eyeY + 22} ${100 + halfW * jaw + 4},${chinY - 12} 100,${chinY} C${100 - halfW * jaw - 4},${chinY - 12} ${100 - halfW},${eyeY + 22} ${100 - halfW},${top + 42} C${100 - halfW},${top + 14} ${100 - halfW * 0.62},${top} 100,${top} Z`;

  const out = [];
  const push = s => out.push(s);

  push(`<defs>
    <pattern id="${uid}d" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4.5" cy="4.5" r="2" fill="${tintHex(look.bg, -0.22)}"/></pattern>
    <pattern id="${uid}h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="2.5" cy="2.5" r="1.05" fill="${INK}" opacity="0.28"/></pattern>
    <clipPath id="${uid}c"><path d="${facePath}"/></clipPath>
    <clipPath id="${uid}f"><rect width="200" height="240" rx="${opts.round ? 100 : 0}"/></clipPath>
  </defs>`);

  push(`<g clip-path="url(#${uid}f)">`);
  push(`<rect width="200" height="240" fill="${look.bg}"/><rect width="200" height="240" fill="url(#${uid}d)"/>`);

  if (!opts.plain) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + 0.2;
      push(`<path d="M${100 + Math.cos(a) * 70},${110 + Math.sin(a) * 70} L${100 + Math.cos(a + 0.05) * 160},${110 + Math.sin(a + 0.05) * 160} L${100 + Math.cos(a - 0.05) * 160},${110 + Math.sin(a - 0.05) * 160}Z" fill="${tintHex(look.bg, 0.25)}" opacity="0.45"/>`);
    }
  }

  push(`<g transform="translate(100 132) scale(${opts.zoom || 1.24}) translate(-100 -132)">`);

  if (look.hair === 'ponytail') {
    push(`<path d="M110,${top + 8} C170,${top - 30} 182,${top + 40} 158,${top + 96} C154,${top + 60} 144,${top + 30} 122,${top + 22}Z" fill="${hairCol}" ${stroke()}/>`);
  }
  if (look.hair === 'plaits' || look.hair === 'bobBand') {
    push(`<path d="M${100 - halfW - 6},${top + 30} C${100 - halfW - 12},${top + 80} ${100 - halfW + 2},${chinY + 4} ${100 - halfW + 8},${chinY + 10} L${100 + halfW - 8},${chinY + 10} C${100 + halfW - 2},${chinY + 4} ${100 + halfW + 12},${top + 80} ${100 + halfW + 6},${top + 30}Z" fill="${hairCol}" ${stroke()}/>`);
  }
  if (look.outfit === 'hoodie') {
    push(`<path d="M${100 - halfW - 20},${top + 60} C${100 - halfW - 26},${top - 6} ${100 + halfW + 26},${top - 6} ${100 + halfW + 20},${top + 60} L${100 + halfW + 26},${chinY + 30} L${100 - halfW - 26},${chinY + 30}Z" fill="${look.hood || '#24262b'}" ${stroke()}/>`);
  }

  const neckY = chinY - 14;
  const shoulderY = chinY + 26;
  push(`<path d="M87,${neckY} L86,${shoulderY + 4} L114,${shoulderY + 4} L113,${neckY}Z" fill="${shadow}" ${stroke()}/>`);

  const torso = `M18,240 C20,${shoulderY + 20} 40,${shoulderY} 80,${shoulderY - 2} L120,${shoulderY - 2} C160,${shoulderY} 180,${shoulderY + 20} 182,240Z`;
  const shirtCol = '#f2efe6';

  if (look.outfit === 'sports') {
    push(`<path d="${torso}" fill="${look.tee}" ${stroke()}/>`);
    push(`<path d="M80,${shoulderY - 2} Q100,${shoulderY + 18} 120,${shoulderY - 2}" fill="none" ${stroke(3)}/>`);
    push(`<path d="M150,${shoulderY + 6} C168,${shoulderY + 20} 178,${shoulderY + 40} 182,240 L150,240Z" fill="url(#${uid}h)"/>`);
  } else if (look.outfit === 'hoodie') {
    push(`<path d="${torso}" fill="${look.hood}" ${stroke()}/>`);
    push(`<path d="M84,${shoulderY} L100,${shoulderY + 22} L116,${shoulderY}" fill="${shirtCol}" ${stroke(2.5)}/>`);
    push(`<path d="M78,${shoulderY + 4} L74,240 M122,${shoulderY + 4} L126,240" ${stroke(2.5)} fill="none"/>`);
    push(`<circle cx="76" cy="${shoulderY + 34}" r="3" fill="${shirtCol}" ${stroke(2)}/><circle cx="125" cy="${shoulderY + 30}" r="3" fill="${shirtCol}" ${stroke(2)}/>`);
  } else {
    push(`<path d="${torso}" fill="${look.outfit === 'bigShirt' ? '#f6f3ec' : shirtCol}" ${stroke()}/>`);
    push(`<path d="M150,${shoulderY + 6} C168,${shoulderY + 20} 178,${shoulderY + 40} 182,240 L152,240Z" fill="#cfc9bb"/>`);
    push(`<path d="M82,${shoulderY - 4} L96,${shoulderY + 14} L74,${shoulderY + 10}Z M118,${shoulderY - 4} L104,${shoulderY + 14} L126,${shoulderY + 10}Z" fill="${shirtCol}" ${stroke(2.6)}/>`);
    if (look.outfit === 'loose') push(`<path d="M98,${shoulderY + 12} L94,240" ${stroke(2)} fill="none"/>`);

    if (look.tie && look.outfit !== 'pinafore') {
      const tx = look.outfit === 'loose' ? 107 : 100;
      const ty = look.outfit === 'loose' ? shoulderY + 18 : shoulderY + 10;
      push(`<g transform="rotate(${look.outfit === 'loose' ? 9 : 0} ${tx} ${ty})"><path d="M${tx - 6},${ty} L${tx + 6},${ty} L${tx + 4},${ty + 8} L${tx + 10},${ty + 60} L${tx},${ty + 72} L${tx - 10},${ty + 60} L${tx - 4},${ty + 8}Z" fill="${look.tie[0]}" ${stroke(2.4)}/>
        <path d="M${tx - 8},${ty + 22} L${tx + 8},${ty + 16} M${tx - 9},${ty + 38} L${tx + 9},${ty + 32} M${tx - 9},${ty + 54} L${tx + 9},${ty + 48}" stroke="${look.tie[1]}" stroke-width="3.5"/></g>`);
    }
    if (look.outfit === 'sweater') {
      push(`<path d="M24,240 C26,${shoulderY + 24} 44,${shoulderY + 6} 78,${shoulderY + 2} L100,${shoulderY + 58} L122,${shoulderY + 2} C156,${shoulderY + 6} 174,${shoulderY + 24} 176,240Z" fill="#273a6b" ${stroke()}/><path d="M78,${shoulderY + 2} L100,${shoulderY + 58} L122,${shoulderY + 2}" fill="none" stroke="#c33a2e" stroke-width="3"/>`);
    }
    if (look.outfit === 'blazer') {
      push(`<path d="M18,240 C20,${shoulderY + 20} 40,${shoulderY} 80,${shoulderY - 2} L90,${shoulderY + 64} L98,240Z M182,240 C180,${shoulderY + 20} 160,${shoulderY} 120,${shoulderY - 2} L110,${shoulderY + 64} L102,240Z" fill="#1d2747" ${stroke()}/>
        <path d="M56,${shoulderY + 34} l12,0 l0,14 l-6,5 l-6,-5Z" fill="#e2b04a" ${stroke(2)}/><circle cx="96" cy="${shoulderY + 80}" r="3.5" fill="#e2b04a" ${stroke(1.6)}/>`);
    }
    if (look.outfit === 'pinafore') {
      push(`<path d="M56,${shoulderY + 4} L66,240 M144,${shoulderY + 4} L134,240" stroke="${look.pin}" stroke-width="15"/><path d="M56,${shoulderY + 4} L66,240 M144,${shoulderY + 4} L134,240" stroke="${INK}" stroke-width="2" fill="none" opacity="0.6"/><path d="M70,${shoulderY + 66} L130,${shoulderY + 66} L136,240 L64,240Z" fill="${look.pin}" ${stroke()}/>`);
    }
  }

  if (has('bottleStrap')) {
    push(`<path d="M44,${shoulderY + 2} L150,240" stroke="#e23b2e" stroke-width="9"/><path d="M44,${shoulderY + 2} L150,240" stroke="${INK}" stroke-width="1.5" fill="none" opacity="0.5"/>`);
  }
  if (has('chain')) {
    push(`<path d="M82,${shoulderY + 2} Q100,${shoulderY + 30} 118,${shoulderY + 2}" fill="none" stroke="#e8c15a" stroke-width="3.5" stroke-dasharray="3 2"/>`);
  }
  if (has('whistle')) {
    push(`<path d="M82,${shoulderY} Q94,${shoulderY + 40} 104,${shoulderY + 44}" fill="none" stroke="#1d5fd0" stroke-width="2.5"/><rect x="100" y="${shoulderY + 40}" width="18" height="10" rx="4" fill="#c9ccd1" ${stroke(2)}/>`);
  }
  const badge = arg('badge');
  if (badge) {
    push(`<g transform="rotate(-6 146 ${shoulderY + 34})"><rect x="126" y="${shoulderY + 26}" width="44" height="15" rx="2" fill="#f5d44a" ${stroke(2)}/><text x="148" y="${shoulderY + 37}" font-family="Anton, Impact, sans-serif" font-size="9.5" text-anchor="middle" fill="${INK}" letter-spacing="0.5">${badge}</text></g>`);
  }
  if (has('tapeRoll')) {
    push(`<g><circle cx="158" cy="${shoulderY + 52}" r="16" fill="#efe9d6" ${stroke()}/><circle cx="158" cy="${shoulderY + 52}" r="8" fill="${look.bg}" ${stroke(2.4)}/></g>`);
  }
  if (has('inkHand')) {
    push(`<g transform="translate(134 ${shoulderY + 30}) rotate(-12)"><path d="M0,10 C0,0 8,-4 14,0 L26,-14 C30,-18 36,-14 32,-9 L22,4 C30,6 30,18 20,22 L4,24 C-2,24 -2,14 0,10Z" fill="${skin}" ${stroke(2.6)}/><text x="4" y="16" font-family="Kalam, cursive" font-size="7" fill="#2a4fd1">τ=r×F</text></g>`);
  }

  if (look.hair !== 'plaits' && look.hair !== 'bobBand' && look.outfit !== 'hoodie') {
    const earScale = has('bigEars') ? 1.45 : 1;
    push(`<ellipse cx="${100 - halfW + 1}" cy="${eyeY + 6}" rx="${8 * earScale}" ry="${12 * earScale}" fill="${skin}" ${stroke()}/><ellipse cx="${100 + halfW - 1}" cy="${eyeY + 6}" rx="${8 * earScale}" ry="${12 * earScale}" fill="${shadow}" ${stroke()}/>`);
  }

  push(`<path d="${facePath}" fill="${skin}"/>`);
  push(`<g clip-path="url(#${uid}c)"><path d="M${100 + halfW * 0.42},${top - 10} C${100 + halfW * 0.2},${eyeY} ${100 + halfW * 0.55},${eyeY + 30} ${100 + halfW * 0.15},${chinY + 10} L${100 + halfW + 20},${chinY + 10} L${100 + halfW + 20},${top - 10}Z" fill="${shadow}"/>
    <path d="M${100 + halfW * 0.42},${top - 10} C${100 + halfW * 0.2},${eyeY} ${100 + halfW * 0.55},${eyeY + 30} ${100 + halfW * 0.15},${chinY + 10} L${100 + halfW + 20},${chinY + 10} L${100 + halfW + 20},${top - 10}Z" fill="url(#${uid}h)" opacity="0.5"/>
    <ellipse cx="${100 - halfW * 0.45}" cy="${eyeY + 20}" rx="8" ry="5" fill="${hi}"/>
    ${has('stubble') ? `<path d="M${100 - halfW},${eyeY + 26} C${100 - halfW * 0.6},${chinY + 2} ${100 + halfW * 0.6},${chinY + 2} ${100 + halfW},${eyeY + 26} L${100 + halfW},${chinY + 10} L${100 - halfW},${chinY + 10}Z" fill="url(#${uid}h)" opacity="0.9"/>` : ''}
    ${has('fuzz') ? `<path d="M88,${eyeY + 30} Q100,${eyeY + 27} 112,${eyeY + 30}" stroke="${INK}" stroke-width="2.2" opacity="0.35" fill="none"/>` : ''}
  </g>`);
  push(`<path d="${facePath}" fill="none" ${stroke(3.2)}/>`);

  const eyeOff = 15 * sc;
  const drawEye = (ex, side) => {
    const kind = look.eyes;
    if (look.hair === 'fringe' && side > 0) return '';
    if (kind === 'round') {
      return `<ellipse cx="${ex}" cy="${eyeY}" rx="7" ry="8.5" fill="#fff" ${stroke(2.4)}/><circle cx="${ex + 1}" cy="${eyeY + 1}" r="3.6" fill="${INK}"/><circle cx="${ex + 2.4}" cy="${eyeY - 1}" r="1.2" fill="#fff"/>`;
    }
    if (kind === 'sparkle') {
      return `<ellipse cx="${ex}" cy="${eyeY}" rx="7.5" ry="9.5" fill="#fff" ${stroke(2.4)}/><circle cx="${ex}" cy="${eyeY + 1}" r="5" fill="#3a2518"/><circle cx="${ex + 1.8}" cy="${eyeY - 1.6}" r="1.8" fill="#fff"/><circle cx="${ex - 1.6}" cy="${eyeY + 3}" r="0.9" fill="#fff"/><path d="M${ex - 8},${eyeY - 6} l-4,-3 M${ex - 6},${eyeY - 9} l-2,-4" ${stroke(2)}/>`.replace(/l-4,-3 M/, side > 0 ? 'l4,-3 M' : 'l-4,-3 M');
    }
    if (kind === 'lazy') {
      return `<path d="M${ex - 8},${eyeY} Q${ex},${eyeY - 4} ${ex + 8},${eyeY} Q${ex},${eyeY + 7} ${ex - 8},${eyeY}Z" fill="#fff" ${stroke(2.4)}/><circle cx="${ex + 1}" cy="${eyeY + 1.5}" r="2.8" fill="${INK}"/><path d="M${ex - 9},${eyeY - 0.5} Q${ex},${eyeY - 5} ${ex + 9},${eyeY - 0.5}" ${stroke(3.4)} fill="none"/>`;
    }
    if (kind === 'narrow') {
      return `<path d="M${ex - 9},${eyeY + 1} Q${ex},${eyeY - 4} ${ex + 9},${eyeY + 1} Q${ex},${eyeY + 4} ${ex - 9},${eyeY + 1}Z" fill="#fff" ${stroke(2.4)}/><circle cx="${ex + side * 1.5}" cy="${eyeY + 0.6}" r="2.4" fill="${INK}"/>`;
    }
    if (kind === 'focus' && side > 0) {
      return `<path d="M${ex - 8},${eyeY + 1} Q${ex},${eyeY - 2} ${ex + 8},${eyeY + 1}" ${stroke(3)} fill="none"/>`;
    }
    return `<path d="M${ex - 8},${eyeY + 1} L${ex + 8},${eyeY - 2 * side * -1 - 2} Q${ex + 6},${eyeY + 8} ${ex},${eyeY + 7} Q${ex - 7},${eyeY + 6} ${ex - 8},${eyeY + 1}Z" fill="#fff" ${stroke(2.4)}/><circle cx="${ex}" cy="${eyeY + 2.5}" r="3.2" fill="${INK}"/><circle cx="${ex + 1.2}" cy="${eyeY + 1.2}" r="1" fill="#fff"/>`;
  };
  const lash = (ex, side) =>
    look.gender === 'girl' && look.eyes !== 'sparkle' && !(look.hair === 'fringe' && side > 0)
      ? `<path d="M${ex + side * 7},${eyeY - 4} l${side * 3.5},-2.5 M${ex + side * 6},${eyeY - 6.5} l${side * 2},-3" ${stroke(1.9)}/>`
      : '';
  const scaleEye = (ex, side, inner) => `<g transform="translate(${ex} ${eyeY}) scale(1.28) translate(${-ex} ${-eyeY})">${inner}${lash(ex, side)}</g>`;
  push(scaleEye(100 - eyeOff, -1, drawEye(100 - eyeOff, -1)) + scaleEye(100 + eyeOff, 1, drawEye(100 + eyeOff, 1)));

  const browY = eyeY - 15;
  const drawBrow = (bx, side) => {
    const kind = look.brows;
    if (look.hair === 'fringe' && side > 0) return '';
    const curve = {
      set: [3, -1], raised: [-2, -3], arched: [-1, -4], lazy: [1, 1],
      flat: [0, 0], stern: [5, 0], cocky: side < 0 ? [-3, -3] : [4, 0], heavy: [5, 1]
    }[kind] || [0, 0];
    const bw = kind === 'heavy' ? 6.5 : 5;
    return `<path d="M${bx - side * 9},${browY + curve[0]} Q${bx},${browY - 4 + curve[1]} ${bx + side * 9},${browY + 2}" stroke="${hairCol}" stroke-width="${bw}" stroke-linecap="round" fill="none"/>`;
  };
  push(drawBrow(100 - eyeOff, -1) + drawBrow(100 + eyeOff, 1));

  if (has('scar')) {
    push(`<path d="M${100 + eyeOff + 2},${browY - 8} l-5,14 M${100 + eyeOff - 2},${browY - 4} l6,2 M${100 + eyeOff - 4},${browY + 1} l6,2" stroke="${INK}" stroke-width="1.8" fill="none"/>`);
  }
  push(`<path d="M99,${eyeY + 8} Q95,${eyeY + 20} 99,${eyeY + 22} Q103,${eyeY + 23} 105,${eyeY + 20}" ${stroke(2.4)} fill="none"/>`);

  if (has('freckles')) {
    push([[-18, 18], [-14, 22], [-21, 23], [16, 19], [20, 23], [13, 23]].map(([dx, dy]) => `<circle cx="${100 + dx}" cy="${eyeY + dy}" r="1.1" fill="${tintHex(skin, -0.4)}"/>`).join(''));
  }
  if (has('blush') || look.gender === 'girl') {
    const bo = has('blush') ? 0.55 : 0.28;
    push(`<ellipse cx="80" cy="${eyeY + 20}" rx="6" ry="3" fill="#ff7aa8" opacity="${bo}"/><ellipse cx="120" cy="${eyeY + 20}" rx="6" ry="3" fill="#ff7aa8" opacity="${bo}"/>`);
  }

  const mouthY = eyeY + 34 * (look.face === 'long' ? 1.08 : 1);
  push({
    grit: `<path d="M88,${mouthY} L112,${mouthY - 2}" ${stroke(3)}/><path d="M91,${mouthY - 1} l0,4 M97,${mouthY - 1.5} l0,4 M103,${mouthY - 2} l0,4" ${stroke(1.4)}/>`,
    gapGrin: `<path d="M85,${mouthY - 3} Q100,${mouthY + 16} 115,${mouthY - 3}Z" fill="#7a1d1d" ${stroke(2.6)}/><path d="M88,${mouthY - 1} L98,${mouthY - 0.5} L98,${mouthY + 4} L89,${mouthY + 3}Z M102,${mouthY - 0.5} L112,${mouthY - 1} L111,${mouthY + 3} L102,${mouthY + 4}Z" fill="#fff"/>`,
    smug: `<path d="M90,${mouthY} Q100,${mouthY + 5} 112,${mouthY - 4}" ${stroke(3)} fill="none"/>`,
    smirk: `<path d="M90,${mouthY + 1} Q102,${mouthY + 3} 113,${mouthY - 5}" ${stroke(3)} fill="none"/><path d="M112,${mouthY - 6} l3,-1" ${stroke(2)}/>`,
    flat: `<path d="M90,${mouthY} L110,${mouthY}" ${stroke(3)}/>`,
    braces: `<path d="M86,${mouthY - 3} Q100,${mouthY + 13} 114,${mouthY - 3}Z" fill="#fff" ${stroke(2.6)}/><path d="M88,${mouthY + 0.5} L112,${mouthY + 0.5}" stroke="#8d939b" stroke-width="2.2"/><path d="M92,${mouthY - 1} v3 M98,${mouthY - 1} v3 M104,${mouthY - 1} v3 M110,${mouthY - 1} v3" stroke="#6b7078" stroke-width="2"/>`,
    bigGrin: `<path d="M84,${mouthY - 4} Q100,${mouthY + 16} 116,${mouthY - 4}Z" fill="#7a1d1d" ${stroke(2.6)}/><path d="M86,${mouthY - 2.5} L114,${mouthY - 2.5} L111,${mouthY + 3} L89,${mouthY + 3}Z" fill="#fff"/>`,
    capChew: `<path d="M92,${mouthY} Q98,${mouthY + 3} 106,${mouthY - 1}" ${stroke(3)} fill="none"/><g transform="rotate(-24 106 ${mouthY})"><rect x="104" y="${mouthY - 3}" width="26" height="6.5" rx="3" fill="#1e48ad" ${stroke(2)}/><rect x="116" y="${mouthY - 6}" width="10" height="2.6" fill="#1e48ad" ${stroke(1.4)}/></g>`,
    gum: `<path d="M94,${mouthY} Q100,${mouthY + 3} 106,${mouthY}" ${stroke(2.6)} fill="none"/><circle cx="104" cy="${mouthY + 4}" r="11" fill="#f48bbd" ${stroke(2.4)}/><ellipse cx="100" cy="${mouthY - 1}" rx="3.5" ry="2" fill="#fff" opacity="0.8"/>`
  }[look.mouth] || '');

  const hairPath = {
    tousled: `M${100 - halfW - 4},${top + 40} C${100 - halfW - 10},${top - 6} 88,${top - 22} 108,${top - 12} C130,${top - 24} ${100 + halfW + 14},${top - 4} ${100 + halfW + 4},${top + 40} L${100 + halfW - 2},${top + 26} L118,${top + 20} L106,${top + 30} L94,${top + 18} L80,${top + 30} L${100 - halfW + 4},${top + 24}Z`,
    spiky: `M${100 - halfW - 4},${top + 40} L${100 - halfW - 12},${top + 6} L${100 - halfW + 6},${top + 10} L76,${top - 22} L90,${top - 2} L102,${top - 28} L112,${top - 2} L130,${top - 20} L128,${top + 6} L${100 + halfW + 12},${top + 4} L${100 + halfW + 4},${top + 40} L${100 + halfW - 4},${top + 22} L106,${top + 16} L${100 - halfW + 2},${top + 24}Z`,
    messy: `M${100 - halfW - 6},${top + 46} C${100 - halfW - 18},${top + 10} ${100 - halfW - 6},${top - 16} 84,${top - 18} C98,${top - 28} 120,${top - 26} 130,${top - 12} C${100 + halfW + 14},${top - 6} ${100 + halfW + 16},${top + 26} ${100 + halfW + 6},${top + 46} L${100 + halfW - 2},${top + 30} L122,${top + 34} L112,${top + 22} L98,${top + 36} L90,${top + 20} L74,${top + 34} L${100 - halfW + 2},${top + 28}Z`,
    sidePart: `M${100 - halfW - 3},${top + 42} C${100 - halfW - 6},${top - 6} ${100 + halfW + 6},${top - 12} ${100 + halfW + 3},${top + 40} C${100 + halfW - 6},${top + 18} 98,${top + 20} 86,${top + 14} C80,${top + 22} ${100 - halfW + 2},${top + 26} ${100 - halfW - 3},${top + 42}Z`,
    helmet: `M${100 - halfW - 3},${top + 44} C${100 - halfW - 6},${top - 10} ${100 + halfW + 6},${top - 10} ${100 + halfW + 3},${top + 44} L${100 + halfW - 4},${top + 24} L${100 - halfW + 4},${top + 24}Z`,
    ponytail: `M${100 - halfW - 2},${top + 44} C${100 - halfW - 4},${top - 8} ${100 + halfW + 4},${top - 8} ${100 + halfW + 2},${top + 44} C${100 + halfW - 6},${top + 22} 110,${top + 14} 96,${top + 10} C86,${top + 26} ${100 - halfW + 4},${top + 22} ${100 - halfW - 2},${top + 44}Z`,
    plaits: `M${100 - halfW - 3},${top + 46} C${100 - halfW - 6},${top - 8} ${100 + halfW + 6},${top - 8} ${100 + halfW + 3},${top + 46} C${100 + halfW - 4},${top + 20} 104,${top + 10} 100,${top + 4} C96,${top + 10} ${100 - halfW + 4},${top + 20} ${100 - halfW - 3},${top + 46}Z`,
    bobBand: `M${100 - halfW - 6},${top + 60} C${100 - halfW - 10},${top - 10} ${100 + halfW + 10},${top - 10} ${100 + halfW + 6},${top + 60} C${100 + halfW},${top + 30} 120,${top + 20} 94,${top + 26} C80,${top + 30} ${100 - halfW + 2},${top + 34} ${100 - halfW - 6},${top + 60}Z`,
    quiff: `M${100 - halfW - 3},${top + 40} C${100 - halfW - 8},${top + 6} 74,${top - 18} 96,${top - 26} C122,${top - 36} ${100 + halfW + 22},${top - 26} ${100 + halfW + 14},${top - 6} C${100 + halfW + 8},${top + 6} 130,${top + 2} 118,${top + 8} C${100 + halfW},${top + 10} ${100 + halfW + 6},${top + 24} ${100 + halfW + 2},${top + 40} L${100 + halfW - 4},${top + 24} C108,${top + 16} 88,${top + 18} ${100 - halfW + 4},${top + 26}Z`,
    crop: `M${100 - halfW - 2},${top + 34} C${100 - halfW - 2},${top - 4} ${100 + halfW + 2},${top - 4} ${100 + halfW + 2},${top + 34} L${100 + halfW - 2},${top + 20} C110,${top + 12} 90,${top + 12} ${100 - halfW + 2},${top + 20}Z`,
    fringe: `M${100 - halfW - 4},${top + 44} C${100 - halfW - 8},${top - 10} ${100 + halfW + 8},${top - 14} ${100 + halfW + 6},${top + 30} C${100 + halfW + 8},${top + 50} ${100 + halfW - 2},${eyeY + 10} 106,${eyeY + 12} C110,${eyeY - 6} 98,${top + 26} 82,${top + 22} C74,${top + 30} ${100 - halfW + 4},${top + 30} ${100 - halfW - 4},${top + 44}Z`
  }[look.hair];

  if (hairPath) {
    push(`<path d="${hairPath}" fill="${hairCol}" ${stroke(3)}/>`);
    push(`<path d="M80,${top + 2} Q96,${top - 8} 112,${top - 2}" stroke="#fff" stroke-width="3" opacity="0.32" fill="none" stroke-linecap="round"/>`);
  }
  if (look.hair === 'crop') {
    push(`<path d="M${100 - halfW},${top + 20} Q100,${top + 4} ${100 + halfW},${top + 20}" stroke="${hairCol}" stroke-width="2" fill="none" stroke-dasharray="2 3" opacity="0.6"/>`);
  }
  if (look.hair === 'helmet') {
    push(`<path d="M78,${top + 6} l0,14 M88,${top + 2} l0,16 M98,${top} l0,18 M108,${top + 1} l0,17 M118,${top + 4} l0,15" stroke="#fff" stroke-width="1.4" opacity="0.25"/>`);
  }
  if (look.hair === 'plaits') {
    for (const sgn of [-1, 1]) {
      const px = 100 + sgn * (halfW + 4);
      let beads = '';
      for (let i = 0; i < 6; i++) {
        beads += `<ellipse cx="${px + sgn * 2}" cy="${top + 50 + i * 13}" rx="8" ry="8" fill="${hairCol}" ${stroke(2.4)}/>`;
      }
      push(beads + `<path d="M${px - 9},${top + 128} l9,-6 l9,6 l-9,6Z" fill="#ff4f9a" ${stroke(2.2)}/>`);
    }
  }
  if (look.hair === 'bobBand') {
    push(`<path d="M${100 - halfW - 4},${top + 22} Q100,${top + 4} ${100 + halfW + 4},${top + 22}" stroke="#fff" stroke-width="7" fill="none"/><path d="M${100 - halfW - 4},${top + 22} Q100,${top + 4} ${100 + halfW + 4},${top + 22}" stroke="#ff8f3d" stroke-width="3" fill="none"/>`);
  }
  if (look.hair === 'ponytail') push(`<path d="M116,${top + 4} l8,-6 l4,8Z" fill="#a28bff" ${stroke(2)}/>`);
  if (has('ribbons') && look.hair !== 'plaits') {
    push(`<path d="M${100 + halfW - 6},${top + 6} l10,-8 l2,12 l10,-4 l-6,10Z" fill="#ff4f9a" ${stroke(2)}/>`);
  }
  if (has('starClip')) {
    push(`<path d="M78,${top + 10} l3,6 l7,1 l-5,4 l1.5,7 l-6.5,-3.5 l-6.5,3.5 l1.5,-7 l-5,-4 l7,-1Z" fill="#ffe14d" ${stroke(1.8)}/>`);
  }
  if (has('shades')) {
    push(`<g transform="rotate(-6 100 ${top + 4})"><rect x="70" y="${top - 2}" width="24" height="13" rx="5" fill="#16110e" ${stroke(2)}/><rect x="104" y="${top - 2}" width="24" height="13" rx="5" fill="#16110e" ${stroke(2)}/><path d="M94,${top + 2} l10,0" ${stroke(2.4)}/><path d="M74,${top} l6,6" stroke="#fff" stroke-width="2" opacity="0.6"/></g>`);
  }

  const penEar = arg('penEar');
  if (has('pencilEar')) {
    push(`<g transform="rotate(-62 ${100 - halfW - 2} ${eyeY - 4})"><rect x="${100 - halfW - 30}" y="${eyeY - 8}" width="46" height="7" fill="#c3161d" ${stroke(2)}/><path d="M${100 - halfW - 30},${eyeY - 5} l46,0" stroke="#111" stroke-width="2.4"/><path d="M${100 - halfW + 16},${eyeY - 8} l8,3.5 l-8,3.5Z" fill="#e0b27a" ${stroke(1.8)}/></g>`);
  }
  if (penEar) {
    push(`<g transform="rotate(-58 ${100 + halfW} ${eyeY - 6})"><rect x="${100 + halfW - 6}" y="${eyeY - 9}" width="44" height="7" rx="3" fill="${penEar}" ${stroke(2)}/></g>`);
  }
  if (has('squareGlasses')) {
    push(`<rect x="${100 - eyeOff - 11}" y="${eyeY - 10}" width="22" height="18" rx="2" fill="#fff" fill-opacity="0.15" stroke="${INK}" stroke-width="4"/><rect x="${100 + eyeOff - 11}" y="${eyeY - 10}" width="22" height="18" rx="2" fill="#fff" fill-opacity="0.15" stroke="${INK}" stroke-width="4"/><path d="M96,${eyeY - 2} l8,0" stroke="${INK}" stroke-width="3.5"/><path d="M${100 - eyeOff - 7},${eyeY - 6} l5,5" stroke="#fff" stroke-width="2" opacity="0.8"/>`);
  }
  if (has('roundGlasses')) {
    push(`<circle cx="${100 - eyeOff}" cy="${eyeY + 1}" r="11" fill="#fff" fill-opacity="0.15" stroke="${INK}" stroke-width="3"/><circle cx="${100 + eyeOff}" cy="${eyeY + 1}" r="11" fill="#fff" fill-opacity="0.15" stroke="${INK}" stroke-width="3"/><path d="M96,${eyeY} q4,-3 8,0" stroke="${INK}" stroke-width="2.6" fill="none"/>`);
  }
  if (has('plasterNose')) {
    push(`<g transform="rotate(-14 102 ${eyeY + 12})"><rect x="90" y="${eyeY + 8}" width="24" height="8" rx="3" fill="#f1d7b0" ${stroke(2)}/><path d="M99,${eyeY + 10} l0,4 M105,${eyeY + 10} l0,4" stroke="${INK}" stroke-width="1.2"/></g>`);
  }
  if (has('plasterCheek')) {
    push(`<g transform="rotate(20 78 ${eyeY + 18})"><rect x="66" y="${eyeY + 14}" width="22" height="8" rx="3" fill="#f1d7b0" ${stroke(2)}/><path d="M66,${eyeY + 18} l22,0" stroke="${INK}" stroke-width="1" opacity="0.4"/></g>`);
  }
  if (has('sweat')) {
    push(`<path d="M${100 + halfW - 6},${top + 26} q-6,9 0,12 q6,-3 0,-12Z" fill="#9fd4ff" ${stroke(2)}/>`);
  }

  push('</g></g>');
  push(`<rect x="1.5" y="1.5" width="197" height="237" rx="${opts.round ? 98 : 0}" fill="none" stroke="${INK}" stroke-width="3"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240" class="${opts.cls || 'portrait'}" role="img" aria-label="${look.name}">${out.join('')}</svg>`;
}
