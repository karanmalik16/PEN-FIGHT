export const PENS = {
  reynolds045: {
    name: 'Reynolds 045 Fine Carbure',
    short: '045',
    price: 10,
    rarity: 'common',
    mass: 5.6,
    len: 14.4,
    section: 'round',
    control: 0.55,
    blurb: 'Milky white barrel, blue cap, moulded clip. Every pencil box had one. Light and twitchy.',
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.33, r1: 0.4, m: 'milk:#f4f3ee' },
      {
        k: 'body', z0: 0.45, z1: 9.8, r0: 0.4, r1: 0.415, m: 'milk:#f4f3ee',
        refill: { ink: '#1c47b2' },
        print: { text: 'REYNOLDS   FINE CARBURE   045', color: '#1c47b2' }
      },
      { k: 'cone', z0: 9.8, z1: 12.6, r0: 0.4, r1: 0.15, m: 'tint:#3f6fe0', hidden: true },
      { k: 'cone', z0: 12.6, z1: 13.1, r0: 0.12, r1: 0.04, m: 'chrome', hidden: true },
      {
        k: 'cap', z0: 9.5, z1: 14.4, r0: 0.455, r1: 0.43, m: 'gloss:#1c47b2',
        clip: { z0: 10.1, z1: 13.9, m: 'gloss:#1c47b2', w: 0.3, t: 0.1 }
      }
    ]
  },
  butterflow: {
    name: 'Cello Butterflow Simply',
    short: 'Butterflow',
    price: 10,
    rarity: 'common',
    mass: 6.4,
    len: 14.4,
    section: 'round',
    control: 0.6,
    blurb: 'Sky-blue printed barrel, soft blue grip, red Cello badge on the cap. A smooth, dependable first fighter.',
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.36, r1: 0.44, m: 'gloss:#1d5fd0' },
      {
        k: 'body', z0: 0.45, z1: 9.7, r0: 0.45, m: 'tex:butterflow',
        print: { text: 'Butterflow', color: '#ffffff', italic: true }
      },
      { k: 'ribbed', z0: 7, z1: 10.2, r0: 0.475, m: 'rubber:#2d6fe0', soft: true },
      { k: 'cone', z0: 10.2, z1: 12.8, r0: 0.43, r1: 0.14, m: 'tint:#9cc8ff', hidden: true },
      { k: 'cone', z0: 12.8, z1: 13.2, r0: 0.11, r1: 0.04, m: 'chrome', hidden: true },
      {
        k: 'cap', z0: 9.6, z1: 14.4, r0: 0.5, r1: 0.47, m: 'gloss:#1d5fd0',
        print: { text: 'cello', color: '#ffffff', bg: '#d6262d', u: 0.5, short: true },
        clip: { z0: 10.2, z1: 13.9, m: 'gloss:#1d5fd0', w: 0.3, t: 0.1 }
      }
    ]
  },
  writometer: {
    name: 'Flair Writometer',
    short: 'Writometer',
    price: 10,
    rarity: 'common',
    mass: 6.8,
    len: 15,
    section: 'round',
    control: 0.62,
    blurb: 'Silver barrel that bleeds into the ink colour, clear blue cap, metal clip. Writes 10 km, and the long body spins hard off an end hit.',
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.36, r1: 0.44, m: 'gloss:#1f4fd6' },
      {
        k: 'body', z0: 0.45, z1: 10.3, r0: 0.445, m: 'tex:writometer',
        print: { text: 'Flair   writometer', color: '#ffffff', bg: '#121214', pill: true }
      },
      { k: 'ribbed', z0: 10.3, z1: 13, r0: 0.42, m: 'clear:#eef4ff', hidden: true },
      { k: 'cone', z0: 13, z1: 14.2, r0: 0.38, r1: 0.12, m: 'tint:#4a78ee', hidden: true },
      { k: 'cone', z0: 14.2, z1: 14.55, r0: 0.1, r1: 0.035, m: 'chrome', hidden: true },
      {
        k: 'cap', z0: 10, z1: 15, r0: 0.475, r1: 0.45, m: 'tint:#3e6ef0',
        clip: { z0: 10.6, z1: 14.5, m: 'chrome', w: 0.27, t: 0.08 }
      }
    ]
  },
  pentonic: {
    name: 'Linc Pentonic',
    short: 'Pentonic',
    price: 10,
    rarity: 'common',
    mass: 5.2,
    len: 14.6,
    section: 'tri',
    control: 0.56,
    blurb: 'Matte black, triangular and clipless. It cannot roll, so it stops exactly where it lands, but it spins easily.',
    parts: [
      {
        k: 'tri', z0: 0, z1: 10, r0: 0.3, m: 'matte:#17181b',
        print: { text: 'pentonic', color: '#e8e8e8', tri: true }
      },
      { k: 'cone', z0: 10, z1: 13.2, r0: 0.3, r1: 0.1, m: 'matte:#17181b', hidden: true },
      { k: 'tri', z0: 9.7, z1: 14.2, r0: 0.33, m: 'matte:#17181b', cap: true },
      { k: 'end', z0: 14.15, z1: 14.6, r0: 0.3, r1: 0.16, m: 'gloss:#2a55d6', front: true }
    ]
  },
  gripper: {
    name: 'Cello Gripper',
    short: 'Gripper',
    price: 10,
    rarity: 'common',
    mass: 7.4,
    len: 14.3,
    section: 'round',
    control: 0.75,
    blurb: 'Clear barrel, clear cap, and a ribbed rubber grip as thick as the cap, so the rubber touches the desk. It stops where you aim it.',
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.36, r1: 0.43, m: 'gloss:#1e48ad' },
      {
        k: 'body', z0: 0.45, z1: 10.2, r0: 0.43, m: 'clear:#eef4fb',
        refill: { ink: '#1e48ad' },
        print: { text: 'cello   GRIPPER', color: '#1e48ad' }
      },
      { k: 'ribbed', z0: 6.6, z1: 10.2, r0: 0.5, m: 'rubber:#2457c9' },
      { k: 'cone', z0: 10.2, z1: 13.2, r0: 0.42, r1: 0.14, m: 'clear:#eef4fb', hidden: true },
      { k: 'cone', z0: 13.2, z1: 13.6, r0: 0.11, r1: 0.035, m: 'chrome', hidden: true },
      {
        k: 'cap', z0: 9.8, z1: 14.3, r0: 0.5, r1: 0.47, m: 'tint:#b8d0ff',
        clip: { z0: 10.3, z1: 13.8, m: 'gloss:#1e48ad', w: 0.3, t: 0.1 }
      }
    ]
  },
  hauser: {
    name: 'Hauser XO',
    short: 'XO',
    price: 10,
    rarity: 'common',
    mass: 6.2,
    len: 14.2,
    section: 'round',
    control: 0.64,
    blurb: 'Pastel teal from end to end, matte, with a flat moulded clip. Slim and quiet.',
    parts: [
      { k: 'end', z0: 0, z1: 0.6, r0: 0.3, r1: 0.42, m: 'matte:#8cc3cd' },
      {
        k: 'body', z0: 0.55, z1: 9.6, r0: 0.42, m: 'matte:#8cc3cd',
        print: { text: 'HAUSER   XO', color: '#4f6b72' }
      },
      { k: 'cone', z0: 9.6, z1: 12.9, r0: 0.4, r1: 0.1, m: 'matte:#8cc3cd', hidden: true },
      {
        k: 'cap', z0: 9.4, z1: 14.2, r0: 0.45, r1: 0.43, m: 'matte:#8cc3cd',
        clip: { z0: 10, z1: 13.8, m: 'matte:#8cc3cd', w: 0.34, t: 0.08, flat: true }
      },
      { k: 'end', z0: 14.05, z1: 14.25, r0: 0.14, r1: 0.1, m: 'gloss:#2a55d6', front: true }
    ]
  },
  natraj: {
    name: 'Nataraj 621 HB Pencil',
    short: 'Nataraj',
    price: 5,
    rarity: 'common',
    mass: 4.6,
    len: 17.5,
    section: 'hex',
    control: 0.5,
    blurb: '17.5 cm of red-and-black lacquered hexagon. It cannot roll, it is feather-light, and it is the easiest thing on the desk to spin.',
    parts: [
      {
        k: 'hex', z0: 0, z1: 15.3, r0: 0.36, m: 'hexstripe',
        print: { text: 'NATARAJ   621   HB', color: '#e7bb53' }
      },
      { k: 'cone', z0: 15.3, z1: 17.15, r0: 0.36, r1: 0.1, m: 'wood' },
      { k: 'cone', z0: 17.15, z1: 17.5, r0: 0.1, r1: 0.025, m: 'graphite' }
    ]
  },
  addgel: {
    name: 'Add Gel Achiever',
    short: 'Achiever',
    price: 20,
    rarity: 'uncommon',
    mass: 9,
    len: 14,
    section: 'round',
    control: 0.7,
    blurb: 'Silver-grey barrel, black ribbed grip, chrome clip. Hits land with a dull rubber thud.',
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.38, r1: 0.46, m: 'gloss:#1a1b1e' },
      {
        k: 'body', z0: 0.45, z1: 9.8, r0: 0.47, m: 'metallic:#8e949b',
        print: { text: 'ADD GEL   ACHIEVER', color: '#141518' }
      },
      { k: 'ribbed', z0: 6.4, z1: 9.8, r0: 0.5, m: 'rubber:#1b1c1f' },
      { k: 'cone', z0: 9.8, z1: 12.8, r0: 0.44, r1: 0.12, m: 'smoke:#3c4046', hidden: true },
      { k: 'ring', z0: 9.45, z1: 9.65, r0: 0.515, m: 'chrome' },
      {
        k: 'cap', z0: 9.6, z1: 14, r0: 0.51, r1: 0.48, m: 'metallic:#8e949b',
        clip: { z0: 10.1, z1: 13.6, m: 'chrome', w: 0.27, t: 0.07 }
      }
    ]
  },
  trimax: {
    name: 'Reynolds Trimax',
    short: 'Trimax',
    price: 40,
    rarity: 'uncommon',
    mass: 10.2,
    len: 14.6,
    section: 'round',
    control: 0.78,
    blurb: 'Black barrel with the blue-and-white triangle print, clear blue nose, black cap. The heavyweight of the middle bench.',
    parts: [
      { k: 'end', z0: 0, z1: 0.55, r0: 0.42, r1: 0.5, m: 'gloss:#111214' },
      { k: 'body', z0: 0.5, z1: 9.4, r0: 0.5, m: 'tex:trimax' },
      { k: 'ribbed', z0: 9.4, z1: 11.8, r0: 0.47, m: 'tint:#2a5be0' },
      { k: 'cone', z0: 11.8, z1: 13.4, r0: 0.4, r1: 0.1, m: 'tint:#2a5be0', hidden: true },
      { k: 'cone', z0: 13.4, z1: 14, r0: 0.06, r1: 0.04, m: 'chrome', hidden: true },
      {
        k: 'cap', z0: 9.9, z1: 14.6, r0: 0.54, r1: 0.52, m: 'gloss:#111214',
        print: { text: 'TRIMAX', color: '#c9ccd2', u: 0.25, short: true },
        clip: { z0: 10.5, z1: 14.1, m: 'gloss:#151518', w: 0.32, t: 0.1, stripe: '#c0c4ca' }
      }
    ]
  },
  pilotv5: {
    name: 'Pilot V5 Hi-Tecpoint',
    short: 'V5',
    price: 60,
    rarity: 'rare',
    mass: 10,
    len: 13.5,
    section: 'round',
    control: 0.8,
    blurb: '135 mm, Ø10 mm, 10 g. Smoky barrel with liquid ink sloshing behind the fins. Balanced and precise.',
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.4, r1: 0.47, m: 'gloss:#151517' },
      {
        k: 'body', z0: 0.45, z1: 8.7, r0: 0.48, m: 'smoke:#7c828b',
        print: { text: 'V5  HI-TECPOINT', color: '#f2f2f2', big: true }
      },
      { k: 'window', z0: 2.4, z1: 7.4, r0: 0.47, ink: '#101114' },
      { k: 'cone', z0: 8.7, z1: 12.4, r0: 0.44, r1: 0.12, m: 'smoke:#7c828b', hidden: true },
      { k: 'cone', z0: 12.4, z1: 13, r0: 0.05, r1: 0.035, m: 'chrome', hidden: true },
      {
        k: 'cap', z0: 8.6, z1: 13.5, r0: 0.5, r1: 0.47, m: 'gloss:#141416',
        clip: { z0: 9, z1: 13.1, m: 'satin:#26272a', w: 0.3, t: 0.09 }
      }
    ]
  },
  pilotv7: {
    name: 'Pilot V7 Hi-Tecpoint',
    short: 'V7',
    price: 70,
    rarity: 'rare',
    mass: 10.5,
    len: 13.5,
    section: 'round',
    control: 0.83,
    blurb: "The V5's bigger-tipped brother. Same smoky body, blue cap, a touch heavier and noticeably steadier.",
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.4, r1: 0.47, m: 'gloss:#1b3fb0' },
      {
        k: 'body', z0: 0.45, z1: 8.7, r0: 0.48, m: 'smoke:#7c828b',
        print: { text: 'V7  HI-TECPOINT', color: '#f2f2f2', big: true }
      },
      { k: 'window', z0: 2.4, z1: 7.4, r0: 0.47, ink: '#1b3fb0' },
      { k: 'cone', z0: 8.7, z1: 12.4, r0: 0.44, r1: 0.12, m: 'smoke:#7c828b', hidden: true },
      { k: 'cone', z0: 12.4, z1: 13, r0: 0.05, r1: 0.035, m: 'chrome', hidden: true },
      {
        k: 'cap', z0: 8.6, z1: 13.5, r0: 0.5, r1: 0.47, m: 'gloss:#1b3fb0',
        clip: { z0: 9, z1: 13.1, m: 'gloss:#1b3fb0', w: 0.3, t: 0.09 }
      }
    ]
  },
  uniball: {
    name: 'Uni-ball Eye Fine',
    short: 'Uni-ball',
    price: 50,
    rarity: 'rare',
    mass: 11,
    len: 13.8,
    section: 'round',
    control: 0.8,
    blurb: 'Silver-grey body with the clear "eye" window showing the ink. Short and dense: hits in a straight line.',
    parts: [
      { k: 'end', z0: 0, z1: 0.5, r0: 0.4, r1: 0.47, m: 'satin:#8f928a' },
      {
        k: 'body', z0: 0.45, z1: 8.8, r0: 0.48, m: 'satin:#9a9c94',
        print: { text: 'uni-ball   eye   fine', color: '#1d1e20' }
      },
      { k: 'window', z0: 5.6, z1: 8.5, r0: 0.475, ink: '#1f3fbf' },
      { k: 'cone', z0: 8.8, z1: 12.6, r0: 0.44, r1: 0.12, m: 'satin:#9a9c94', hidden: true },
      { k: 'ring', z0: 8.55, z1: 8.8, r0: 0.505, m: 'gloss:#1f3fbf' },
      {
        k: 'cap', z0: 8.7, z1: 13.8, r0: 0.5, r1: 0.47, m: 'satin:#9a9c94',
        clip: { z0: 9.2, z1: 13.3, m: 'gloss:#1c1c1e', w: 0.28, t: 0.09 }
      },
      { k: 'end', z0: 13.6, z1: 13.85, r0: 0.3, r1: 0.2, m: 'gloss:#1f3fbf', front: true }
    ]
  },
  parker: {
    name: 'Parker Vector Stainless',
    short: 'Vector',
    price: 350,
    rarity: 'epic',
    mass: 17,
    len: 12.9,
    section: 'round',
    control: 0.72,
    blurb: '125 mm of brushed stainless steel, 17 g, with the arrow clip. Slippery on wood, and it rings when it hits.',
    parts: [
      { k: 'end', z0: 0, z1: 0.35, r0: 0.36, r1: 0.41, m: 'gloss:#121214' },
      {
        k: 'body', z0: 0.3, z1: 8.2, r0: 0.42, m: 'steel',
        print: { text: 'PARKER   VECTOR', color: '#3d424a', engraved: true }
      },
      { k: 'cone', z0: 8.2, z1: 11.2, r0: 0.4, r1: 0.12, m: 'gloss:#121214', hidden: true },
      {
        k: 'cap', z0: 7.9, z1: 12.65, r0: 0.465, m: 'steel',
        clip: { z0: 8.3, z1: 12.3, m: 'chrome', w: 0.3, t: 0.08, arrow: true }
      },
      { k: 'end', z0: 12.6, z1: 12.9, r0: 0.44, r1: 0.36, m: 'gloss:#121214', front: true }
    ]
  },
  sonnet: {
    name: 'Parker Sonnet Black GT',
    short: 'Sonnet',
    price: 0,
    rarity: 'epic',
    mass: 25,
    len: 13.5,
    section: 'round',
    control: 0.86,
    blurb: '135 mm, Ø11.5 mm, about 25 g of lacquered brass with gold trim. Heavy, slick, and very hard to shift.',
    parts: [
      { k: 'end', z0: 0, z1: 0.35, r0: 0.38, r1: 0.5, m: 'gold' },
      { k: 'body', z0: 0.3, z1: 8.4, r0: 0.5, r1: 0.55, m: 'lacquer:#08080a' },
      { k: 'cone', z0: 8.4, z1: 11.6, r0: 0.45, r1: 0.12, m: 'lacquer:#08080a', hidden: true },
      {
        k: 'cap', z0: 8.2, z1: 13.25, r0: 0.575, r1: 0.55, m: 'lacquer:#08080a',
        clip: { z0: 8.8, z1: 12.9, m: 'gold', w: 0.32, t: 0.09, arrow: true }
      },
      {
        k: 'ring', z0: 8.2, z1: 8.65, r0: 0.585, m: 'gold',
        print: { text: 'PARKER   ·   SONNET', color: '#5a4413', engraved: true, ring: true }
      },
      { k: 'end', z0: 13.2, z1: 13.5, r0: 0.5, r1: 0.3, m: 'gold', front: true }
    ]
  },
  montblanc: {
    name: 'Montblanc Meisterstück 146',
    short: 'Montblanc',
    price: 0,
    rarity: 'legendary',
    mass: 25.9,
    len: 14.58,
    section: 'round',
    control: 0.9,
    blurb: "Nana's pen. 145.8 mm of black precious resin with gold rings, 25.9 g. The GOAT of the last bench, until it was stolen.",
    parts: [
      { k: 'end', z0: 0, z1: 1.35, r0: 0.5, r1: 0.6, m: 'resin' },
      { k: 'ring', z0: 1.3, z1: 1.45, r0: 0.615, m: 'gold' },
      { k: 'body', z0: 1.4, z1: 9.6, r0: 0.62, r1: 0.64, m: 'resin' },
      { k: 'cone', z0: 9.6, z1: 12.6, r0: 0.55, r1: 0.2, m: 'resin', hidden: true },
      { k: 'cone', z0: 12.6, z1: 13.8, r0: 0.25, r1: 0.04, m: 'gold', hidden: true },
      {
        k: 'cap', z0: 9.15, z1: 14.58, r0: 0.67, r1: 0.6, m: 'resin', star: true,
        clip: { z0: 10.2, z1: 14, m: 'gold', w: 0.34, t: 0.1 }
      },
      {
        k: 'ring', z0: 9.15, z1: 9.55, r0: 0.68, m: 'gold',
        print: { text: 'MEISTERSTÜCK  ·  4810', color: '#5a4413', engraved: true, ring: true }
      },
      { k: 'ring', z0: 9.65, z1: 9.72, r0: 0.675, m: 'gold' },
      { k: 'ring', z0: 9.8, z1: 9.87, r0: 0.675, m: 'gold' }
    ]
  },
  tapemonster: {
    name: 'Tape Monster (2× Trimax)',
    short: 'Tape Monster',
    price: 0,
    rarity: 'legendary',
    mass: 21,
    len: 14.6,
    section: 'flat',
    control: 0.62,
    blurb: 'Two Trimaxes taped side by side by a senior with too much free time. Wide, heavy, and it cannot roll. Probably against the rules.',
    twin: 'trimax',
    tape: [2.2, 7, 12.3]
  }
};

export const RARITIES = {
  common: { label: 'Common', color: '#b9b4a8' },
  uncommon: { label: 'Uncommon', color: '#7fd1a0' },
  rare: { label: 'Rare', color: '#6fa8ff' },
  epic: { label: 'Epic', color: '#c49bff' },
  legendary: { label: 'Legendary', color: '#f0b44c' }
};

export const DESKS = {
  classic: { name: 'Class 10-B, last bench', W: 84, H: 46, seed: 11, tone: 0, style: 'classic', grip: 1.0 },
  exam: { name: 'Exam hall desk', W: 72, H: 38, seed: 23, tone: 1, style: 'exam', grip: 1.05 },
  library: { name: 'Library table', W: 96, H: 54, seed: 37, tone: 2, style: 'library', grip: 0.78 },
  staffroom: { name: 'Staffroom table', W: 90, H: 50, seed: 51, tone: 3, style: 'staffroom', grip: 0.84 },
  allin: { name: 'Double bench, pushed together', W: 108, H: 60, seed: 73, tone: 0, style: 'double', grip: 1.0 }
};

export const MODS = {
  band: {
    name: 'Rubber band wrap',
    price: 20,
    unlock: 11,
    desc: 'Three turns of a rubber band round the barrel. It becomes the thickest part, so rubber touches the desk: more grip, shorter slides, almost no rolling.'
  },
  coin: {
    name: '₹1 coin, taped on',
    price: 40,
    unlock: 9,
    desc: 'A 3.1 g coin taped to the cap. More weight up front: harder to shift, hits harder, spins slower.'
  },
  wax: {
    name: 'Candle-wax polish',
    price: 30,
    unlock: 8,
    desc: 'Rub the barrel with a candle. Desk friction drops by a quarter: longer slides, but harder to stop on the edge.'
  },
  eraser: {
    name: 'Eraser on the tail',
    price: 25,
    unlock: 7,
    desc: 'A cube of eraser jammed on the tail. Adds 3 g at the back and a soft, dead bounce off that end.'
  },
  post: {
    name: 'Post the cap',
    price: 0,
    unlock: 6,
    desc: 'Fight with the cap posted on the back. The pen gets 3 cm longer with its weight shifted back: a longer lever for spin shots.'
  },
  refill: {
    name: 'Metal refill swap',
    price: 80,
    unlock: 5,
    desc: 'Swap the plastic refill for a brass one. 4 g more in the middle of the barrel: heavier, steadier, more momentum.'
  }
};

export const RIVALS = [
  {
    rank: 10, id: 'chintu', name: 'Chintu', title: 'Class 5-B · tiny but loud',
    initials: 'CH', color: '#4fb6ff', pen: 'reynolds045', desk: 'classic',
    reward: 30, rep: 0, wins: 1,
    bio: 'Sneaks into the senior block at lunch to watch the big fights. Talks more than he flicks.',
    ai: { samples: 18, angleNoise: 0.22, powerNoise: 0.25, pMin: 0.3, pMax: 0.8, safety: 0.5, aggression: 0.6, shove: 0.1, think: 0.9 },
    lines: {
      intro: ["Arre, you're the guy who lost the Montblanc! Hahaha!", 'My 045 has never lost. Well, not this week.'],
      hit: ['Hehe! Did you see that?!'],
      gotHit: ['Arre! Not fair!'],
      nearMiss: ['Phew… that was close.', 'Mummy!!'],
      winRound: ['YESSS!'],
      loseRound: ['That was practice.'],
      winMatch: ["I'm telling the whole class!"],
      loseMatch: ["Fine, take it. You're still not getting your Montblanc back."]
    }
  },
  {
    rank: 9, id: 'pinky', name: 'Angel Priya', title: 'Gel pen queen',
    initials: 'AP', color: '#ff6fae', pen: 'addgel', desk: 'classic',
    reward: 40, rep: 150, wins: 2,
    bio: 'Owns forty-one gel pens and lends out none of them. Plays slow and safe.',
    ai: { samples: 16, angleNoise: 0.24, powerNoise: 0.26, pMin: 0.3, pMax: 0.72, safety: 0.75, aggression: 0.45, shove: 0.15, think: 1 },
    lines: {
      intro: ["Careful, this one's an Achiever. Like me.", 'Your pen has ink stains. Ew.'],
      hit: ['Ha!'],
      gotHit: ['You scratched it!'],
      nearMiss: ['Okay, that was scary.'],
      winRound: ['Slay.'],
      loseRound: ['Hmph.'],
      winMatch: ['Add it to my collection, thanks!'],
      loseMatch: ["Ugh. Take it. It doesn't match your bag anyway."]
    }
  },
  {
    rank: 8, id: 'bunty', name: 'Khusit', title: 'Last-bench legend',
    initials: 'KH', color: '#ffb347', pen: 'gripper', desk: 'classic',
    reward: 50, rep: 350, wins: 2,
    bio: 'Has sat on the last bench since Class 6. Flicks at full power every single time.',
    ai: { samples: 14, angleNoise: 0.2, powerNoise: 0.08, pMin: 0.85, pMax: 1, safety: 0.15, aggression: 1, shove: 0, think: 0.5 },
    lines: {
      intro: ['Full power or nothing, bro.', 'I chewed this cap myself. Respect it.'],
      hit: ['BOOM!'],
      gotHit: ['Lucky shot.'],
      nearMiss: ['Living on the edge!'],
      winRound: ['EZ!'],
      loseRound: ['Warm-up.'],
      winMatch: ['Respect the last bench.'],
      loseMatch: ["Okay you're legit. Keep the chewed one."]
    }
  },
  {
    rank: 7, id: 'faizan', name: 'Neeraj', title: 'The spinner',
    initials: 'NJ', color: '#58d6c9', pen: 'natraj', desk: 'exam',
    reward: 60, rep: 600, wins: 2,
    bio: 'Plays with a pencil, not a pen. He hits the very end every time and lets the spin do the work.',
    ai: { samples: 50, angleNoise: 0.08, powerNoise: 0.1, pMin: 0.5, pMax: 0.95, safety: 0.7, aggression: 0.8, shove: 0, think: 1.1, ends: 0.95 },
    lines: {
      intro: ['A pencil beats a pen if you know where to hit it.', 'Watch the end. Always watch the end.'],
      hit: ['Round and round.'],
      gotHit: ['Hm.'],
      nearMiss: ["Hex doesn't roll, bhai."],
      winRound: ['Spun.'],
      loseRound: ['Bad angle.'],
      winMatch: ['Get a pencil.'],
      loseMatch: ['Keep it sharp.']
    }
  },
  {
    rank: 6, id: 'manav', name: 'Nirvan', title: 'Class monitor',
    initials: 'NV', color: '#7bd389', pen: 'writometer', desk: 'exam',
    reward: 70, rep: 900, wins: 2,
    bio: 'Writes names on the board and remembers every one of them. Never takes a risky shot.',
    ai: { samples: 80, angleNoise: 0.06, powerNoise: 0.08, pMin: 0.2, pMax: 0.7, safety: 1, aggression: 0.55, shove: 0.35, think: 1.2 },
    lines: {
      intro: ["I'm writing your name on the board.", 'Narrow desk. Disciplined. Like me.'],
      hit: ['Order in the class!'],
      gotHit: ["That's going in the register."],
      nearMiss: ['Within the rules.'],
      winRound: ['As expected.'],
      loseRound: ["I'll allow it."],
      winMatch: ['Your name stays on the board.'],
      loseMatch: ["…Fine. Don't tell Ma'am."]
    }
  },
  {
    rank: 5, id: 'tanya', name: 'Tanya', title: 'Topper · 99.2%',
    initials: 'TN', color: '#a28bff', pen: 'pilotv7', desk: 'library',
    reward: 90, rep: 1300, wins: 3,
    bio: 'Calculates every angle. Has never lost an argument or a pen fight to a junior.',
    ai: { samples: 70, angleNoise: 0.07, powerNoise: 0.09, pMin: 0.25, pMax: 0.85, safety: 0.9, aggression: 0.7, shove: 0.2, think: 1.4 },
    lines: {
      intro: ["I calculated the angle. You didn't.", 'Torque equals r cross F. Look it up.'],
      hit: ['Textbook.'],
      gotHit: ['Statistically improbable.'],
      nearMiss: ['Centre of mass is still on the desk. Relax.'],
      winRound: ['Q.E.D.'],
      loseRound: ['Outlier.'],
      winMatch: ['Better luck next semester.'],
      loseMatch: ["Fine. But I'm topping the finals."]
    }
  },
  {
    rank: 4, id: 'simran', name: 'Ritik', title: 'Sports captain',
    initials: 'RT', color: '#ff8f3d', pen: 'uniball', desk: 'classic',
    reward: 110, rep: 1800, wins: 3,
    bio: 'House captain, kho-kho champion, and the fastest hands in Class 10. Short pen, straight hits.',
    ai: { samples: 90, angleNoise: 0.05, powerNoise: 0.07, pMin: 0.5, pMax: 1, safety: 0.75, aggression: 0.9, shove: 0.15, think: 0.9 },
    lines: {
      intro: ["Whistle's blown. Let's go.", 'I play to win. Every time.'],
      hit: ['Out!'],
      gotHit: ['Good one.'],
      nearMiss: ['Still in!'],
      winRound: ['Point.'],
      loseRound: ['Next point.'],
      winMatch: ['Good game. Practise more.'],
      loseMatch: ["Respect. Kabir's up there. Go get him."]
    }
  },
  {
    rank: 3, id: 'rohan', name: 'Rohan', title: 'The rich kid',
    initials: 'RH', color: '#f5c542', pen: 'sonnet', desk: 'library',
    reward: 150, rep: 2400, wins: 3,
    bio: 'Gets dropped at the gate in a car with tinted windows. His Sonnet is lacquered brass and costs more than your cycle.',
    ai: { samples: 30, angleNoise: 0.16, powerNoise: 0.2, pMin: 0.55, pMax: 1, safety: 0.2, aggression: 0.95, shove: 0.25, think: 1.1 },
    lines: {
      intro: ['Papa got it from Dubai.', 'You can touch it… after you lose.'],
      hit: ["That's what money feels like."],
      gotHit: ['Do NOT scratch the lacquer!'],
      nearMiss: ["It's insured. Probably."],
      winRound: ['Too rich for you.'],
      loseRound: ['Whatever.'],
      winMatch: ['Keep the change.'],
      loseMatch: ['WHAT. Fine. I have three more at home.']
    }
  },
  {
    rank: 2, id: 'vikram', name: 'Shonti Bhaiyaa', title: '12th B · undefeated since 2019',
    initials: 'SB', color: '#ff5a5a', pen: 'tapemonster', desk: 'staffroom',
    reward: 250, rep: 3100, wins: 3,
    bio: 'Nobody knows if the tape is legal. Nobody has ever asked him.',
    ai: { samples: 90, angleNoise: 0.08, powerNoise: 0.09, pMin: 0.3, pMax: 1, safety: 0.85, aggression: 0.95, shove: 0.4, think: 1.5 },
    lines: {
      intro: ['Junior. Put the pen down and walk away.', 'Two Trimaxes. One roll of tape. Zero losses.'],
      hit: ['Bulldozer.'],
      gotHit: ["You've got guts."],
      nearMiss: ["Doesn't roll. Never rolls."],
      winRound: ['Next.'],
      loseRound: ['…okay.'],
      winMatch: ["Come back when you're in 12th."],
      loseMatch: ["…Kabir cheated you, didn't he. Go. Finish it."]
    }
  },
  {
    rank: 1, id: 'kabir', name: 'Kabir', title: 'The new kid · #1',
    initials: 'KB', color: '#e23b2e', pen: 'montblanc', desk: 'classic',
    reward: 500, rep: 4000, wins: 3,
    bio: 'Transferred mid-term from a school nobody can name. Took #1 in his first week with gum under his pen. He fights with YOUR Montblanc.',
    ai: { samples: 120, angleNoise: 0.05, powerNoise: 0.06, pMin: 0.35, pMax: 1, safety: 0.8, aggression: 0.95, shove: 0.3, think: 1.4 },
    lines: {
      intro: ["Oh, it's you. Rules are rules: winner takes the pen.", 'Nice pen you used to have.'],
      hit: ['Still slow.'],
      gotHit: ["Careful. It's my pen now."],
      nearMiss: ['…'],
      winRound: ['Top of the list.'],
      loseRound: ['Lucky.'],
      winMatch: ['Back to the bottom.'],
      loseMatch: ['…Take it. It was always heavier than I liked anyway.']
    }
  }
];

export const FREE_PERIOD_POOL = [
  { name: 'Aman', pen: 'butterflow', skill: 0.2 },
  { name: 'Riya', pen: 'hauser', skill: 0.3 },
  { name: 'Sahil', pen: 'reynolds045', skill: 0.25 },
  { name: 'Neha', pen: 'pentonic', skill: 0.4 },
  { name: 'Arjun', pen: 'writometer', skill: 0.45 },
  { name: 'Pooja', pen: 'gripper', skill: 0.5 },
  { name: 'Dev', pen: 'trimax', skill: 0.55 },
  { name: 'Ishaan', pen: 'pilotv5', skill: 0.65 },
  { name: 'Meera', pen: 'natraj', skill: 0.6 },
  { name: 'Kunal', pen: 'addgel', skill: 0.5 },
  { name: 'Zoya', pen: 'uniball', skill: 0.7 },
  { name: 'Harsh', pen: 'parker', skill: 0.75 }
];

export const CANTEEN_PENS = [
  'natraj', 'reynolds045', 'butterflow', 'hauser', 'pentonic',
  'writometer', 'gripper', 'addgel', 'trimax', 'uniball',
  'pilotv5', 'pilotv7', 'parker'
];

export const STARTER_PENS = ['reynolds045', 'writometer', 'gripper'];

export const REGISTER_BIOS = {
  you: {
    name: 'You', role: 'The former #1',
    traits: ['Stubborn', 'Calm under pressure', 'Too proud'],
    plays: 'Adapts to whatever pen is in hand. Reads the desk before every flick.',
    weakness: 'Trusted the new kid with a fair fight.',
    quote: 'Rules are rules. So I\'ll win by them.'
  },
  chintu: {
    traits: ['Loud', 'Cheeky', 'Hero-worships seniors'],
    plays: 'Random power, wild angles. Panics when his pen is near the edge.',
    weakness: 'Celebrates before the pen stops moving.',
    quote: 'Bhaiya, see this! SEE THIS!'
  },
  pinky: {
    traits: ['Collector', 'Precise', 'Snobbish but fair'],
    plays: 'Soft, safe flicks. Never risks the pen.',
    weakness: 'So careful she parks in the middle and lets you set up the kill.',
    quote: 'Don\'t touch. It\'s limited edition.'
  },
  bunty: {
    traits: ['Fearless', 'Laid-back', 'Back-row royalty'],
    plays: 'Full power, every flick, no exceptions.',
    weakness: 'Flies off the desk by himself at least once a match.',
    quote: 'Full power or nothing, bro.'
  },
  faizan: {
    traits: ['Quiet', 'Patient', 'Craftsman'],
    plays: 'Hits the very end of his pencil for maximum spin, then lets it sweep.',
    weakness: 'A 4.6 g pencil gets bullied by anything heavy.',
    quote: 'Watch the end. Always the end.'
  },
  manav: {
    traits: ['Rule-keeper', 'Stern', 'Secretly anxious'],
    plays: 'Short shoves and safe positions. Plays for the bell.',
    weakness: 'Won\'t take the winning risk even when it\'s there.',
    quote: 'I\'m writing your name on the board.'
  },
  tanya: {
    traits: ['Brilliant', 'Competitive', 'A little smug'],
    plays: 'Calculated angles off the centre of mass. Rarely misses.',
    weakness: 'Overthinks. A messy desk throws her off.',
    quote: 'Torque equals r cross F. Look it up.'
  },
  simran: {
    traits: ['Sporty', 'Fierce winner', 'Generous loser'],
    plays: 'Fast, straight, hard hits with a short dense pen.',
    weakness: 'Always attacking, so he can be baited toward the edge.',
    quote: 'Whistle\'s blown. Let\'s go.'
  },
  rohan: {
    traits: ['Flashy', 'Insecure', 'Buys everything'],
    plays: 'Big power with a 25 g brass Sonnet. Aim is an afterthought.',
    weakness: 'Misses a lot, and loses his head if the lacquer gets scratched.',
    quote: 'Papa got it from Dubai.'
  },
  vikram: {
    traits: ['Calm', 'Intimidating', 'Respects guts'],
    plays: 'The bulldozer. A taped double Trimax that never rolls and barely moves.',
    weakness: 'Slow. Out-position him before the bell rings.',
    quote: 'Junior. Put the pen down and walk away.'
  },
  kabir: {
    traits: ['Cold', 'Clever', 'Rule-bender'],
    plays: 'Perfect technique. And whatever else it takes.',
    weakness: 'Has never had to win a fair fight.',
    quote: 'Rules are rules. Winner takes the pen.'
  }
};

export const FREE_PERIOD_LINES = {
  intro: ["Free period. Let's go."],
  hit: ['Got you!', 'Ha!'],
  gotHit: ['Arre!', 'Oye!'],
  nearMiss: ['Close one.'],
  winRound: ['Yes!'],
  loseRound: ['One more.'],
  winMatch: ['Good game.'],
  loseMatch: ['Good game.']
};
