-- Демонстраційний каталог об'єктів нерухомості (по 5 реальних фото на кожен об'єкт).
INSERT INTO listing_items (
  id, deal_type, property_type, title, city, district, rooms, area_sqm, floor_info,
  price_usd, metro, pets_allowed, has_generator, near_metro, description, photos_json, active
) VALUES
  (
    1, 'rent', 'apartment',
    'Дизайнерська 2к квартира з панорамою на Подолі',
    'Київ', 'Поділ', 2, 68, '7/12 поверх', 750, 'Контрактова площа (6 хв)',
    1, 1, 1,
    'Світла квартира після свіжого дизайнерського ремонту: кухня-вітальня, окрема спальня, тепла підлога, посудомийна машина, оптоволокно та резервний генератор у будинку. Можна з невеликими тваринами.',
    '["https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1080&q=80"]',
    1
  ),
  (
    2, 'rent', 'apartment',
    'Затишна 1к студія біля метро Печерська',
    'Київ', 'Печерськ', 1, 44, '14/24 поверх', 600, 'Печерська (5 хв)',
    0, 1, 1,
    'Сучасний ЖК бізнес-класу з охороною 24/7 та підземним паркінгом. У квартирі є кондиціонер, прально-сушильна машина, робоча зона та балкон із видом на місто. У будинку працює генератор на ліфти та воду.',
    '["https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1560185007-cde436f6a4d0?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1080&q=80"]',
    1
  ),
  (
    3, 'rent', 'apartment',
    'Простора 3к сімейна квартира на Оболонській набережній',
    'Київ', 'Оболонь', 3, 96, '5/16 поверх', 950, 'Мінська (10 хв)',
    1, 1, 1,
    'Ідеальна квартира для сім’ї поруч із парком «Наталка»: 2 окремі спальні, велика вітальня, 2 санвузли, гардеробна. Встановлено інвертор EcoFlow на всю квартиру. Дружні до котиків і песиків.',
    '["https://images.unsplash.com/photo-1560185127-6ed189bf02f4?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1617806118233-18e1de247200?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1560184897-ae75f418493e?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?auto=format&fit=crop&w=1080&q=80"]',
    1
  ),
  (
    4, 'rent', 'house',
    'Сучасний котедж з терасою та каміном у Голосієво',
    'Київ', 'Голосієво', 3, 145, '2 поверхи · 6 соток', 1400, 'Теремки (12 хв авто)',
    1, 1, 0,
    'Окремий будинок у тихому зеленому районі: власний двір, крита тераса з барбекю, камін, тепла підлога, генератор 10 кВт та швидкісний Starlink/оптоволокно. Ідеально для сім’ї з тваринами.',
    '["https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1600566753376-12c8ab7fb75b?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1600585154526-990dced4db0d?auto=format&fit=crop&w=1080&q=80"]',
    1
  ),
  (
    5, 'buy', 'apartment',
    '2к квартира з готовим ремонтом на Печерську (під ключ)',
    'Київ', 'Печерськ', 2, 72, '11/25 поверх', 148000, 'Дружби народів (7 хв)',
    1, 1, 1,
    'Продаж без комісії. Повністю укомплектована технікою Bosch та меблями на замовлення. Закрита територія ЖК, підземний паркінг із зарядками для електрокарів, документи готові до угоди.',
    '["https://images.unsplash.com/photo-1600585152220-90363fe7e115?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1600573472591-ee6b68d14c68?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1556912172-45b7abe8b7e1?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=1080&q=80"]',
    1
  ),
  (
    6, 'buy', 'house',
    'Заміський будинок у стилі хай-тек із басейном (Козин)',
    'Київ', 'Голосієво', 4, 210, '2 поверхи · 10 соток', 320000, 'Видубичі (20 хв авто)',
    1, 1, 0,
    'Панорамні вікна, власний басейн із підігрівом, сонячні панелі + акумулятори, гараж на 2 авто, ландшафтний дизайн та автоматичний полив. Повна автономність і тиша поруч із лісом.',
    '["https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1613977257363-707ba9348227?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1613490493576-7fde63acd811?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=1080&q=80","https://images.unsplash.com/photo-1580587771525-78b9dba3b914?auto=format&fit=crop&w=1080&q=80"]',
    1
  )
ON CONFLICT(id) DO UPDATE SET
  deal_type = excluded.deal_type,
  property_type = excluded.property_type,
  title = excluded.title,
  city = excluded.city,
  district = excluded.district,
  rooms = excluded.rooms,
  area_sqm = excluded.area_sqm,
  floor_info = excluded.floor_info,
  price_usd = excluded.price_usd,
  metro = excluded.metro,
  pets_allowed = excluded.pets_allowed,
  has_generator = excluded.has_generator,
  near_metro = excluded.near_metro,
  description = excluded.description,
  photos_json = excluded.photos_json,
  active = excluded.active,
  updated_at = unixepoch();
