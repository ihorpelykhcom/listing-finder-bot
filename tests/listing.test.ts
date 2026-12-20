import test from 'node:test';
import assert from 'node:assert/strict';
import { fallbackParseFilter, parseAiRecommendation, sanitizeFilter } from '../src/features/ai/parser.ts';
import { createAiRateLimiter } from '../src/features/ai/rate-limiter.ts';
import { isValidHttpsPhotoUrl, parseAdminParams } from '../src/features/admin/helpers.ts';
import { doesListingMatchAlert, normalizeDistrict, parsePhotos } from '../src/features/listings/repository.ts';
import {
  districtKeyboard,
  encodeDistrictCallback,
  formatListingCaption,
} from '../src/features/listings/keyboards.ts';
import { formatComparisonMessage } from '../src/features/listings/compare.ts';
import { truncatePlain } from '../src/shared/html.ts';
import { normalizePhone } from '../src/shared/phone.ts';
import { formatPricePerSqm } from '../src/shared/time.ts';

const districts = ['Поділ', 'Печерськ', 'Оболонь', 'Голосієво', 'Шевченківський район (центр міста)'];

test('fallbackParseFilter extracts fields and does not parse "до 1к" as $1,000', () => {
  const filter = fallbackParseFilter('Шукаю 2к квартиру на Подолі до $800, можна з котиком і генератором біля метро', districts);
  assert.deepEqual(filter, {
    dealType: 'rent',
    propertyType: 'apartment',
    district: 'Поділ',
    rooms: 2,
    maxPriceUsd: 800,
    petsAllowed: true,
    hasGenerator: true,
    nearMetro: true,
  });

  const buyHouse = fallbackParseFilter('Хочу купити будинок в Голосієво до 350к', districts);
  assert.equal(buyHouse.dealType, 'buy');
  assert.equal(buyHouse.propertyType, 'house');
  assert.equal(buyHouse.district, 'Голосієво');
  assert.equal(buyHouse.maxPriceUsd, 350000);

  const oneRoom = fallbackParseFilter('Оренда до 1к на Подолі', districts);
  assert.equal(oneRoom.maxPriceUsd, undefined);

  const twoRooms = fallbackParseFilter('Квартира до 2к або до 2 кімн', districts);
  assert.equal(twoRooms.maxPriceUsd, undefined);
});

test('doesListingMatchAlert matches districts case-insensitively with normalization', () => {
  const listing = {
    deal_type: 'rent' as const,
    district: '  поділ  ',
    rooms: 2,
    price_usd: 750,
    pets_allowed: 1,
    has_generator: 1,
    near_metro: 1,
  };

  assert.equal(normalizeDistrict('  Поділ   Центр '), 'Поділ Центр');
  assert.equal(doesListingMatchAlert(listing, { deal_type: 'rent', district: 'ПОДІЛ', rooms: 2, max_price_usd: 800, pets_allowed: 1 }), true);
  assert.equal(doesListingMatchAlert(listing, { deal_type: 'rent', max_price_usd: 600 }), false);
  assert.equal(doesListingMatchAlert(listing, { deal_type: 'buy' }), false);
});

test('HTML-safe truncation never splits escaped entities or tags', () => {
  assert.equal(truncatePlain('abcdef', 4), 'abc…');
  const noisy = '<b>&"\'</b> '.repeat(80);
  const caption = formatListingCaption({
    title: '2к & <Люкс> "Поділ"',
    deal_type: 'rent',
    property_type: 'apartment',
    city: 'Київ',
    district: 'Поділ',
    rooms: 2,
    area_sqm: 68,
    floor_info: '7/12',
    price_usd: 750,
    metro: 'Контрактова',
    pets_allowed: 1,
    has_generator: 1,
    near_metro: 1,
    description: noisy,
  }, { prefix: '🔔 <b>Новий об’єкт за вашим фільтром!</b>\n\n' });

  assert.ok(caption.length <= 1000, `Expected <= 1000 chars, got ${caption.length}`);
  assert.doesNotMatch(caption, /&[a-z#0-9]{0,5}$/i);
  assert.match(caption, /\$11\/м²/);
  assert.match(caption, /\$750\/міс/);
});

test('district callback encoding stays well under Telegram 64-byte limit', () => {
  const kb = districtKeyboard(districts);
  const allData = kb.inline_keyboard.flat().map((btn) => ('callback_data' in btn ? btn.callback_data : ''));
  assert.ok(allData.includes(encodeDistrictCallback(4)));
  for (const data of allData) {
    assert.ok(Buffer.byteLength(data, 'utf8') <= 64, `callback_data too long: ${data}`);
  }
});

test('price/m² formatting and comparison view work cleanly', () => {
  assert.equal(formatPricePerSqm(100000, 50), '$2,000/м²');
  assert.equal(formatPricePerSqm(1000, 0), '');
  const cmp = formatComparisonMessage([
    {
      id: 1, deal_type: 'rent', property_type: 'apartment', title: 'A', city: 'Київ', district: 'Поділ',
      rooms: 2, area_sqm: 50, floor_info: '3/9', price_usd: 700, metro: 'Контрактова',
      pets_allowed: 1, has_generator: 1, near_metro: 1, description: '', photos_json: '[]', photos: [],
      active: 1, created_at: 0, updated_at: 0,
    },
    {
      id: 2, deal_type: 'rent', property_type: 'apartment', title: 'B', city: 'Київ', district: 'Печерськ',
      rooms: 2, area_sqm: 80, floor_info: '5/12', price_usd: 1200, metro: '',
      pets_allowed: 0, has_generator: 0, near_metro: 0, description: '', photos_json: '[]', photos: [],
      active: 1, created_at: 0, updated_at: 0,
    },
  ]);
  assert.match(cmp, /\$14\/м²/);
  assert.match(cmp, /\$15\/м²/);
});

test('sanitizeFilter, normalizePhone, admin validators, and AI rate limiter', () => {
  assert.deepEqual(sanitizeFilter({ dealType: 'invalid', district: 'Печерськ', maxPriceUsd: -10 }, districts), { district: 'Печерськ' });
  assert.equal(normalizePhone('067 111-22-33'), '+380671112233');
  assert.equal(parsePhotos('["https://example.com/1.jpg","https://example.com/2.jpg"]').length, 2);
  assert.deepEqual(parseAdminParams('Поділ, 0, 32, 500'), { district: 'Поділ', rooms: 0, areaSqm: 32, priceUsd: 500 });
  assert.equal(parseAdminParams('Поділ, -1, 32, 500'), null);
  assert.equal(parseAdminParams('Поділ, 2, 0, 500'), null);
  assert.equal(parseAdminParams('Поділ, 2, 32, 500.5'), null);
  assert.equal(isValidHttpsPhotoUrl('https://cdn.example.com/a.jpg'), true);
  assert.equal(isValidHttpsPhotoUrl('http://cdn.example.com/a.jpg'), false);
  assert.equal(isValidHttpsPhotoUrl('javascript:alert(1)'), false);

  let now = 1000;
  const limiter = createAiRateLimiter(5000, () => now);
  assert.equal(limiter.checkAndMark(1).allowed, true);
  assert.equal(limiter.checkAndMark(1).allowed, false);
  now = 7000;
  assert.equal(limiter.checkAndMark(1).allowed, true);
});

test('parseAiRecommendation parses reply, filters invalid IDs, and deduplicates matchedIds', () => {
  const raw = '```json\n{"reply":"Рекомендую 2к на Подолі.","matchedIds":[1,2,1,999,2],"filter":{"dealType":"rent","district":"Поділ","petsAllowed":true}}\n```';
  const parsed = parseAiRecommendation(raw, [1, 2, 3], districts);
  assert.ok(parsed);
  assert.equal(parsed.reply, 'Рекомендую 2к на Подолі.');
  assert.deepEqual(parsed.matchedIds, [1, 2]);
  assert.deepEqual(parsed.filter, { dealType: 'rent', district: 'Поділ', petsAllowed: true });
});
