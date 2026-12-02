"""Disposable PostgreSQL only. Never uses workspace/Supabase credentials."""
import os, subprocess, sys
from pathlib import Path
from urllib.parse import urlparse
url=os.environ.get('BAZAR_TEST_DATABASE_URL','')
u=urlparse(url)
if u.hostname not in ('localhost','127.0.0.1') or u.path!='/bazar_security_ci':
    raise SystemExit('BLOCKED: only localhost/bazar_security_ci is allowed')
root=Path(__file__).resolve().parents[1]
mode=sys.argv[1] if len(sys.argv)>1 else 'recovery'
def sql(path):
    subprocess.run(['psql',url,'--no-psqlrc','--set','ON_ERROR_STOP=1','--file',str(root/path)],check=True)
sql(Path('tests/sql/bootstrap.sql'))
sql(Path('infra/bazar/core-schema.sql'))
sql(Path('tests/sql/seed.sql'))
if mode=='baseline':sql(Path('tests/sql/baseline.sql'))
else:
    for path in sorted((root/'infra/bazar/migrations').glob('*.sql')):sql(path.relative_to(root))
    sql(Path('tests/sql/security.sql'))
