alter table public.bazar_businesses
  add column if not exists currencies_json jsonb not null default '[
    {"code":"CUP","symbol":"$","name":"Peso Cubano","rate_to_cup":1,"active":true,"is_default":true},
    {"code":"USD","symbol":"$","name":"Dólar Estadounidense","rate_to_cup":920,"active":true,"is_default":false}
  ]'::jsonb;
