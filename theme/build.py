#!/usr/bin/env python3
"""Mech-HUD theme kit for the Galaxy Z Fold 7.

Generates wallpapers, lock-screen boot videos, an idle-loop video and an icon set
for both screens of the Fold 7:
  main (inner) screen  2184 x 1968
  cover screen         1080 x 2520

Requires: python3, cairosvg, numpy, pillow, ffmpeg, the JetBrains Mono font.
Usage:  python3 build.py [--only icons|walls|videos] [--fast]
Everything is written to ./out
"""
import argparse, math, os, random, subprocess, sys
from xml.sax.saxutils import escape

import cairosvg
import numpy as np
from PIL import Image

# ---------------------------------------------------------------- config ----
CALLSIGN = "OPERATOR"          # shown in the boot log and on the wallpaper
FONT = "JetBrains Mono"
FPS = 30
BOOT_SECONDS = 9.0             # Samsung lock-screen videos must be <= 15 s
LOOP_SECONDS = 6.0

PAL = {
    "bg0": "#07090B", "bg1": "#1A1F24",
    "hud": "#E6EBEE",          # primary HUD white
    "dim": "#7D8891",          # secondary text / ticks
    "accent": "#FF5A1F",       # coral / ember orange
    "warn": "#FFB020",
    "cyan": "#55D3EA",
    "panel": "#14181C",
}

SCREENS = {
    # name: (width, height, reticle centre y as fraction of height)
    "main": (2184, 1968, 0.45),
    "cover": (1080, 2520, 0.58),
}

BOOT_LOG = [
    ("POWER CELL", "OK"),
    ("FRAME LINK", "OK"),
    ("FCS CALIBRATION", "OK"),
    ("GENERATOR OUTPUT", "100%"),
    ("NEURAL INTERFACE", "SYNCED"),
    ("ARM UNITS  L/R", "READY"),
    ("BOOSTER ASSEMBLY", "OK"),
]

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")


# --------------------------------------------------------------- helpers ----
def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))

def prog(t, a, b):
    return clamp((t - a) / (b - a))

def ease(x):
    return 1 - (1 - x) ** 3

def arc_path(cx, cy, r, a0, a1):
    """SVG arc path from angle a0 to a1 (degrees, 0 = up, clockwise)."""
    if a1 - a0 < 0.01:
        return ""
    def pt(a):
        rad = math.radians(a - 90)
        return cx + r * math.cos(rad), cy + r * math.sin(rad)
    x0, y0 = pt(a0)
    x1, y1 = pt(a1)
    large = 1 if (a1 - a0) > 180 else 0
    return f"M{x0:.1f} {y0:.1f} A{r:.1f} {r:.1f} 0 {large} 1 {x1:.1f} {y1:.1f}"

def text(x, y, s, size, fill, anchor="start", weight="normal", opacity=1.0, spacing=0):
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-family="{FONT}" font-size="{size:.1f}" '
            f'font-weight="{weight}" fill="{fill}" text-anchor="{anchor}" opacity="{opacity:.3f}" '
            f'letter-spacing="{spacing}">{escape(s)}</text>')


# ------------------------------------------------------------ HUD frame ----
def hud_svg(W, H, cyf, tm, idle=0.0, hud_opacity=1.0):
    """Build one HUD frame as SVG.

    tm   : seconds into the boot sequence (>= BOOT_SECONDS means fully settled)
    idle : 0..1 phase of the seamless idle loop (only used once settled)
    """
    s = min(W, H) / 1080.0                    # scale factor
    cx, cy = W / 2, H * cyf
    R = min(W, H) * (0.25 if W > H else 0.30)                      # main reticle radius
    sw = 3 * s                                 # base stroke width
    o = []
    o.append(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">')
    o.append(f'''<defs>
<radialGradient id="bg" cx="{cx/W:.3f}" cy="{cy/H:.3f}" r="0.8">
  <stop offset="0" stop-color="{PAL['bg1']}"/><stop offset="1" stop-color="{PAL['bg0']}"/></radialGradient>
<radialGradient id="ember" cx="0.5" cy="1.05" r="0.75">
  <stop offset="0" stop-color="{PAL['accent']}" stop-opacity="0.16"/>
  <stop offset="1" stop-color="{PAL['accent']}" stop-opacity="0"/></radialGradient>
<pattern id="grid" width="{48*s:.2f}" height="{48*s:.2f}" patternUnits="userSpaceOnUse">
  <path d="M{48*s:.2f} 0 L0 0 0 {48*s:.2f}" fill="none" stroke="#FFFFFF" stroke-opacity="0.035" stroke-width="{1*s:.2f}"/></pattern>
</defs>''')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#bg)"/>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#ember)" opacity="{ease(prog(tm, 1.0, 3.0)):.3f}"/>')
    o.append(f'<rect width="{W}" height="{H}" fill="url(#grid)" opacity="{ease(prog(tm, 0.6, 1.6)):.3f}"/>')

    o.append(f'<g opacity="{hud_opacity:.3f}">')

    # ---- boot log (fades out before the banner) ----
    log_alpha = 1 - prog(tm, 3.6, 4.2)
    if log_alpha > 0 and tm > 0.25:
        fs = 30 * s * (1.15 if H > W else 1.0)
        lx, ly = 70 * s, H * 0.18
        o.append(text(lx, ly, f"BOOT // {CALLSIGN}", fs * 1.15, PAL["accent"], weight="bold", opacity=log_alpha))
        per = 0.36
        width_chars = 30
        for i, (k, v) in enumerate(BOOT_LOG):
            t0 = 0.45 + i * per
            if tm < t0:
                break
            p = prog(tm, t0, t0 + per * 0.7)
            label = f"> {k} ".ljust(width_chars - len(v) - 2, ".") + " "
            line = label[: max(1, int(len(label) * p))]
            y = ly + (i + 1.6) * fs * 1.45
            o.append(text(lx, y, line, fs, PAL["dim"], opacity=log_alpha))
            if p >= 1:
                col = PAL["cyan"] if v not in ("OK",) else PAL["hud"]
                o.append(text(lx + len(label) * fs * 0.6, y, f"[{v}]", fs, col, weight="bold", opacity=log_alpha))
        tdone = 0.45 + len(BOOT_LOG) * per
        if tm > tdone:
            y = ly + (len(BOOT_LOG) + 2.4) * fs * 1.45
            blink = 1 if int(tm * 4) % 2 == 0 else 0.35
            o.append(text(lx, y, "ALL SYSTEMS NOMINAL", fs, PAL["accent"], weight="bold", opacity=log_alpha * blink))

    # ---- screen corner brackets ----
    pb = ease(prog(tm, 2.6, 3.4))
    if pb > 0:
        m = 36 * s + (1 - pb) * 120 * s
        L = 90 * s
        for (x, y, dx, dy) in [(m, m, 1, 1), (W - m, m, -1, 1), (m, H - m, 1, -1), (W - m, H - m, -1, -1)]:
            o.append(f'<path d="M{x:.1f} {y+dy*L:.1f} L{x:.1f} {y:.1f} L{x+dx*L:.1f} {y:.1f}" fill="none" '
                     f'stroke="{PAL["hud"]}" stroke-width="{sw:.1f}" opacity="{0.7*pb:.3f}"/>')

    # ---- reticle ----
    pr = ease(prog(tm, 3.0, 4.6))
    if pr > 0:
        # segmented outer ring
        for a0, a1 in [(8, 82), (98, 172), (188, 262), (278, 352)]:
            d = arc_path(cx, cy, R, a0, a0 + (a1 - a0) * pr)
            o.append(f'<path d="{d}" fill="none" stroke="{PAL["hud"]}" stroke-width="{sw*1.3:.1f}"/>')
        # inner thin ring
        d = arc_path(cx, cy, R * 0.62, 0, 359.9 * pr)
        o.append(f'<path d="{d}" fill="none" stroke="{PAL["dim"]}" stroke-width="{sw*0.7:.1f}" opacity="0.8"/>')
        # rotating tick ring
        settle = ease(prog(tm, 3.0, 5.2))
        rot = (1 - settle) * -140 + idle * 30          # 30 deg = 6 ticks of 5 deg -> seamless
        n = 72
        shown = int(n * pr)
        ticks = []
        for i in range(shown):
            a = math.radians(i * 360 / n + rot - 90)
            l = 26 * s if i % 6 == 0 else 12 * s
            r0 = R * 1.08
            x0, y0 = cx + r0 * math.cos(a), cy + r0 * math.sin(a)
            x1, y1 = cx + (r0 + l) * math.cos(a), cy + (r0 + l) * math.sin(a)
            ticks.append(f"M{x0:.1f} {y0:.1f}L{x1:.1f} {y1:.1f}")
        if ticks:
            o.append(f'<path d="{"".join(ticks)}" stroke="{PAL["dim"]}" stroke-width="{sw*0.8:.1f}"/>')
        # accent arc that sweeps (idle) — coral segment on the outer ring
        sweep = 200 + idle * 360 if tm >= BOOT_SECONDS - 1.5 else 200 + (1 - settle) * -200
        d = arc_path(cx, cy, R * 1.03, sweep, sweep + 28 * pr)
        o.append(f'<path d="{d}" fill="none" stroke="{PAL["accent"]}" stroke-width="{sw*2.2:.1f}"/>')

    # ---- lock-on brackets + crosshair ----
    pl = ease(prog(tm, 4.0, 4.8))
    if pl > 0:
        k = R * (0.30 + (1 - pl) * 0.9)
        L = R * 0.12
        col = PAL["accent"] if (tm < 4.8 and int(tm * 12) % 2 == 0) else PAL["hud"]
        for dx, dy in [(-1, -1), (1, -1), (-1, 1), (1, 1)]:
            x, y = cx + dx * k, cy + dy * k
            o.append(f'<path d="M{x:.1f} {y-dy*L:.1f} L{x:.1f} {y:.1f} L{x-dx*L:.1f} {y:.1f}" fill="none" '
                     f'stroke="{col}" stroke-width="{sw*1.2:.1f}" opacity="{pl:.3f}"/>')
        g, c = R * 0.06, R * 0.17
        o.append(f'<path d="M{cx-c:.1f} {cy:.1f}H{cx-g:.1f}M{cx+g:.1f} {cy:.1f}H{cx+c:.1f}'
                 f'M{cx:.1f} {cy-c:.1f}V{cy-g:.1f}M{cx:.1f} {cy+g:.1f}V{cy+c:.1f}" '
                 f'stroke="{PAL["hud"]}" stroke-width="{sw:.1f}" opacity="{pl:.3f}"/>')
        o.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{5*s:.1f}" fill="{PAL["accent"]}" opacity="{pl:.3f}"/>')

    # ---- side ladders ----
    pd = ease(prog(tm, 3.4, 4.4))
    if pd > 0:
        span = R * 1.1
        step = 34 * s
        scroll = (idle * step * 3) % step if tm >= BOOT_SECONDS else 0
        for side in (-1, 1):
            x = cx + side * (R * 1.55 + (1 - pd) * 200 * s)
            x = clamp(x, 120 * s, W - 120 * s)
            parts = []
            labels = []
            j = -int(span / step) - 1
            while j * step <= span + step:
                y = cy + j * step + scroll
                if abs(y - cy) <= span:
                    idx = j - (1 if scroll and False else 0)
                    long_ = (j % 5 == 0)
                    l = (30 if long_ else 14) * s
                    parts.append(f"M{x:.1f} {y:.1f}H{x - side*l:.1f}")
                    if long_:
                        labels.append(text(x + side * 14 * s, y + 9 * s, f"{abs(j*10):03d}", 22 * s, PAL["dim"],
                                           anchor="start" if side > 0 else "end", opacity=pd))
                j += 1
            o.append(f'<path d="{"".join(parts)}" stroke="{PAL["dim"]}" stroke-width="{sw*0.8:.1f}" opacity="{pd:.3f}"/>')
            o.extend(labels)
            # pointer
            o.append(f'<path d="M{x - side*44*s:.1f} {cy:.1f} l{-side*18*s:.1f} {-12*s:.1f} v{24*s:.1f}z" '
                     f'fill="{PAL["accent"]}" opacity="{pd:.3f}"/>')

    # ---- gauges: AP / EN ----
    pg = prog(tm, 4.5, 6.0)
    if pg > 0:
        gy = cy + R * 1.55
        gw = min(R * 1.3, W * 0.36)
        fs = 24 * s
        for i, (lab, frac, col) in enumerate([("AP", 1.0, PAL["hud"]), ("EN", 0.82, PAL["cyan"])]):
            x0 = cx - gw - 30 * s if i == 0 else cx + 30 * s
            f = ease(pg) * frac
            if i == 1 and tm >= BOOT_SECONDS:
                f = frac + 0.12 * math.sin(idle * 2 * math.pi) * 0.5 + 0.06
            o.append(text(x0, gy - 16 * s, lab, fs, PAL["dim"], weight="bold", opacity=ease(pg)))
            val = f"{int(9800*f):5d}" if i == 0 else f"{int(f*100):3d}%"
            o.append(text(x0 + gw, gy - 16 * s, val, fs, col, anchor="end", weight="bold", opacity=ease(pg)))
            o.append(f'<rect x="{x0:.1f}" y="{gy:.1f}" width="{gw:.1f}" height="{10*s:.1f}" fill="{PAL["panel"]}" '
                     f'stroke="{PAL["dim"]}" stroke-width="{1*s:.1f}" opacity="{ease(pg):.3f}"/>')
            o.append(f'<rect x="{x0:.1f}" y="{gy:.1f}" width="{gw*f:.1f}" height="{10*s:.1f}" fill="{col}"/>')

    # ---- COMBAT MODE banner ----
    if 4.9 <= tm < 7.3:
        pin = ease(prog(tm, 4.9, 5.25))
        pout = 1 - prog(tm, 6.7, 7.3)
        a = pin * pout
        rnd = random.Random(int(tm * FPS))
        jit = (rnd.uniform(-1, 1) * 16 * s) if tm < 5.4 else 0
        fs = min(W * 0.11, 150 * s)
        by = cy - R * 0.05
        bw = W * (0.2 + 0.8 * pin)
        o.append(f'<rect x="{(W-bw)/2:.1f}" y="{by - fs*0.95:.1f}" width="{bw:.1f}" height="{fs*2.2:.1f}" '
                 f'fill="{PAL["bg0"]}" opacity="{0.82*a:.3f}"/>')
        for yy in (by - fs * 0.95, by + fs * 1.25):
            o.append(f'<rect x="{(W-bw)/2:.1f}" y="{yy:.1f}" width="{bw:.1f}" height="{4*s:.1f}" fill="{PAL["accent"]}" opacity="{a:.3f}"/>')
        o.append(text(cx + jit, by, "COMBAT MODE", fs, PAL["accent"], anchor="middle", weight="800", opacity=a, spacing=fs * 0.06))
        o.append(text(cx - jit, by + fs * 0.95, "SYSTEM ENGAGED", fs * 0.28, PAL["hud"], anchor="middle",
                      weight="bold", opacity=a, spacing=fs * 0.08))

    # ---- settled status tag + side readout ----
    ps = ease(prog(tm, 7.0, 7.8))
    if ps > 0:
        ty = cy + R * 1.55 + 90 * s
        blink = 1.0
        if tm >= BOOT_SECONDS:
            blink = 0.55 + 0.45 * (0.5 + 0.5 * math.cos(idle * 2 * math.pi))
        o.append(f'<rect x="{cx - 12*s:.1f}" y="{ty - 30*s:.1f}" width="{16*s:.1f}" height="{16*s:.1f}" '
                 f'fill="{PAL["accent"]}" transform="rotate(45 {cx-4*s:.1f} {ty-22*s:.1f})" opacity="{ps*blink:.3f}"/>')
        o.append(text(cx, ty + 22 * s, f"COMBAT MODE // STANDBY", 26 * s, PAL["hud"], anchor="middle",
                      weight="bold", opacity=ps * 0.9, spacing=4 * s))
        o.append(text(cx, ty + 58 * s, f"{CALLSIGN}  ·  FRAME LINK 98.4%", 20 * s, PAL["dim"], anchor="middle",
                      opacity=ps * 0.9, spacing=3 * s))

    o.append("</g></svg>")
    return "".join(o)


# ------------------------------------------------------- post-processing ----
_vig_cache = {}

def post(png_bytes, W, H, tm, seed, noise=True):
    img = np.asarray(Image.open(__import__("io").BytesIO(png_bytes)).convert("RGB")).astype(np.float32)
    key = (W, H)
    if key not in _vig_cache:
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        d = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
        vig = 1 - 0.38 * np.clip(d - 0.45, 0, None) ** 1.6
        scan = np.where((np.arange(H) % 3) == 0, 0.9, 1.0).astype(np.float32)[:, None]
        _vig_cache[key] = (vig * scan)[..., None]
    img *= _vig_cache[key]
    rng = np.random.default_rng(seed)
    if noise:
        img += rng.normal(0, 4.0, (H, W, 1)).astype(np.float32)
    # power-on flicker
    if tm < 0.9:
        img *= 0.25 + 0.75 * rng.random() * prog(tm, 0.0, 0.9) + 0.0
    # chromatic glitch when the banner slams in
    if 4.9 <= tm < 5.35:
        sh = int(rng.integers(4, 14) * min(W, H) / 1080)
        img[:, :, 0] = np.roll(img[:, :, 0], sh, axis=1)
        img[:, :, 2] = np.roll(img[:, :, 2], -sh, axis=1)
    return np.clip(img, 0, 255).astype(np.uint8)


def render(W, H, cyf, tm, idle=0.0, seed=0, hud_opacity=1.0, noise=True):
    svg = hud_svg(W, H, cyf, tm, idle, hud_opacity)
    png = cairosvg.svg2png(bytestring=svg.encode(), output_width=W, output_height=H)
    return post(png, W, H, tm, seed, noise)


# ------------------------------------------------------------- outputs ----
def build_walls():
    d = os.path.join(OUT, "wallpapers")
    os.makedirs(d, exist_ok=True)
    for name, (W, H, cyf) in SCREENS.items():
        for kind, op in (("lock", 1.0), ("home", 0.55)):
            arr = render(W, H, cyf, BOOT_SECONDS + 1, 0.0, seed=7, hud_opacity=op)
            p = os.path.join(d, f"{name}_{kind}_{W}x{H}.png")
            Image.fromarray(arr).save(p, optimize=True)
            print("wrote", p)


def encode(path, W, H, frames):
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
           "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "medium",
           "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", path]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i, f in enumerate(frames):
        p.stdin.write(f.tobytes())
    p.stdin.close()
    if p.wait() != 0:
        sys.exit("ffmpeg failed")
    print("wrote", path)


def build_videos(fast=False):
    d = os.path.join(OUT, "videos")
    os.makedirs(d, exist_ok=True)
    step = 3 if fast else 1
    for name, (W, H, cyf) in SCREENS.items():
        n = int(BOOT_SECONDS * FPS)
        encode(os.path.join(d, f"{name}_boot_{W}x{H}.mp4"), W, H,
               (render(W, H, cyf, i / FPS, seed=i) for i in range(0, n, step)))
        n = int(LOOP_SECONDS * FPS)
        encode(os.path.join(d, f"{name}_idle_loop_{W}x{H}.mp4"), W, H,
               (render(W, H, cyf, BOOT_SECONDS + 1, idle=i / n, seed=1000 + i) for i in range(0, n, step)))


def build_aod():
    """Small animated GIF for the Always On Display (Settings > Lock screen and AOD > AOD > Clock style > Image)."""
    S, n = 600, 24
    frames = []
    for i in range(n):
        ph = i / n
        cx = cy = S / 2
        R = S * 0.36
        o = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{S}" height="{S}"><rect width="{S}" height="{S}" fill="#000"/>']
        for a0 in (8, 98, 188, 278):
            o.append(f'<path d="{arc_path(cx, cy, R, a0, a0 + 74)}" fill="none" stroke="{PAL["hud"]}" stroke-width="5" opacity="0.85"/>')
        ticks = []
        for k in range(48):
            a = math.radians(k * 7.5 + ph * 45 - 90)   # 45 deg = 6 ticks -> seamless loop
            l = 22 if k % 6 == 0 else 10
            ticks.append(f"M{cx+R*1.1*math.cos(a):.1f} {cy+R*1.1*math.sin(a):.1f}"
                         f"L{cx+(R*1.1+l)*math.cos(a):.1f} {cy+(R*1.1+l)*math.sin(a):.1f}")
        o.append(f'<path d="{"".join(ticks)}" stroke="{PAL["dim"]}" stroke-width="3"/>')
        sw = ph * 360
        o.append(f'<path d="{arc_path(cx, cy, R*1.03, sw, sw+30)}" fill="none" stroke="{PAL["accent"]}" stroke-width="9"/>')
        o.append(f'<path d="M{cx-50} {cy}H{cx-16}M{cx+16} {cy}H{cx+50}M{cx} {cy-50}V{cy-16}M{cx} {cy+16}V{cy+50}" stroke="{PAL["hud"]}" stroke-width="4"/>')
        o.append(f'<circle cx="{cx}" cy="{cy}" r="7" fill="{PAL["accent"]}" opacity="{0.5+0.5*math.cos(ph*2*math.pi):.2f}"/></svg>')
        png = cairosvg.svg2png(bytestring="".join(o).encode())
        frames.append(Image.open(__import__("io").BytesIO(png)).convert("P", palette=Image.ADAPTIVE, colors=64))
    p = os.path.join(OUT, "aod_reticle.gif")
    frames[0].save(p, save_all=True, append_images=frames[1:], duration=1000 // 12, loop=0, optimize=True)
    print("wrote", p)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", choices=["icons", "walls", "videos", "aod"])
    ap.add_argument("--fast", action="store_true", help="render every 3rd video frame (preview)")
    a = ap.parse_args()
    if a.only in (None, "walls"):
        build_walls()
    if a.only in (None, "videos"):
        build_videos(a.fast)
    if a.only in (None, "aod"):
        build_aod()
    if a.only in (None, "icons"):
        import icons
        icons.build(os.path.join(OUT, "icons"), PAL, FONT)
