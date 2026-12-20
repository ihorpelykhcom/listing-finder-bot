import { escapeHtml, truncatePlain } from '../../shared/html.ts';
import { formatPricePerSqm, formatPriceUsd } from '../../shared/time.ts';
import type { Listing } from '../../shared/types.ts';

export function formatComparisonMessage(listings: Listing[]): string {
  const items = listings.slice(0, 3);
  if (items.length < 2) {
    return 'Додайте щонайменше 2 об’єкти в обране, щоб порівняти їх поруч.';
  }

  const lines: string[] = [
    `⚖️ <b>Порівняння обраних об’єктів (${items.length})</b>`,
    '',
  ];

  items.forEach((item, idx) => {
    const title = escapeHtml(truncatePlain(item.title, 48));
    const perSqm = formatPricePerSqm(item.price_usd, item.area_sqm);
    const deal = item.deal_type === 'rent' ? '🔑 Оренда' : '🏡 Продаж';
    const price = escapeHtml(formatPriceUsd(item.price_usd, item.deal_type));
    const flags = [
      `🚇 ${item.metro ? escapeHtml(truncatePlain(item.metro, 22)) : (item.near_metro ? 'так' : 'ні')}`,
      `⚡ ${item.has_generator ? 'так' : 'ні'}`,
      `🐾 ${item.pets_allowed ? 'так' : 'ні'}`,
    ].join(' · ');

    lines.push(
      `<b>${idx + 1}. ${title}</b>`,
      `${deal} · <b>${price}</b>${perSqm ? ` (${escapeHtml(perSqm)})` : ''}`,
      `📍 ${escapeHtml(item.district)} · 📐 ${item.area_sqm} м² · 🚪 ${item.rooms} кімн.${item.floor_info ? ` · ${escapeHtml(item.floor_info)}` : ''}`,
      flags,
      '',
    );
  });

  const bestPrice = items.reduce((min, cur) => (cur.price_usd < min.price_usd ? cur : min), items[0]);
  const bestSqm = items.reduce((min, cur) => (
    cur.price_usd / cur.area_sqm < min.price_usd / min.area_sqm ? cur : min
  ), items[0]);
  const largest = items.reduce((max, cur) => (cur.area_sqm > max.area_sqm ? cur : max), items[0]);

  lines.push(
    '<b>Коротко:</b>',
    `• Найнижча ціна: <b>#${items.indexOf(bestPrice) + 1}</b> (${escapeHtml(formatPriceUsd(bestPrice.price_usd, bestPrice.deal_type))})`,
    `• Найкраща ціна/м²: <b>#${items.indexOf(bestSqm) + 1}</b> (${escapeHtml(formatPricePerSqm(bestSqm.price_usd, bestSqm.area_sqm))})`,
    `• Найбільша площа: <b>#${items.indexOf(largest) + 1}</b> (${largest.area_sqm} м²)`,
  );

  return lines.join('\n');
}
