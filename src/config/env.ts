import type { AppConfig, Env } from '../shared/types.ts';

export function loadConfig(env: Partial<Env>): AppConfig {
  const missing: string[] = [];
  if (!env.BOT_TOKEN) missing.push('BOT_TOKEN');
  if (!env.WEBHOOK_SECRET) missing.push('WEBHOOK_SECRET');
  if (!env.DB) missing.push('DB binding');
  if (missing.length) throw new Error(`Missing configuration: ${missing.join(', ')}`);

  return Object.freeze({
    botToken: env.BOT_TOKEN!,
    webhookSecret: env.WEBHOOK_SECRET!,
    backendApiUrl: (env.BACKEND_API_URL || '').trim().replace(/\/+$/, ''),
    internalApiSecret: (env.INTERNAL_API_SECRET || '').trim(),
    nvidiaApiKey: env.NVIDIA_API_KEY || '',
    aiBaseUrl: (env.AI_BASE_URL || 'https://integrate.api.nvidia.com/v1').replace(/\/+$/, ''),
    aiModel: env.AI_MODEL || 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    agencyName: env.AGENCY_NAME || 'HomeFind Estate',
    adminIds: new Set((env.ADMIN_IDS || '').split(',').map((id) => id.trim()).filter(Boolean)),
    timeZone: env.TIME_ZONE || 'Europe/Kyiv',
    db: env.DB!,
  });
}
