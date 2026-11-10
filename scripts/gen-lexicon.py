# Copia supabase/functions/telegram-agent/lexicon.json dentro de index.ts (entre los marcadores).
# Así el léxico se edita en un solo archivo JSON y la función lo lleva embebido (un solo archivo de despliegue).
import json, re, pathlib
root = pathlib.Path(__file__).resolve().parents[1] / 'supabase' / 'functions' / 'telegram-agent'
lex = json.loads((root / 'lexicon.json').read_text(encoding='utf-8'))
body = json.dumps({k: v for k, v in lex.items() if k != 'note'}, ensure_ascii=False, indent=2)
src = (root / 'index.ts').read_text(encoding='utf-8')
block = f"// LEXICON_START (generado por scripts/gen-lexicon.py; no editar a mano)\nconst LEXICON = {body} as const;\n// LEXICON_END"
new, n = re.subn(r"// LEXICON_START.*?// LEXICON_END", lambda m: block, src, flags=re.S)
if n == 0:
    new = src.replace("// ---------- utilidades ----------", block + "\n\n// ---------- utilidades ----------", 1)
(root / 'index.ts').write_text(new, encoding='utf-8')
print('léxico embebido:', sum(len(c.get('terms', [])) + len(c.get('phrases', [])) for c in lex['categories'].values()), 'entradas')
