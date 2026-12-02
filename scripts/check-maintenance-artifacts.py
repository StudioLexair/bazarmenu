#!/usr/bin/env python3
"""Static checks for the maintenance pages of the recovery window (infra/maintenance/<pages-project>/).

The artifacts are uploaded manually to the Cloudflare Pages projects `bazarmenu` and `bazar-menu-oficial` during the
window (docs/BAZAR-FINAL-RECOVERY-RUNBOOK.md). They must be inert: no Pages Functions (they would keep proxying the old
API), no worker, no scripts, no external resources, no private endpoints, no keys/tokens, no e-mail addresses.

Usage:  python scripts/check-maintenance-artifacts.py            # check infra/maintenance/*
        python scripts/check-maintenance-artifacts.py --self-test  # prove every rule rejects a bad artifact
This proves properties of the files only. What Cloudflare actually serves is checked in the window (PENDIENTE DE VENTANA).
"""
import re, shutil, sys, tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / 'infra' / 'maintenance'
PROJECTS = ('bazarmenu', 'bazar-menu-oficial')
ALLOWED = {'index.html', '_headers', 'robots.txt'}
MAX_BYTES = 20_000
FORBIDDEN = [
    (r'<script\b', 'script tag'),
    (r'\bon[a-z]+\s*=', 'inline event handler'),
    (r'(?:src|href|action)\s*=\s*["\']?\s*(?:https?:)?//', 'external resource/link'),
    (r'@import|url\(\s*["\']?(?:https?:)?//', 'external CSS resource'),
    (r'supabase|/functions/v1|/rest/v1|/auth/v1|/api/', 'private endpoint'),
    (r'sb_(?:publishable|secret)_|service_role|anon[_-]?key|eyJ[A-Za-z0-9_-]{10,}', 'key or token'),
    (r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', 'e-mail address'),
    (r'(?i)password|contraseña\s*[:=]|secret\s*[:=]|token\s*[:=]', 'credential-like text'),
]


def check(project_dir: Path) -> list[str]:
    errors = []
    if not project_dir.is_dir():
        return [f'{project_dir.name}: missing directory']
    names = {p.relative_to(project_dir).as_posix() for p in project_dir.rglob('*')}
    for bad in ('functions', '_worker.js', '_routes.json', '404.html'):
        if any(n == bad or n.startswith(bad + '/') for n in names):
            errors.append(f'{project_dir.name}: forbidden entry {bad} (Functions/worker/404 would change routing)')
    extra = names - ALLOWED
    if extra:
        errors.append(f'{project_dir.name}: unexpected files {sorted(extra)} (allowed: {sorted(ALLOWED)})')
    for name in sorted(ALLOWED & names):
        text = (project_dir / name).read_text(encoding='utf-8')
        if len(text.encode()) > MAX_BYTES:
            errors.append(f'{project_dir.name}/{name}: larger than {MAX_BYTES} bytes')
        for pattern, label in FORBIDDEN:
            if name == '_headers' and label in ('external resource/link',):
                continue
            if re.search(pattern, text, re.I):
                errors.append(f'{project_dir.name}/{name}: {label} ({pattern})')
    html = (project_dir / 'index.html').read_text(encoding='utf-8') if 'index.html' in names else ''
    if 'noindex' not in html or 'mantenimiento' not in html.lower():
        errors.append(f'{project_dir.name}/index.html: must be the maintenance page with robots noindex')
    headers = (project_dir / '_headers').read_text(encoding='utf-8') if '_headers' in names else ''
    for needed in ('/*', 'Cache-Control: no-store', "default-src 'none'", 'X-Robots-Tag: noindex', "frame-ancestors 'none'"):
        if needed not in headers:
            errors.append(f'{project_dir.name}/_headers: missing {needed!r}')
    robots = (project_dir / 'robots.txt').read_text(encoding='utf-8') if 'robots.txt' in names else ''
    if 'Disallow: /' not in robots:
        errors.append(f'{project_dir.name}/robots.txt: must disallow everything')
    return errors


def self_test() -> None:
    mutations = {
        'functions dir': lambda d: (d / 'functions').mkdir() or (d / 'functions' / 'x.ts').write_text('export {}'),
        'worker': lambda d: (d / '_worker.js').write_text('export default {}'),
        'top-level 404': lambda d: (d / '404.html').write_text('x'),
        'script': lambda d: _append(d / 'index.html', '<script>alert(1)</script>'),
        'external css': lambda d: _append(d / 'index.html', '<link rel="stylesheet" href="https://cdn.example/x.css">'),
        'endpoint': lambda d: _append(d / 'index.html', 'https://abc.supabase.co/rest/v1/'),
        'jwt': lambda d: _append(d / 'index.html', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9'),
        'publishable key': lambda d: _append(d / 'index.html', 'sb_publishable_abc123'),
        'e-mail': lambda d: _append(d / 'index.html', 'contacto@example.com'),
        'no cache header': lambda d: (d / '_headers').write_text((d / '_headers').read_text().replace('no-store', 'public')),
        'spa bundle': lambda d: (d / 'assets').mkdir() or (d / 'assets' / 'index-abc.js').write_text('x'),
    }
    for label, mutate in mutations.items():
        with tempfile.TemporaryDirectory() as tmp:
            d = Path(tmp) / 'bazarmenu'
            shutil.copytree(ROOT / 'bazarmenu', d)
            assert not check(d), check(d)
            mutate(d)
            assert check(d), f'self-test: the checker accepted a bad artifact ({label})'
    print(f'PASS MNT-SELF checker rejects {len(mutations)} kinds of bad artifact')


def _append(path: Path, text: str) -> None:
    path.write_text(path.read_text() + text)


if __name__ == '__main__':
    if '--self-test' in sys.argv:
        self_test()
    failures = []
    for project in PROJECTS:
        errs = check(ROOT / project)
        failures += errs
        if not errs:
            print(f'PASS MNT-{project} static maintenance artifact: only {sorted(ALLOWED)}, no Functions/worker/scripts/external resources/endpoints/keys/e-mails, no-store + CSP none + noindex')
    if failures:
        print('\n'.join('FAIL ' + e for e in failures))
        sys.exit(1)
