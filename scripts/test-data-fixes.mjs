import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampEventStarts,
  fixBannerFour,
  fixBannerWeapons,
  normalizeSource,
  stableTime,
} from './lib/data-fixes.mjs';

test('normalizeSource: null, пустой en и OVERRIDES', () => {
  assert.equal(normalizeSource('dull-blade', null), null);
  assert.equal(normalizeSource('dull-blade', undefined), null);
  assert.equal(normalizeSource('dull-blade', { ru: 'Кузница', en: '', es: 'Forja' }), null);
  assert.equal(normalizeSource('primordial-jade-cutter', null), null);

  assert.deepEqual(normalizeSource('snow-tombed-starsilver', null), {
    ru: 'Кузница',
    en: 'Forged',
    es: 'Forja',
  });
  assert.deepEqual(normalizeSource('blazing-lionfang', null), {
    ru: 'Событие версии 7.3',
    en: 'Version 7.3 Event',
    es: 'Evento de la versión 7.3',
  });
  assert.deepEqual(
    normalizeSource('primordial-jade-cutter', {
      ru: 'Молитвы',
      en: 'Event Wish Exclusive',
      es: 'Gachapón promocional',
    }),
    {
      ru: 'Эксклюзивное оружие Молитвы события',
      en: 'Event Wish Exclusive',
      es: 'Gachapón promocional',
    },
  );
});

test('normalizeSource: шаблоны перевода, регионы, повторы и BP Bounty', () => {
  assert.deepEqual(
    normalizeSource('wolf-fang', {
      ru: 'Battle Pass - Gnostic Hymn; BP Bounty',
      en: 'Battle Pass - Gnostic Hymn; BP Bounty',
      es: '-',
    }),
    {
      ru: 'Выбираемая награда при достижении 30 уровня боевого пропуска (Жемчужный гимн)',
      en: 'Battle Pass - Gnostic Hymn; BP Bounty',
      es: 'Pase de Batalla',
    },
  );

  assert.deepEqual(
    normalizeSource('the-catch', {
      ru: '',
      en: 'Exchange at the Inazuma Fishing Association',
      es: 'Inazuma',
    }),
    {
      ru: 'Обмен в Ассоциации рыболовов (Инадзума)',
      en: 'Exchange at the Inazuma Fishing Association',
      es: 'Intercambio en la Asociación de Pesca (Inazuma)',
    },
  );

  assert.deepEqual(
    normalizeSource('white-tassel', {
      ru: 'Chests (Liyue)',
      en: 'Chests (Liyue); Chests (Liyue); Chests (Snezhnaya)',
      es: 'Liyue',
    }),
    {
      ru: 'Сундуки (Ли Юэ); Сундуки (Snezhnaya)',
      en: 'Chests (Liyue); Chests (Liyue); Chests (Snezhnaya)',
      es: 'Cofres (Liyue); Cofres (Snezhnaya)',
    },
  );

  assert.deepEqual(
    normalizeSource('blackcliff-pole', {
      ru: '',
      en: "Paimon's Bargains - Starglitter Exchange; Wish",
      es: "Paimon's Bargains - Starglitter Exchange; Wish",
    }),
    {
      ru: 'Обмен Звёздного блеска в магазине Паймон; Молитвы',
      en: "Paimon's Bargains - Starglitter Exchange; Wish",
      es: 'Tienda de Paimon; Gachapón',
    },
  );

  assert.deepEqual(
    normalizeSource('festering-desire', {
      ru: '',
      en: 'Version "Luna I" Event - Chalk Prince; Version 5.8 Event; Aranyaka',
      es: '',
    }),
    {
      ru: 'Событие версии "Luna I" («Chalk Prince»); Событие версии 5.8; Aranyaka',
      en: 'Version "Luna I" Event - Chalk Prince; Version 5.8 Event; Aranyaka',
      es: 'Evento de la versión "Luna I" («Chalk Prince»); Evento de la versión 5.8; Aranyaka',
    },
  );
});

test('normalizeSource: опечатки, идемпотентность и отсутствие мутаций', () => {
  const input = Object.freeze({
    ru: 'Экслюзивное оружие Молитвы события',
    en: 'Event Wish Exclusive',
    es: 'Gachapon promocional; Espinadragón: Frio eterno',
  });
  const first = normalizeSource('mistsplitter-reforged', input);
  assert.notEqual(first, input);
  assert.deepEqual(first, {
    ru: 'Эксклюзивное оружие Молитвы события',
    en: 'Event Wish Exclusive',
    es: 'Gachapón promocional; Espinadragón: Frío eterno',
  });
  const second = normalizeSource('mistsplitter-reforged', Object.freeze({ ...first }));
  assert.deepEqual(second, first);

  const questOnly = Object.freeze({ ru: 'Tatara Tales', en: 'Tatara Tales', es: 'Tatara Tales' });
  const q1 = normalizeSource('katsuragikiri-nagamasa', questOnly);
  const q2 = normalizeSource('katsuragikiri-nagamasa', q1);
  assert.deepEqual(q1, { ru: 'Tatara Tales', en: 'Tatara Tales', es: 'Tatara Tales' });
  assert.deepEqual(q2, q1);
});

test('stableTime: сдвиг 7 часов, игнорирование других сдвигов, порядок, пустые и переход суток', () => {
  assert.equal(stableTime(['2026-12-16T12:00', '2026-12-16T05:00']), '2026-12-16T05:00');
  assert.equal(stableTime(['2026-12-16T05:00', '2026-12-16T12:00']), '2026-12-16T05:00');
  assert.equal(stableTime(['2026-12-16T03:00', '2026-12-15T20:00']), '2026-12-15T20:00');
  assert.equal(stableTime(['2026-12-16T12:00', '2026-12-16T06:00', '2026-12-16T04:00']), '2026-12-16T12:00');
  assert.equal(stableTime(['', undefined, null, '2026-12-16T12:00', undefined, '2026-12-16T05:00']), '2026-12-16T05:00');
  assert.equal(stableTime([]), undefined);
  assert.equal(stableTime(['', undefined, null, 'invalid']), undefined);
});

test('clampEventStarts: сдвиг ≤3 суток, событие за 5 суток, защита end и отсутствие мутаций', () => {
  const early = Object.freeze({ id: '1', kind: 'event', start: '2026-12-14T05:00', end: '2026-12-30T03:59' });
  const fiveDaysBefore = Object.freeze({ id: '2', kind: 'event', start: '2026-12-11T05:00', end: '2026-12-20T03:59' });
  const endsBeforeVer = Object.freeze({ id: '3', kind: 'event', start: '2026-12-14T05:00', end: '2026-12-15T23:59' });
  const afterVer = Object.freeze({ id: '4', kind: 'event', start: '2026-12-18T10:00', end: '2026-12-28T03:59' });
  const ver = Object.freeze({ id: '5', kind: 'version', start: '2026-12-16T06:00', end: '2027-01-26T06:00' });
  const nullEnd = Object.freeze({ id: '6', kind: 'event', start: '2026-12-14T05:00', end: null });
  const emptyEnd = Object.freeze({ id: '7', kind: 'event', start: '2026-12-14T05:00', end: '' });
  const items = Object.freeze([early, fiveDaysBefore, endsBeforeVer, afterVer, ver, nullEnd, emptyEnd]);

  const clamped = clampEventStarts(items);
  assert.notEqual(clamped, items);
  assert.equal(clamped[0].start, '2026-12-16T06:00');
  assert.notEqual(clamped[0], early);
  assert.equal(clamped[1].start, '2026-12-11T05:00');
  assert.equal(clamped[2].start, '2026-12-14T05:00');
  assert.equal(clamped[3].start, '2026-12-18T10:00');
  assert.equal(clamped[4].start, '2026-12-16T06:00');
  assert.equal(clamped[5].start, '2026-12-16T06:00');
  assert.equal(clamped[6].start, '2026-12-16T06:00');
  assert.deepEqual(clampEventStarts(clamped), clamped);

  const noVer = Object.freeze([early]);
  assert.deepEqual(clampEventStarts(noVer), [early]);
});

test('fixBannerWeapons и fixBannerFour: замены, идемпотентность и отсутствие мутаций', () => {
  const weapons = Object.freeze(['a-thousand-blazing-suns', 'calamity-queller']);
  const fixedW = fixBannerWeapons('5.7', '2025-07-08', weapons);
  assert.deepEqual(fixedW, ['a-thousand-blazing-suns', 'lumidouce-elegy']);
  assert.notEqual(fixedW, weapons);
  assert.equal(fixBannerWeapons('5.7', '2025-07-08', fixedW), fixedW);
  assert.equal(fixBannerWeapons('5.7', '2025-06-18', weapons), weapons);

  const four = Object.freeze(['bennett', 'fischl', 'xingqiu']);
  const fixedFour = fixBannerFour('7.2', '2026-11-04', four);
  assert.deepEqual(fixedFour, ['valery', 'bennett', 'fischl', 'xingqiu']);
  assert.notEqual(fixedFour, four);
  assert.equal(fixBannerFour('7.2', '2026-11-04', fixedFour), fixedFour);
  assert.equal(fixBannerFour('7.1', '2026-11-04', four), four);
});
