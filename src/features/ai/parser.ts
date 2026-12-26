import type {
  AiRecommendationResult,
  AiSearchParser,
  AppConfig,
  Listing,
  ListingFilter,
} from '../../shared/types.ts';
import { parseListingDraftWithAi } from './draft-parser.ts';

const AI_TIMEOUT_MS = 22_000;

interface RawFilterInput {
  dealType?: unknown; propertyType?: unknown; district?: unknown; rooms?: unknown;
  maxPriceUsd?: unknown; petsAllowed?: unknown; hasGenerator?: unknown; nearMetro?: unknown;
}

export function sanitizeFilter(raw: RawFilterInput | null | undefined, knownDistricts: string[] = []): ListingFilter {
  const filter: ListingFilter = {};
  if (raw?.dealType === 'rent' || raw?.dealType === 'buy') filter.dealType = raw.dealType;
  if (raw?.propertyType === 'apartment' || raw?.propertyType === 'house') filter.propertyType = raw.propertyType;

  if (typeof raw?.district === 'string' && raw.district.trim()) {
    const candidate = raw.district.trim().toLowerCase();
    const matched = knownDistricts.find((d) => d.toLowerCase() === candidate || d.toLowerCase().includes(candidate));
    if (matched) filter.district = matched;
  }

  if (typeof raw?.rooms === 'number' && Number.isInteger(raw.rooms) && raw.rooms >= 0 && raw.rooms <= 10) {
    filter.rooms = raw.rooms;
  }
  if (typeof raw?.maxPriceUsd === 'number' && Number.isFinite(raw.maxPriceUsd) && raw.maxPriceUsd > 0) {
    filter.maxPriceUsd = Math.round(raw.maxPriceUsd);
  }
  if (raw?.petsAllowed) filter.petsAllowed = true;
  if (raw?.hasGenerator) filter.hasGenerator = true;
  if (raw?.nearMetro) filter.nearMetro = true;

  return filter;
}

export function fallbackParseFilter(query: string, knownDistricts: string[] = []): ListingFilter {
  const text = String(query ?? '').toLowerCase();
  const raw: RawFilterInput = {};

  if (/куп|продаж|придб|buy/.test(text)) raw.dealType = 'buy';
  else if (/оренд|аренд|знять|зняти|снять|rent/.test(text)) raw.dealType = 'rent';

  if (/будинок|котедж|дом|house/.test(text)) raw.propertyType = 'house';
  else if (/квартир|студі|студи|apartment/.test(text)) raw.propertyType = 'apartment';

  const fold = (value: string) => value.toLowerCase().replace(/і/g, 'о');
  const foldedText = fold(text);
  for (const district of knownDistricts) {
    const stem = fold(district).slice(0, Math.max(4, district.length - 1));
    if (foldedText.includes(stem)) {
      raw.district = district;
      break;
    }
  }

  if (/студі|студи/.test(text)) raw.rooms = 1;
  else if (/3\s*к|трикімн|трьош|трешк|3\s*кімн|3\s*комн/.test(text)) raw.rooms = 3;
  else if (/2\s*к|двокімн|двушк|2\s*кімн|2\s*комн/.test(text)) raw.rooms = 2;
  else if (/1\s*к|однокімн|однушк|1\s*кімн|1\s*комн/.test(text)) raw.rooms = 1;

  const priceMatch = text.match(/(?:до|<=?|max)\s*(\$)?\s*(\d[\d\s]*)(?:\s*(тис|k|к)(?![а-яіїєґa-z]))?/i);
  if (priceMatch) {
    const hasDollar = Boolean(priceMatch[1]);
    const unit = (priceMatch[3] || '').toLowerCase();
    const afterMatch = text.slice((priceMatch.index ?? 0) + priceMatch[0].length).trimStart();
    const isRoomOrAreaUnit = /^(?:кімн|комн|кв|м²|м2)/.test(afterMatch);
    let val = Number(priceMatch[2].replace(/\s/g, ''));

    const isSmallRoomShortcut = !hasDollar && unit === 'к' && val >= 1 && val <= 10;
    const usableUnit = Boolean(unit) && !isSmallRoomShortcut && !isRoomOrAreaUnit;
    if (usableUnit && val < 1000) val *= 1000;
    const validPrice = Number.isFinite(val) && (hasDollar ? val > 0 : !isRoomOrAreaUnit && !isSmallRoomShortcut && val >= 100);
    if (validPrice) {
      raw.maxPriceUsd = Math.round(val);
      if (!raw.dealType) raw.dealType = val <= 5000 ? 'rent' : val >= 20000 ? 'buy' : undefined;
    }
  }

  if (/тварин|кот|собак|пес|животн|pets/.test(text)) raw.petsAllowed = true;
  if (/генератор|світл|автоном|ecoflow|свет/.test(text)) raw.hasGenerator = true;
  if (/метро|metro/.test(text)) raw.nearMetro = true;

  return sanitizeFilter(raw, knownDistricts);
}

export function parseAiRecommendation(
  rawContent: unknown,
  validIds: number[],
  knownDistricts: string[] = [],
): AiRecommendationResult | null {
  const cleaned = String(rawContent ?? '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .trim();
  const match = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = match ? match[1].trim() : cleaned;
  const idSet = new Set(validIds);

  try {
    const parsed = JSON.parse(candidate) as {
      matchedIds?: unknown;
      reply?: unknown;
      filter?: RawFilterInput;
    };
    const matchedIds = Array.isArray(parsed.matchedIds)
      ? [...new Set(parsed.matchedIds.map(Number).filter((id) => Number.isInteger(id) && idSet.has(id)))]
      : [];
    const reply = typeof parsed.reply === 'string' && parsed.reply.trim()
      ? parsed.reply.trim().slice(0, 1200)
      : null;
    const filter = sanitizeFilter(parsed.filter || {}, knownDistricts);
    if (reply) {
      return { reply, matchedIds, filter };
    }
  } catch {
  }
  return null;
}

export function createAiSearchParser(config: AppConfig): AiSearchParser {
  return {
    async recommendListings(query: string, allListings: Listing[], knownDistricts: string[] = []) {
      const fallback = (): AiRecommendationResult => ({
        reply: null,
        matchedIds: null,
        filter: fallbackParseFilter(query, knownDistricts),
      });

      if (!config.nvidiaApiKey || !allListings.length) {
        return fallback();
      }

      const catalogText = allListings.map((l) => (
        `ID ${l.id}: [${l.deal_type === 'rent' ? 'оренда' : 'продаж'}, ${l.property_type === 'house' ? 'будинок' : 'квартира'}] `
        + `${l.title} | ${l.district} | ${l.rooms}к | ${l.area_sqm}м² | $${l.price_usd} | `
        + `метро: ${l.metro || 'немає'} | тварини: ${l.pets_allowed ? 'так' : 'ні'} | генератор: ${l.has_generator ? 'так' : 'ні'} | `
        + `${l.description}`
      )).join('\n');

      const systemPrompt = [
        `Ти — дружній ШІ-рієлтор агентства «${config.agencyName}».`,
        'Допомагай клієнту підбирати житло, порівнювати варіанти та відповідати на питання СТРОГО за каталогом нижче. Не вигадуй неіснуючі об’єкти.',
        'Відповідай коротко, живо і корисно мовою клієнта (українською/російською).',
        'Поверни ТІЛЬКИ валідний JSON без зайвого тексту:',
        '{"reply":"Твоя порада/відповідь клієнту (2–4 речення)","matchedIds":[1,2],"filter":{"dealType":"rent"|"buy"|null,"propertyType":"apartment"|"house"|null,"district":string|null,"rooms":number|null,"maxPriceUsd":number|null,"petsAllowed":boolean,"hasGenerator":boolean,"nearMetro":boolean}}',
        'У matchedIds вкажи ID об’єктів з каталогу, які найкраще підходять під запит (у порядку релевантності). Якщо нічого не підходить — matchedIds: [].',
        '',
        '=== КАТАЛОГ ОБ’ЄКТІВ ===',
        catalogText,
      ].join('\n');

      try {
        const { callBackendAI } = await import('../../shared/ai-client.ts');
        const backendResp = await callBackendAI(
          config,
          {
            bot: 'listing-finder-bot',
            model: config.aiModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: query },
            ],
            temperature: 0.25,
            maxTokens: 550,
            enableThinking: false,
          },
          AI_TIMEOUT_MS,
        );
        if (backendResp) {
          const parsed = parseAiRecommendation(backendResp.content, allListings.map((l) => l.id), knownDistricts);
          return parsed || fallback();
        }

        const response = await fetch(`${config.aiBaseUrl}/chat/completions`, {
          method: 'POST',
          signal: AbortSignal.timeout(AI_TIMEOUT_MS),
          headers: {
            Authorization: `Bearer ${config.nvidiaApiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            model: config.aiModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: query },
            ],
            temperature: 0.25,
            max_tokens: 550,
            stream: false,
            chat_template_kwargs: { enable_thinking: false },
          }),
        });

        if (!response.ok) return fallback();
        const data = (await response.json().catch(() => ({}))) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data?.choices?.[0]?.message?.content;
        const parsed = parseAiRecommendation(content, allListings.map((l) => l.id), knownDistricts);
        return parsed || fallback();
      } catch {
        return fallback();
      }
    },

    parseListingDraftFromText(rawText: string, knownDistricts: string[] = []) {
      return parseListingDraftWithAi(config, rawText, knownDistricts);
    },
  };
}
