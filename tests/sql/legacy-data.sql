-- Legacy rows that existed before 001 added NOT VALID checks (audit L-07: stock -2). Loaded before the migrations.
insert into public.bazar_products(id,business_id,title,price_cup,stock_qty,variants,active) values
('30000000-0000-4000-8000-0000000000f1','10000000-0000-4000-8000-000000000003','Legacy oversold',10,-2,'{}',true);
