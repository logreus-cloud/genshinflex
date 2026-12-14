// Вышедшие персонажи, которых ещё нет в genshin-db: берём их из Project Amber (gi.yatta.moe)
// и дописываем в src/data/generated/characters*.json и public/data/levelup.json в том же формате.
// Помимо ручного списка CHARACTERS, автопоиск находит вышедших персонажей в /en/avatar (slug из
// beta-characters.json или kebab-case, версия из беты или src/content/banners/*.json).
// Запуск: npm run import:amber (входит в npm run import, идёт после import-levelup).
// Список: node scripts/import-amber.mjs --list — ничего не пишет и не качает детали, печатает авто-кандидатов.
// Проверка: node scripts/import-amber.mjs --check — ничего не пишет, строит тем же кодом Весну
// и сравнивает с данными genshin-db.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

// Слаг задан явно: у Валерия официальное имя Valeriy, а адреса и гайды живут на valery
const CHARACTERS = [
  { id: 10000136, slug: 'mitya', version: '7.2' },
  { id: 10000137, slug: 'valery', version: '7.2' },
];
const CONTROL = { id: 10000143, slug: 'vesna', version: '7.1' };

const API = 'https://gi.yatta.moe/api/v2';
// enka.network новых картинок пока не отдаёт
const ASSETS = 'https://gi.yatta.moe/assets/UI/';
const HEADERS = { 'User-Agent': 'GenshinFlex-import' };
const LEVELUP = 'public/data/levelup.json';
const MORA = 202;
const DEC = { ru: ',', en: '.', es: ',' };
const FILES = { ru: 'characters.json', en: 'characters.en.json', es: 'characters.es.json' };
const OUT = new URL('../src/data/generated/', import.meta.url);
const BETA = new URL('../src/data/beta-characters.json', import.meta.url);
const BANNERS = new URL('../src/content/banners/', import.meta.url);
// Путешественники и манекены Чудесного мира Миллиастры — не отдельные персонажи
const TRAVELER_IDS = new Set([10000005, 10000007, 10000117, 10000118]);

const ELEMENTS = {
  Fire: 'pyro', Water: 'hydro', Wind: 'anemo', Electric: 'electro',
  Grass: 'dendro', Ice: 'cryo', Rock: 'geo',
};
const WEAPONS = {
  WEAPON_SWORD_ONE_HAND: 'sword', WEAPON_CLAYMORE: 'claymore', WEAPON_POLE: 'polearm',
  WEAPON_BOW: 'bow', WEAPON_CATALYST: 'catalyst',
};
const SUBSTATS = {
  FIGHT_PROP_CRITICAL_HURT: { ru: 'Крит. урон', en: 'CRIT DMG', es: 'Daño CRIT' },
  FIGHT_PROP_CRITICAL: { ru: 'Шанс крит. попадания', en: 'CRIT Rate', es: 'Prob. CRIT' },
  FIGHT_PROP_ATTACK_PERCENT: { ru: 'Сила атаки', en: 'ATK', es: 'ATQ' },
  FIGHT_PROP_HP_PERCENT: { ru: 'HP', en: 'HP', es: 'Vida' },
  FIGHT_PROP_DEFENSE_PERCENT: { ru: 'Защита', en: 'DEF', es: 'DEF' },
  FIGHT_PROP_ELEMENT_MASTERY: { ru: 'Мастерство стихий', en: 'Elemental Mastery', es: 'Maestría Elemental' },
  FIGHT_PROP_CHARGE_EFFICIENCY: { ru: 'Восст. энергии', en: 'Energy Recharge', es: 'Recarga de Energía' },
  FIGHT_PROP_HEAL_ADD: { ru: 'Бонус лечения', en: 'Healing Bonus', es: 'Bono de Curación' },
  FIGHT_PROP_PHYSICAL_ADD_HURT: { ru: 'Бонус физ. урона', en: 'Physical DMG Bonus', es: 'Bono de Daño Físico' },
  FIGHT_PROP_FIRE_ADD_HURT: { ru: 'Бонус Пиро урона', en: 'Pyro DMG Bonus', es: 'Bono de Daño Pyro' },
  FIGHT_PROP_WATER_ADD_HURT: { ru: 'Бонус Гидро урона', en: 'Hydro DMG Bonus', es: 'Bono de Daño Hydro' },
  FIGHT_PROP_GRASS_ADD_HURT: { ru: 'Бонус Дендро урона', en: 'Dendro DMG Bonus', es: 'Bono de Daño Dendro' },
  FIGHT_PROP_ELEC_ADD_HURT: { ru: 'Бонус Электро урона', en: 'Electro DMG Bonus', es: 'Bono de Daño Electro' },
  FIGHT_PROP_WIND_ADD_HURT: { ru: 'Бонус Анемо урона', en: 'Anemo DMG Bonus', es: 'Bono de Daño Anemo' },
  FIGHT_PROP_ICE_ADD_HURT: { ru: 'Бонус Крио урона', en: 'Cryo DMG Bonus', es: 'Bono de Daño Cryo' },
  FIGHT_PROP_ROCK_ADD_HURT: { ru: 'Бонус Гео урона', en: 'Geo DMG Bonus', es: 'Bono de Daño Geo' },
};
const FLAT = new Set(['FIGHT_PROP_ELEMENT_MASTERY', 'FIGHT_PROP_BASE_ATTACK']);
// Базовые значения: у genshin-db они входят в стат возвышения
const SUB_BASE = { FIGHT_PROP_CRITICAL: 0.05, FIGHT_PROP_CRITICAL_HURT: 0.5, FIGHT_PROP_CHARGE_EFFICIENCY: 1 };
const LEVELS = [['1', 0], ['20', 0], ['20+', 1], ['40', 1], ['40+', 2], ['50', 2], ['50+', 3], ['60', 3], ['60+', 4], ['70', 4], ['70+', 5], ['80', 5], ['80+', 6], ['90', 6], ['95', 6], ['100', 6]];
const MONTHS = {
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
};
const birthday = ([month, day], code) => ({
  ru: `${day} ${MONTHS.ru[month - 1]}`,
  en: `${MONTHS.en[month - 1]} ${day}`,
  es: `${day} de ${MONTHS.es[month - 1]}`,
})[code];

const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const asset = (file) => `${ASSETS}${file}.png`;

async function json(url) {
  const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return (await r.json()).data;
}

// Ссылки на термины в genshin-db становятся жирным, остальная разметка убирается
const text = (s = '') => s
  .replace(/^#/, '')
  .replace(/\\n/g, '\n')
  .replace(/\{NON_BREAK_SPACE\}/g, ' ')
  // Подпись для клавиатуры: варианты для телефона и приставки не показываем
  .replace(/\{LAYOUT_MOBILE#[^}]*\}|\{LAYOUT_PS#[^}]*\}/g, '')
  .replace(/\{LAYOUT_PC#([^}]*)\}/g, '$1')
  .replace(/<color=[^>]*>|<\/color>/g, '')
  .replace(/\{LINK#[^}]*\}\{\/LINK\}/g, '')
  .replace(/\{LINK#[^}]*\}([^{]*)\{\/LINK\}/g, '**$1**');

// «Урон навыка|{param1:F1P}» → строка значений по уровням таланта, как в import-data.mjs
function formatParam(value, fmt, dec) {
  const pct = fmt.endsWith('P');
  const digits = Number(fmt.match(/F(\d)/)?.[1] ?? 0);
  const v = pct ? value * 100 : value;
  return (fmt.startsWith('I') ? Math.round(v) : v.toFixed(digits)).toString().replace('.', dec) + (pct ? '%' : '');
}
function scaling(promote, dec) {
  const levels = Array.from({ length: 15 }, (_, i) => promote[i + 1]);
  if (levels.some((l) => !l)) throw new Error('у таланта не 15 уровней');
  return levels[0].description.flatMap((label, row) => {
    if (!label) return [];
    const name = text(label.split('|')[0]);
    const values = levels.map(({ description, params }) => {
      const [, template = ''] = description[row].split('|');
      return text(template).replace(/\{param(\d+):([A-Z0-9]+)\}/g, (_, p, f) => {
        const v = params[p - 1];
        return v === undefined ? '?' : formatParam(v, f, dec);
      });
    });
    return [{ name, values }];
  });
}

function talents(data, dec) {
  const list = Object.keys(data.talent).sort((a, b) => a - b).map((k) => data.talent[k]);
  // У части персонажей среди активных талантов есть пустые служебные записи без уровней
  const active = list.filter((t) => t.type === 0 && Object.keys(t.promote ?? {}).length);
  const burst = list.find((t) => t.type === 1);
  if (active.length !== 2 || !burst) throw new Error(`${data.name}: неожиданный набор талантов`);
  const plain = (t) => ({ name: t.name, description: text(t.description), icon: asset(t.icon) });
  const fight = (t) => ({ ...plain(t), scaling: scaling(t.promote, dec) });
  return {
    normal: fight(active[0]), skill: fight(active[1]), burst: fight(burst),
    passives: list.filter((t) => t.type === 2).map(plain),
  };
}

function stats(data, curve) {
  const prop = Object.fromEntries(data.upgrade.prop.map((p) => [p.propType, p]));
  const base = (type, level, added) => prop[type].initValue * curve[level.replace('+', '')].curveInfos[prop[type].type] + (added[type] ?? 0);
  const sub = data.specialProp;
  return LEVELS.map(([level, promote]) => {
    const added = data.upgrade.promote[promote].addProps ?? {};
    const value = (added[sub] ?? 0) + (SUB_BASE[sub] ?? 0);
    return {
      level,
      hp: round(base('FIGHT_PROP_BASE_HP', level, added), 0),
      atk: round(base('FIGHT_PROP_BASE_ATTACK', level, added), 0),
      def: round(base('FIGHT_PROP_BASE_DEFENSE', level, added), 0),
      sub: FLAT.has(sub) ? round(value, 0) : round(value * 100, 1),
    };
  });
}

function record(data, { slug, version }, code, en, curve, existing) {
  if (typeof data?.name !== 'string' || !data.name.trim() || typeof en?.name !== 'string' || !en.name.trim()) {
    throw new Error(`${slug}: отсутствует имя`);
  }
  const [month, day] = Array.isArray(data.birthday) && data.birthday.length === 2 ? data.birthday : [];
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > 31) {
    throw new Error(`${slug}: некорректный день рождения`);
  }
  const element = ELEMENTS[data.element];
  const weapon = WEAPONS[data.weaponType];
  const substat = SUBSTATS[data.specialProp]?.[code];
  if (!element || !weapon || !substat) throw new Error(`${slug}: неизвестные стихия, оружие или стат`);
  const sameElement = existing.find((c) => c.element === element && !c.slug.startsWith('traveler-'));
  const sameWeapon = existing.find((c) => c.weapon === weapon);
  const face = data.icon.replace('UI_AvatarIcon_', '');
  return {
    id: data.id, slug, nameEn: en.name, name: data.name,
    title: text(data.fetter.title), description: text(data.fetter.detail),
    rarity: data.rank, element, elementText: sameElement.elementText, weapon, weaponText: sameWeapon.weaponText,
    region: data.fetter.native, constellationName: data.fetter.constellation,
    birthday: birthday(data.birthday, code), substat, version,
    icon: asset(data.icon), card: asset(`${data.icon}_Card`), splash: asset(`UI_Gacha_AvatarImg_${face}`), emblem: null,
    stats: stats(data, curve), substatPercent: !FLAT.has(data.specialProp),
    talents: talents(data, DEC[code]),
    constellations: Object.keys(data.constellation).sort((a, b) => a - b).map((k) => {
      const c = data.constellation[k];
      return { name: c.name, description: text(c.description), icon: asset(c.icon) };
    }),
  };
}

const cost = (coin, items) => [[MORA, coin], ...Object.entries(items).map(([id, count]) => [Number(id), count])];
function levelup(data) {
  const normal = data.talent[0].promote;
  return {
    asc: [1, 2, 3, 4, 5, 6].map((n) => cost(data.upgrade.promote[n].coinCost, data.upgrade.promote[n].costItems)),
    talents: [2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => cost(normal[n].coinCost, normal[n].costItems)),
  };
}

const load = (code) => JSON.parse(readFileSync(new URL(FILES[code], OUT), 'utf8'));
const fetchAll = async (id) => {
  const [ru, en, es] = await Promise.all(['ru', 'en', 'es'].map((code) => json(`${API}/${code}/avatar/${id}`)));
  return { ru, en, es };
};

// Сравнение с данными genshin-db на персонаже, который есть в обоих источниках
async function check(curve) {
  const langs = await fetchAll(CONTROL.id);
  const problems = [];
  const same = (label, a, b) => {
    const [x, y] = [JSON.stringify(a), JSON.stringify(b)];
    if (x === y) return;
    let at = 0;
    while (x[at] === y[at]) at++;
    problems.push(`${label}\n  amber:   ${x.slice(Math.max(at - 40, 0), at + 80)}\n  genshin: ${y.slice(Math.max(at - 40, 0), at + 80)}`);
  };
  for (const code of ['ru', 'en', 'es']) {
    const existing = load(code);
    const want = existing.find((c) => c.slug === CONTROL.slug);
    const got = record(langs[code], CONTROL, code, langs.en, curve, existing);
    for (const k of ['id', 'nameEn', 'name', 'title', 'rarity', 'element', 'elementText', 'weapon', 'weaponText', 'region', 'constellationName', 'birthday', 'substat', 'substatPercent', 'stats']) same(`${code} ${k}`, got[k], want[k]);
    for (const k of ['normal', 'skill', 'burst']) {
      same(`${code} ${k} name`, got.talents[k].name, want.talents[k].name);
      same(`${code} ${k} description`, got.talents[k].description, want.talents[k].description);
      same(`${code} ${k} scaling`, got.talents[k].scaling, want.talents[k].scaling);
    }
    for (const [label, a, b] of [['passive', got.talents.passives, want.talents.passives], ['constellation', got.constellations, want.constellations]]) {
      same(`${code} ${label} count`, a.length, b.length);
      a.forEach((item, i) => {
        same(`${code} ${label} ${i} name`, item.name, b[i]?.name);
        same(`${code} ${label} ${i} description`, item.description, b[i]?.description);
      });
    }
  }
  const data = JSON.parse(readFileSync(LEVELUP, 'utf8'));
  const sorted = (steps) => steps.map((s) => [...s].sort((a, b) => a[0] - b[0]));
  const got = levelup(langs.ru);
  const want = data.characters[CONTROL.slug];
  same('levelup asc', sorted(got.asc), sorted(want.asc));
  same('levelup talents', sorted(got.talents), sorted(want.talents));
  return problems;
}

const nameKey = (s = '') => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
const toSlug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const parseTime = (s) => {
  if (typeof s !== 'string' || !s) return NaN;
  const norm = s.trim().replace(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})/, '$1T$2');
  const iso = norm.includes('T') && !/(?:Z|[+-]\d{2}:?\d{2})$/i.test(norm) ? `${norm}Z` : norm;
  return Date.parse(iso);
};

function loadBanners() {
  return readdirSync(BANNERS)
    .filter((f) => f.endsWith('.json'))
    .flatMap((f) => {
      const raw = JSON.parse(readFileSync(new URL(f, BANNERS), 'utf8'));
      return Array.isArray(raw) ? raw : [raw];
    })
    .sort((a, b) => {
      const [ta, tb] = [parseTime(a.start), parseTime(b.start)];
      const [fa, fb] = [Number.isFinite(ta), Number.isFinite(tb)];
      if (fa !== fb) return fa ? -1 : 1;
      return fa ? ta - tb : 0;
    });
}

function resolveVersion(betaChar, slug, releaseMs, banners) {
  const betaVer = String(betaChar?.version ?? '').trim();
  if (betaVer) return betaVer;
  const bySlug = banners.find((b) => String(b.version ?? '').trim() && b.featured?.some((f) => (typeof f === 'string' ? f : f?.slug) === slug));
  if (bySlug) return String(bySlug.version).trim();
  let best = null;
  for (const b of banners) {
    const ver = String(b.version ?? '').trim();
    const t = parseTime(b.start);
    if (ver && Number.isFinite(t) && t <= releaseMs + 86_400_000 && (!best || t > best.t)) best = { t, version: ver };
  }
  return best?.version ?? null;
}

async function discover(existingEn) {
  let items;
  try {
    items = (await json(`${API}/en/avatar`))?.items ?? {};
  } catch (err) {
    console.warn(`Amber: не удалось загрузить список персонажей (${err.message})`);
    return [];
  }
  const now = Date.now();
  const manualIds = new Set([CONTROL.id, ...CHARACTERS.map((c) => c.id)]);
  const genshinDb = existingEn.filter((c) => !String(c.icon ?? '').startsWith(ASSETS));
  const existingIds = new Set(genshinDb.map((c) => Number(c.id)));
  const existingNames = new Set(genshinDb.flatMap((c) => [nameKey(c.nameEn), nameKey(c.name)]).filter(Boolean));
  const usedSlugs = new Set([
    ...CHARACTERS.map((c) => c.slug),
    ...genshinDb.map((c) => c.slug).filter(Boolean),
  ]);
  const beta = JSON.parse(readFileSync(BETA, 'utf8')).characters ?? [];
  const banners = loadBanners();
  const found = [];

  for (const item of Object.values(items)) {
    if (!item || typeof item.name !== 'string' || !item.name.trim()) continue;
    const id = Number(item.id);
    if (!Number.isInteger(id) || TRAVELER_IDS.has(id) || /traveler|playerboy|playergirl/i.test(item.name)) continue;
    if (typeof item.release !== 'number' || !Number.isFinite(item.release) || item.release <= 0 || item.release * 1000 > now) continue;
    if (manualIds.has(id)) continue;
    const key = nameKey(item.name);
    if (!key || existingIds.has(id) || existingNames.has(key)) continue;

    const betaChar = beta.find((b) => nameKey(b.slug) === key || nameKey(b.i18n?.en?.nameEn) === key);
    const slug = String(betaChar?.slug ?? '').trim() || toSlug(item.name);
    if (!slug || usedSlugs.has(slug)) {
      console.warn(`Amber: пропуск ${item.name} (${id}) — конфликт slug ${slug || '(пустой)'}`);
      continue;
    }
    const version = resolveVersion(betaChar, slug, item.release * 1000, banners);
    if (!version) {
      console.warn(`Amber: пропуск ${item.name} (${id}) — не удалось определить версию`);
      continue;
    }
    usedSlugs.add(slug);
    found.push({ id, name: item.name, slug, version, release: item.release });
  }
  return found.sort((a, b) => a.id - b.id);
}

async function prepare(c, curve, baseLists, existingMaterials) {
  const langs = await fetchAll(c.id);
  const records = {};
  for (const code of ['ru', 'en', 'es']) {
    records[code] = record(langs[code], c, code, langs.en, curve, baseLists[code]);
  }
  const urls = new Set([
    records.ru.icon, records.ru.card, records.ru.splash,
    ...[
      records.ru.talents.normal, records.ru.talents.skill, records.ru.talents.burst,
      ...records.ru.talents.passives, ...records.ru.constellations,
    ].map((t) => t.icon),
  ]);
  for (const url of urls) {
    const r = await fetch(url, { method: 'HEAD', headers: HEADERS, signal: AbortSignal.timeout(60_000) });
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
  }
  const steps = levelup(langs.ru);
  const materials = {};
  for (const id of new Set([...steps.asc, ...steps.talents].flat().map(([x]) => x))) {
    if (existingMaterials[id]) continue;
    const [item, enItem, esItem] = [langs.ru.items?.[id], langs.en.items?.[id], langs.es.items?.[id]];
    if (!item?.icon || !item.name || !enItem?.name || !esItem?.name) throw new Error(`${c.slug}: нет описания материала ${id}`);
    materials[id] = { rarity: item.rank, icon: asset(item.icon), ru: item.name, en: enItem.name, es: esItem.name };
  }
  return { c, records, steps, materials };
}

if (process.argv.includes('--list')) {
  const candidates = await discover(load('en'));
  for (const c of candidates) {
    console.log(`${c.id}  ${c.name}  slug=${c.slug}  v${c.version}  ${new Date(c.release * 1000).toISOString()}`);
  }
  console.log(`авто-кандидатов: ${candidates.length}`);
  process.exit(0);
}

const curve = await json(`${API}/static/avatarCurve`);

if (process.argv.includes('--check')) {
  const problems = await check(curve);
  for (const p of problems) console.log(p);
  console.log(`расхождений с genshin-db: ${problems.length}`);
  process.exit(problems.length ? 1 : 0);
}

// Сначала всё собираем и проверяем: при ошибке ни один файл не меняется
const baseLists = { ru: load('ru'), en: load('en'), es: load('es') };
const autoCandidates = await discover(baseLists.en);
const data = JSON.parse(readFileSync(LEVELUP, 'utf8'));

const manualReady = [];
for (const c of CHARACTERS) manualReady.push(await prepare(c, curve, baseLists, data.materials));

const autoReady = [];
for (const c of autoCandidates) {
  try {
    autoReady.push(await prepare(c, curve, baseLists, data.materials));
  } catch (err) {
    console.warn(`Amber: пропуск ${c.slug} (${c.id}): ${err.message}`);
  }
}

const ready = [...manualReady, ...autoReady];

const output = {};
for (const code of ['ru', 'en', 'es']) {
  const list = [...baseLists[code]];
  for (const { records } of ready) {
    const item = records[code];
    const at = list.findIndex((x) => x.id === item.id || x.slug === item.slug);
    if (at >= 0) list[at] = item;
    else list.push(item);
  }
  output[code] = list.sort((a, b) => a.name.localeCompare(b.name, code));
}

const nearest = (id) => Object.keys(data.materials).filter((k) => Number(k) < 900000)
  .sort((a, b) => Math.abs(a - id) - Math.abs(b - id))[0];
for (const { c, steps, materials } of ready) {
  data.characters[c.slug] = steps;
  for (const [id, m] of Object.entries(materials)) {
    if (data.materials[id]) continue;
    data.materials[id] = {
      rarity: m.rarity, sort: data.materials[nearest(id)]?.sort ?? 0, icon: m.icon,
      ru: m.ru, en: m.en, es: m.es,
    };
  }
}
// Заглушки материалов из утечки удаляем, только если они больше не нужны ни одному персонажу
const usedMaterials = new Set(
  Object.values(data.characters).flatMap((ch) => [...(ch?.asc ?? []), ...(ch?.talents ?? [])].flat().map(([x]) => String(x))),
);
for (const [id, m] of Object.entries(data.materials)) {
  if (!usedMaterials.has(id) && ready.some(({ c }) => String(m.icon).startsWith(`/img/beta/${c.slug}-`))) {
    delete data.materials[id];
  }
}

for (const code of ['ru', 'en', 'es']) writeFileSync(new URL(FILES[code], OUT), JSON.stringify(output[code]));
writeFileSync(LEVELUP, JSON.stringify(data));
const manualLog = CHARACTERS.map((c) => c.slug).join(', ');
const autoLog = autoReady.length ? autoReady.map(({ c }) => `${c.slug} (${c.id}, v${c.version})`).join(', ') : 'нет';
console.log(`Amber: вручную — ${manualLog}; авто — ${autoLog}`);
