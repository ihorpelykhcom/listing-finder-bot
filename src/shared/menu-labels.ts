export const MENU_LABELS = Object.freeze({
  SEARCH: '🔍 Фільтр кнопками',
  AI_SEARCH: '✨ ШІ-підбір',
  CATALOG: '🏠 Усі об’єкти',
  FAVORITES: '❤️ Обране',
  ALERTS: '🔔 Мої підписки',
} as const);

export const ALL_MENU_LABELS: readonly string[] = Object.freeze(Object.values(MENU_LABELS));
