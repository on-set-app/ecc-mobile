"""Render docs/illustrations/page-contact-sheet.png from the exported page SVGs.

Run after build.py: python3 docs/illustrations/vector/contact_sheet.py
Needs a local Chrome / Chromium for the headless screenshot; nothing is fetched.
Each card shows the light variant on paper (#F6F5F3) and the dark variant on
near-black (#121212); the three state illustrations close the sheet for scale.
"""
from pathlib import Path
import base64
import html
import json
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[3]
VECTORS = ROOT / 'assets/illustrations/between-takes-vector'
OUT = ROOT / 'docs/illustrations/page-contact-sheet.png'
COLUMNS = 8
TILE = 112
SCALE = 2
# Headless Chrome's viewport is shorter than --window-size by its (hidden) window chrome.
WINDOW_CHROME = 100


def data_uri(path: Path) -> str:
    return 'data:image/svg+xml;base64,' + base64.b64encode(path.read_bytes()).decode()


def card(directory: Path, kind: str, name: str, tag: str = '') -> str:
    light, dark = data_uri(directory / f'{kind}-light.svg'), data_uri(directory / f'{kind}-dark.svg')
    return (f'<div class="card"><div class="tiles"><img class="p" src="{light}"><img class="n" src="{dark}"></div>'
            f'<div class="label"><b>{html.escape(kind)}</b>{tag}<span>{html.escape(name)}</span></div></div>')


def main() -> None:
    browser = next((b for b in ('google-chrome', 'chromium', 'chromium-browser') if shutil.which(b)), None)
    if browser is None:
        sys.exit('contact_sheet.py needs google-chrome or chromium on PATH')

    page_manifest = json.loads((VECTORS / 'page/manifest.json').read_text())
    state_manifest = json.loads((VECTORS / 'manifest.json').read_text())
    pages = [(a['id'], a['name']) for a in page_manifest['assets'] if a['theme'] == 'light']
    states = [(a['id'], a['name']) for a in state_manifest['assets'] if a['theme'] == 'light']
    cards = [card(VECTORS / 'page', k, n) for k, n in pages]
    cards += [card(VECTORS, k, n, '<i>state</i>') for k, n in states]

    rows = -(-len(cards) // COLUMNS)
    card_w, card_h = 2 * TILE + 20, TILE + 58
    width, height = COLUMNS * card_w + (COLUMNS - 1) * 10 + 48, rows * card_h + (rows - 1) * 10 + 96
    page = f'''<!doctype html><meta charset="utf-8"><style>
body{{margin:0;background:#EEEDEA;font:12px/1.3 "IBM Plex Sans",system-ui,sans-serif;color:#121212}}
.wrap{{padding:20px 24px}}h1{{font-size:18px;margin:0 0 4px;font-weight:600}}p{{margin:0 0 14px;color:#5A5650}}
.grid{{display:grid;grid-template-columns:repeat({COLUMNS},{card_w}px);gap:10px}}
.card{{background:#fff;border-radius:12px;padding:6px;height:{card_h - 12}px}}.tiles{{display:flex;gap:4px}}
img{{width:{TILE}px;height:{TILE}px;border-radius:8px;display:block}}.p{{background:#F6F5F3}}.n{{background:#121212}}
.label{{padding:5px 2px 0}}.label b{{font-weight:600}}.label span{{display:block;color:#5A5650}}
i{{font-style:normal;margin-left:6px;padding:0 6px;border-radius:9px;background:#EEEDEA;color:#5A5650}}
</style><div class="wrap"><h1>Between takes: page illustrations ({len(pages)})</h1>
<p>Light on paper, dark on near-black, 112 px. The last {len(states)} are the existing state illustrations, for comparison.</p>
<div class="grid">{''.join(cards)}</div></div>'''

    with tempfile.TemporaryDirectory() as tmp:
        sheet = Path(tmp) / 'sheet.html'
        sheet.write_text(page)
        subprocess.run([browser, '--headless=new', '--disable-gpu', '--hide-scrollbars',
                        f'--force-device-scale-factor={SCALE}', f'--window-size={width},{height + WINDOW_CHROME}',
                        f'--screenshot={OUT}', sheet.as_uri()],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    print(f'Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
