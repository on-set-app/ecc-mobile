"""Self-contained review page for the Between takes page illustrations.

Called by build.py; writes nothing itself. Every artwork is embedded once as an
SVG <symbol> per theme and reused with <use>, so the page opens offline.
"""
import html
import re

# The steps of each flow, in order, so the set reads as moving through a shoot.
FLOWS = [
    ('Sign-up', ['spotlight', 'prop-trunk', 'stage-door', 'envelope', 'two-passes']),
    ('Talent onboarding', ['comp-card', 'stills-camera', 'crew-pass']),
    ('Producer onboarding', ['megaphone', 'director-chair', 'slate-open']),
    ('Create a project', ['script', 'call-sheet', 'costume-rail', 'costume-tag', 'slate-open', 'film-reel']),
]

# Placement studies: (kind, align, locale key for title, subtitle key, page label)
MOCKS = [
    ('spotlight', 'start', 'funnel.cats.title', 'funnel.cats.sub', 'Sign-up, step 1'),
    ('script', 'start', 'projects.new.title', 'projects.new.subtitle', 'New project, step 1'),
    ('stills-camera', 'start', 'wizard.photos.title', 'wizard.photos.sub', 'Talent onboarding, step 2'),
    ('film-reel', 'center', 'projects.submitted.title', 'projects.submitted.body', 'Project sent'),
]

TREATMENT_LABEL = {'include': 'Add', 'replace-existing-art': 'Replace art', 'optional': 'Optional'}
# Where the page stands in the app (W4b placement pass).
STATUS_LABEL = {'placed': 'Placed', 'deferred-to-follow-up': 'Follow-up', 'skipped': 'Skipped'}


def _lookup(messages, key):
    node = messages
    for part in key.split('.'):
        node = node[part]
    return node


def _symbol(symbol_id, svg):
    inner = re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)
    inner = re.sub(r'\s*<title>.*?</title>', '', inner)
    inner = re.sub(r' id="[^"]+"', '', inner)  # ids repeat across scenes
    return f'<symbol id="{symbol_id}" viewBox="0 0 256 256">{inner.strip()}</symbol>'


def _art(kind, size, cls='art'):
    return (f'<span class="{cls}" style="--s:{size}px" aria-hidden="true">'
            f'<svg class="l"><use href="#{kind}-light"/></svg>'
            f'<svg class="d"><use href="#{kind}-dark"/></svg></span>')


def _fixed(kind, theme, size):
    return f'<svg class="fixed" style="max-width:{size}px" aria-hidden="true"><use href="#{kind}-{theme}"/></svg>'


def render_gallery(page_art, state_art, scenes, inventory, en, ar):
    """Return the gallery HTML. page_art/state_art: {kind: {theme: svg}}."""
    symbols = ''.join(_symbol(f'{k}-{t}', svg)
                      for art in (page_art, state_art)
                      for k, themes in art.items() for t, svg in themes.items())

    used_by = {k: [] for k in page_art}
    for page in inventory['pages']:
        for kind in ([page['kind']] if page.get('kind') else list(page.get('kinds', {}).values())):
            used_by[kind].append(page['route'])

    cards = []
    for kind in page_art:
        routes = ''.join(f'<li>{html.escape(r)}</li>' for r in used_by[kind])
        cards.append(f'''<article class="card">
  <div class="tiles"><div class="tile paper">{_fixed(kind, 'light', 128)}</div><div class="tile night">{_fixed(kind, 'dark', 128)}</div></div>
  <div class="small"><div class="tile paper">{_fixed(kind, 'light', 72)}</div><div class="tile night">{_fixed(kind, 'dark', 72)}</div></div>
  <h3>{html.escape(scenes[kind]['name'])}</h3><code>{kind}</code>
  <ul class="routes">{routes}</ul></article>''')

    family = ''.join(f'<figure>{_art(k, 120)}<figcaption>{k}{" (state)" if k in state_art else ""}</figcaption></figure>'
                     for k in ['next-scene', 'quiet-on-set', 'booked', 'script', 'call-sheet', 'crew-pass', 'walkie', 'film-reel'])

    flows = []
    for title, kinds in FLOWS:
        steps = '<span class="arrow" aria-hidden="true">→</span>'.join(
            f'<figure>{_art(k, 88)}<figcaption>{k}</figcaption></figure>' for k in kinds)
        flows.append(f'<div class="flow"><h3>{title}</h3><div class="steps">{steps}</div></div>')

    mocks = []
    for kind, align, title_key, sub_key, label in MOCKS:
        for lang, messages in (('en', en), ('ar', ar)):
            direction = 'rtl' if lang == 'ar' else 'ltr'
            mocks.append(f'''<figure class="mock-wrap"><div class="phone {align}" lang="{lang}" dir="{direction}">
  <div class="bar"></div>{_art(kind, 88)}
  <p class="t1">{html.escape(_lookup(messages, title_key))}</p><p class="sub">{html.escape(_lookup(messages, sub_key))}</p>
  <div class="ghost"></div><div class="ghost short"></div></div><figcaption>{label} · {lang.upper()}</figcaption></figure>''')

    rows = []
    for page in inventory['pages']:
        kinds = [page['kind']] if page.get('kind') else list(page['kinds'].values())
        thumbs = ''.join(_art(k, 44) for k in kinds)
        rows.append(f'''<tr><td>{thumbs}</td><td><strong>{html.escape(page['route'])}</strong><br><span class="note">{html.escape(page.get('step') or page['flow'])}</span></td>
<td><code>{" · ".join(kinds)}</code></td><td><span class="pill {page['treatment']}">{TREATMENT_LABEL[page['treatment']]}</span><br><span class="note">{STATUS_LABEL[page['status']]}</span></td><td class="note">{html.escape(page['placement'])}</td></tr>''')
    excluded = ''.join(f'<li><strong>{html.escape(x["route"])}</strong> — {html.escape(x["reason"])}</li>' for x in inventory['excluded'])

    kinds_count = len(page_art)
    pages_count = len(inventory['pages'])
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page illustrations</title>
<!-- Generated by docs/illustrations/vector/build.py. Do not edit by hand. -->
<style>
:root{{color-scheme:light;--bg:#F6F5F3;--surface:#FFFFFF;--ink:#121212;--secondary:#5A5650;--border:#E4E2DE;--amber:#E8A33D;--focus:#8A5600}}
:root[data-theme=dark]{{color-scheme:dark;--bg:#0C0C0D;--surface:#18181A;--ink:#F2F1EE;--secondary:#A9A6A0;--border:#2B2B2F;--amber:#F0B23E;--focus:#F0B23E}}
*{{box-sizing:border-box}}
body{{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif}}
main{{max-width:1240px;margin:auto;padding:24px 16px 72px}}
@media (min-width:720px){{main{{padding:32px 40px 80px}}}}
header{{display:flex;justify-content:space-between;align-items:center;gap:16px;padding-bottom:18px;border-bottom:1px solid var(--border)}}
.wordmark{{font-weight:600;font-size:22px;letter-spacing:-.6px}}.wordmark span{{color:var(--focus)}}
.toggle{{display:flex;border:1px solid var(--border);border-radius:12px;overflow:hidden}}
.toggle button{{font:inherit;font-size:14px;border:0;background:transparent;color:var(--secondary);padding:10px 16px;min-height:44px;cursor:pointer}}
.toggle button[aria-pressed=true]{{background:var(--ink);color:var(--bg)}}
button:focus-visible{{outline:3px solid var(--focus);outline-offset:-3px}}
h1{{font-size:clamp(36px,6vw,64px);line-height:1.05;letter-spacing:-.03em;margin:40px 0 14px;font-weight:600}}
h2{{font-size:24px;margin:64px 0 6px;font-weight:600}}h3{{font-size:16px;margin:10px 0 2px;font-weight:600}}
.intro{{font-size:19px;color:var(--secondary);max-width:62ch;margin:0}}.lead{{color:var(--secondary);max-width:70ch;margin:0 0 22px}}
.note{{color:var(--secondary);font-size:13px}}code{{font:12px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--secondary)}}
.stats{{display:flex;gap:28px;margin:26px 0 0;flex-wrap:wrap}}.stats b{{display:block;font-size:34px;line-height:1;font-weight:600}}.stats span{{color:var(--secondary);font-size:14px}}
.art{{display:inline-block;width:var(--s);height:var(--s);flex:none}}.art svg{{width:100%;height:100%}}
.art .d,:root[data-theme=dark] .art .l{{display:none}}:root[data-theme=dark] .art .d{{display:block}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}}
.card{{background:var(--surface);border:1px solid var(--border);border-radius:18px;padding:12px 12px 16px}}
.tiles,.small{{display:grid;grid-template-columns:1fr 1fr;gap:6px}}.small{{margin-top:6px}}
.tile{{border-radius:12px;display:flex;align-items:center;justify-content:center;padding:6px}}.paper{{background:#F6F5F3}}.night{{background:#121212}}
.fixed{{display:block;width:100%;height:auto;aspect-ratio:1}}.tile{{min-width:0}}.routes{{margin:8px 0 0;padding:0;list-style:none;font-size:13px;color:var(--secondary)}}.routes li::before{{content:"· "}}
.family{{display:flex;flex-wrap:wrap;gap:12px 22px;align-items:end}}figure{{margin:0;text-align:center}}figcaption{{font-size:12px;color:var(--secondary)}}
.flow{{border-top:1px solid var(--border);padding:12px 0 18px}}.steps{{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px}}.arrow{{color:var(--secondary);font-size:20px}}
.mocks{{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:18px}}
.phone{{background:var(--bg);border:1px solid var(--border);border-radius:28px;padding:16px 18px 22px;min-height:380px;display:flex;flex-direction:column;align-items:flex-start;gap:8px;text-align:start}}
.phone.center{{align-items:center;text-align:center;justify-content:center}}.phone[dir=rtl]{{font-family:"IBM Plex Sans Arabic","Noto Sans Arabic",system-ui,sans-serif}}
.bar{{width:100%;height:30px;border-bottom:1px solid var(--border);margin-bottom:14px}}.phone.center .bar{{display:none}}
.t1{{font-size:24px;line-height:1.2;font-weight:600;margin:6px 0 0}}.sub{{margin:0;color:var(--secondary);font-size:14px}}
.ghost{{width:100%;height:44px;border-radius:12px;background:var(--surface);border:1px solid var(--border);margin-top:14px}}.ghost.short{{width:60%;margin-top:0}}.phone.center .ghost{{display:none}}
.table-wrap{{overflow-x:auto;border:1px solid var(--border);border-radius:16px;background:var(--surface)}}
table{{border-collapse:collapse;width:100%;min-width:780px;font-size:14px}}td{{padding:10px 12px;border-top:1px solid var(--border);vertical-align:top}}tr:first-child td{{border-top:0}}
td:first-child{{white-space:nowrap}}
.pill{{display:inline-block;font-size:12px;border-radius:99px;padding:2px 10px;border:1px solid var(--border);white-space:nowrap}}.pill.replace-existing-art{{border-color:var(--amber)}}.pill.optional{{color:var(--secondary);border-style:dashed}}
ul.excluded{{columns:2 320px;font-size:14px;color:var(--secondary)}}
</style>
</head>
<body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true">{symbols}</svg>
<main>
<header><div class="wordmark">ON<span>–</span>SET</div>
<div class="toggle" role="group" aria-label="Appearance"><button type="button" data-set="light">Light</button><button type="button" data-set="dark">Dark</button></div></header>
<h1>Every page gets a scene.</h1>
<p class="intro">New Between takes spot illustrations for the top of every flow step and form page, drawn to match the three originals. Each flow moves through a shoot, from the script to the wrapped reel.</p>
<div class="stats"><div><b>{kinds_count}</b><span>new illustrations</span></div><div><b>{pages_count}</b><span>pages in the inventory</span></div><div><b>88 pt</b><span>default size, 72 on small screens</span></div></div>

<h2>Contact sheet</h2>
<p class="lead">Each illustration on paper (#F6F5F3) and near-black (#121212), at 128 and 72 px. Under each are the pages that use it.</p>
<div class="grid">{''.join(cards)}</div>

<h2>Next to the originals</h2>
<p class="lead">The three existing state illustrations (marked “state”) beside new page illustrations, at the same size. They should read as one family.</p>
<div class="family">{family}</div>

<h2>Flows</h2>
<p class="lead">Wizard steps use related objects, so moving forward feels like moving through a shoot.</p>
{''.join(flows)}

<h2>In place</h2>
<p class="lead">At 88 pt above the page title, start-aligned (it sits on the right in Arabic but is never mirrored). Centred on centred status pages.</p>
<div class="mocks">{''.join(mocks)}</div>

<h2>Every page</h2>
<p class="lead">From <code>docs/illustrations/page-inventory.json</code>. “Replace art” swaps existing decoration instead of stacking a second one. “Optional” pages already lead with the person’s own photo or are object detail pages.</p>
<div class="table-wrap"><table>{''.join(rows)}</table></div>
<h2>No illustration</h2>
<ul class="excluded">{excluded}</ul>
</main>
<script>
(function () {{
  var root = document.documentElement;
  var buttons = document.querySelectorAll('[data-set]');
  function apply(theme) {{
    root.setAttribute('data-theme', theme);
    buttons.forEach(function (b) {{ b.setAttribute('aria-pressed', String(b.dataset.set === theme)); }});
  }}
  var stored = null;
  try {{ stored = localStorage.getItem('page-gallery-theme'); }} catch (e) {{}}
  apply(stored || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  buttons.forEach(function (b) {{
    b.addEventListener('click', function () {{
      apply(b.dataset.set);
      try {{ localStorage.setItem('page-gallery-theme', b.dataset.set); }} catch (e) {{}}
    }});
  }});
}})();
</script>
</body>
</html>
'''
