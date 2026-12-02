"""Mech-HUD icon set: 512x512 PNGs (plus SVG sources) for Good Lock Theme Park."""
import math, os
import cairosvg

H = "{hud}"   # placeholders filled from the palette
A = "{accent}"
D = "{dim}"

def gear(cx=256, cy=246, r_out=108, r_in=82, teeth=8):
    pts = []
    for i in range(teeth * 4):
        a = math.radians(i * 360 / (teeth * 4) - 90 + 360 / (teeth * 8))
        r = r_out if (i % 4) in (0, 1) else r_in
        pts.append(f"{cx + r*math.cos(a):.1f},{cy + r*math.sin(a):.1f}")
    return f'<polygon points="{" ".join(pts)}" class="s"/><circle cx="{cx}" cy="{cy}" r="36" class="s"/><circle cx="{cx}" cy="{cy}" r="10" class="f a"/>'

GLYPHS = {
    "phone": '<path class="s" d="M176 150h56l22 66-34 26q24 52 74 74l26-34 66 22v56q0 28-30 30C236 382 150 296 142 182q2-30 34-32z"/><path class="s a" d="M300 150a62 62 0 0 1 62 62M300 186a26 26 0 0 1 26 26"/>',
    "messages": '<path class="s" d="M140 160h232v150H246l-62 52v-52h-44z"/><rect class="f a" x="190" y="226" width="22" height="22"/><rect class="f a" x="245" y="226" width="22" height="22"/><rect class="f a" x="300" y="226" width="22" height="22"/>',
    "camera": '<path class="s" d="M136 196h70l22-36h56l22 36h70v156H136z"/><circle class="s" cx="256" cy="272" r="54"/><circle class="f a" cx="256" cy="272" r="14"/><rect class="f a" x="330" y="216" width="22" height="12"/>',
    "gallery": '<rect class="s" x="136" y="156" width="240" height="196"/><path class="s" d="M136 322l72-76 54 54 36-34 78 66"/><circle class="f a" cx="320" cy="208" r="20"/>',
    "settings": gear(),
    "browser": '<circle class="s" cx="256" cy="256" r="112"/><ellipse class="s" cx="256" cy="256" rx="48" ry="112"/><path class="s" d="M144 256h224M160 200h192M160 312h192"/><circle class="f a" cx="256" cy="144" r="12"/>',
    "clock": '<circle class="s" cx="256" cy="256" r="112"/><path class="s" d="M256 186v70l46 34"/><path class="s d" d="M256 150v18M256 344v18M150 256h18M344 256h18"/><circle class="f a" cx="256" cy="256" r="12"/>',
    "calendar": '<rect class="s" x="142" y="164" width="228" height="196"/><path class="s" d="M142 212h228M198 140v44M314 140v44"/><g class="f d"><rect x="176" y="238" width="24" height="24"/><rect x="226" y="238" width="24" height="24"/><rect x="276" y="238" width="24" height="24"/><rect x="176" y="290" width="24" height="24"/><rect x="226" y="290" width="24" height="24"/></g><rect class="f a" x="276" y="290" width="58" height="46"/>',
    "mail": '<rect class="s" x="136" y="172" width="240" height="168"/><path class="s" d="M136 172l120 96 120-96"/><path class="s a" d="M136 340l84-78M376 340l-84-78"/>',
    "music": '<path class="s" d="M210 330V170l140-30v156"/><circle class="s" cx="182" cy="334" r="30"/><circle class="s" cx="322" cy="300" r="30"/><path class="s a" d="M210 206l140-30"/>',
    "maps": '<path class="s" d="M256 372s-92-96-92-160a92 92 0 0 1 184 0c0 64-92 160-92 160z"/><circle class="s a" cx="256" cy="212" r="32"/>',
    "calculator": '<rect class="s" x="164" y="136" width="184" height="240"/><rect class="s a" x="194" y="166" width="124" height="48"/><g class="f"><rect x="194" y="240" width="28" height="28"/><rect x="242" y="240" width="28" height="28"/><rect x="290" y="240" width="28" height="28"/><rect x="194" y="290" width="28" height="28"/><rect x="242" y="290" width="28" height="28"/><rect x="290" y="290" width="28" height="56" class="a"/><rect x="194" y="336" width="76" height="10"/></g>',
    "contacts": '<circle class="s" cx="256" cy="206" r="54"/><path class="s" d="M148 372c8-62 52-96 108-96s100 34 108 96"/><path class="s a" d="M216 206h80"/>',
    "files": '<path class="s" d="M136 168h86l26 28h128v164H136z"/><path class="s a" d="M136 228h240"/>',
    "store": '<path class="s" d="M150 196h212l-18 172H168z"/><path class="s" d="M206 196v-20a50 50 0 0 1 100 0v20"/><path class="f a" d="M232 252l56 34-56 34z"/>',
    "video": '<rect class="s" x="136" y="166" width="240" height="180"/><path class="f a" d="M226 212l76 44-76 44z"/><path class="s d" d="M136 376h240"/>',
    "weather": '<circle class="s a" cx="214" cy="200" r="44"/><path class="s a" d="M214 128v-14M150 200h-14M168 154l-10-10M260 154l10-10"/><path class="s" d="M196 360h138a50 50 0 0 0 0-100 70 70 0 0 0-132 16 42 42 0 0 0-6 84z"/>',
    "notes": '<path class="s" d="M160 140h150l42 42v192H160z"/><path class="s d" d="M192 212h120M192 256h120M192 300h80"/><path class="s a" d="M300 352l66-66 22 22-66 66h-22z"/>',
    "health": '<path class="s" d="M256 368l-104-104a62 62 0 0 1 104-74 62 62 0 0 1 104 74z"/><path class="s a" d="M150 262h58l20-40 34 84 22-44h80"/>',
    "wallet": '<rect class="s" x="136" y="170" width="240" height="172"/><path class="s" d="M136 214h240"/><rect class="f a" x="300" y="262" width="76" height="44"/>',
    "games": '<path class="s" d="M140 210h232l20 118q2 26-24 28l-56-46H200l-56 46q-26-2-24-28z"/><path class="s" d="M196 244v52M170 270h52"/><circle class="f a" cx="316" cy="252" r="14"/><circle class="f a" cx="346" cy="284" r="14"/>',
    "recorder": '<rect class="s" x="216" y="136" width="80" height="150" rx="40"/><path class="s" d="M174 244a82 82 0 0 0 164 0M256 326v46M212 376h88"/><circle class="f a" cx="256" cy="196" r="12"/>',
    "podcast": '<circle class="f a" cx="256" cy="232" r="22"/><path class="s" d="M210 286a62 62 0 1 1 92 0M172 322a114 114 0 1 1 168 0"/><path class="s" d="M256 270v104"/>',
    "terminal": '<rect class="s" x="136" y="160" width="240" height="192"/><path class="s" d="M176 222l46 36-46 36"/><path class="s a" d="M240 300h80"/>',
    "flashlight": '<path class="s" d="M210 140h92v46l-20 40v146h-52V226l-20-40z"/><rect class="f a" x="244" y="262" width="24" height="44"/>',
    "security": '<path class="s" d="M256 136l104 38v76c0 66-44 106-104 128-60-22-104-62-104-128v-76z"/><path class="s a" d="M212 256l32 32 60-64"/>',
    "translate": '<path class="s" d="M140 178h132M206 150v28M164 178c10 56 50 98 96 112M248 178c-10 54-48 98-96 118"/><path class="s a" d="M276 372l50-122 50 122M294 330h64"/>',
    "assistant": '<circle class="s" cx="256" cy="256" r="104"/><circle class="s a" cx="256" cy="256" r="52"/><path class="s d" d="M256 120v40M256 352v40M120 256h40M352 256h40"/>',
    "blank": '',
}

def plate(label, P):
    # asymmetric chamfered plate, very "armour panel"
    return f'''<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
<stop offset="0" stop-color="#1D2228"/><stop offset="1" stop-color="#0C0F12"/></linearGradient></defs>
<path d="M88 8H504V424L424 504H8V88Z" fill="url(#g)" stroke="{P['dim']}" stroke-opacity="0.55" stroke-width="6"/>
<path d="M24 92L92 24H176" fill="none" stroke="{P['accent']}" stroke-width="10"/>
<path d="M488 420L420 488" fill="none" stroke="{P['dim']}" stroke-width="6"/>
<rect x="444" y="40" width="28" height="6" fill="{P['dim']}"/><rect x="444" y="54" width="18" height="6" fill="{P['dim']}"/>
<text x="40" y="478" font-family="{{font}}" font-weight="bold" font-size="30" fill="{P['dim']}" letter-spacing="2">{label}</text>'''

def svg_for(name, idx, P, font):
    style = (f"<style>.s{{fill:none;stroke:{P['hud']};stroke-width:18;stroke-linejoin:miter;stroke-linecap:square}}"
             f".f{{fill:{P['hud']};stroke:none}}.s.a{{stroke:{P['accent']}}}.f.a,.f .a{{fill:{P['accent']}}}"
             f".s.d{{stroke:{P['dim']}}}.f.d{{fill:{P['dim']}}}</style>")
    label = f"U-{idx:02d}"
    body = plate(label, P).replace("{font}", font) + style + GLYPHS[name]
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">{body}</svg>'

def build(outdir, P, font):
    os.makedirs(os.path.join(outdir, "svg"), exist_ok=True)
    names = list(GLYPHS)
    for i, n in enumerate(names, 1):
        svg = svg_for(n, i, P, font)
        open(os.path.join(outdir, "svg", f"{n}.svg"), "w").write(svg)
        cairosvg.svg2png(bytestring=svg.encode(), write_to=os.path.join(outdir, f"{n}.png"),
                         output_width=512, output_height=512)
    print(f"wrote {len(names)} icons to {outdir}")
