// Импорт открытых данных игры из genshin-db в компактные JSON для сайта.
// Запуск: npm run import
import { writeFileSync, mkdirSync } from 'node:fs';
import genshin from 'genshin-db';

const OUT = new URL('../src/data/generated/', import.meta.url);
// Языки сайта: код → язык genshin-db и десятичный разделитель в множителях талантов
const LOCALES = { ru: { lang: 'Russian', dec: ',' }, en: { lang: 'English', dec: '.' }, es: { lang: 'Spanish', dec: ',' } };
const CDN = 'https://enka.network/ui/';

// Слаги, которые на сайте появились раньше genshin-db (из Amber) и уже в адресах — не менять
const SLUG_OVERRIDES = { valeriy: 'valery' };
const slug = (s) => {
  const base = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return SLUG_OVERRIDES[base] ?? base;
};
const img = (file) => (file ? `${CDN}${file}.png` : null);
const names = (fn) => fn('names', { matchCategories: true });
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

// Путешественник в genshin-db разбит на Aether/Lumine и манекены — их пока пропускаем.
const SKIP = new Set(['Aether', 'Lumine', 'Manekin', 'Manekina']);

const ELEMENTS = {
  ELEMENT_PYRO: 'pyro', ELEMENT_HYDRO: 'hydro', ELEMENT_ANEMO: 'anemo', ELEMENT_ELECTRO: 'electro',
  ELEMENT_DENDRO: 'dendro', ELEMENT_CRYO: 'cryo', ELEMENT_GEO: 'geo',
};
const WEAPONS = {
  WEAPON_SWORD_ONE_HAND: 'sword', WEAPON_CLAYMORE: 'claymore', WEAPON_POLE: 'polearm',
  WEAPON_BOW: 'bow', WEAPON_CATALYST: 'catalyst',
};
// Статы без процентов; всё остальное в genshin-db хранится долями
const FLAT = new Set(['FIGHT_PROP_ELEMENT_MASTERY', 'FIGHT_PROP_BASE_ATTACK']);

// Точки уровней, которые показывает ползунок: «20+» — после возвышения
const CHAR_LEVELS = ['1', '20', '20+', '40', '40+', '50', '50+', '60', '60+', '70', '70+', '80', '80+', '90', '95', '100'];
const WEAPON_LEVELS = CHAR_LEVELS.slice(0, 14);
const at = (stats, l) => (l.endsWith('+') ? stats(Number(l.slice(0, -1)), '+') : stats(Number(l)));
const statValue = (v, type) => (FLAT.has(type) ? round(v, 0) : round(v * 100, 1));

// «Урон навыка|{param1:F1P}» → строка значений по уровням таланта
function formatParam(value, fmt, dec) {
  const pct = fmt.endsWith('P');
  const digits = Number(fmt.match(/F(\d)/)?.[1] ?? 0);
  const v = pct ? value * 100 : value;
  return (fmt.startsWith('I') ? Math.round(v) : v.toFixed(digits)).toString().replace('.', dec) + (pct ? '%' : '');
}
function scaling(attributes, dec) {
  if (!attributes?.labels) return [];
  const levels = attributes.parameters.param1?.length ?? 0;
  return attributes.labels.map((label) => {
    const [name, template = ''] = label.split('|');
    const values = Array.from({ length: levels }, (_, i) =>
      template.replace(/\{(param\d+):([A-Z0-9]+)\}/g, (_, p, f) => {
        const v = attributes.parameters[p]?.[i];
        return v === undefined ? '?' : formatParam(v, f, dec);
      }));
    return { name, values };
  });
}

const talent = (t, icon, withScaling = false, dec = ',') =>
  t && { name: t.name, description: t.description, icon: img(icon), ...(withScaling && { scaling: scaling(t.attributes, dec) }) };

const ELEMENT_EN = { pyro: 'Pyro', hydro: 'Hydro', anemo: 'Anemo', electro: 'Electro', dendro: 'Dendro', cryo: 'Cryo', geo: 'Geo' };
const ELEMENT_NAMES = {
  ru: { pyro: 'Пиро', hydro: 'Гидро', anemo: 'Анемо', electro: 'Электро', dendro: 'Дендро', cryo: 'Крио', geo: 'Гео' },
  en: ELEMENT_EN, es: ELEMENT_EN,
};
const TRAVELER = { ru: 'Путешественник', en: 'Traveler', es: 'Viajero' };

// Путешественник: статы и внешность — от Люмин, таланты и созвездия — от стихийной версии
const travelers = Object.values(ELEMENTS).map((el) => ({
  en: `Traveler (${el[0].toUpperCase()}${el.slice(1)})`, base: 'Lumine', element: el,
})).filter((t) => genshin.talents(t.en));

mkdirSync(OUT, { recursive: true });

// Официальные иконки стихий: в genshin-db они лежат в base64 — выгружаем в public/elements/<стихия>.png
const ICONS = new URL('../public/elements/', import.meta.url);
mkdirSync(ICONS, { recursive: true });
for (const [type, el] of Object.entries(ELEMENTS)) {
  const b64 = genshin.elements(el[0].toUpperCase() + el.slice(1))?.images?.base64;
  if (b64) writeFileSync(new URL(`${el}.png`, ICONS), Buffer.from(b64.split(',')[1], 'base64'));
  else console.warn(`нет иконки стихии ${type}`);
}

for (const [code, { lang, dec }] of Object.entries(LOCALES)) {
const LANG = { resultLanguage: lang };
const characters = [
  ...names(genshin.characters).filter((n) => !SKIP.has(n)).map((en) => ({ en, base: en, element: null })),
  ...travelers,
]
  .map(({ en, base, element }) => {
    const c = genshin.characters(base, LANG);
    const t = genshin.talents(en, LANG) ?? {};
    const k = genshin.constellations(en, LANG) ?? {};
    const ti = t.images ?? {};
    const ki = k.images ?? {};
    return {
      id: c.id,
      slug: slug(en),
      nameEn: en,
      name: element ? `${TRAVELER[code]} (${ELEMENT_NAMES[code][element]})` : c.name,
      title: c.title,
      description: c.description,
      rarity: c.rarity,
      element: element ?? ELEMENTS[c.elementType] ?? 'none',
      elementText: element ? ELEMENT_NAMES[code][element] : c.elementText,
      weapon: WEAPONS[c.weaponType],
      weaponText: c.weaponText,
      region: c.affiliation,
      constellationName: c.constellation,
      birthday: c.birthday,
      substat: c.substatText,
      version: c.version,
      icon: img(c.images?.filename_icon),
      card: img(c.images?.filename_iconCard),
      // У Люмин в genshin-db нет сплэша — берём игровой арт баннера напрямую
      splash: img(c.images?.filename_gachaSplash ?? (element ? 'UI_Gacha_AvatarImg_PlayerGirl' : null)),
      // У Путешественника одна внешность на все стихии — различаем по иконке элементального навыка
      emblem: element ? img(ti.filename_combat2) : null,
      // В genshin-db крит персонажей включает базу (5%/50%), а восст. энергии — без базовых 100%
      stats: CHAR_LEVELS.map((l) => {
        const s = at(c.stats, l);
        const sub = (s.specialized ?? 0) + (c.substatType === 'FIGHT_PROP_CHARGE_EFFICIENCY' ? 1 : 0);
        return { level: l, hp: round(s.hp, 0), atk: round(s.attack, 0), def: round(s.defense, 0), sub: statValue(sub, c.substatType) };
      }),
      substatPercent: !FLAT.has(c.substatType),
      talents: {
        normal: talent(t.combat1, ti.filename_combat1, true, dec),
        skill: talent(t.combat2, ti.filename_combat2, true, dec),
        burst: talent(t.combat3, ti.filename_combat3, true, dec),
        passives: [1, 2, 3, 4].map((i) => talent(t[`passive${i}`], ti[`filename_passive${i}`])).filter(Boolean),
      },
      constellations: [1, 2, 3, 4, 5, 6].map((i) => talent(k[`c${i}`], ki[`filename_c${i}`])).filter(Boolean),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name, code));

const weapons = names(genshin.weapons)
  .map((en) => {
    const w = genshin.weapons(en, LANG);
    return {
      id: w.id,
      slug: slug(en),
      nameEn: en,
      name: w.name,
      rarity: w.rarity,
      weapon: WEAPONS[w.weaponType],
      weaponText: w.weaponText,
      mainStat: w.mainStatText ?? null,
      mainStatPercent: w.mainStatType ? !FLAT.has(w.mainStatType) : false,
      description: w.description,
      effectName: w.effectName ?? null,
      refinements: ['r1', 'r2', 'r3', 'r4', 'r5'].map((r) => w[r]?.description).filter(Boolean),
      // У 1–2★ оружия потолок ниже 90 — лишние точки отбрасываем
      stats: WEAPON_LEVELS.map((l) => [l, at(w.stats, l)]).filter(([, s]) => s).map(([l, s]) => (
        { level: l, atk: round(s.attack, 0), sub: s.specialized ? statValue(s.specialized, w.mainStatType) : null }
      )),
      version: w.version,
      icon: img(w.images?.filename_icon),
      iconAwaken: img(w.images?.filename_awakenIcon),
    };
  })
  .filter((w) => w.rarity >= 3)
  // У некоторых предметов в genshin-db несколько вариантов с одним именем — оставляем первый
  .filter((w, i, all) => all.findIndex((x) => x.slug === w.slug) === i)
  .sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name, code));

const artifacts = names(genshin.artifacts)
  .map((en) => {
    const a = genshin.artifacts(en, LANG);
    return {
      id: a.id,
      slug: slug(en),
      nameEn: en,
      name: a.name,
      rarity: Math.max(...(a.rarityList ?? [0])),
      bonus1: a.effect1Pc ?? null,
      bonus2: a.effect2Pc ?? null,
      bonus4: a.effect4Pc ?? null,
      version: a.version,
      icon: img(a.images?.filename_flower ?? a.images?.filename_circlet),
    };
  })
  .filter((a) => a.rarity >= 4)
  .sort((a, b) => a.name.localeCompare(b.name, code));

// Русский — основной язык, файлы без суффикса; остальные — characters.en.json и т. д.
for (const [file, data] of Object.entries({ characters, weapons, artifacts })) {
  writeFileSync(new URL(`${file}${code === 'ru' ? '' : `.${code}`}.json`, OUT), JSON.stringify(data));
  console.log(`${code} ${file}: ${data.length}`);
}
}

// Враги для страниц эндгейма: ключ — английское название (как в гайдах по Бездне), названия на трёх языках и иконка.
// Иконок врагов нет на enka.network — берём с gi.yatta.moe (открытая база ассетов игры)
const enemies = {};
for (const en of names(genshin.enemies)) {
  const base = genshin.enemies(en);
  const icon = base?.images?.filename_icon;
  enemies[en] = {
    ...Object.fromEntries(Object.entries(LOCALES).map(([code, { lang }]) => [code, genshin.enemies(en, { resultLanguage: lang })?.name ?? en])),
    icon: icon ? `https://gi.yatta.moe/assets/UI/monster/${icon}.png` : null,
  };
}
writeFileSync(new URL('enemies.json', OUT), JSON.stringify(enemies));
console.log(`enemies: ${Object.keys(enemies).length}`);
