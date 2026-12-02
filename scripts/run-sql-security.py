"""Disposable PostgreSQL only. Never uses workspace/Supabase credentials.

baseline: original canonical schema + vulnerability reproductions (PASS = vulnerable, expected).
recovery: canonical schema + infra/bazar/migrations/*.sql + regression and concurrency suites.
"""
import os, subprocess, sys, threading, time, json
from pathlib import Path
from urllib.parse import urlparse

url = os.environ.get('BAZAR_TEST_DATABASE_URL', '')
u = urlparse(url)
if u.hostname not in ('localhost', '127.0.0.1') or u.path != '/bazar_security_ci':
    raise SystemExit('BLOCKED: only localhost/bazar_security_ci is allowed')
root = Path(__file__).resolve().parents[1]
mode = sys.argv[1] if len(sys.argv) > 1 else 'recovery'
PSQL = ['psql', url, '--no-psqlrc', '--set', 'ON_ERROR_STOP=1']

def sql_file(path):
    subprocess.run(PSQL + ['--file', str(root / path)], check=True)

def query(text):
    return subprocess.run(PSQL + ['-Atq', '-c', text], check=True, capture_output=True, text=True).stdout.strip()

BIZ = '10000000-0000-4000-8000-000000000001'
LAST = '30000000-0000-4000-8000-000000000001'

def order_session(request_id, hold_seconds, results, key, buyer=None):
    buyer = buyer or f'Buyer {key}'
    script = f"""begin; set local role anon;
select public.bazar_place_order('{BIZ}','{buyer}','+5355555555','recogida','','',
 '[{{"productId":"{LAST}","qty":1,"variant":"M"}}]','{request_id}');
select pg_sleep({hold_seconds}); commit;"""
    started = time.monotonic()
    r = subprocess.run(PSQL + ['-Atq'], input=script, capture_output=True, text=True)
    results[key] = {'rc': r.returncode, 'out': r.stdout.strip(), 'err': r.stderr.strip(), 'seconds': time.monotonic() - started}

def race(id_a, id_b, buyer_a=None, buyer_b=None):
    results = {}
    a = threading.Thread(target=order_session, args=(id_a, 3, results, 'A', buyer_a))
    a.start(); time.sleep(1)
    b = threading.Thread(target=order_session, args=(id_b, 0, results, 'B', buyer_b))
    b.start(); a.join(); b.join()
    return results

def concurrency():
    query(f"delete from public.bazar_orders; update public.bazar_products set stock_qty=1 where id='{LAST}'")
    r = race('50000000-0000-4000-8000-00000000000a', '50000000-0000-4000-8000-00000000000b')
    assert r['A']['rc'] == 0, r
    assert r['B']['rc'] != 0 and 'Stock insuficiente' in r['B']['err'], r
    assert r['B']['seconds'] >= 1.5, ('B did not wait for the row lock', r)
    assert query(f"select stock_qty from public.bazar_products where id='{LAST}'") == '0'
    assert query('select count(*) from public.bazar_orders') == '1'
    print('PASS CONC-01 last unit: one order committed, concurrent buyer blocked then rejected, stock 0', flush=True)

    query(f"delete from public.bazar_orders; update public.bazar_products set stock_qty=5 where id='{LAST}'")
    same = '50000000-0000-4000-8000-00000000000c'
    # A genuine retry resends the same content (L-02 fingerprint).
    r = race(same, same, 'Buyer', 'Buyer')
    assert r['A']['rc'] == 0 and r['B']['rc'] == 0, r
    first_json = lambda out: json.loads(next(line for line in out.splitlines() if line.startswith('{')))
    a_id = first_json(r['A']['out'])['order_id']
    b = first_json(r['B']['out'])
    assert b['order_id'] == a_id and b['replayed'] is True, r
    assert query('select count(*) from public.bazar_orders') == '1'
    assert query(f"select stock_qty from public.bazar_products where id='{LAST}'") == '4'
    print('PASS CONC-02 concurrent duplicate request: single order, stock decremented once, replay returned', flush=True)

    query(f"delete from public.bazar_orders; update public.bazar_products set stock_qty=5 where id='{LAST}'")
    same = '50000000-0000-4000-8000-00000000000d'
    r = race(same, same, 'Buyer', 'Another buyer')
    assert r['A']['rc'] == 0, r
    assert r['B']['rc'] != 0 and 'otro contenido' in r['B']['err'], r
    assert query('select count(*) from public.bazar_orders') == '1'
    assert query(f"select stock_qty from public.bazar_products where id='{LAST}'") == '4'
    print('PASS CONC-08 concurrent reuse of one request id with different content: controlled error, one order, stock -1 once (L-02)', flush=True)

OWNER = '00000000-0000-4000-8000-000000000001'
ADMIN = '00000000-0000-4000-8000-000000000003'

def as_user(uid):
    claims = json.dumps({'sub': uid, 'role': 'authenticated'})
    return f"set local role authenticated; select set_config('request.jwt.claim.sub','{uid}',true), set_config('request.jwt.claims','{claims}',true);"

def session(uid, statement, hold_seconds=0):
    script = f"begin; {as_user(uid)}\n{statement};\nselect pg_sleep({hold_seconds}); commit;"
    started = time.monotonic()
    r = subprocess.run(PSQL + ['-Atq'], input=script, capture_output=True, text=True)
    return {'rc': r.returncode, 'out': r.stdout.strip(), 'err': r.stderr.strip(), 'seconds': time.monotonic() - started}

def race_sessions(a, b):
    """a holds its transaction open for 3 s; b starts 1 s later and must wait for a's row lock."""
    results = {}
    ta = threading.Thread(target=lambda: results.__setitem__('A', session(*a, hold_seconds=3)))
    tb = threading.Thread(target=lambda: results.__setitem__('B', session(*b)))
    ta.start(); time.sleep(1); tb.start(); ta.join(); tb.join()
    return results

def baz():
    return query(f"select baz_credits from public.bazar_businesses where id='{BIZ}'")

def wallet_concurrency():
    first_json = lambda out: json.loads(next(line for line in out.splitlines() if line.startswith('{')))
    before = float(baz())
    op = '64000000-0000-4000-8000-000000000001'
    charge = f"select public.bazar_charge_action('{BIZ}','agent_catalog','{op}','race')"
    r = race_sessions((OWNER, charge), (OWNER, charge))
    assert r['A']['rc'] == 0 and r['B']['rc'] == 0, r
    assert r['B']['seconds'] >= 1.5, ('B did not wait for the wallet lock', r)
    assert first_json(r['B']['out'])['replayed'] is True, r
    assert float(baz()) == before - 150, (before, baz())
    assert query(f"select count(*) from public.bazar_credit_ledger where operation_id='{op}'") == '1'
    print('PASS CONC-03 concurrent retry of one paid action: single 150 BAZ debit, second call replayed', flush=True)

    prep = session(ADMIN, f"select public.bazar_admin_set_wallets(id, bazr_credits, 150, bazr_credits, baz_credits, gen_random_uuid(), 'Preparar CONC-04') from public.bazar_businesses where id='{BIZ}'")
    assert prep['rc'] == 0, prep
    a = f"select public.bazar_charge_action('{BIZ}','agent_catalog','64000000-0000-4000-8000-000000000002','race A')"
    b = f"select public.bazar_charge_action('{BIZ}','agent_catalog','64000000-0000-4000-8000-000000000003','race B')"
    r = race_sessions((OWNER, a), (OWNER, b))
    assert r['A']['rc'] == 0, r
    assert r['B']['rc'] != 0 and 'insuficiente' in r['B']['err'], r
    assert baz() == '0.00', baz()
    print('PASS CONC-04 two different paid actions racing for the last 150 BAZ: one debit, other rejected, balance 0 (never negative)', flush=True)

    req = session(OWNER, f"select id from public.bazar_request_recharge('{BIZ}', 100, 'bazr', '64000000-0000-4000-8000-000000000004')")
    assert req['rc'] == 0, req
    req_id = req['out'].splitlines()[-1].strip()
    approve = lambda op: f"select (public.bazar_admin_apply_credit('{BIZ}', 100, 'bazr', '{op}', '{req_id}', '', 'race')).baz_credits"
    r = race_sessions((ADMIN, approve('64000000-0000-4000-8000-000000000005')), (ADMIN, approve('64000000-0000-4000-8000-000000000006')))
    assert r['A']['rc'] == 0, r
    assert r['B']['rc'] != 0 and 'ya fue procesada' in r['B']['err'], r
    assert baz() == '1000.00', baz()
    assert query(f"select count(*) from public.bazar_credit_ledger where kind='recarga' and business_id='{BIZ}'") == '1'
    print('PASS CONC-05 concurrent double approval of one recharge request: credited once (+100 BAZR, +1000 BAZ bonus)', flush=True)

    rec = session(ADMIN, "select count(*) filter (where drift <> 0 or chain_breaks <> 0) || '/' || count(*) from public.bazar_wallet_reconciliation()")
    assert rec['rc'] == 0 and rec['out'].splitlines()[-1].startswith('0/'), rec
    print('PASS WAL-07 reconciliation after concurrent operations: 0 wallets with drift or chain breaks (' + rec['out'].splitlines()[-1] + ')', flush=True)

def registration_concurrency():
    first_json = lambda out: json.loads(next(line for line in out.splitlines() if line.startswith('{')))
    u1, u2 = '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000012'
    query(f"insert into auth.users(id,email,email_confirmed_at) values ('{u1}','race1@test.invalid',now()),('{u2}','race2@test.invalid',now())")
    prov = lambda req, name: (f"select public.bazar_provision_business('{req}', "
                              f"jsonb_build_object('name','{name}','phone','+53 5555 0000'), '2026-12-01', '2026-12-01')")
    req = '71000000-0000-4000-8000-000000000001'
    r = race_sessions((u1, prov(req, 'Carrera uno')), (u1, prov(req, 'Carrera uno bis')))
    assert r['A']['rc'] == 0 and r['B']['rc'] == 0, r
    assert r['B']['seconds'] >= 1.5, ('B did not wait for the provisioning lock', r)
    a, b = first_json(r['A']['out']), first_json(r['B']['out'])
    assert a['id'] == b['id'] and a['replayed'] is False and b['replayed'] is True, (a, b)
    assert query(f"select count(*) from public.bazar_businesses where owner_id='{u1}'") == '1'
    print('PASS CONC-06 concurrent retry of one signup provisioning: one business, second call replayed', flush=True)

    r = race_sessions((u2, prov('71000000-0000-4000-8000-000000000002', 'Doble A')), (u2, prov('71000000-0000-4000-8000-000000000003', 'Doble B')))
    assert r['A']['rc'] == 0 and r['B']['rc'] == 0, r
    a, b = first_json(r['A']['out']), first_json(r['B']['out'])
    assert [a['welcome_bonus'], b['welcome_bonus']].count(True) == 1, (a, b)
    assert query(f"select sum(baz_credits)::int || '/' || sum(bazr_credits)::int from public.bazar_businesses where owner_id='{u2}'") == '7000/700'
    assert query(f"select count(*) from public.bazar_credit_ledger l join public.bazar_businesses b on b.id=l.business_id where b.owner_id='{u2}'") == '2'
    print('PASS CONC-07 two concurrent businesses for one new owner: welcome bonus granted exactly once (7000 BAZ / 700 BAZR total)', flush=True)

    rec = session(ADMIN, "select count(*) filter (where drift <> 0 or chain_breaks <> 0) || '/' || count(*) from public.bazar_wallet_reconciliation()")
    assert rec['rc'] == 0 and rec['out'].splitlines()[-1].startswith('0/'), rec
    print('PASS REG-09 reconciliation including newly provisioned wallets: 0 drift (' + rec['out'].splitlines()[-1] + ')', flush=True)

def order_limit_concurrency():
    # CONC-09: 6 simultaneous orders from one phone (formatted differently) against a limit of 2 -> exactly 2 accepted.
    query("delete from public.bazar_order_events; delete from public.bazar_orders; "
          "update public.bazar_order_limits set max_orders_per_phone=2, max_orders_per_business=60 where scope='global'")
    phones = ['+53 5555 7777', '005355557777', '5355557777', '(5555) 7777', '+53-5555-7777', '55557777']
    results = {}
    def one(i):
        script = f"""begin; set local role anon;
select pg_sleep(0.2);
select public.bazar_place_order('{BIZ}','Buyer {i}','{phones[i]}','recogida','','','[{{"productId":"30000000-0000-4000-8000-000000000005","qty":1}}]',gen_random_uuid());
select pg_sleep(1); commit;"""
        r = subprocess.run(PSQL + ['-Atq'], input=script, capture_output=True, text=True)
        results[i] = r
    threads = [threading.Thread(target=one, args=(i,)) for i in range(len(phones))]
    [t.start() for t in threads]; [t.join() for t in threads]
    ok = [i for i, r in results.items() if r.returncode == 0]
    rejected = [r.stderr for r in results.values() if r.returncode != 0]
    assert len(ok) == 2, (ok, rejected)
    assert all('Ya enviaste varios pedidos' in e for e in rejected), rejected
    assert query('select count(*) from public.bazar_orders') == '2'
    print('PASS CONC-09 6 concurrent orders from one normalized phone vs limit 2: exactly 2 accepted, 4 generic rejections', flush=True)

    # CONC-10: two owner sessions cancel the same order at the same time -> stock restored exactly once, one history event.
    query("delete from public.bazar_order_events; delete from public.bazar_orders; "
          f"update public.bazar_order_limits set max_orders_per_phone=5 where scope='global'; update public.bazar_products set stock_qty=3 where id='{LAST}'")
    out = query(f"""set role anon; select public.bazar_place_order('{BIZ}','Buyer','+53 5555 8888','recogida','','',
 '[{{"productId":"{LAST}","qty":2,"variant":"M"}}]',gen_random_uuid())->>'order_id'""")
    order_id = out.splitlines()[-1].strip()
    assert query(f"select stock_qty from public.bazar_products where id='{LAST}'") == '1'
    cancel = f"select public.bazar_set_order_status('{order_id}','cancelado')"
    r = race_sessions((OWNER, cancel), (ADMIN, cancel))
    assert r['A']['rc'] == 0 and r['B']['rc'] == 0, r
    assert r['B']['seconds'] >= 1.5, ('second cancel did not wait for the order lock', r)
    first_json = lambda o: json.loads(next(line for line in o.splitlines() if line.startswith('{')))
    a, b = first_json(r['A']['out']), first_json(r['B']['out'])
    assert a['changed'] is True and b['changed'] is False and b['restocked'] == [], r
    assert query(f"select stock_qty from public.bazar_products where id='{LAST}'") == '3'
    assert query(f"select count(*) from public.bazar_order_events where order_id='{order_id}'") == '1'
    print('PASS CONC-10 concurrent cancel of one order (owner + admin): stock restored exactly once (1 -> 3), one history event', flush=True)
    query("delete from public.bazar_order_events; delete from public.bazar_orders; "
          "update public.bazar_order_limits set max_orders_per_phone=5, max_orders_per_business=60 where scope='global'")

def view_concurrency():
    # VIEW-02: 8 sessions x 10 simultaneous views against a cap of 25 per minute -> exactly 25 counted.
    query("update public.bazar_view_limits set per_minute = 25; delete from public.bazar_view_windows")
    before = int(query(f"select views_count from public.bazar_businesses where id='{BIZ}'"))
    def one(_):
        script = "begin; set local role anon; select pg_sleep(0.2);\n" + "select public.bazar_increment_view('test-store-one');\n" * 10 + "commit;"
        subprocess.run(PSQL + ['-Atq'], input=script, capture_output=True, text=True, check=True)
    threads = [threading.Thread(target=one, args=(i,)) for i in range(8)]
    [t.start() for t in threads]; [t.join() for t in threads]
    after = int(query(f"select views_count from public.bazar_businesses where id='{BIZ}'"))
    if query("select count(distinct window_start) from public.bazar_view_windows") == '1':
        assert after - before == 25, (before, after)
    else:  # the run crossed a minute boundary: each window is capped independently
        assert after - before <= 50, (before, after)
    query("update public.bazar_view_limits set per_minute = 30; delete from public.bazar_view_windows")
    print(f'PASS VIEW-02 80 concurrent anonymous views vs cap 25/min: {after - before} counted (atomic cap)', flush=True)

def slug_vectors():
    # SLUG-01 (L-01): SQL slug equals the shared golden vectors under every available collation (locale independent).
    vectors = json.loads((root / 'tests/fixtures/slug-vectors.json').read_text(encoding='utf-8'))
    literal = json.dumps(vectors, ensure_ascii=False).replace('$v$', '')
    collations = query("select string_agg(quote_ident(collname), ',' order by collname) from pg_collation "
                       "where collname in ('C','POSIX','C.utf8','en_US.utf8','es_ES.utf8','es-x-icu','tr-x-icu','und-x-icu')").split(',')
    assert {'"C"', '"POSIX"'} <= set(collations), collations
    for coll in collations:
        bad = query(f"""select coalesce(string_agg(format('%s => %s (expected %s)', v->>0, public.bazar__slugify((v->>0) collate {coll}), v->>1), '; '), '')
                         from jsonb_array_elements($v${literal}$v$::jsonb) v
                        where public.bazar__slugify((v->>0) collate {coll}) is distinct from v->>1""")
        assert bad == '', (coll, bad)
    print(f'PASS SLUG-01 SQL slug matches {len(vectors)} shared vectors (Ñ, accents, diaeresis, Unicode, spaces, symbols, case) under {len(collations)} collations: {", ".join(collations)}', flush=True)

GRANT_SNAPSHOT = """select concat_ws(E'\n',
  (select string_agg(format('fn %s secdef=%s cfg=%s body=%s anon=%s auth=%s', p.oid::regprocedure, p.prosecdef, p.proconfig, md5(p.prosrc),
          has_function_privilege('anon', p.oid, 'EXECUTE'), has_function_privilege('authenticated', p.oid, 'EXECUTE')), E'\n' order by p.oid::regprocedure::text)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'),
  (select string_agg(format('tbl %s %s %s', c.relname, r.rolname, (select string_agg(pr, '' order by pr) from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) pr
          where has_table_privilege(r.rolname, c.oid, pr))), E'\n' order by c.relname, r.rolname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace cross join (values ('anon'), ('authenticated')) r(rolname)
    where n.nspname = 'public' and c.relkind in ('r', 'v')),
  (select string_agg(format('pol %s %s %s %s %s', tablename, policyname, cmd, roles, md5(coalesce(qual, '') || coalesce(with_check, ''))), E'\n' order by tablename, policyname)
     from pg_policies where schemaname = 'public'))"""

def drift(biz, wallet):
    out = session(ADMIN, f"select drift from public.bazar_wallet_reconciliation('{biz}') where wallet='{wallet}'")
    assert out['rc'] == 0, out
    return out['out'].splitlines()[-1].strip()

def migration_safety():
    migrations = sorted((root / 'infra/bazar/migrations').glob('*.sql'))
    # MIG-01 (M-05): another application's objects keep their privileges and settings.
    assert query("select has_function_privilege('anon','public.other_app_ping()','EXECUTE')") == 't'
    assert query("select has_function_privilege('authenticated','public.other_app_definer()','EXECUTE')") == 't'
    assert query("select array_to_string(proconfig, ',') from pg_proc where proname='other_app_definer'") == 'search_path=public'
    assert query("select has_table_privilege('authenticated','public.other_app_notes','TRUNCATE')") == 't'
    print('PASS MIG-01 functions/tables of another application in public keep their grants and search_path after all migrations', flush=True)

    # MIG-02 (M-04): re-applying any single migration keeps every grant of the later migrations.
    before = query(GRANT_SNAPSHOT)
    for path in migrations:
        sql_file(path.relative_to(root))
        after = query(GRANT_SNAPSHOT)
        assert after == before, (path.name, sorted(set(before.splitlines()) ^ set(after.splitlines())))
    assert query("select has_function_privilege('authenticated','public.bazar_provision_business(uuid,jsonb,text,text)','EXECUTE')") == 't'
    assert query("select has_function_privilege('authenticated','public.bazar_set_product_thumbs(uuid,jsonb)','EXECUTE')") == 't'
    print(f'PASS MIG-02 re-applying each migration alone ({len(migrations)}) leaves functions (body, SECURITY mode, search_path, EXECUTE), table privileges and policies unchanged', flush=True)

    # MIG-03 (M-03): a discrepancy introduced after the first run is NOT absorbed by re-applying 002.
    late = query("select b.id from public.bazar_businesses b where not exists (select 1 from public.bazar_wallet_baselines w where w.business_id=b.id) order by b.created_at limit 1")
    assert late, 'expected a business created after the baseline capture'
    baselines = query('select count(*) from public.bazar_wallet_baselines')
    for biz in (late, BIZ):
        assert drift(biz, 'baz') == '0.00', (biz, drift(biz, 'baz'))
        query(f"update public.bazar_businesses set baz_credits = baz_credits + 5000 where id='{biz}'")
        assert drift(biz, 'baz') == '5000.00'
        sql_file(Path('infra/bazar/migrations/20261202_002_wallet_ledger.sql'))
        assert drift(biz, 'baz') == '5000.00', ('drift absorbed by re-applying 002', biz, drift(biz, 'baz'))
        query(f"update public.bazar_businesses set baz_credits = baz_credits - 5000 where id='{biz}'")
        assert drift(biz, 'baz') == '0.00'
    assert query('select count(*) from public.bazar_wallet_baselines') == baselines
    assert query("select count(*) from public.bazar_migration_markers where name='wallet_baseline_v1'") == '1'
    print('PASS MIG-03 drift introduced after the first run stays visible after re-applying 002 (business with and without baseline); baselines captured once', flush=True)
    # MIG-04 (C2): a contract migration that raises min_client is not undone by re-applying 006.
    query("update public.bazar_api_contract set contract = 3, min_client = 3")
    sql_file(Path('infra/bazar/migrations/20261206_006_api_contract_version.sql'))
    assert query("select public.bazar_api_contract()->>'min_client'") == '3'
    query("update public.bazar_api_contract set contract = 2, min_client = 2")
    print('PASS MIG-04 re-applying 006 keeps a raised client contract (min_client never lowered)', flush=True)

INVARIANTS = 'infra/bazar/verify-security-invariants.sql'

def invariants(db_url=None):
    r = subprocess.run(['psql', db_url or url, '--no-psqlrc', '--set', 'ON_ERROR_STOP=1', '--file', str(root / INVARIANTS)],
                       capture_output=True, text=True)
    return r.returncode == 0 and 'BAZAR SECURITY INVARIANTS OK' in r.stderr, r.stderr

def money_snapshot():
    return query("select string_agg(id || ':' || bazr_credits || ':' || baz_credits, ',' order by id) from public.bazar_businesses")

def recovery_procedure():
    """C1 (H-01): the documented recovery is forward-only and never weakens RLS or privileges."""
    migrations = sorted((root / 'infra/bazar/migrations').glob('*.sql'))
    ok, out = invariants()
    assert ok, out[-3000:]
    print('PASS REC-01 security invariants script passes on the migrated schema', flush=True)

    # REC-02: what the removed §7.8 "rollback" did (restore core-schema policies, grants and functions) is detected,
    # and the documented forward recovery (re-apply 001..006 in order) restores every control without touching balances.
    grants_before, money_before = query(GRANT_SNAPSHOT), money_snapshot()
    incident = [
        "alter table public.bazar_orders disable row level security",
        "grant select on public.bazar_businesses to anon",
        "grant truncate on public.bazar_agent_settings to authenticated",
        "grant insert, update, delete on public.bazar_products to authenticated",
        "create function public.bazar_consume_baz(p_business_id uuid, p_amount numeric, p_action text, p_note text) returns numeric "
        "language plpgsql security definer as $f$ begin update public.bazar_businesses set baz_credits = baz_credits - p_amount "
        "where id = p_business_id; return p_amount; end $f$",
        "grant execute on function public.bazar_consume_baz(uuid,numeric,text,text) to anon, authenticated",
        "alter function public.bazar_apply_paid_changes(uuid,text,uuid,jsonb,text) reset search_path",
        "grant execute on function public.bazar_admin_reject_recharge(uuid,uuid,text) to anon",
    ]
    for stmt in incident:
        query(stmt)
    ok, out = invariants()
    assert not ok, 'invariants did not detect the unsafe rollback'
    for code in ('I-01 RLS disabled on bazar_orders', 'I-02 anon can SELECT bazar_businesses', 'I-03 authenticated has TRUNCATE on bazar_agent_settings',
                 'I-04 API role can UPDATE on bazar_products', 'I-05 bazar_consume_baz', 'I-06 bazar_apply_paid_changes', 'I-07 anon can execute bazar_admin_reject_recharge'):
        assert code in out, (code, out[-3000:])
    for path in migrations:
        sql_file(path.relative_to(root))
    ok, out = invariants()
    assert ok, ('forward recovery left violations', out[-3000:])
    grants_after = query(GRANT_SNAPSHOT)
    assert grants_after == grants_before, sorted(set(grants_before.splitlines()) ^ set(grants_after.splitlines()))
    assert money_snapshot() == money_before
    rec = session(ADMIN, "select count(*) from public.bazar_wallet_reconciliation() where drift <> 0 or chain_breaks <> 0")
    assert rec['rc'] == 0 and rec['out'].splitlines()[-1].strip() == '0', rec
    print('PASS REC-02 unsafe rollback (RLS off, anon read, TRUNCATE, owner writes, client-amount function, mutable search_path, anon admin RPC) is detected; forward recovery 001..007 restores identical grants/policies/functions; balances unchanged; 0 drift', flush=True)

    # REC-03: a backup restore keeps RLS and privileges only when ACLs are restored; restoring without them is detected.
    restore_db = 'bazar_security_ci_restore'
    admin = url.rsplit('/', 1)[0] + '/postgres'
    dump = root / '.tmp-rec03.dump'
    try:
        subprocess.run(['pg_dump', url, '-Fc', '-f', str(dump)], check=True)
        for flags, expect_ok in (([], True), (['--no-privileges'], False)):
            subprocess.run(['psql', admin, '--no-psqlrc', '-qc', f'drop database if exists {restore_db}'], check=True)
            subprocess.run(['psql', admin, '--no-psqlrc', '-qc', f'create database {restore_db}'], check=True)
            subprocess.run(['pg_restore', '--exit-on-error', '-d', url.rsplit('/', 1)[0] + '/' + restore_db] + flags + [str(dump)], check=True)
            ok, out = invariants(url.rsplit('/', 1)[0] + '/' + restore_db)
            assert ok == expect_ok, (flags, out[-3000:])
    finally:
        dump.unlink(missing_ok=True)
        subprocess.run(['psql', admin, '--no-psqlrc', '-qc', f'drop database if exists {restore_db}'], check=False)
    print('PASS REC-03 pg_dump/pg_restore with privileges keeps every invariant; a restore with --no-privileges is detected by the invariants script', flush=True)

sql_file(Path('tests/sql/bootstrap.sql'))
sql_file(Path('infra/bazar/core-schema.sql'))
sql_file(Path('tests/sql/seed.sql'))
sql_file(Path('tests/sql/foreign-app.sql'))
if mode == 'baseline':
    sql_file(Path('tests/sql/baseline.sql'))
    # Negative control: the recovery suite must detect the unpatched schema.
    neg = subprocess.run(PSQL + ['--file', str(root / 'tests/sql/security.sql')], capture_output=True, text=True)
    assert neg.returncode != 0 and 'FAIL' in neg.stderr, ('security suite did not detect the vulnerable schema', neg.stderr[-2000:])
    print('PASS NEG-01 recovery suite fails on the original schema:', next(l for l in neg.stderr.splitlines() if 'FAIL' in l), flush=True)
    ok, out = invariants()
    assert not ok and 'I-02 anon can SELECT bazar_businesses' in out, ('invariants did not detect the original schema', out[-2000:])
    print('PASS NEG-02 security invariants script fails on the original schema', flush=True)
else:
    sql_file(Path('tests/sql/legacy-data.sql'))
    migrations = sorted((root / 'infra/bazar/migrations').glob('*.sql'))
    for path in migrations:
        sql_file(path.relative_to(root))
    # Re-applying must be safe (idempotent DDL) before a controlled rollout.
    for path in migrations:
        sql_file(path.relative_to(root))
    sql_file(Path('tests/sql/security.sql'))
    concurrency()
    wallet_concurrency()
    registration_concurrency()
    order_limit_concurrency()
    view_concurrency()
    slug_vectors()
    migration_safety()
    recovery_procedure()
    print('RECOVERY SQL SUITE COMPLETE', flush=True)
