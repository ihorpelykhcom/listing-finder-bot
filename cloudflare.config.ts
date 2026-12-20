import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'listing-finder-bot',
    entrypoint: './src/index.ts',
    compatibilityDate: '2026-12-06',
    observability: {
      enabled: true,
      traces: { enabled: true, headSamplingRate: 0.1 },
      logs: { enabled: true, invocationLogs: true },
    },
    env: {
      DB: bindings.d1({ name: 'salon-booking-db', id: 'YOUR_D1_DATABASE_ID' }),
      BOT_ID: bindings.text('your-bot-id'),
      PUBLIC_URL: bindings.text('https://bot.example.com'),
      BOT_TOKEN: bindings.secret(),
      WEBHOOK_SECRET: bindings.secret(),
      NVIDIA_API_KEY: bindings.secret(),
      AI_BASE_URL: bindings.text('https://integrate.api.nvidia.com/v1'),
      AI_MODEL: bindings.text('nvidia/nemotron-3.5-super-vl-120b-a12b'),
      AGENCY_NAME: bindings.text('HomeFind Estate'),
      ADMIN_IDS: bindings.text('YOUR_TELEGRAM_USER_ID'),
      TIME_ZONE: bindings.text('Europe/Kyiv'),
    },
  },
});
