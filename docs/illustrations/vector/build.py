"""Author/export the three ON-SET SVG studies and their self-contained preview data.

Run from any directory: python3 docs/illustrations/vector/build.py
No image model, raster tracing, external services or third-party packages are used.
"""
from pathlib import Path
import json
import sys
import hashlib
import re

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / 'assets/illustrations/between-takes-vector'
OUT.mkdir(parents=True, exist_ok=True)

PALETTES = {
    'light': dict(ink='#242321', paper='#FBFAF7', muted='#E5E1D9', detail='#8A857C', ground='#EAE6DF', amber='#E8A33D', green='#12845A', check='#FFFFFF'),
    'dark': dict(ink='#E8E4DB', paper='#242426', muted='#454448', detail='#A9A69F', ground='#242426', amber='#F0B23E', green='#34C38A', check='#10291F'),
}

# All coordinates are in a 256-unit square. Groups are actual editable objects,
# not raster images wrapped in SVG. The quiet ground shape is flat ink, no shadow.
SCENES = {
    'next-scene': {
        'name': 'Your next scene',
        'layers': ['ground', 'chair', 'chair-frame', 'chair-canvas', 'script'],
        'body': '''
  <g id="ground"><path d="M39 220 C76 214 180 214 217 220 C182 226 78 226 39 220Z" fill="{ground}"/></g>
  <g id="chair" transform="rotate(-4 131 136)">
    <g id="chair-frame" fill="none" stroke="{ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M78 57 L80 151 M176 56 L179 148"/>
      <path d="M80 144 L181 211 M177 143 L78 211"/>
      <path d="M89 154 L86 184 M169 154 L173 183"/>
      <path d="M73 211 L88 211 M172 211 L188 211"/>
      <path d="M64 119 L96 123 M161 119 L193 123"/>
      <path d="M69 121 L71 146 M187 123 L187 146"/>
    </g>
    <g id="chair-canvas" stroke="{ink}" stroke-width="3.5" stroke-linejoin="round">
      <path d="M79 66 Q128 75 177 64 L177 103 Q128 114 79 103Z" fill="{paper}"/>
      <path d="M72 143 Q128 153 187 142 L173 157 Q127 167 84 156Z" fill="{muted}"/>
      <path d="M160 69 L160 88 L167 84 L174 88 L174 66" fill="{amber}" stroke="none"/>
      <path d="M88 98 Q128 105 168 98" stroke="{detail}" stroke-width="2" fill="none"/>
    </g>
    <circle cx="130" cy="177" r="5.5" fill="{paper}" stroke="{ink}" stroke-width="3"/>
  </g>
  <g id="script" transform="rotate(9 190 197)" stroke-linejoin="round">
    <path d="M167 173 L210 173 L216 215 L171 215Z" fill="{muted}" stroke="{ink}" stroke-width="3.5"/>
    <path d="M162 168 L205 168 L210 209 L166 209Z" fill="{paper}" stroke="{ink}" stroke-width="3.5"/>
    <path d="M176 168 L176 176 L190 176 L190 168" fill="{amber}"/>
    <path d="M174 187 L196 187 M175 195 L190 195" fill="none" stroke="{detail}" stroke-width="3" stroke-linecap="round"/>
  </g>''',
    },
    'quiet-on-set': {
        'name': 'A conversation starts here',
        'layers': ['ground', 'radio-left', 'radio-right'],
        'body': '''
  <g id="ground"><path d="M34 220 C77 214 183 214 225 220 C180 226 78 226 34 220Z" fill="{ground}"/></g>
  <g id="radio-left" transform="rotate(9 91 194)" stroke="{ink}" stroke-linejoin="round">
    <rect x="60" y="39" width="11" height="60" rx="5.5" fill="{ink}" stroke="none"/>
    <path d="M99 89 V80 Q99 76 103 76 H114 Q118 76 118 80 V89" fill="{muted}" stroke-width="3.5"/>
    <path d="M52 101 Q52 88 65 88 H115 Q128 88 128 101 V195 Q128 211 112 211 H68 Q52 211 52 195Z" fill="{paper}" stroke-width="4"/>
    <rect x="64" y="106" width="52" height="37" rx="8" fill="{muted}" stroke="none"/>
    <path d="M72 157 H108 M72 168 H108 M72 179 H99" fill="none" stroke-width="4" stroke-linecap="round"/>
    <rect x="45" y="113" width="11" height="28" rx="4" fill="{amber}" stroke-width="3"/>
    <circle cx="91" cy="196" r="3" fill="{detail}" stroke="none"/>
  </g>
  <g id="radio-right" transform="rotate(-9 168 195)" stroke-linejoin="round">
    <rect x="180" y="54" width="11" height="53" rx="5.5" fill="{ink}"/>
    <path d="M142 101 V93 Q142 89 146 89 H156 Q160 89 160 93 V101" fill="{muted}" stroke="{ink}" stroke-width="3.5"/>
    <path d="M134 115 Q134 101 148 101 H191 Q205 101 205 115 V196 Q205 211 190 211 H149 Q134 211 134 196Z" fill="{ink}"/>
    <rect x="145" y="117" width="49" height="33" rx="7" fill="{paper}"/>
    <path d="M151 164 H187 M151 175 H187 M151 186 H178" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round"/>
    <rect x="201" y="123" width="10" height="24" rx="4" fill="{muted}" stroke="{ink}" stroke-width="3"/>
  </g>''',
    },
    'booked': {
        'name': 'You’re on the call sheet',
        'layers': ['ground', 'call-sheet', 'slate', 'slate-body', 'clapper-arm', 'hinge', 'confirmation'],
        'origins': {'clapper-arm': [55, 103], 'confirmation': [202, 198]},
        'body': '''
  <g id="ground"><path d="M32 222 C75 215 186 215 229 222 C183 228 76 228 32 222Z" fill="{ground}"/></g>
  <g id="call-sheet" transform="rotate(8 158 126)" stroke-linejoin="round">
    <path d="M107 45 H190 L207 62 V183 Q207 191 199 191 H107 Q100 191 100 184 V52 Q100 45 107 45Z" fill="{paper}" stroke="{ink}" stroke-width="3.5"/>
    <path d="M190 45 V62 H207" fill="{muted}" stroke="{ink}" stroke-width="3"/>
    <path d="M117 72 H174 M117 83 H159" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
    <rect x="126" y="39" width="39" height="12" rx="4" fill="{amber}"/>
  </g>
  <g id="slate" transform="rotate(-6 125 154)">
    <g id="slate-body">
      <path d="M45 111 H203 V199 Q203 210 192 210 H56 Q45 210 45 199Z" fill="{ink}"/>
      <path d="M61 143 H186 M61 165 H186 M142 143 V190" fill="none" stroke="{paper}" stroke-width="2.5" opacity=".6"/>
      <path d="M62 154 H105 M62 179 H121 M153 179 H180" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g id="clapper-arm">
      <rect x="45" y="87" width="158" height="25" rx="6" fill="{ink}"/>
      <path d="M73 89 H90 L76 110 H59Z M109 89 H126 L112 110 H95Z M145 89 H162 L148 110 H131Z M181 89 H198 L184 110 H167Z" fill="{paper}"/>
    </g>
    <g id="hinge"><circle cx="55" cy="103" r="7" fill="{amber}"/><circle cx="55" cy="103" r="2.5" fill="{ink}"/></g>
  </g>
  <g id="confirmation">
    <circle cx="202" cy="198" r="25" fill="{paper}"/>
    <circle cx="202" cy="198" r="20" fill="{green}"/>
    <path d="M192 198 L199 205 L212 191" fill="none" stroke="{check}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
  </g>''',
    },
}

exported = {}
manifest = {'family': 'Between takes / vector edition', 'date': '2026-11-15',
            'authoring': 'Original hand-authored SVG; no Recraft or Rive generation',
            'viewBox': [0, 0, 256, 256], 'palettes': PALETTES,
            'status': 'Still SVG artwork integrated into mobile empty Projects, empty All messages and ACCEPTED booking detail; motion remains a browser study',
            'assets': [],
            'motion': {'easing': 'cubic-bezier(0.23, 1, 0.32, 1)',
                       'empty': 'Still by default; optional 200ms one-time first-use settle',
                       'booked': 'clapper-arm -12deg to 0deg / 280ms; confirmation .94 to 1 and opacity .5 to 1 / 160ms with 120ms delay',
                       'reduceMotion': 'Final still frame immediately',
                       'trigger': 'Explicit preview button; production booking motion requires confirmed ACCEPTED state'}}

for key, scene in SCENES.items():
    exported[key] = {}
    for theme, palette in PALETTES.items():
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" fill="none">\n'
               f'  <title>{scene["name"]}</title>\n' + scene['body'].format(**palette) + '\n</svg>\n')
        filename = f'{key}-{theme}.svg'
        (OUT / filename).write_text(svg)
        exported[key][theme] = svg
        manifest['assets'].append({'id': key, 'theme': theme, 'name': scene['name'],
                                   'file': str((OUT / filename).relative_to(ROOT)),
                                   'bytes': len(svg.encode()), 'layers': scene['layers'],
                                   'origins': scene.get('origins', {}),
                                   'sha256': hashlib.sha256(svg.encode()).hexdigest()})

(OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
(Path(__file__).parent / 'artwork.js').write_text('// Generated by build.py. Named SVG layers are preserved.\nwindow.ONSET_ART = ' + json.dumps(exported, ensure_ascii=False) + ';\n')
# Native SVG's XML parser only needs drawing elements. Accessibility copy lives
# in the surrounding localized UI; the illustration wrapper is decorative.
native = {key: {theme: re.sub(r'\s*<title>.*?</title>', '', svg)
                for theme, svg in appearances.items()}
          for key, appearances in exported.items()}
(ROOT / 'src/design/illustrations/state-artwork.generated.ts').write_text(
    '// Generated by docs/illustrations/vector/build.py. Do not edit by hand.\n'
    '// Approved SVG paths; local strings keep empty/error UI independent of asset loading.\n'
    'export const stateArtwork = ' + json.dumps(native, ensure_ascii=False, indent=2) + ' as const;\n'
)
print(f'Exported {len(manifest["assets"])} SVGs, {sum(x["bytes"] for x in manifest["assets"]):,} bytes total.')

# ---------------------------------------------------------------------------
# Page spot illustrations (production round 2, decision 11): same square, same
# palettes, hand-authored in page_scenes.py. Written beside the state scenes,
# never into their files, so the state outputs above stay byte-identical.
# ---------------------------------------------------------------------------
sys.dont_write_bytecode = True  # keep docs/ free of __pycache__
from page_scenes import PAGE_SCENES  # noqa: E402  sibling module next to this script
from page_gallery import render_gallery  # noqa: E402

PAGE_OUT = OUT / 'page'
PAGE_OUT.mkdir(exist_ok=True)
# Green and its check colour belong only to a confirmed booking.
PAGE_COLOURS = {c.upper() for p in PALETTES.values() for name, c in p.items() if name not in ('green', 'check')}
inventory = json.loads((ROOT / 'docs/illustrations/page-inventory.json').read_text())

page_exported = {}
page_manifest = {'family': 'Between takes / page edition', 'date': '2026-11-24',
                 'authoring': 'Original hand-authored SVG (docs/illustrations/vector/page_scenes.py); no image model or tracing',
                 'viewBox': [0, 0, 256, 256], 'palettes': PALETTES,
                 'status': 'Still artwork for PageIllustration; placement per docs/illustrations/page-inventory.json',
                 'assets': []}

for key, scene in PAGE_SCENES.items():
    page_exported[key] = {}
    for theme, palette in PALETTES.items():
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256" fill="none">\n'
               f'  <title>{scene["name"]}</title>\n' + scene['body'].format(**palette) + '\n</svg>\n')
        stray = {c.upper() for c in re.findall(r'#[0-9A-Fa-f]{6}', svg)} - PAGE_COLOURS
        if stray or '<text' in svg or '<image' in svg:
            raise SystemExit(f'{key}-{theme}: off-palette colours {sorted(stray)} or text/raster content')
        filename = f'{key}-{theme}.svg'
        (PAGE_OUT / filename).write_text(svg)
        page_exported[key][theme] = svg
        page_manifest['assets'].append({'id': key, 'theme': theme, 'name': scene['name'],
                                        'file': str((PAGE_OUT / filename).relative_to(ROOT)),
                                        'bytes': len(svg.encode()), 'layers': scene['layers'],
                                        'sha256': hashlib.sha256(svg.encode()).hexdigest()})

used_kinds = set()
for page in inventory['pages']:
    used_kinds.update([page['kind']] if page.get('kind') else page['kinds'].values())
if used_kinds != set(PAGE_SCENES):
    raise SystemExit(f'Inventory and scenes disagree: missing art {sorted(used_kinds - set(PAGE_SCENES))}, '
                     f'unused art {sorted(set(PAGE_SCENES) - used_kinds)}')

(PAGE_OUT / 'manifest.json').write_text(json.dumps(page_manifest, ensure_ascii=False, indent=2) + '\n')
# The bundled strings drop the title (localized UI carries meaning) and the
# indentation between tags; the SVG files keep both for editing.
page_native = {key: {theme: re.sub(r'>\s+<', '><', re.sub(r'\s*<title>.*?</title>', '', svg)).strip()
                     for theme, svg in appearances.items()}
               for key, appearances in page_exported.items()}
(ROOT / 'src/design/illustrations/page-artwork.generated.ts').write_text(
    '// Generated by docs/illustrations/vector/build.py. Do not edit by hand.\n'
    '// Page spot illustrations (decision 11); placement lives in docs/illustrations/page-inventory.json.\n'
    'export const pageArtwork = ' + json.dumps(page_native, ensure_ascii=False, indent=2) + ' as const;\n'
)
locales = ROOT / 'src/i18n/locales'
(ROOT / 'docs/illustrations/page-gallery.html').write_text(render_gallery(
    page_exported, exported, PAGE_SCENES, inventory,
    json.loads((locales / 'en.json').read_text()), json.loads((locales / 'ar.json').read_text())))
print(f'Exported {len(page_manifest["assets"])} page SVGs, '
      f'{sum(x["bytes"] for x in page_manifest["assets"]):,} bytes total, for {len(inventory["pages"])} pages.')
