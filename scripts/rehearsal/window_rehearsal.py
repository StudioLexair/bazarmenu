"""Local, disposable window rehearsal on the PRODUCTION SCHEMA (schema-only restore of the backup dump, no real data)
with FICTITIOUS data. Exercises the new/hardened scripts in the order of the runbook. Never touches hosted services."""
import os, subprocess, sys, time, threading, re, json, uuid
from pathlib import Path
H = os.environ.get('BAZAR_REHEARSAL_PG', 'postgresql://%s@127.0.0.1:55432/%s')   # disposable local cluster only
REPO = Path(__file__).resolve().parents[2]
RESET = REPO / 'infra/bazar/reset'
MIGS = sorted((REPO / 'infra/bazar/migrations').glob('*.sql'))
CORE_DUMP = Path(os.environ['BAZAR_CORE_SCHEMA_DUMP'])   # pg_dump -Fc of the CORE project; restored --schema-only
SVC_DUMP = Path(os.environ['BAZAR_SERVICES_SCHEMA_DUMP'])
DB, SDB = 'prewin_core', 'prewin_services'
RES = []
OWNER, MERCH, ATT = 'c1000000-0000-4000-8000-0000000000a1', 'c1000000-0000-4000-8000-0000000000b2', 'c1000000-0000-4000-8000-0000000000c3'
BO, BM = 'd1000000-0000-4000-8000-0000000000a1', 'd1000000-0000-4000-8000-0000000000b2'
AMOUNT = '1234'  # fictitious request amount

def q(sql, db=DB, user='postgres', check=True):
    r = subprocess.run(['psql', H % (user, db), '--no-psqlrc', '-v', 'ON_ERROR_STOP=1', '-Atq', '-c', sql], capture_output=True, text=True)
    if check and r.returncode:
        raise SystemExit(f'query failed: {sql[:80]} :: {r.stderr[-400:]}')
    return r.stdout.strip()

def runf(name, vars, db=DB, user='bazar_reset_rehearsal'):
    cmd = ['psql', H % (user, db), '--no-psqlrc', '-v', 'ON_ERROR_STOP=1']
    for k, v in vars.items():
        cmd += ['-v', f'{k}={v}']
    r = subprocess.run(cmd + ['-f', str(RESET / name)], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr

def rec(tid, name, ok, ev=''):
    RES.append((tid, name, ok, ev))
    print(f"{'PASS' if ok else 'FAIL'} {tid} {name} :: {ev}", flush=True)

def err(out):
    return next((l.split('ERROR:', 1)[1].strip() for l in out.splitlines() if 'ERROR:' in l), '')

def inventory(db=DB):
    rc, out = runf('bazar-inventory.sql', {}, db)
    assert rc == 0, out[-1500:]
    line = next(l for l in out.splitlines() if l.startswith('-v expected_'))
    vals = dict(re.findall(r'-v (\w+)=(\S+)', line))
    return vals, out

def counts():
    return q("select (select count(*) from auth.users)||'/'||(select count(*) from public.profiles)||'/'||(select count(*) from public.bazar_businesses)||'/'||(select count(*) from public.bazar_credit_ledger)")

def setup():
    for d, dump in ((DB, CORE_DUMP), (SDB, SVC_DUMP)):
        q(f'drop database if exists {d}', 'postgres'); q(f'create database {d}', 'postgres')
        r = subprocess.run(['pg_restore', '--schema-only', '--no-subscriptions', '-d', H % ('postgres', d), str(dump)], capture_output=True, text=True)
    q(f"""insert into auth.users (instance_id,id,aud,role,email,email_confirmed_at,created_at,updated_at,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000000','{OWNER}','authenticated','authenticated','owner.fict@test.invalid',now(),now(),now(),'{{}}'),
 ('00000000-0000-0000-0000-000000000000','{MERCH}','authenticated','authenticated','merchant.fict@test.invalid',now(),now(),now(),'{{}}');
insert into public.profiles (id, role, email, account_status) values ('{OWNER}','ADMIN','owner.fict@test.invalid','ACTIVE');
insert into public.bazar_businesses (id, owner_id, slug, name, baz_credits, bazr_credits, credits_cup) values
 ('{BO}','{OWNER}','tienda-propietario-fict','Tienda Propietario',750000,75000,75000),
 ('{BM}','{MERCH}','tienda-comerciante-fict','Tienda Comerciante',7000,700,700);
insert into public.bazar_products (business_id, title, price_cup, stock_qty) values ('{BM}','Producto ficticio',100,10);
insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, balance_after_cup, reference, note, status) values
 ('{BO}','bazr','bono_prueba',75000,75000,'BONO-FICT','bono ficticio','aplicado'),
 ('{BM}','bazr','bono_prueba',700,700,'BONO-FICT2','bono ficticio','aplicado'),
 ('{BM}','bazr','solicitud_recarga',{AMOUNT},700,'BZR-FICT01','solicitud ficticia','pendiente');""")
    q("insert into public.bazar_onboarding_events (event_type, payload) values ('merchant_registered', '{}')", SDB, check=False)

if __name__ == '__main__':
    setup()
    print('S0 counts users/profiles/biz/ledger', counts())
    # ---------------- S0: the original production schema ----------------
    vals, out = inventory()
    rec('W-01', 'inventario de solo lectura en S0 (sin saldos/ids/correos en el resumen; detecta esquema no migrado)',
        'schema migrated 001→007 f' in out and 'pending recharges      1' in out and 'owner.fict' not in out and BO not in out.split('OPERATOR TERMINAL ONLY')[0],
        f"vals={ {k: (v if 'digest' not in k else v[:8]+'…') for k, v in vals.items()} }")
    before = counts()
    rc, out = runf('bazar-reset-core.sql', vals)
    rec('W-02', 'reset en S0 (sin migrar) aborta sin borrar', rc != 0 and 'schema not migrated' in out and counts() == before, f'rc={rc} {err(out)[:90]}')
    cancel = {'admin_user_id': OWNER, 'expected_pending_recharges': 1, 'request_wallet': 'bazr', 'request_amount': AMOUNT,
              'operation_id': str(uuid.uuid4()), 'reason': 'Cancelada por decisión del propietario (ensayo)'}
    rc, out = runf('bazar-cancel-recharge.sql', cancel)
    rec('W-03', 'cancelación en S0 aborta: no existe mecanismo antes de 002 (no se edita el libro mayor)', rc != 0 and 'created by migration 002' in out
        and q("select status from public.bazar_credit_ledger where kind='solicitud_recarga'") == 'pendiente', f'rc={rc}')
    # ---------------- migrations 001→007 ----------------
    for m in MIGS:
        r = subprocess.run(['psql', H % ('postgres', DB), '--no-psqlrc', '-q', '-v', 'ON_ERROR_STOP=1', '-c', "set lock_timeout='15s'", '-f', str(m)], capture_output=True, text=True)
        assert r.returncode == 0, (m.name, r.stderr[-800:])
    inv = subprocess.run(['psql', H % ('postgres', DB), '--no-psqlrc', '-v', 'ON_ERROR_STOP=1', '-f', str(REPO / 'infra/bazar/verify-security-invariants.sql')], capture_output=True, text=True)
    fp = q(f"\\i {RESET}/structure-fingerprint.sql").split('|')[0] if False else None
    r = subprocess.run(['psql', H % ('postgres', DB), '--no-psqlrc', '-Atq', '-f', str(RESET / 'structure-fingerprint.sql')], capture_output=True, text=True)
    fp = r.stdout.strip().splitlines()[-1].split('|')[0]
    rec('W-04', 'migraciones 001→007 con lock_timeout, invariantes OK y huella = d96d7882… (aprobada)', inv.returncode == 0 and 'BAZAR SECURITY INVARIANTS OK' in inv.stderr and fp == 'd96d7882562fd0805f68fb4dbfd7ac87', f'fp={fp[:8]}…')
    vals, out = inventory()
    before = counts()
    rc, out = runf('bazar-reset-core.sql', vals)
    rec('W-05', 'reset con recarga pendiente aborta sin borrar', rc != 0 and 'pending recharge request' in out and counts() == before, f'rc={rc} {err(out)[:80]}')
    # ---------------- cancellation ----------------
    bad = dict(cancel, request_amount='999')
    rc, out = runf('bazar-cancel-recharge.sql', bad)
    rec('W-06', 'cancelación con importe que no coincide aborta', rc != 0 and 'match wallet' in out, f'rc={rc}')
    rc, out = runf('bazar-cancel-recharge.sql', dict(cancel, admin_user_id=MERCH))
    rec('W-07', 'cancelación en nombre de una cuenta no ADMIN aborta', rc != 0 and 'is not ADMIN' in out, f'rc={rc}')
    rc, out = runf('bazar-cancel-recharge.sql', dict(cancel, expected_pending_recharges=2))
    rec('W-08', 'cancelación con inventario de pendientes incorrecto aborta', rc != 0 and 'expected 2' in out, f'rc={rc}')
    money_before = q("select md5(string_agg(id||'|'||baz_credits||'|'||bazr_credits||'|'||credits_cup, ',' order by id)) from public.bazar_businesses")
    ledger_before = q("select count(*) from public.bazar_credit_ledger")
    rc, out = runf('bazar-cancel-recharge.sql', cancel)
    audit = next((l for l in out.splitlines() if 'AUDIT bazar-cancel-recharge' in l), '')
    ok = (rc == 0 and 'PASS request rejected' in out and bool(audit)
          and q("select status from public.bazar_credit_ledger where kind='solicitud_recarga'") == 'rechazado'
          and q("select md5(string_agg(id||'|'||baz_credits||'|'||bazr_credits||'|'||credits_cup, ',' order by id)) from public.bazar_businesses") == money_before
          and q("select count(*) from public.bazar_credit_ledger") == ledger_before
          and q(f"select count(*) from public.bazar_wallet_operations where id='{cancel['operation_id']}' and kind='rechazo_recarga' and actor_id='{OWNER}'") == '1')
    rec('W-09', 'cancelación controlada: rechazada vía RPC existente, 0 movimientos de saldo, mismo nº de asientos, operación auditada + línea AUDIT', ok, f'rc={rc} audit_line={"yes" if audit else "no"}')
    rc, out = runf('bazar-cancel-recharge.sql', cancel)
    rec('W-10', 'repetir la cancelación con el mismo operation_id es no-op', rc == 0 and 'ALREADY DONE' in out and q("select count(*) from public.bazar_wallet_operations where kind='rechazo_recarga'") == '1', f'rc={rc}')
    rc, out = runf('bazar-cancel-recharge.sql', dict(cancel, operation_id=str(uuid.uuid4())))
    rec('W-11', 'repetir con otro operation_id aborta (ya no hay pendientes)', rc != 0 and '0 pending' in out, f'rc={rc}')
    # ---------------- reset guards ----------------
    vals, out = inventory()
    rec('W-12', 'inventario tras cancelar: 0 pendientes, conciliación 0 incidencias', 'pending recharges      0' in out and 'reconciliation issues  0' in out, '')
    before = counts()
    for k in ('expected_auth_users', 'expected_ledger_rows', 'expected_financial_digest'):
        v = dict(vals); v.pop(k)
        rc, out = runf('bazar-reset-core.sql', v)
        assert rc != 0 and k in out and counts() == before, (k, out[-600:])
    rec('W-13', 'reset sin expected_auth_users / expected_ledger_rows / expected_financial_digest aborta', True, '3 variantes rc!=0')
    # money movement between inventory and reset (legit path: owner pays an action) → digest changes
    r = subprocess.run(['psql', H % ('postgres', DB), '--no-psqlrc', '-v', 'ON_ERROR_STOP=1', '-Atq'], capture_output=True, text=True,
        input=f"begin; set local role authenticated; select set_config('request.jwt.claims','{{\"sub\":\"{MERCH}\",\"role\":\"authenticated\"}}',true), set_config('request.jwt.claim.sub','{MERCH}',true); select public.bazar_charge_action('{BM}','agent_stock','{uuid.uuid4()}','ensayo'); commit;")
    before = counts()
    rc, out = runf('bazar-reset-core.sql', vals)
    rec('W-14', 'movimiento de saldo entre inventario y reset → digest distinto → aborta sin borrar', r.returncode == 0 and rc != 0 and 'financial digest changed' in out and counts() == before, f'charge_rc={r.returncode} rc={rc}')
    vals, out = inventory()
    # unexpected account (sign-up before the lock): not declared → abort, account NOT deleted
    q(f"insert into auth.users (instance_id,id,aud,role,email,created_at,updated_at) values ('00000000-0000-0000-0000-000000000000','{ATT}','authenticated','authenticated','late@test.invalid',now(),now())")
    before = counts()
    rc, out = runf('bazar-reset-core.sql', vals)
    rec('W-15', 'cuenta inesperada (alta antes del bloqueo) → aborta, nada borrado, la cuenta no se elimina automáticamente', rc != 0 and 'unexpected or concurrent account' in out and counts() == before
        and q(f"select count(*) from auth.users where id='{ATT}'") == '1', f'rc={rc}')
    q(f"delete from auth.users where id='{ATT}'")  # operator review (fictitious account)
    vals, out = inventory()
    # concurrent sign-up DURING the reset: it must wait for the reset's lock and land after the commit (never deleted)
    blocker = subprocess.Popen(['psql', H % ('postgres', DB), '--no-psqlrc', '-Atq'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    blocker.stdin.write("begin; lock table public.bazar_orders in share mode; select 1;\n"); blocker.stdin.flush(); time.sleep(1)
    res = {}
    th = threading.Thread(target=lambda: res.__setitem__('reset', runf('bazar-reset-core.sql', vals))); th.start(); time.sleep(2)
    t0 = time.time()
    signup = subprocess.Popen(['psql', H % ('postgres', DB), '--no-psqlrc', '-Atq', '-c',
        f"insert into auth.users (instance_id,id,aud,role,email,created_at,updated_at) values ('00000000-0000-0000-0000-000000000000','{ATT}','authenticated','authenticated','late@test.invalid',now(),now()) returning 'inserted'"],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    time.sleep(3)
    waiting = signup.poll() is None
    lockwait = q("select count(*) from pg_stat_activity where datname='prewin_core' and wait_event_type='Lock' and query ilike 'insert into auth.users%'")
    blocker.stdin.write('commit;\n'); blocker.stdin.close(); blocker.wait(); th.join(); so, se = signup.communicate()
    rc, out = res['reset']
    rec('W-16', 'alta concurrente DURANTE el reset espera al bloqueo; reset confirma solo lo inventariado; la cuenta tardía sobrevive (no se borra) y queda visible',
        waiting and lockwait == '1' and rc == 0 and 'BAZAR CORE RESET COMMITTED' in out and q(f"select count(*) from auth.users where id='{ATT}'") == '1'
        and q('select count(*) from public.bazar_businesses') == '0', f'signup_waited={waiting} lock_waiters={lockwait} reset_rc={rc}')
    # ---------------- verify: fingerprint mandatory ----------------
    rc1, o1 = runf('bazar-reset-verify.sql', {})
    rc2, o2 = runf('bazar-reset-verify.sql', {'expected_fp_structure': '0' * 32})
    rc3, o3 = runf('bazar-reset-verify.sql', {'expected_fp_structure': 'd96d7882562fd0805f68fb4dbfd7ac87'})
    rec('W-17', 'verify: sin huella → FAIL; huella distinta → FAIL; huella correcta con cuenta tardía → FAIL (auth.users=1)',
        rc1 != 0 and 'mandatory' in o1 and rc2 != 0 and 'differs' in o2 and rc3 != 0 and 'auth.users=1' in o3, f'rc={rc1},{rc2},{rc3}')
    q(f"delete from auth.users where id='{ATT}'")  # operator review (fictitious)
    rc, o = runf('bazar-reset-verify.sql', {'expected_fp_structure': 'd96d7882562fd0805f68fb4dbfd7ac87'})
    rec('W-18', 'verify con huella aprobada tras revisar la cuenta tardía → OK', rc == 0 and 'BAZAR RESET VERIFY OK' in o, f'rc={rc}')
    vals0, out = inventory()
    rc, out = runf('bazar-reset-core.sql', vals0)
    rec('W-19', 'reset repetido sobre el estado vacío con el inventario nuevo → no-op idempotente', rc == 0 and 'deleted auth.users: 0' in out, f'rc={rc} vals={ {k: (v if "digest" not in k else v[:8]+"…") for k, v in vals0.items()} }')
    # ---------------- services ----------------
    rc, out = runf('bazar-inventory.sql', {}, SDB)
    line = next((l for l in out.splitlines() if l.startswith('-v expected_onboarding')), '')
    svals = dict(re.findall(r'-v (\w+)=(\S+)', line))
    rc_bad, _ = runf('bazar-reset-services.sql', dict(svals, expected_onboarding_events=int(svals.get('expected_onboarding_events', 0)) + 1), SDB)
    rc_ok, out_ok = runf('bazar-reset-services.sql', svals, SDB)
    rs = subprocess.run(['psql', H % ('postgres', SDB), '--no-psqlrc', '-Atq', '-f', str(RESET / 'structure-fingerprint.sql')], capture_output=True, text=True)
    sfp = rs.stdout.strip().splitlines()[-1].split('|')[0]
    rc_v, out_v = runf('bazar-reset-verify.sql', {'expected_fp_structure': sfp}, SDB)
    rec('W-20', 'servicios: inventario, inventario incorrecto aborta, reset OK, verify con huella = 94c5bf24… (aprobada)', rc == 0 and rc_bad != 0 and rc_ok == 0 and rc_v == 0 and sfp == '94c5bf24726b130b1649a418dfb1b374', f'svals={svals} fp={sfp[:8]}…')
    # ---------------- W-21: two pending requests with the same wallet+amount → reference required ----------------
    setup()
    q(f"insert into public.bazar_credit_ledger (business_id, wallet, kind, amount_cup, balance_after_cup, reference, note, status) values ('{BM}','bazr','solicitud_recarga',{AMOUNT},700,'BZR-FICT02','duplicada ficticia','pendiente')")
    for m in MIGS:
        subprocess.run(['psql', H % ('postgres', DB), '--no-psqlrc', '-q', '-v', 'ON_ERROR_STOP=1', '-f', str(m)], check=True, capture_output=True)
    _, invout = inventory()
    c2 = dict(cancel, expected_pending_recharges=2, operation_id=str(uuid.uuid4()))
    rc1, o1 = runf('bazar-cancel-recharge.sql', c2)
    rc2, o2 = runf('bazar-cancel-recharge.sql', dict(c2, request_reference='BZR-FICT02'))
    st = q("select string_agg(reference||'='||status, ',' order by reference) from public.bazar_credit_ledger where kind='solicitud_recarga'")
    rec('W-21', 'dos solicitudes pendientes con mismo monedero+importe: sin referencia aborta; con -v request_reference cancela sólo esa; el inventario muestra la referencia sólo en el bloque de operador',
        rc1 != 0 and '2 pending request(s) match' in o1 and rc2 == 0 and 'PASS request rejected' in o2 and st == 'BZR-FICT01=pendiente,BZR-FICT02=rechazado'
        and 'BZR-FICT02' in invout.split('OPERATOR TERMINAL ONLY')[1] and 'BZR-FICT02' not in invout.split('OPERATOR TERMINAL ONLY')[0], f'rc={rc1},{rc2} {st}')
    print('SUMMARY', sum(1 for r in RES if r[2]), 'PASS /', len(RES))
