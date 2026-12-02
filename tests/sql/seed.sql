insert into auth.users(id,email,email_confirmed_at) values
('00000000-0000-4000-8000-000000000001','owner1@test.invalid',now()),
('00000000-0000-4000-8000-000000000002','owner2@test.invalid',now()),
('00000000-0000-4000-8000-000000000003','admin@test.invalid',now());
insert into public.profiles(id,role) select id,case when email like 'admin@%' then 'ADMIN' else 'CLIENT' end from auth.users;
insert into public.bazar_businesses(id,owner_id,slug,name,billing_json,bazr_credits,baz_credits,credits_cup,last_deduction_at,active_until)
values('10000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','test-store-one','Test store one','{"tax_id":"PRIVATE-ONE"}',700,7000,700,now()-interval '2 days',now()+interval '7 days'),
('10000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','test-store-two','Test store two','{"tax_id":"PRIVATE-TWO"}',700,7000,700,now(),now()+interval '7 days');
insert into public.bazar_store_categories(id,business_id,name) values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Test category');
insert into public.bazar_products(id,business_id,title,price_cup,stock_qty,variants) values
('30000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Last item',100,1,array['M','L']),
('30000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002','Other store',200,10,'{}');
-- Hidden (unlisted) business, inactive product, unlimited no-variant product.
insert into public.bazar_businesses(id,owner_id,slug,name,is_listed,billing_json) values
('10000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000002','hidden-store','Hidden store',false,'{"tax_id":"PRIVATE-THREE"}');
insert into public.bazar_products(id,business_id,title,price_cup,stock_qty,variants,active) values
('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','Hidden product',10,5,'{}',true),
('30000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000001','Inactive product',10,5,'{}',false),
('30000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000001','Unlimited item',50,null,'{}',true);
