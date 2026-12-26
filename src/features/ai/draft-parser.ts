import type { AdminDraft, AppConfig } from '../../shared/types.ts';
import { normalizeDistrict } from '../listings/helpers.ts';
import { fallbackParseFilter } from './parser.ts';

const AI_DRAFT_TIMEOUT_MS = 18_000;

export function parseDraftJson(rawContent: unknown): AdminDraft | null {
  const cleaned = String(rawContent ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const match = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = match ? match[1].trim() : cleaned;
  try {
    const parsed = JSON.parse(candidate) as Record<string, unknown>;
    const rooms = Number(parsed.rooms);
    const areaSqm = Number(parsed.areaSqm);
    const priceUsd = Number(parsed.priceUsd);
    const draft: AdminDraft = {
      dealType: parsed.dealType === 'buy' ? 'buy' : 'rent',
      propertyType: parsed.propertyType === 'house' ? 'house' : 'apartment',
      title: typeof parsed.title === 'string' ? parsed.title.trim().slice(0, 120) : undefined,
      city: typeof parsed.city === 'string' && parsed.city.trim() ? parsed.city.trim().slice(0, 60) : 'Київ',
      district: typeof parsed.district === 'string' && parsed.district.trim()
        ? normalizeDistrict(parsed.district).slice(0, 80)
        : undefined,
      rooms: Number.isInteger(rooms) && rooms >= 0 ? rooms : undefined,
      areaSqm: Number.isFinite(areaSqm) && areaSqm > 0 ? Math.round(areaSqm) : undefined,
      floorInfo: typeof parsed.floorInfo === 'string' ? parsed.floorInfo.trim().slice(0, 40) : '',
      priceUsd: Number.isFinite(priceUsd) && priceUsd > 0 ? Math.round(priceUsd) : undefined,
      metro: typeof parsed.metro === 'string' ? parsed.metro.trim().slice(0, 60) : '',
      petsAllowed: Boolean(parsed.petsAllowed),
      hasGenerator: Boolean(parsed.hasGenerator),
      nearMetro: Boolean(parsed.nearMetro),
      description: typeof parsed.description === 'string' ? parsed.description.trim().slice(0, 800) : '',
      photos: [],
    };
    return draft.title || draft.district || draft.priceUsd ? draft : null;
  } catch {
    return null;
  }
}

export function fallbackDraftFromText(rawText: string, knownDistricts: string[] = []): AdminDraft {
  const filter = fallbackParseFilter(rawText, knownDistricts);
  const areaMatch = rawText.match(/(\d{2,4})\s*(?:м2|м²|кв\.?\s*м|sqm)/i);
  const priceMatch = rawText.match(/\$\s*(\d[\d\s]{2,7})|(\d[\d\s]{2,7})\s*\$/);
  const rawPrice = priceMatch ? Number((priceMatch[1] || priceMatch[2]).replace(/\s/g, '')) : undefined;
  const firstLine = rawText.split('\n')[0]?.trim().slice(0, 120) || 'Новий об’єкт';
  return {
    dealType: filter.dealType ?? 'rent',
    propertyType: filter.propertyType ?? 'apartment',
    title: firstLine,
    city: 'Київ',
    district: filter.district ?? undefined,
    rooms: filter.rooms ?? undefined,
    areaSqm: areaMatch ? Number(areaMatch[1]) : undefined,
    priceUsd: rawPrice && Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : filter.maxPriceUsd ?? undefined,
    floorInfo: '',
    metro: '',
    petsAllowed: Boolean(filter.petsAllowed),
    hasGenerator: Boolean(filter.hasGenerator),
    nearMetro: Boolean(filter.nearMetro),
    description: rawText.trim().slice(0, 800),
    photos: [],
  };
}

export async function parseListingDraftWithAi(
  config: AppConfig,
  rawText: string,
  knownDistricts: string[] = [],
): Promise<AdminDraft> {
  if (!config.backendApiUrl && !config.nvidiaApiKey) return fallbackDraftFromText(rawText, knownDistricts);
  const prompt = [
    'Витягни структуровані поля оголошення нерухомості з тексту.',
    'Поверни ТІЛЬКИ валідний JSON:',
    '{"dealType":"rent"|"buy","propertyType":"apartment"|"house","title":string,"city":string,"district":string,"rooms":number,"areaSqm":number,"floorInfo":string,"priceUsd":number,"metro":string,"petsAllowed":boolean,"hasGenerator":boolean,"nearMetro":boolean,"description":string}',
  ].join('\n');
  try {
    const { callBackendAI } = await import('../../shared/ai-client.ts');
    const backendResp = await callBackendAI(
      config,
      {
        bot: 'listing-finder-bot',
        model: config.aiModel,
        messages: [{ role: 'system', content: prompt }, { role: 'user', content: rawText }],
        temperature: 0.1,
        maxTokens: 450,
        enableThinking: false,
      },
      AI_DRAFT_TIMEOUT_MS,
    );
    if (backendResp) {
      return parseDraftJson(backendResp.content) ?? fallbackDraftFromText(rawText, knownDistricts);
    }

    const response = await fetch(`${config.aiBaseUrl}/chat/completions`, {
      method: 'POST',
      signal: AbortSignal.timeout(AI_DRAFT_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${config.nvidiaApiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: config.aiModel,
        messages: [{ role: 'system', content: prompt }, { role: 'user', content: rawText }],
        temperature: 0.1,
        max_tokens: 450,
        stream: false,
        chat_template_kwargs: { enable_thinking: false },
      }),
    });
    if (!response.ok) return fallbackDraftFromText(rawText, knownDistricts);
    const data = (await response.json().catch(() => ({}))) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return parseDraftJson(data?.choices?.[0]?.message?.content) ?? fallbackDraftFromText(rawText, knownDistricts);
  } catch {
    return fallbackDraftFromText(rawText, knownDistricts);
  }
}
