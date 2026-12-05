-- ============================================================================
-- Taglish search words, proposed for the admin's review queue (owner 3 Dec 2026:
-- "add the Taglish search words").
--
-- Suppliers › Find shows a category chip when a couple's typed word matches the
-- category's name, a service in it, or a REVIEWED search word
-- (`canonical_service_aliases`, Admin › Categories › search words). Until now no
-- everyday Filipino or Taglish word was on that list, so "bulaklak" found
-- nothing.
--
-- 🔒 THE REVIEW GATE STAYS. Every row lands with `reviewed_at IS NULL` and
-- `source = 'proposed'`, which the column's own comment defines as a word that
-- was suggested rather than collected or mined. An unreviewed row answers nobody
-- (RLS `canonical_service_aliases_read_reviewed`, plus the reader's own filter).
-- Each word goes live only when an admin presses Approve in
-- Admin › Categories › words waiting. This keeps "collect first, then recommend"
-- (owner 2026-08-28) true: proposing a word is not serving it.
--
-- 🔒 NOTHING IS OVERWRITTEN. `ON CONFLICT (phrase) DO NOTHING`: a word that
-- already has a row (mined, collected, admin-typed, approved or waiting) keeps
-- it, whatever service that row names.
--
-- 🔒 ONLY A LIVE SERVICE. The JOIN drops any word whose service is missing or
-- merged away, so this cannot create a row pointing at a retired trade.
-- `tests/db/taglish-search-words.db.test.ts` asserts that every service named
-- below is live, so a typo fails CI rather than vanishing silently.
--
-- Data only: no schema change, no policy change. Idempotent.
-- ============================================================================

INSERT INTO public.canonical_service_aliases (phrase, canonical_service, source)
SELECT w.phrase, w.canonical_service, 'proposed'
FROM (VALUES
  -- Styling & flowers
  ('bulaklak',          'florals'),
  ('mga bulaklak',      'florals'),
  ('flowers',           'florals'),
  ('dekorasyon',        'stylist_decorator'),
  ('palamuti',          'stylist_decorator'),
  ('decor',             'stylist_decorator'),
  ('lobo',              'balloon_decor'),
  ('ilaw',              'lights_sound'),
  ('tunog',             'lights_sound'),
  ('ilaw at tunog',     'lights_sound'),
  ('paputok',           'fireworks_pyro'),
  -- Food & drinks
  ('pagkain',           'catering'),
  ('handaan',           'catering'),
  ('kainan',            'catering'),
  ('ulam',              'catering'),
  ('food',              'catering'),
  ('lechon',            'lechonero'),
  ('litson',            'lechonero'),
  ('keyk',              'wedding_cake'),
  ('panghimagas',       'dessert_table'),
  ('meryenda',          'food_cart_generic'),
  ('dirty ice cream',   'sorbetes_cart'),
  ('kape',              'coffee_booth'),
  ('inuman',            'mobile_bar'),
  ('alak',              'mobile_bar'),
  ('binyag',            'christening_package'),
  -- Photo & video
  ('litrato',           'photography'),
  ('kuha ng litrato',   'photography'),
  ('picture',           'photography'),
  ('pictures',          'photography'),
  ('photographer',      'photography'),
  ('bidyo',             'videography'),
  ('videographer',      'videography'),
  ('photobooth',        'photo_booth'),
  -- Your look
  ('makeup',            'bridal_hmua'),
  ('make up',           'bridal_hmua'),
  ('make-up',           'bridal_hmua'),
  ('mua',               'bridal_hmua'),
  ('pampaganda',        'bridal_hmua'),
  ('buhok',             'bridal_hmua'),
  ('gown',              'bridal_gown_custom'),
  ('traje de boda',     'bridal_gown_custom'),
  ('damit pangkasal',   'bridal_gown_custom'),
  ('amerikana',         'groom_suit_custom'),
  ('singsing',          'wedding_ring'),
  ('alahas',            'bridal_jewellery'),
  -- Program & people
  ('kanta',             'live_band'),
  ('kantahan',          'live_band'),
  ('banda',             'live_band'),
  ('tugtog',            'live_band'),
  ('musika',            'live_band'),
  ('mang-aawit',        'wedding_singer'),
  ('singer',            'wedding_singer'),
  ('koro',              'choir_string_quartet'),
  ('karaoke',           'videoke_rental'),
  ('emcee',             'host_emcee'),
  ('mc',                'host_emcee'),
  ('sayaw',             'first_dance_choreographer'),
  ('coordi',            'wedding_coordination'),
  ('organizer',         'wedding_coordination'),
  ('payaso',            'clown'),
  ('mago',              'magician'),
  -- Venue & church
  ('simbahan',          'ceremony_venue_booking'),
  ('pari',              'catholic_priest'),
  ('huwes',             'civil_judge'),
  ('ministro',          'inc_minister'),
  ('resepsyon',         'reception_venue'),
  ('bulwagan',          'function_hall'),
  ('tutuluyan',         'hotel_stay'),
  ('matutuluyan',       'hotel_stay'),
  ('kordon',            'unity_cord'),
  ('belo',              'unity_veil'),
  ('kandila',           'ceremony_candles'),
  ('aras',              'arrhae_arras'),
  ('tolda',             'tent_canopy_rental'),
  ('upuan',             'chair_table_rental'),
  ('mesa at upuan',     'chair_table_rental'),
  ('bentilador',        'cooling_fans_misters'),
  ('lisensya ng kasal', 'marriage_license_expediting'),
  -- Cards & gifts
  ('imbitasyon',        'invitation_print'),
  ('imbita',            'invitation_print'),
  ('tarp',              'tarpaulin_standee'),
  ('regalo',            'souvenirs_giveaways'),
  ('giveaway',          'souvenirs_giveaways'),
  -- Rides & more
  ('kotse',             'transportation_bridal_car'),
  ('sasakyan',          'transportation_bridal_car'),
  ('sundo at hatid',    'transportation_guest_shuttle'),
  ('doktor',            'event_medic'),
  ('guwardiya',         'security_guards'),
  -- The service (a wake)
  ('burol',             'wake_package'),
  ('lamay',             'wake_package'),
  ('kabaong',           'casket'),
  ('punerarya',         'funeral_chapel'),
  ('sementeryo',        'memorial_lot'),
  ('libing',            'interment_service')
) AS w (phrase, canonical_service)
JOIN public.canonical_service_taxonomy t
  ON t.canonical_service = w.canonical_service
 AND t.merged_into IS NULL
ON CONFLICT (phrase) DO NOTHING;
