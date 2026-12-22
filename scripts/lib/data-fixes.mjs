// Точечные поправки и нормализация данных для скриптов импорта (без сети и файловой системы).

const SOURCE_OVERRIDES = {
  'snow-tombed-starsilver': { en: 'Forged' },
  'primordial-jade-cutter': { ru: 'Эксклюзивное оружие Молитвы события' },
  'blazing-lionfang': {
    ru: 'Событие версии 7.3',
    en: 'Version 7.3 Event',
    es: 'Evento de la versión 7.3',
  },
};

const REGIONS_RU = {
  Mondstadt: 'Мондштадт',
  Liyue: 'Ли Юэ',
  Inazuma: 'Инадзума',
  Sumeru: 'Сумеру',
  Fontaine: 'Фонтейн',
  Natlan: 'Натлан',
};
const REGIONS_EN = new Set(Object.keys(REGIONS_RU));

const EXACT_TEMPLATES = {
  'Event Wish Exclusive': {
    ru: 'Эксклюзивное оружие Молитвы события',
    es: 'Gachapón promocional',
  },
  Wish: { ru: 'Молитвы', es: 'Gachapón' },
  Forged: { ru: 'Кузница', es: 'Forja' },
  'Battle Pass - Gnostic Hymn': {
    ru: 'Выбираемая награда при достижении 30 уровня боевого пропуска (Жемчужный гимн)',
    es: 'Pase de Batalla',
  },
  'BP Bounty': { ru: '', es: '' },
  "Paimon's Bargains - Starglitter Exchange": {
    ru: 'Обмен Звёздного блеска в магазине Паймон',
    es: 'Tienda de Paimon',
  },
};

function translatePart(part, lang) {
  if (Object.hasOwn(EXACT_TEMPLATES, part)) return EXACT_TEMPLATES[part][lang];
  const chest = part.match(/^Chests \((.+)\)$/);
  if (chest) {
    const region = lang === 'ru' ? (REGIONS_RU[chest[1]] ?? chest[1]) : chest[1];
    return lang === 'ru' ? `Сундуки (${region})` : `Cofres (${region})`;
  }
  const fish = part.match(/^Exchange at the (.+) Fishing Association$/);
  if (fish) {
    const region = lang === 'ru' ? (REGIONS_RU[fish[1]] ?? fish[1]) : fish[1];
    return lang === 'ru'
      ? `Обмен в Ассоциации рыболовов (${region})`
      : `Intercambio en la Asociación de Pesca (${region})`;
  }
  const ver = part.match(/^Version ((?:(?! Event).)+) Event(?: - (.+))?$/);
  if (ver) {
    const [, v, name] = ver;
    if (lang === 'ru') return name ? `Событие версии ${v} («${name}»)` : `Событие версии ${v}`;
    return name ? `Evento de la versión ${v} («${name}»)` : `Evento de la versión ${v}`;
  }
  return part;
}

function buildFromEn(en, lang) {
  const out = [];
  for (const raw of en.split('; ')) {
    const part = raw.trim();
    if (!part) continue;
    const translated = translatePart(part, lang);
    if (translated && out.at(-1) !== translated) out.push(translated);
  }
  return out.join('; ');
}

const isBadRu = (ru) => !ru || !/[А-Яа-яЁё]/.test(ru);
const isBadEs = (es, en) => !es || es === '-' || es === en || REGIONS_EN.has(es);
const fixRuTypos = (ru) => ru.replaceAll('Экслюзивное', 'Эксклюзивное');
const fixEsTypos = (es) => es.replace(/\bGachapon\b/g, 'Gachapón').replaceAll('Frio eterno', 'Frío eterno');

export function normalizeSource(slug, row) {
  const override = SOURCE_OVERRIDES[slug];
  if (!row && !override) return null;
  const en = String(override?.en ?? row?.en ?? '').trim();
  if (!en) return null;
  const rawRu = String(override?.ru ?? row?.ru ?? '').trim();
  const rawEs = String(override?.es ?? row?.es ?? '').trim();
  const ru = isBadRu(rawRu) ? buildFromEn(en, 'ru') : fixRuTypos(rawRu);
  const es = isBadEs(rawEs, en) ? buildFromEn(en, 'es') : fixEsTypos(rawEs);
  return { ru, en, es };
}

const THREE_DAYS_MS = 3 * 86_400_000;
const SEVEN_HOURS_MS = 7 * 3_600_000;
const LOCAL_MINUTE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const toMs = (s) => (typeof s === 'string' && s ? Date.parse(/Z|[+-]\d\d:\d\d$/.test(s) ? s : `${s}Z`) : NaN);
const toMinuteMs = (s) => (typeof s === 'string' && LOCAL_MINUTE_RE.test(s) ? Date.parse(`${s}Z`) : NaN);

export function stableTime(values) {
  const valid = [];
  for (const v of values ?? []) {
    const ms = toMinuteMs(v);
    if (Number.isFinite(ms)) valid.push({ v, ms });
  }
  if (!valid.length) return undefined;
  const base = valid[0];
  return valid.find((item) => base.ms - item.ms === SEVEN_HOURS_MS)?.v ?? base.v;
}

export function clampEventStarts(items) {
  const versions = items
    .filter((item) => item?.kind === 'version')
    .map((item) => ({ start: item.start, ms: toMs(item.start) }))
    .filter((v) => Number.isFinite(v.ms));
  if (!versions.length) return [...items];
  return items.map((item) => {
    if (item?.kind !== 'event') return item;
    const startMs = toMs(item.start);
    if (!Number.isFinite(startMs)) return item;
    const ver = versions.find((v) => v.ms > startMs && v.ms - startMs <= THREE_DAYS_MS);
    if (!ver) return item;
    if (item.end !== undefined && item.end !== null && item.end !== '') {
      const endMs = toMs(item.end);
      if (!Number.isFinite(endMs) || ver.ms > endMs) return item;
    }
    return { ...item, start: ver.start };
  });
}

const BANNER_WEAPON_FIXES = {
  '5.7|2025-07-08': { 'calamity-queller': 'lumidouce-elegy' },
};

export function fixBannerWeapons(version, startDay, five) {
  const fix = BANNER_WEAPON_FIXES[`${version}|${startDay}`];
  if (!fix || !five.some((slug) => Object.hasOwn(fix, slug))) return five;
  return five.map((slug) => (Object.hasOwn(fix, slug) ? fix[slug] : slug));
}

const BANNER_FOUR_PREPEND = {
  '7.2|2026-11-04': ['valery'],
};

export function fixBannerFour(version, startDay, four) {
  const prepend = BANNER_FOUR_PREPEND[`${version}|${startDay}`];
  if (!prepend) return four;
  const missing = prepend.filter((slug) => !four.includes(slug));
  return missing.length ? [...missing, ...four] : four;
}
