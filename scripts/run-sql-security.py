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

def order_session(request_id, hold_seconds, results, key):
    script = f"""begin; set local role anon;
select public.bazar_place_order('{BIZ}','Buyer {key}','+5355555555','recogida','','',
 '[{{"productId":"{LAST}","qty":1,"variant":"M"}}]','{request_id}');
select pg_sleep({hold_seconds}); commit;"""
    started = time.monotonic()
    r = subprocess.run(PSQL + ['-Atq'], input=script, capture_output=True, text=True)
    results[key] = {'rc': r.returncode, 'out': r.stdout.strip(), 'err': r.stderr.strip(), 'seconds': time.monotonic() - started}

def race(id_a, id_b):
    results = {}
    a = threading.Thread(target=order_session, args=(id_a, 3, results, 'A'))
    a.start(); time.sleep(1)
    b = threading.Thread(target=order_session, args=(id_b, 0, results, 'B'))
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
    r = race(same, same)
    assert r['A']['rc'] == 0 and r['B']['rc'] == 0, r
    first_json = lambda out: json.loads(next(line for line in out.splitlines() if line.startswith('{')))
    a_id = first_json(r['A']['out'])['order_id']
    b = first_json(r['B']['out'])
    assert b['order_id'] == a_id and b['replayed'] is True, r
    assert query('select count(*) from public.bazar_orders') == '1'
    assert query(f"select stock_qty from public.bazar_products where id='{LAST}'") == '4'
    print('PASS CONC-02 concurrent duplicate request: single order, stock decremented once, replay returned', flush=True)

sql_file(Path('tests/sql/bootstrap.sql'))
sql_file(Path('infra/bazar/core-schema.sql'))
sql_file(Path('tests/sql/seed.sql'))
if mode == 'baseline':
    sql_file(Path('tests/sql/baseline.sql'))
    # Negative control: the recovery suite must detect the unpatched schema.
    neg = subprocess.run(PSQL + ['--file', str(root / 'tests/sql/security.sql')], capture_output=True, text=True)
    assert neg.returncode != 0 and 'FAIL' in neg.stderr, ('security suite did not detect the vulnerable schema', neg.stderr[-2000:])
    print('PASS NEG-01 recovery suite fails on the original schema:', next(l for l in neg.stderr.splitlines() if 'FAIL' in l), flush=True)
else:
    migrations = sorted((root / 'infra/bazar/migrations').glob('*.sql'))
    for path in migrations:
        sql_file(path.relative_to(root))
    # Re-applying must be safe (idempotent DDL) before a controlled rollout.
    for path in migrations:
        sql_file(path.relative_to(root))
    sql_file(Path('tests/sql/security.sql'))
    concurrency()
    print('RECOVERY SQL SUITE COMPLETE', flush=True)
