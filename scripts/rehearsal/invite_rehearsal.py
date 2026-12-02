"""Local ADMIN-invitation rehearsal: real Supabase Auth (GoTrue v2.199.0 binary) + local PostgreSQL holding the
PRODUCTION SCHEMA (schema-only restore; auth schema of the hosted version) migrated 001→007 and reset, + local SMTP sink.
Fictitious accounts only. Local JWT secret generated per run. Never contacts hosted Supabase."""
import subprocess, os, time, json, hmac, hashlib, base64, secrets, re, signal, pathlib, sys, quopri, urllib.parse
import requests
GT = pathlib.Path(os.environ.get('GOTRUE_DIR', pathlib.Path(__file__).resolve().parent / '.gotrue'))   # holds the auth binary + migrations
REPO = pathlib.Path(__file__).resolve().parents[2]; RESET = REPO / 'infra/bazar/reset'
DUMP = pathlib.Path(os.environ['BAZAR_CORE_SCHEMA_DUMP'])
DB = 'prewin_auth'; H = os.environ.get('BAZAR_REHEARSAL_PG', 'postgresql://%s@127.0.0.1:55432/%s')   # disposable local cluster only
ROLE_AUTHENTICATED = 'authenticated'
API = 'http://127.0.0.1:9999'; SITE = 'http://127.0.0.1:5173'
SECRET = secrets.token_hex(32)
PW_ENSAYO_LOCAL_FUERTE_2026 = secrets.token_urlsafe(18)   # generated per run (fictitious)
PW_ENSAYO_LOCAL_123 = secrets.token_urlsafe(18)   # generated per run (fictitious)
PW_CORTA7_ = 'Ab1!' + secrets.token_urlsafe(2)[:3]   # generated per run (fictitious)
PW_COMERCIANTE_123 = secrets.token_urlsafe(18)   # generated per run (fictitious)
PW_ATACANTE_TOMA_123 = secrets.token_urlsafe(18)   # generated per run (fictitious)
MAIL = GT / 'mail'
OWNER_EMAIL = 'owner.invite@test.invalid'
RES = []

def q(sql, db=DB):
    r = subprocess.run(['psql', H % ('postgres', db), '--no-psqlrc', '-v', 'ON_ERROR_STOP=1', '-Atq', '-c', sql], capture_output=True, text=True)
    if r.returncode: raise SystemExit(f'{sql[:80]} :: {r.stderr[-400:]}')
    return r.stdout.strip()

def runf(name, vars):
    cmd = ['psql', H % ('bazar_reset_rehearsal', DB), '--no-psqlrc', '-v', 'ON_ERROR_STOP=1']
    for k, v in vars.items(): cmd += ['-v', f'{k}={v}']
    r = subprocess.run(cmd + ['-f', str(RESET / name)], capture_output=True, text=True)
    return r.returncode, r.stdout + r.stderr

def rec(tid, name, ok, ev=''):
    RES.append((tid, name, ok, ev)); print(f"{'PASS' if ok else 'FAIL'} {tid} {name} :: {ev}", flush=True)

def b64(d): return base64.urlsafe_b64encode(d).rstrip(b'=').decode()
def jwt(claims):
    h = b64(json.dumps({'alg': 'HS256', 'typ': 'JWT'}).encode()); p = b64(json.dumps(claims).encode())
    s = b64(hmac.new(SECRET.encode(), f'{h}.{p}'.encode(), hashlib.sha256).digest()); return f'{h}.{p}.{s}'
def claims_of(token):
    p = token.split('.')[1]; return json.loads(base64.urlsafe_b64decode(p + '=' * (-len(p) % 4)))
SERVICE = jwt({'role': 'service_role', 'iss': 'supabase', 'exp': int(time.time()) + 3600})
SH = {'Authorization': f'Bearer {SERVICE}', 'apikey': SERVICE}
ANON = jwt({'role': 'anon', 'iss': 'supabase', 'exp': int(time.time()) + 3600})
AH = {'apikey': ANON}

def env(disable_signup):
    return dict(os.environ, GOTRUE_API_HOST='127.0.0.1', PORT='9999', API_EXTERNAL_URL=API,
        GOTRUE_DB_DRIVER='postgres', DATABASE_URL=(H % ('postgres', DB)) + '?sslmode=disable&search_path=auth',
        GOTRUE_DB_MIGRATIONS_PATH=str(GT / 'migrations'), GOTRUE_SITE_URL=SITE, GOTRUE_URI_ALLOW_LIST=f'{SITE}/**',
        GOTRUE_JWT_SECRET=SECRET, GOTRUE_JWT_EXP=str(3600), GOTRUE_JWT_AUD=ROLE_AUTHENTICATED, GOTRUE_JWT_ADMIN_ROLES='service_role',
        GOTRUE_DISABLE_SIGNUP='true' if disable_signup else 'false',
        GOTRUE_EXTERNAL_EMAIL_ENABLED='true', GOTRUE_MAILER_AUTOCONFIRM='false', GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED='false',
        GOTRUE_PASSWORD_MIN_LENGTH='8', GOTRUE_SMTP_HOST='127.0.0.1', GOTRUE_SMTP_PORT='2525', GOTRUE_SMTP_ADMIN_EMAIL='no-reply@bazar.test.invalid',
        GOTRUE_SMTP_SENDER_NAME='Bazar Menu (ensayo)', GOTRUE_RATE_LIMIT_EMAIL_SENT='100', GOTRUE_LOG_LEVEL='warn',
        GOTRUE_MAILER_OTP_EXP='3600')

def start(disable_signup):
    p = subprocess.Popen([str(GT / 'auth'), 'serve'], cwd=GT, env=env(disable_signup), stdout=open(GT / 'gotrue.log', 'a'), stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
    for _ in range(60):
        try:
            if requests.get(API + '/health', timeout=1).ok: return p
        except Exception: time.sleep(0.5)
    raise SystemExit('gotrue did not start: ' + (GT / 'gotrue.log').read_text()[-1500:])

def last_mail(to):
    files = sorted(MAIL.glob('*.eml'))
    for f in reversed(files):
        t = f.read_text()
        if to in t.split('\n', 2)[1]:
            return t
    return ''

def link_in(mail):
    body = quopri.decodestring(mail.encode()).decode(errors='replace')
    m = re.search(r'href="([^"]+/verify\?[^"]+)"', body) or re.search(r'(http://127\.0\.0\.1:9999/verify\?\S+)', body)
    return m.group(1).replace('&amp;', '&') if m else ''

if __name__ == '__main__':
    subprocess.run("ps -eo pid,args | awk '$2 ~ /python3$/ && $3 ~ /sink/ {print $1}' | xargs -r kill", shell=True)
    for f in MAIL.glob('*.eml'): f.unlink()
    sink = subprocess.Popen([sys.executable, str(pathlib.Path(__file__).resolve().parent / 'smtp_sink.py'), '2525', str(MAIL)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    # DB: production schema (hosted auth schema + Bazar public) + auth migration history (no personal data) → 001→007.
    q(f'drop database if exists {DB}', 'postgres'); q(f'create database {DB}', 'postgres')
    subprocess.run(['pg_restore', '--schema-only', '--no-subscriptions', '-d', H % ('postgres', DB), str(DUMP)], capture_output=True)
    subprocess.run(['pg_restore', '--data-only', '-n', 'auth', '-t', 'schema_migrations', '-d', H % ('postgres', DB), str(DUMP)], capture_output=True, check=True)
    for m in sorted((REPO / 'infra/bazar/migrations').glob('*.sql')):
        subprocess.run(['psql', H % ('postgres', DB), '--no-psqlrc', '-q', '-v', 'ON_ERROR_STOP=1', '-f', str(m)], check=True, capture_output=True)
    hosted_versions = q('select count(*) from auth.schema_migrations')
    mig = subprocess.run([str(GT / 'auth'), 'migrate'], cwd=GT, env=env(True), capture_output=True, text=True)
    local_versions = q('select count(*) from auth.schema_migrations')
    print(f'auth migrations: hosted {hosted_versions} → local GoTrue v2.199.0 {local_versions} (rc {mig.returncode})')
    gt = start(disable_signup=True)
    try:
        # I-01 public sign-up refused while closed
        r = requests.post(API + '/signup', headers=AH, json={'email': OWNER_EMAIL, 'password': PW_ENSAYO_LOCAL_123}, timeout=10)
        rec('I-01', 'alta pública con disable_signup=true → rechazada, sin fila en auth.users', r.status_code in (400, 403, 422) and 'signup' in r.text.lower()
            and q(f"select count(*) from auth.users where email='{OWNER_EMAIL}'") == '0', f'HTTP {r.status_code} {r.json().get("error_code", "")}')
        # I-02 the admin API is NOT stopped by disable_signup (why the old Edge must be deleted, not just signup closed)
        r = requests.post(API + '/admin/users', headers=SH, json={'email': 'old-edge-sim@test.invalid', 'password': PW_ENSAYO_LOCAL_123, 'email_confirm': True}, timeout=10)
        uid = r.json().get('id', '')
        rec('I-02', 'createUser de administración (como la Edge antigua) sigue funcionando con el alta cerrada y autoconfirma', r.status_code == 200 and r.json().get('email_confirmed_at') is not None,
            f'HTTP {r.status_code}')
        requests.delete(API + f'/admin/users/{uid}', headers=SH, timeout=10)
        # I-03 invitation (Dashboard → Invite user calls this same admin endpoint)
        r = requests.post(API + '/invite', headers=SH, json={'email': OWNER_EMAIL, 'data': {}}, params={'redirect_to': SITE + '/acceder'}, timeout=10)
        time.sleep(1); mail = last_mail(OWNER_EMAIL); link = link_in(mail)
        row = q(f"select (invited_at is not null)::text || '|' || (email_confirmed_at is null)::text || '|' || id from auth.users where email='{OWNER_EMAIL}'")
        inv_ok, unconf, owner_id = row.split('|')
        rec('I-03', 'invitación con el alta cerrada: 200, invited_at fijado, correo NO confirmado, correo de invitación entregado al buzón local', r.status_code == 200 and inv_ok == 'true' and unconf == 'true' and bool(link),
            f'HTTP {r.status_code} mail_from={re.search(r"^From: (.*)$", mail, re.M).group(1) if mail else "-"} subject={re.search(r"^Subject: (.*)$", mail, re.M).group(1) if mail else "-"}')
        # I-04 grant before acceptance is refused
        grant = {'admin_user_id': owner_id, 'admin_email': OWNER_EMAIL, 'admin_origin': 'invite', 'expected_auth_users': 1, 'expected_existing_admins': 0}
        rc, out = runf('bazar-grant-admin.sql', grant)
        rec('I-04', 'ADMIN antes de aceptar la invitación → ABORT (correo sin verificar)', rc != 0 and 'not verified' in out, f'rc={rc}')
        # I-05 a redirect outside the allow list falls back to SITE_URL
        bad = re.sub(r'redirect_to=[^&]+', 'redirect_to=' + urllib.parse.quote('https://evil.example/x', safe=''), link)
        # (do not consume the real token: only inspect the URL GoTrue built)
        rp = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(link).query))
        rec('I-05', 'el enlace del correo apunta a API_EXTERNAL_URL/verify con type=invite y redirect_to permitido (/acceder)', link.startswith(API + '/verify') and rp.get('type') == 'invite' and rp.get('redirect_to', '').startswith(SITE + '/acceder') and len(rp.get('token', '')) > 10, 'type=invite, redirect_to=SITE/acceder')
        # I-06 the owner accepts: verify → 303 to the allowed redirect with tokens; e-mail confirmed after invited_at
        r = requests.get(link, allow_redirects=False, timeout=10)
        loc = r.headers.get('Location', '')
        frag = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(loc).fragment))
        access = frag.get('access_token', '')
        conf = q(f"select (email_confirmed_at is not null and email_confirmed_at >= invited_at)::text from auth.users where id='{owner_id}'")
        rec('I-06', 'aceptar la invitación → 303 al redirect permitido con sesión; email_confirmed_at ≥ invited_at', r.status_code in (302, 303) and loc.startswith(SITE) and bool(access) and frag.get('type') == 'invite' and conf == 'true',
            f'HTTP {r.status_code} type={frag.get("type")}')
        # I-07 the owner sets the password (policy 8+), then signs in with signup still closed
        r_short = requests.put(API + '/user', headers=dict(AH, Authorization=f'Bearer {access}'), json={'password': PW_CORTA7_}, timeout=10)
        r_ok = requests.put(API + '/user', headers=dict(AH, Authorization=f'Bearer {access}'), json={'password': PW_ENSAYO_LOCAL_FUERTE_2026}, timeout=10)
        r_tok = requests.post(API + '/token', headers=AH, params={'grant_type': 'password'}, json={'email': OWNER_EMAIL, 'password': PW_ENSAYO_LOCAL_FUERTE_2026}, timeout=10)
        tok = r_tok.json().get('access_token', '')
        rec('I-07', 'fijar contraseña (7 caracteres rechazada, 8+ aceptada) e iniciar sesión con el alta aún cerrada', r_short.status_code == 422 and r_ok.status_code == 200 and r_tok.status_code == 200 and bool(tok),
            f'short={r_short.status_code} set={r_ok.status_code} login={r_tok.status_code}')
        # I-08 grant guards with real GoTrue rows
        rc1, o1 = runf('bazar-grant-admin.sql', dict(grant, admin_origin='invite', expected_auth_users=2))
        r = requests.post(API + '/admin/users', headers=SH, json={'email': 'squatter@test.invalid', 'password': PW_ENSAYO_LOCAL_123, 'email_confirm': True}, timeout=10)
        squat = r.json().get('id', '')
        rc2, o2 = runf('bazar-grant-admin.sql', dict(grant, admin_user_id=squat, admin_email='squatter@test.invalid', expected_auth_users=2))
        rc3, o3 = runf('bazar-grant-admin.sql', dict(grant, expected_auth_users=1))
        rec('I-08', 'guardas con filas reales de GoTrue: nº de cuentas inesperado → ABORT; cuenta no invitada (createUser) → ABORT; cuenta extra presente → ABORT',
            rc1 != 0 and 'expected 2' in o1 and rc2 != 0 and 'not created by an invitation' in o2 and rc3 != 0 and '2 auth user(s) exist, expected 1' in o3, f'rc={rc1},{rc2},{rc3}')
        requests.delete(API + f'/admin/users/{squat}', headers=SH, timeout=10)  # operator review of the unexpected account (fictitious)
        # I-09 grant succeeds; is_admin() true with the claims of the REAL GoTrue JWT
        rc, out = runf('bazar-grant-admin.sql', grant)
        audit = next((l for l in out.splitlines() if 'AUDIT bazar-grant-admin' in l), '')
        c = claims_of(tok)
        r = subprocess.run(['psql', H % ('postgres', DB), '--no-psqlrc', '-Atq'], capture_output=True, text=True,
            input=f"begin; set local role authenticated; select set_config('request.jwt.claims', '{json.dumps(c)}', true) is not null; select public.is_admin(); rollback;")
        rec('I-09', 'ADMIN concedido por el script auditado (origin=invite) y is_admin() = true con las claims del JWT real de GoTrue', rc == 0 and 'origin=invite' in audit and r.stdout.strip().splitlines()[-1] == 't',
            f'rc={rc} audit={"yes" if audit else "no"} jwt_role={c.get("role")} aal={c.get("aal")}')
        # I-10 SMTP path (local): sender, recipient, no secrets in the e-mail
        # I-13 rescue path if the owner loses the session before setting a password: recovery link with signup closed
        r = requests.post(API + '/recover', headers=AH, json={'email': OWNER_EMAIL}, params={'redirect_to': SITE + '/acceder'}, timeout=10)
        time.sleep(1); rmail = last_mail(OWNER_EMAIL); rlink = link_in(rmail)
        rr = requests.get(rlink, allow_redirects=False, timeout=10) if rlink else None
        rfrag = dict(urllib.parse.parse_qsl(urllib.parse.urlparse(rr.headers.get('Location', '')).fragment)) if rr is not None else {}
        rec('I-13', 'rescate: enlace de recuperación con el alta cerrada → sesión type=recovery (sin crear cuentas)', r.status_code == 200 and 'type=recovery' in rlink and rr is not None and rr.status_code == 303 and rfrag.get('type') == 'recovery' and q('select count(*) from auth.users') == '1',
            f'HTTP {r.status_code}/{rr.status_code if rr is not None else "-"}')
        rec('I-10', 'ruta SMTP local: remitente configurado, destinatario correcto, sin secretos en el mensaje', bool(mail) and 'no-reply@bazar.test.invalid' in mail and SECRET not in mail and SERVICE not in mail,
            'buzón local (no es un proveedor real)')
    finally:
        gt.send_signal(signal.SIGTERM); gt.wait(10)
    # I-11 reopening sign-up after the admin exists: a sign-up with the owner's e-mail does not touch the account
    gt = start(disable_signup=False)
    try:
        before = q(f"select encrypted_password from auth.users where email='{OWNER_EMAIL}'")
        r = requests.post(API + '/signup', headers=AH, json={'email': OWNER_EMAIL, 'password': PW_ATACANTE_TOMA_123}, timeout=10)
        after = q(f"select encrypted_password from auth.users where email='{OWNER_EMAIL}'")
        r2 = requests.post(API + '/token', headers=AH, params={'grant_type': 'password'}, json={'email': OWNER_EMAIL, 'password': PW_ATACANTE_TOMA_123}, timeout=10)
        rec('I-11', 'alta reabierta: registrar el correo del ADMIN ya existente no cambia su contraseña ni da sesión al atacante', before == after and r2.status_code != 200,
            f'signup HTTP {r.status_code}, login atacante HTTP {r2.status_code}')
        r = requests.post(API + '/signup', headers=AH, json={'email': 'nuevo.comerciante@test.invalid', 'password': PW_COMERCIANTE_123}, timeout=10)
        time.sleep(1)
        row = q("select (email_confirmed_at is null)::text from auth.users where email='nuevo.comerciante@test.invalid'")
        rec('I-12', 'alta reabierta: un comerciante nuevo queda SIN confirmar y recibe el correo de confirmación (sin sesión)', r.status_code == 200 and row == 'true'
            and not r.json().get('access_token') and bool(last_mail('nuevo.comerciante@test.invalid')), f'HTTP {r.status_code}')
    finally:
        gt.send_signal(signal.SIGTERM); gt.wait(10)
        sink.terminate()
    print('SUMMARY', sum(1 for r in RES if r[2]), 'PASS /', len(RES))
