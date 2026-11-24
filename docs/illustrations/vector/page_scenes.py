"""Between takes page spot illustrations (production round 2, decision 11).

Hand-authored SVG bodies in the same 256-unit square and palette tokens as the
state scenes in build.py. Page art is smaller on screen (~88pt) than state art
(~144pt), so shapes are broader and the detail lines that carry meaning are at
least 3.5 units wide.
"""

GROUND = '<g id="ground"><path d="M40 220 C78 214 178 214 216 220 C180 226 76 226 40 220Z" fill="{ground}"/></g>'

# Reused bits ---------------------------------------------------------------
PENCIL = '''
  <g id="pencil" transform="{transform}" stroke-linejoin="round">
    <rect x="0" y="0" width="13" height="16" rx="3" fill="{muted}" stroke="{ink}" stroke-width="3"/>
    <rect x="12" y="0" width="56" height="16" fill="{ink}"/>
    <path d="M68 0 L90 8 L68 16Z" fill="{paper}" stroke="{ink}" stroke-width="3"/>
    <path d="M83 5.5 L90 8 L83 10.5Z" fill="{ink}"/>
  </g>'''


def pencil(transform):
    # Literal braces for the palette are kept; only the transform is filled.
    return PENCIL.replace('{transform}', transform)


PAGE_SCENES = {
    # --- Sign-up and sign-in -------------------------------------------------
    'stage-door': {
        'name': 'Through the stage door',
        'layers': ['ground', 'lamp', 'frame', 'door'],
        'body': GROUND + '''
  <g id="lamp">
    <path d="M112 62 Q112 44 128 44 Q144 44 144 62Z" fill="{amber}"/>
    <rect x="104" y="60" width="48" height="12" rx="4" fill="{ink}"/>
  </g>
  <g id="frame" stroke="{ink}" stroke-linejoin="round">
    <path d="M78 218 V74 H182 V218Z" fill="{muted}" stroke-width="4"/>
    <path d="M92 218 V88 H168 V218Z" fill="{ink}"/>
  </g>
  <g id="door" stroke="{ink}" stroke-linejoin="round">
    <path d="M92 88 L54 76 V226 L92 218Z" fill="{paper}" stroke-width="4"/>
    <path d="M64 96 L82 101 V148 L64 145Z M64 162 L82 164 V204 L64 207Z" fill="{muted}" stroke-width="3"/>
    <rect x="72" y="150" width="8" height="14" rx="3" fill="{ink}" stroke="none"/>
  </g>''',
    },
    'envelope': {
        'name': 'A code in the post',
        'layers': ['ground', 'flap', 'back', 'code-card', 'pocket', 'seal'],
        'body': GROUND + '''
  <g id="envelope" stroke="{ink}" stroke-linejoin="round">
    <path id="flap" d="M54 108 L128 52 L202 108Z" fill="{muted}" stroke-width="3.5"/>
    <path id="back" d="M54 108 H202 V204 Q202 212 194 212 H62 Q54 212 54 204Z" fill="{muted}" stroke-width="4"/>
    <g id="code-card" transform="rotate(-4 128 110)">
      <rect x="78" y="62" width="100" height="92" rx="7" fill="{paper}" stroke-width="3.5"/>
      <path d="M96 100 H108 M122 100 H134 M148 100 H160" fill="none" stroke-width="6" stroke-linecap="round"/>
    </g>
    <path id="pocket" d="M54 116 L128 164 L202 116 V204 Q202 212 194 212 H62 Q54 212 54 204Z" fill="{paper}" stroke-width="4"/>
    <circle id="seal" cx="128" cy="164" r="12" fill="{amber}" stroke="none"/>
  </g>''',
    },
    'spotlight': {
        'name': 'Your craft in the light',
        'layers': ['ground', 'stand', 'yoke', 'lamp'],
        'body': GROUND + '''
  <g id="stand" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M128 136 V194"/>
    <path d="M128 190 L92 216 M128 190 L164 216 M128 190 V216"/>
  </g>
  <g id="yoke" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M98 108 V138 H158 V108"/>
  </g>
  <g id="lamp" transform="rotate(-16 128 100)" stroke-linejoin="round">
    <path d="M76 82 H64 V118 H76" fill="{muted}" stroke="{ink}" stroke-width="4"/>
    <rect x="74" y="66" width="98" height="68" rx="14" fill="{ink}"/>
    <path d="M98 76 V124 M114 76 V124 M130 76 V124" fill="none" stroke="{paper}" stroke-width="3" stroke-linecap="round" opacity=".6"/>
    <ellipse cx="174" cy="100" rx="15" ry="38" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <ellipse cx="176" cy="100" rx="7" ry="24" fill="{amber}"/>
  </g>''',
    },
    'prop-trunk': {
        'name': 'Tricks of the trade',
        'layers': ['ground', 'lid', 'hat', 'cane', 'trunk'],
        'body': GROUND + '''
  <path id="lid" d="M60 130 L74 90 H198 L196 130Z" fill="{muted}" stroke="{ink}" stroke-width="4" stroke-linejoin="round"/>
  <g id="hat" transform="rotate(-10 106 112)">
    <path d="M86 112 V74 Q86 66 94 66 H118 Q126 66 126 74 V112Z" fill="{ink}"/>
    <rect x="86" y="96" width="40" height="8" fill="{muted}"/>
    <ellipse cx="106" cy="112" rx="34" ry="8" fill="{ink}"/>
  </g>
  <path id="cane" d="M166 136 V78 Q166 58 182 58 Q198 58 198 74" fill="none" stroke="{ink}" stroke-width="8" stroke-linecap="round"/>
  <g id="trunk" stroke="{ink}" stroke-linejoin="round">
    <path d="M56 126 H200 V204 Q200 212 192 212 H64 Q56 212 56 204Z" fill="{paper}" stroke-width="4"/>
    <path d="M56 142 H200" fill="none" stroke-width="4"/>
    <path d="M88 128 V210 M168 128 V210" fill="none" stroke-width="9"/>
    <rect x="116" y="134" width="24" height="20" rx="4" fill="{amber}" stroke-width="3"/>
  </g>''',
    },
    'two-passes': {
        'name': 'Cast or crew',
        'layers': ['ground', 'rail', 'cast-pass', 'crew-pass'],
        'body': GROUND + '''
  <g id="rail" stroke="{ink}" stroke-linecap="round">
    <path d="M56 50 H200" fill="none" stroke-width="7"/>
    <circle cx="98" cy="50" r="7" fill="{muted}" stroke-width="3.5"/><circle cx="160" cy="50" r="7" fill="{muted}" stroke-width="3.5"/>
  </g>
  <g id="cast-pass" transform="rotate(-8 98 130)" stroke-linejoin="round">
    <path d="M98 52 L80 104 M98 52 L116 104" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round"/>
    <rect x="62" y="98" width="72" height="94" rx="10" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <rect x="84" y="108" width="28" height="7" rx="3.5" fill="{ink}"/>
    <rect x="76" y="126" width="44" height="34" rx="5" fill="{muted}"/>
    <path d="M78 176 H112" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g id="crew-pass" transform="rotate(7 160 140)" stroke-linejoin="round">
    <path d="M160 52 L142 116 M160 52 L178 116" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round"/>
    <rect x="148" y="104" width="24" height="16" rx="4" fill="{amber}"/>
    <rect x="122" y="114" width="76" height="96" rx="10" fill="{ink}" stroke="{paper}" stroke-width="3"/>
    <rect x="146" y="126" width="28" height="7" rx="3.5" fill="{paper}"/>
    <rect x="136" y="144" width="48" height="34" rx="5" fill="{paper}"/>
    <path d="M138 194 H174" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round"/>
  </g>''',
    },
    # --- Talent profile ---------------------------------------------------
    'comp-card': {
        'name': 'Your comp card',
        'layers': ['ground', 'card-back', 'card', 'photo', 'clip'],
        'body': GROUND + '''
  <rect id="card-back" x="62" y="58" width="122" height="156" rx="8" fill="{muted}" stroke="{ink}" stroke-width="3.5" transform="rotate(-9 123 136)"/>
  <g id="card" transform="rotate(5 130 132)" stroke-linejoin="round">
    <rect x="70" y="50" width="124" height="164" rx="8" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <rect id="photo" x="86" y="66" width="92" height="88" rx="4" fill="{ink}"/>
    <path d="M86 82 V66 H102Z M178 138 V154 H162Z" fill="{amber}"/>
    <path d="M88 176 H162 M88 192 H140" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
  </g>
  <path id="clip" d="M150 34 V66 Q150 76 160 76 Q170 76 170 66 V42 Q170 34 163 34 Q157 34 157 42 V62" fill="none" stroke="{ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>''',
    },
    'stills-camera': {
        'name': 'Picture ready',
        'layers': ['ground', 'hump', 'shutter', 'body', 'flash', 'lens'],
        'body': GROUND + '''
  <g id="camera" transform="rotate(-6 128 146)" stroke-linejoin="round">
    <path id="hump" d="M94 84 L106 62 H150 L162 84Z" fill="{ink}"/>
    <rect id="shutter" x="166" y="70" width="26" height="14" rx="4" fill="{amber}"/>
    <rect id="body" x="44" y="82" width="168" height="118" rx="16" fill="{ink}"/>
    <rect id="flash" x="60" y="96" width="28" height="18" rx="4" fill="{paper}"/>
    <g id="lens">
      <circle cx="128" cy="144" r="46" fill="{paper}" stroke="{ink}" stroke-width="4"/>
      <circle cx="128" cy="144" r="31" fill="{muted}" stroke="{ink}" stroke-width="4"/>
      <circle cx="128" cy="144" r="14" fill="{ink}"/>
      <path d="M112 128 Q118 122 126 121" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>''',
    },
    'crew-pass': {
        'name': 'Your pass to the set',
        'layers': ['ground', 'lanyard', 'clip', 'badge', 'seal'],
        'body': GROUND + '''
  <g id="lanyard" fill="none" stroke="{ink}" stroke-width="7" stroke-linecap="round">
    <path d="M86 36 L120 86 M170 36 L136 86"/>
  </g>
  <rect id="clip" x="114" y="80" width="28" height="22" rx="6" fill="{muted}" stroke="{ink}" stroke-width="3.5"/>
  <g id="badge" transform="rotate(-5 128 156)" stroke-linejoin="round">
    <path d="M86 96 H170 Q182 96 182 108 V202 Q182 214 170 214 H86 Q74 214 74 202 V108 Q74 96 86 96Z" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <rect x="112" y="106" width="32" height="8" rx="4" fill="{ink}"/>
    <rect x="90" y="128" width="40" height="48" rx="5" fill="{ink}"/>
    <path d="M142 136 H166 M142 152 H160" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
    <path d="M74 188 H182 V202 Q182 214 170 214 H86 Q74 214 74 202Z" fill="{ink}"/>
    <circle id="seal" cx="156" cy="170" r="11" fill="{amber}"/>
  </g>''',
    },
    # --- Producer ------------------------------------------------------------
    'megaphone': {
        'name': 'Calling the shots',
        'layers': ['ground', 'handle', 'cone', 'band', 'mouth'],
        'body': GROUND + '''
  <g id="megaphone" transform="translate(0 12) rotate(-14 128 130)" stroke-linejoin="round">
    <path id="handle" d="M108 142 L102 186 Q101 194 109 194 H117 Q124 194 125 187 L128 146" fill="{muted}" stroke="{ink}" stroke-width="4"/>
    <rect x="58" y="106" width="30" height="40" rx="9" fill="{muted}" stroke="{ink}" stroke-width="4"/>
    <path id="cone" d="M84 110 L174 70 V182 L84 142Z" fill="{ink}"/>
    <path id="band" d="M110 98 L124 92 V160 L110 154Z" fill="{amber}"/>
    <ellipse id="mouth" cx="174" cy="126" rx="17" ry="57" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <ellipse cx="177" cy="126" rx="8" ry="40" fill="{muted}"/>
  </g>''',
    },
    'director-chair': {
        'name': 'Your name on the chair',
        'layers': ['ground', 'chair-frame', 'chair-canvas', 'name-tab'],
        'body': GROUND + '''
  <g id="chair" transform="rotate(-3 128 136)">
    <g id="chair-frame" fill="none" stroke="{ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
      <path d="M78 50 V150 M178 50 V150"/>
      <path d="M82 150 L178 212 M174 150 L78 212"/>
      <path d="M66 212 H92 M164 212 H190"/>
      <path d="M62 120 H100 M156 120 H194"/>
      <path d="M68 122 V148 M188 122 V148"/>
    </g>
    <g id="chair-canvas" stroke="{ink}" stroke-linejoin="round">
      <path d="M78 58 Q128 68 178 56 V102 Q128 114 78 102Z" fill="{ink}" stroke-width="3.5"/>
      <path d="M72 142 Q128 152 184 141 L172 158 Q128 168 84 157Z" fill="{muted}" stroke-width="3.5"/>
    </g>
    <path id="name-tab" d="M102 74 Q128 79 154 73 V89 Q128 95 102 90Z" fill="{amber}"/>
    <circle cx="128" cy="181" r="5.5" fill="{paper}" stroke="{ink}" stroke-width="3"/>
  </g>''',
    },
    'production-papers': {
        'name': 'Papers in order',
        'layers': ['ground', 'paper-back', 'paper', 'rosette'],
        'body': GROUND + '''
  <rect id="paper-back" x="62" y="54" width="118" height="156" rx="6" fill="{muted}" stroke="{ink}" stroke-width="3.5" transform="rotate(-8 121 132)"/>
  <g id="paper" transform="rotate(4 128 130)" stroke-linejoin="round">
    <path d="M72 44 H164 L184 64 V212 H72Z" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <path d="M164 44 V64 H184" fill="{muted}" stroke="{ink}" stroke-width="3"/>
    <path d="M90 80 H146 M90 98 H134 M90 116 H152 M90 134 H124" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
  </g>
  <g id="rosette" transform="rotate(4 128 130)" stroke-linejoin="round">
    <path d="M138 178 L128 216 L142 208 L150 220 L156 184Z M166 178 L176 216 L162 208 L154 220 L148 184Z" fill="{ink}"/>
    <circle cx="152" cy="166" r="24" fill="{amber}" stroke="{ink}" stroke-width="3.5"/>
    <circle cx="152" cy="166" r="14" fill="none" stroke="{ink}" stroke-width="3" opacity=".5"/>
  </g>''',
    },
    # --- Create project wizard: script -> call sheet -> rail -> costume -> slate -> reel
    'script': {
        'name': 'The script',
        'layers': ['ground', 'script-back', 'script', 'brads'],
        'body': GROUND + '''
  <rect id="script-back" x="74" y="56" width="116" height="158" rx="7" fill="{muted}" stroke="{ink}" stroke-width="3.5" transform="rotate(6 132 135)"/>
  <g id="script" transform="rotate(-5 120 130)" stroke-linejoin="round">
    <rect x="62" y="44" width="116" height="164" rx="7" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <g id="brads" fill="{amber}"><circle cx="78" cy="68" r="6"/><circle cx="78" cy="126" r="6"/><circle cx="78" cy="184" r="6"/></g>
    <path d="M100 82 H156 M100 100 H146 M100 136 H156 M100 154 H136 M100 172 H150" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
  </g>''' + pencil('rotate(-32 168 180) translate(128 176)'),
    },
    'call-sheet': {
        'name': 'The call sheet',
        'layers': ['ground', 'clipboard', 'sheet', 'calendar', 'clip', 'pin'],
        'body': GROUND + '''
  <g id="clipboard" transform="rotate(-6 122 134)" stroke-linejoin="round">
    <rect x="58" y="54" width="128" height="160" rx="12" fill="{ink}"/>
    <rect id="sheet" x="72" y="70" width="100" height="130" rx="3" fill="{paper}"/>
    <path d="M86 92 H144" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
    <g id="calendar" fill="{muted}">
      <rect x="86" y="108" width="22" height="20" rx="3"/><rect x="113" y="108" width="22" height="20" rx="3"/><rect x="140" y="108" width="22" height="20" rx="3"/>
      <rect x="86" y="134" width="22" height="20" rx="3"/><rect x="113" y="134" width="22" height="20" rx="3" fill="{ink}"/><rect x="140" y="134" width="22" height="20" rx="3"/>
    </g>
    <path d="M86 176 H138" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
    <g id="clip"><path d="M100 44 H144 Q150 44 150 50 V66 H94 V50 Q94 44 100 44Z" fill="{amber}"/><circle cx="122" cy="54" r="4" fill="{ink}"/></g>
  </g>
  <g id="pin">
    <path d="M186 128 C170 128 160 140 160 155 C160 174 186 200 186 200 C186 200 212 174 212 155 C212 140 202 128 186 128Z" fill="{ink}" stroke="{paper}" stroke-width="4" stroke-linejoin="round"/>
    <circle cx="186" cy="155" r="9" fill="{paper}"/>
  </g>''',
    },
    'costume-rail': {
        'name': 'The cast on the rail',
        'layers': ['ground', 'rail', 'wheels', 'costume-left', 'costume-right', 'costume-centre', 'tag'],
        'body': GROUND + '''
  <g id="rail" fill="none" stroke="{ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round">
    <path d="M58 206 V60 H198 V206"/>
    <path d="M42 206 H74 M182 206 H214"/>
  </g>
  <g id="wheels" fill="{ink}"><circle cx="46" cy="213" r="5"/><circle cx="70" cy="213" r="5"/><circle cx="186" cy="213" r="5"/><circle cx="210" cy="213" r="5"/></g>
  <g id="costume-left" stroke="{ink}" stroke-linejoin="round" stroke-linecap="round">
    <path d="M94 74 V64 A6 6 0 0 1 104 60" fill="none" stroke-width="3.5"/>
    <path d="M72 88 Q94 78 116 88 L122 154 H66Z" fill="{muted}" stroke-width="3.5"/>
  </g>
  <g id="costume-right" stroke="{ink}" stroke-linejoin="round" stroke-linecap="round">
    <path d="M162 74 V64 A6 6 0 0 1 172 60" fill="none" stroke-width="3.5"/>
    <path d="M140 88 Q162 78 184 88 L188 146 H136Z" fill="{paper}" stroke-width="3.5"/>
  </g>
  <g id="costume-centre" stroke="{ink}" stroke-linejoin="round" stroke-linecap="round">
    <path d="M128 76 V64 A6 6 0 0 1 138 60" fill="none" stroke-width="3.5"/>
    <path d="M104 90 Q128 78 152 90 L160 180 Q128 186 96 180Z" fill="{ink}"/>
    <path d="M118 88 L128 112 L138 88" fill="none" stroke="{paper}" stroke-width="3.5"/>
  </g>
  <rect id="tag" x="174" y="96" width="14" height="20" rx="3" fill="{amber}" transform="rotate(12 181 106)"/>''',
    },
    'costume-tag': {
        'name': 'One role, fitted',
        'layers': ['ground', 'hanger', 'jacket', 'tape'],
        'body': GROUND + '''
  <g id="hanger" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M128 72 V62 Q128 46 142 46 Q154 46 154 58"/>
    <path d="M70 100 L128 72 L186 100"/>
  </g>
  <g id="jacket" stroke="{ink}" stroke-linejoin="round">
    <path d="M80 98 L58 194 Q58 200 64 200 H76 L94 122Z M176 98 L198 194 Q198 200 192 200 H180 L162 122Z" fill="{muted}" stroke-width="4"/>
    <path d="M80 96 Q128 86 176 96 L182 208 Q128 216 74 208Z" fill="{paper}" stroke-width="4"/>
    <path d="M106 92 L128 144 L150 92" fill="{muted}" stroke-width="4"/>
    <path d="M128 144 V206" fill="none" stroke-width="3.5"/>
    <circle cx="138" cy="164" r="4" fill="{ink}" stroke="none"/><circle cx="138" cy="186" r="4" fill="{ink}" stroke="none"/>
  </g>
  <g id="tape" stroke-linejoin="round" stroke-linecap="round">
    <path d="M160 88 C176 112 166 150 180 190" fill="none" stroke="{ink}" stroke-width="15"/>
    <path d="M160 88 C176 112 166 150 180 190" fill="none" stroke="{amber}" stroke-width="10"/>
    <path d="M166 102 L174 100 M169 120 L177 119 M169 138 L177 138 M171 156 L179 155 M175 174 L182 171" fill="none" stroke="{ink}" stroke-width="2.5"/>
    <rect x="172" y="188" width="16" height="12" rx="2" fill="{ink}" transform="rotate(-14 180 194)"/>
  </g>''',
    },
    'slate-open': {
        'name': 'Ready to roll',
        'layers': ['ground', 'slate-body', 'stick', 'clapper-arm', 'hinge'],
        'body': GROUND + '''
  <g id="slate" transform="translate(0 6) rotate(-4 128 152)">
    <g id="slate-body">
      <path d="M50 116 H206 V200 Q206 212 194 212 H62 Q50 212 50 200Z" fill="{ink}"/>
      <path d="M66 150 H190 M66 176 H190 M146 150 V200" fill="none" stroke="{paper}" stroke-width="2.5" opacity=".6"/>
      <path d="M68 162 H112 M68 190 H128 M158 190 H182" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g id="stick">
      <rect x="50" y="96" width="156" height="24" rx="5" fill="{ink}"/>
      <path d="M64 98 H81 L95 118 H78Z M100 98 H117 L131 118 H114Z M136 98 H153 L167 118 H150Z M172 98 H189 L203 118 H186Z" fill="{paper}"/>
    </g>
    <g id="clapper-arm" transform="rotate(-16 58 96)">
      <rect x="50" y="70" width="156" height="24" rx="5" fill="{ink}"/>
      <path d="M78 72 H95 L81 92 H64Z M114 72 H131 L117 92 H100Z M150 72 H167 L153 92 H136Z M186 72 H203 L189 92 H172Z" fill="{paper}"/>
    </g>
    <g id="hinge"><circle cx="58" cy="96" r="8" fill="{amber}"/><circle cx="58" cy="96" r="3" fill="{ink}"/></g>
  </g>''',
    },
    'film-reel': {
        'name': 'In the can',
        'layers': ['ground', 'film', 'reel', 'leader'],
        'body': GROUND + '''
  <g id="film" stroke="{ink}" stroke-linejoin="round">
    <path d="M104 196 H206 Q214 196 214 204 V206 Q214 214 206 214 H104Z" fill="{paper}" stroke-width="3.5"/>
    <path d="M150 196 V214 M178 196 V214" fill="none" stroke-width="3"/>
    <rect id="leader" x="190" y="194" width="18" height="22" rx="3" fill="{amber}" stroke="none"/>
  </g>
  <g id="reel">
    <circle cx="114" cy="128" r="74" fill="{ink}"/>
    <circle cx="114" cy="128" r="64" fill="none" stroke="{paper}" stroke-width="2.5" opacity=".6"/>
    <g fill="{paper}">
      <circle cx="114" cy="86" r="16"/><circle cx="154" cy="115" r="16"/><circle cx="139" cy="162" r="16"/>
      <circle cx="89" cy="162" r="16"/><circle cx="74" cy="115" r="16"/>
    </g>
    <circle cx="114" cy="128" r="11" fill="{muted}"/>
    <circle cx="114" cy="128" r="4" fill="{ink}"/>
  </g>''',
    },
    # --- Settings, tools and forms ------------------------------------------
    'bell': {
        'name': 'The set bell',
        'layers': ['ground', 'rings', 'bell', 'clapper'],
        'body': GROUND + '''
  <g id="rings" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round">
    <path d="M58 98 Q48 118 56 138 M40 88 Q26 118 38 148"/>
    <path d="M198 98 Q208 118 200 138 M216 88 Q230 118 218 148"/>
  </g>
  <g id="bell" transform="rotate(-12 128 128)" stroke-linejoin="round">
    <rect x="116" y="38" width="24" height="46" rx="9" fill="{muted}" stroke="{ink}" stroke-width="4"/>
    <rect x="108" y="80" width="40" height="12" rx="5" fill="{ink}"/>
    <path d="M112 90 H144 Q158 94 162 132 Q166 162 188 174 H68 Q90 162 94 132 Q98 94 112 90Z" fill="{ink}"/>
    <path d="M110 108 Q106 132 98 154" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round" opacity=".6"/>
    <rect x="62" y="170" width="132" height="16" rx="8" fill="{ink}"/>
    <circle id="clapper" cx="128" cy="198" r="11" fill="{amber}"/>
  </g>''',
    },
    'walkie': {
        'name': 'On the right channel',
        'layers': ['ground', 'antenna', 'knob', 'body', 'screen', 'grille'],
        'body': GROUND + '''
  <g id="walkie" transform="rotate(-6 128 140)" stroke-linejoin="round">
    <rect id="antenna" x="146" y="32" width="13" height="62" rx="6.5" fill="{ink}"/>
    <rect id="knob" x="98" y="64" width="24" height="28" rx="6" fill="{amber}" stroke="{ink}" stroke-width="3.5"/>
    <rect x="76" y="110" width="12" height="34" rx="4" fill="{muted}" stroke="{ink}" stroke-width="3.5"/>
    <path id="body" d="M84 102 Q84 88 98 88 H160 Q174 88 174 102 V200 Q174 214 160 214 H98 Q84 214 84 200Z" fill="{ink}"/>
    <rect id="screen" x="98" y="104" width="62" height="40" rx="8" fill="{paper}"/>
    <path d="M114 134 V128 M129 134 V120 M144 134 V112" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round"/>
    <path id="grille" d="M104 164 H154 M104 178 H154 M104 192 H144" fill="none" stroke="{paper}" stroke-width="4" stroke-linecap="round"/>
  </g>''',
    },
    'viewfinder': {
        'name': 'Framing the search',
        'layers': ['ground', 'cards', 'viewfinder', 'grip', 'tab'],
        'body': GROUND + '''
  <g id="cards" stroke="{ink}" stroke-linejoin="round">
    <rect x="56" y="54" width="104" height="72" rx="6" fill="{muted}" stroke-width="3.5" transform="rotate(-10 108 90)"/>
    <rect x="82" y="44" width="104" height="72" rx="6" fill="{muted}" stroke-width="3.5" transform="rotate(5 134 80)"/>
    <path d="M100 66 H150 M100 80 H136" fill="none" stroke-width="4" stroke-linecap="round" transform="rotate(5 134 80)"/>
  </g>
  <g id="viewfinder" transform="rotate(-6 128 150)" stroke-linejoin="round">
    <path id="grip" d="M160 176 H184 L196 220 Q198 228 190 228 H180 Q174 228 172 222Z" fill="{ink}"/>
    <rect id="tab" x="150" y="96" width="26" height="14" rx="4" fill="{amber}"/>
    <rect x="58" y="106" width="140" height="86" rx="16" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <rect x="76" y="122" width="104" height="54" rx="7" fill="{muted}" stroke="{ink}" stroke-width="4"/>
    <path d="M86 140 V132 H96 M170 140 V132 H160 M86 158 V166 H96 M170 158 V166 H160" fill="none" stroke="{ink}" stroke-width="3.5" stroke-linecap="round"/>
  </g>''',
    },
    'notebook': {
        'name': 'Notes from the floor',
        'layers': ['ground', 'notebook', 'spiral', 'band'],
        'body': GROUND + '''
  <g id="notebook" transform="translate(10 0) rotate(-6 118 134)" stroke-linejoin="round">
    <rect x="58" y="56" width="118" height="156" rx="8" fill="{paper}" stroke="{ink}" stroke-width="4"/>
    <path d="M76 98 H156 M76 118 H156 M76 138 H146 M76 158 H156 M76 178 H134" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
    <rect id="band" x="150" y="56" width="10" height="156" fill="{amber}"/>
    <g id="spiral" fill="none" stroke="{ink}" stroke-width="5" stroke-linecap="round">
      <path d="M76 46 V68 M94 46 V68 M112 46 V68 M130 46 V68 M148 46 V68"/>
    </g>
  </g>''',
    },
    'monitor': {
        'name': 'Screening for the client',
        'layers': ['ground', 'stand', 'hood', 'tally', 'monitor', 'screen', 'shortlist'],
        'body': GROUND + '''
  <g id="stand" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M128 164 V194 M128 190 L96 216 M128 190 L160 216 M128 190 V216"/>
  </g>
  <g id="monitor" transform="rotate(-3 128 112)">
    <path id="hood" d="M54 60 L68 42 H188 L202 60Z" fill="{muted}" stroke="{ink}" stroke-width="3.5" stroke-linejoin="round"/>
    <rect id="tally" x="112" y="30" width="32" height="12" rx="4" fill="{amber}"/>
    <rect x="46" y="56" width="164" height="112" rx="14" fill="{ink}"/>
    <rect id="screen" x="60" y="70" width="136" height="84" rx="5" fill="{paper}"/>
    <g id="shortlist" fill="{muted}">
      <rect x="72" y="82" width="34" height="48" rx="4"/><rect x="111" y="82" width="34" height="48" rx="4" fill="{ink}"/><rect x="150" y="82" width="34" height="48" rx="4"/>
    </g>
    <path d="M76 142 H102 M115 142 H141 M154 142 H180" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
  </g>''',
    },
    'dressing-screen': {
        'name': 'Behind the screen',
        'layers': ['ground', 'panels', 'feet', 'drape'],
        'body': GROUND + '''
  <g id="feet" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round">
    <path d="M56 208 V218 M98 200 V212 M150 210 V220 M198 200 V212"/>
  </g>
  <g id="panels" stroke="{ink}" stroke-width="4" stroke-linejoin="round">
    <path d="M54 66 L98 54 V200 L54 210Z" fill="{paper}"/>
    <path d="M98 54 L150 68 V212 L98 200Z" fill="{ink}"/>
    <path d="M150 68 L200 54 V200 L150 212Z" fill="{paper}"/>
    <path d="M64 82 L88 76 V184 L64 190Z M160 82 L190 74 V184 L160 192Z" fill="{muted}" stroke-width="3"/>
  </g>
  <path id="drape" d="M108 50 Q122 50 134 60 L134 102 H110Z" fill="{amber}"/>''',
    },
    'stopwatch': {
        'name': 'Right on time',
        'layers': ['ground', 'crown', 'button', 'case', 'face', 'hands'],
        'body': GROUND + '''
  <g id="crown"><rect x="114" y="36" width="28" height="14" rx="5" fill="{ink}"/><rect x="121" y="48" width="14" height="14" fill="{ink}"/></g>
  <rect id="button" x="166" y="62" width="18" height="14" rx="4" fill="{amber}" stroke="{ink}" stroke-width="3" transform="rotate(42 175 69)"/>
  <circle id="case" cx="128" cy="138" r="74" fill="{ink}"/>
  <circle id="face" cx="128" cy="138" r="60" fill="{paper}"/>
  <path d="M128 138 L128 86 A52 52 0 0 1 173 112Z" fill="{muted}"/>
  <path d="M128 86 V96 M180 138 H170 M128 190 V180 M76 138 H86" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
  <g id="hands" stroke="{ink}" stroke-linecap="round">
    <path d="M128 138 L168 115" stroke-width="5"/>
    <path d="M128 138 L112 164" stroke-width="4"/>
    <circle cx="128" cy="138" r="7" fill="{ink}" stroke="none"/>
  </g>''',
    },
    'mixer': {
        'name': 'Setting the levels',
        'layers': ['ground', 'mixer', 'knobs', 'faders'],
        'body': GROUND + '''
  <g id="mixer" transform="rotate(-4 128 152)">
    <path d="M58 80 H198 Q208 80 208 90 V202 Q208 212 198 212 H58 Q48 212 48 202 V90 Q48 80 58 80Z" fill="{ink}"/>
    <g id="knobs" fill="{paper}"><circle cx="78" cy="104" r="9"/><circle cx="110" cy="104" r="9"/><circle cx="142" cy="104" r="9"/><circle cx="174" cy="104" r="9"/></g>
    <path d="M78 132 V196 M110 132 V196 M142 132 V196 M174 132 V196" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round"/>
    <g id="faders" stroke="{ink}" stroke-width="3">
      <rect x="66" y="172" width="24" height="14" rx="3" fill="{paper}"/><rect x="98" y="146" width="24" height="14" rx="3" fill="{paper}"/>
      <rect x="130" y="160" width="24" height="14" rx="3" fill="{amber}"/><rect x="162" y="140" width="24" height="14" rx="3" fill="{paper}"/>
    </g>
  </g>''',
    },
    'binder': {
        'name': 'The production bible',
        'layers': ['ground', 'pages', 'tabs', 'cover', 'label'],
        'body': GROUND + '''
  <g id="binder" transform="rotate(-4 124 132)" stroke-linejoin="round">
    <g id="tabs" stroke="{ink}" stroke-width="3.5">
      <rect x="178" y="66" width="26" height="24" rx="5" fill="{amber}"/>
      <rect x="178" y="106" width="26" height="24" rx="5" fill="{muted}"/>
      <rect x="178" y="146" width="26" height="24" rx="5" fill="{ink}"/>
    </g>
    <rect id="pages" x="76" y="52" width="114" height="158" rx="6" fill="{paper}" stroke="{ink}" stroke-width="3.5"/>
    <path d="M182 60 V202" fill="none" stroke="{detail}" stroke-width="2.5"/>
    <path id="cover" d="M62 44 H170 Q178 44 178 52 V206 Q178 214 170 214 H62Z" fill="{ink}"/>
    <rect x="62" y="44" width="16" height="170" fill="{muted}"/>
    <rect id="label" x="100" y="74" width="60" height="38" rx="5" fill="{paper}"/>
    <path d="M110 88 H150 M110 100 H138" fill="none" stroke="{detail}" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="70" cy="186" r="5" fill="{ink}"/>
  </g>''',
    },
    'self-tape': {
        'name': 'Your self-tape set-up',
        'layers': ['ground', 'tripod', 'phone', 'frame-marks', 'sides'],
        'body': GROUND + '''
  <g id="tripod" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
    <path d="M118 168 V190 M118 186 L88 216 M118 186 L148 216 M118 186 V216"/>
  </g>
  <rect x="104" y="156" width="28" height="16" rx="4" fill="{ink}"/>
  <g id="phone" stroke-linejoin="round">
    <rect x="80" y="84" width="12" height="32" rx="4" fill="{muted}" stroke="{ink}" stroke-width="3"/>
    <rect x="144" y="84" width="12" height="32" rx="4" fill="{muted}" stroke="{ink}" stroke-width="3"/>
    <rect x="86" y="36" width="64" height="122" rx="12" fill="{ink}"/>
    <rect x="93" y="46" width="50" height="102" rx="6" fill="{paper}"/>
    <path id="frame-marks" d="M101 64 V56 H109 M135 64 V56 H127 M101 130 V138 H109 M135 130 V138 H127" fill="none" stroke="{ink}" stroke-width="3.5" stroke-linecap="round"/>
    <circle cx="118" cy="97" r="7" fill="{amber}"/>
  </g>
  <g id="sides" transform="rotate(-10 186 196)" stroke-linejoin="round">
    <rect x="156" y="176" width="58" height="40" rx="4" fill="{paper}" stroke="{ink}" stroke-width="3.5"/>
    <path d="M166 190 H200 M166 202 H190" fill="none" stroke="{detail}" stroke-width="3.5" stroke-linecap="round"/>
  </g>''',
    },
    'location-flag': {
        'name': 'Marking the location',
        'layers': ['ground', 'map', 'route', 'flag'],
        'body': GROUND + '''
  <g id="map" stroke="{ink}" stroke-width="4" stroke-linejoin="round">
    <path d="M50 80 L96 66 V200 L50 214Z" fill="{paper}"/>
    <path d="M96 66 L146 80 V214 L96 200Z" fill="{muted}"/>
    <path d="M146 80 L194 66 V200 L146 214Z" fill="{paper}"/>
  </g>
  <path id="route" d="M66 186 Q96 160 118 172 Q140 184 160 140" fill="none" stroke="{detail}" stroke-width="4" stroke-linecap="round" stroke-dasharray="1 10"/>
  <g id="flag">
    <path d="M166 140 V44" fill="none" stroke="{ink}" stroke-width="6" stroke-linecap="round"/>
    <path d="M169 44 L210 58 L169 74Z" fill="{amber}"/>
    <ellipse cx="166" cy="142" rx="10" ry="4" fill="{ink}"/>
  </g>''',
    },
}
