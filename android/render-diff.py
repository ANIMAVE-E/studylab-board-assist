#!/usr/bin/env python3
"""Spec-render native screens at exactly 390x844 and pixel-diff vs design-freeze/.

No emulator in this VM, so this mirrors the layout constants in the Java code
(MainActivity chrome/menus; AssistPanel picker/composer/shelf) — it catches
geometry/colour drift, it is NOT a device screenshot and must not be called
"exact" until the owner checks on phone. Freeze geometry below was measured
from the reference PNGs (board 390x844; tools/picker 780x1688 = 390x844 @2x):
  top cards 32x32 at (12,12)/(346,12), stars centre (321,28)
  toolbar x8-382 y790-834, 8 cells pitch ~45.5, selected/more visual 36x36
  undo/redo icon centres (322,763)/(358,763)
  tools card x128-376 y270-786 (248 wide, right margin 14), row pitch 46
  picker card y112-671, composer y683-786, shelf y794-835, side margins 14
Outputs screenshots/native-*.png (390x844), screenshots/diff-*.png heatmaps,
and prints mean-abs-diff + % pixels differing by >24/255 per screen/region.
"""
from PIL import Image, ImageDraw, ImageFont
import os

W, H = 390, 844
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, 'screenshots'); os.makedirs(OUT, exist_ok=True)
FREEZE = os.path.join(ROOT, 'design-freeze')

def F(sz, bold=False):
    p = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf' if bold else '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
    return ImageFont.truetype(p, int(sz))
def rr(d, box, r, fill=None, outline=None, w=1):
    d.rounded_rectangle(box, radius=r, fill=fill, outline=outline, width=w)
def txt(d, x, y, s, sz, color, bold=False, anchor='la'):
    d.text((x, y), s, font=F(sz, bold), fill=color, anchor=anchor)

def icon(d, name, cx, cy, sz, color):
    u = sz / 24; x0, y0 = cx - sz / 2, cy - sz / 2; w = max(1, round(1.7 * u))
    def L(a, b, c, e): d.line([x0 + a * u, y0 + b * u, x0 + c * u, y0 + e * u], fill=color, width=w)
    def P(*pts): d.line([(x0 + pts[i] * u, y0 + pts[i + 1] * u) for i in range(0, len(pts), 2)], fill=color, width=w, joint='curve')
    def R(a, b, c, e): d.rounded_rectangle([x0 + a * u, y0 + b * u, x0 + c * u, y0 + e * u], radius=2 * u, outline=color, width=w)
    def C(a, b, r): d.ellipse([x0 + (a - r) * u, y0 + (b - r) * u, x0 + (a + r) * u, y0 + (b + r) * u], outline=color, width=w)
    if name == 'menu': [L(4, y, 20, y) for y in (7, 12, 17)]
    elif name == 'library': R(5, 4, 19, 20); L(12, 4, 12, 20)
    elif name == 'stars':
        for (a, b, r) in [(10, 10, 6), (18, 17, 3.4)]:
            pts = [(x0 + a * u, y0 + (b - r) * u), (x0 + (a + r * .18) * u, y0 + (b - r * .18) * u),
                   (x0 + (a + r) * u, y0 + b * u), (x0 + (a + r * .18) * u, y0 + (b + r * .18) * u),
                   (x0 + a * u, y0 + (b + r) * u), (x0 + (a - r * .18) * u, y0 + (b + r * .18) * u),
                   (x0 + (a - r) * u, y0 + b * u), (x0 + (a - r * .18) * u, y0 + (b - r * .18) * u)]
            d.polygon(pts, fill=color)
    elif name == 'hand': P(8, 11, 8, 5.5, 10, 5.5, 10, 10, 11, 4.8, 13, 4.8, 13, 10, 14, 5.2, 16, 5.2, 16, 11, 17.5, 8, 19, 9.5, 17, 15, 17, 19, 12, 19, 8, 15.5, 8, 11)
    elif name == 'select': P(5, 5, 19, 5, 19, 15, 12, 15, 8, 19, 8, 15, 5, 15, 5, 5)
    elif name == 'pencil': P(4, 20, 5, 15, 16, 4, 20, 8, 9, 19, 4, 20); L(14, 6, 18, 10)
    elif name == 'eraser': P(5, 16, 14, 5, 19, 10, 12, 17, 7, 17, 4, 14, 7, 11); L(7, 11, 12, 16); L(4, 20, 20, 20)
    elif name == 'rect': R(4, 5, 20, 19)
    elif name == 'arrow': L(4, 12, 19, 12); P(14, 6, 20, 12, 14, 18)
    elif name == 'text': P(5, 20, 12, 4, 19, 20); L(8, 15, 16, 15)
    elif name == 'more':
        for y in (5, 12, 19): d.ellipse([cx - 1.6, cy - sz / 2 + y * u - 1.6, cx + 1.6, cy - sz / 2 + y * u + 1.6], fill=color)
    elif name == 'undo': P(8, 6, 4, 10, 8, 14); P(4, 10, 14, 10, 19, 13, 19, 19)
    elif name == 'redo': P(16, 6, 20, 10, 16, 14); P(20, 10, 10, 10, 5, 13, 5, 19)
    elif name == 'image': R(3, 5, 21, 19); C(8.5, 10, 1.6); P(4, 18, 10, 12, 14, 16, 17, 13, 21, 17)
    elif name == 'sticky': R(5, 4, 19, 20); L(8, 9, 16, 9); L(8, 13, 14, 13)
    elif name == 'frame': L(7, 3, 7, 21); L(17, 3, 17, 21); L(3, 7, 21, 7); L(3, 17, 21, 17)
    elif name == 'embed': P(9, 6, 4, 12, 9, 18); P(15, 6, 20, 12, 15, 18)
    elif name == 'shape': C(9, 9, 5); R(11, 11, 20, 20)
    elif name == 'laser': L(5, 19, 14, 10); C(16, 8, 3)
    elif name == 'bucket': d.polygon([(x0 + 5 * u, y0 + 11 * u), (x0 + 12 * u, y0 + 4 * u), (x0 + 19 * u, y0 + 11 * u), (x0 + 12 * u, y0 + 18 * u)], outline=color, width=w)
    elif name == 'diagram': C(7, 7, 3); C(17, 7, 3); C(12, 17, 3); L(10, 7, 14, 7); L(8, 10, 11, 14); L(16, 10, 13, 14)
    elif name == 'mermaid': L(12, 20, 12, 12); P(12, 12, 5, 6, 5, 12, 12, 12); P(12, 12, 19, 6, 19, 12, 12, 12)
    elif name == 'attach': P(19, 12, 11, 20, 6, 15, 14, 7, 17, 10, 10, 17)
    elif name == 'mic': R(9, 3, 15, 14); P(5, 11, 5, 14, 12, 19, 19, 14, 19, 11); L(12, 19, 12, 22)
    elif name == 'send': L(12, 19, 12, 5); P(6, 11, 12, 5, 18, 11)
    elif name == 'gear': C(12, 12, 3.2); C(12, 12, 8)
    elif name == 'globe': C(12, 12, 9); L(3, 12, 21, 12)
    elif name == 'meta': P(4, 17, 4, 8, 9, 15, 12, 9, 15, 15, 20, 8, 20, 17)
    elif name == 'check': P(5, 13, 10, 18, 19, 6)
    elif name == 'folder': P(3, 7, 9, 7, 11, 9, 21, 9, 21, 19, 3, 19, 3, 7)
    elif name == 'help': C(12, 12, 9); txt(d, cx, cy, '?', sz * .7, color, anchor='mm')
    else: C(12, 12, 8)

def chrome(d, dark, welcome=True, bottom=True):
    bg = '#121212' if dark else '#FFFFFF'; card = '#232E42' if dark else '#F1F3F8'
    bd = '#36465F' if dark else '#D9DCE6'; ink = '#EDEDF2' if dark else '#343A40'
    d.rectangle([0, 0, W, H], fill=bg)
    rr(d, (12, 12, 44, 44), 8, card, bd); icon(d, 'menu', 28, 28, 18, ink)
    rr(d, (346, 12, 378, 44), 8, card, bd); icon(d, 'library', 362, 28, 18, ink)
    icon(d, 'stars', 321, 28, 24, '#F08C00')
    if welcome:  # BoardView welcome, freeze bbox x54-334 y300-498 (font differs: known gap)
        d.polygon([(54,300),(84,330),(70,344),(48,318)], fill='#6965DB')  # pencil mark
        d.polygon([(54,344),(70,330),(84,344),(62,352)], fill='#8B89E8')
        txt(d, 212, 315, 'EXCALIDRAW', 34, '#EDEDF2' if dark else '#190064', True, 'mm')
        txt(d, 195, 360, 'Study Lab board', 19, '#9A9AA5', anchor='mm')
        icon(d, 'folder', 63, 439, 18, '#9A9AA5'); txt(d, 82, 439, 'Open', 15, '#8A8A93', anchor='lm')
        icon(d, 'help', 63, 489, 18, '#9A9AA5'); txt(d, 82, 489, 'Help', 15, '#8A8A93', anchor='lm')
    if not bottom: return
    # zoom pill bottom-left (integration pass): 120x36 at margin 12, bottom 63
    rr(d, (12, 745, 132, 781), 10, '#1F2B3F' if dark else '#EEF0FA', bd)
    txt(d, 29, 763, '-', 17, ink, anchor='mm'); txt(d, 72, 763, '100%', 12, ink, anchor='mm')
    txt(d, 115, 763, '+', 17, ink, anchor='mm')
    icon(d, 'undo', 322, 763, 18, '#9AA7BD' if dark else '#868E96')
    icon(d, 'redo', 358, 763, 18, '#9AA7BD' if dark else '#868E96')
    rr(d, (8, 790, 382, 834), 12, '#1F2B3F' if dark else '#EEF0FA', bd)
    tools = ['hand', 'select', 'pencil', 'eraser', 'rect', 'arrow', 'text', 'more']
    cell = (382 - 8 - 10) / 8
    for i, t in enumerate(tools):
        cx = 13 + cell * i + cell / 2
        if t == 'select': rr(d, (cx - 18, 794, cx + 18, 830), 9, '#37315E' if dark else '#E3DDFF')
        if t == 'more': rr(d, (cx - 18, 794, cx + 18, 830), 9, '#1B2638' if dark else '#FFFFFF', bd)
        icon(d, t, cx, 812, 20, ('#B7B2FF' if dark else '#6965DB') if t == 'select' else ink)

def board():
    img = Image.new('RGB', (W, H), 'white'); chrome(ImageDraw.Draw(img), False); return img

def tools():
    img = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(img); chrome(d, True)
    rows = [('ADD', None), ('Insert image', 'image'), ('Sticky note', 'sticky'), ('Frame tool', 'frame'),
            ('Web Embed', 'embed'), ('DRAW', None), ('Draw to shape', 'shape'), ('Laser pointer', 'laser'),
            ('Bucket fill', 'bucket'), ('Lasso selection: Off', 'select'), ('GENERATE', None), ('Text to diagram', 'diagram'),
            ('Mermaid to Excalidraw', 'mermaid')]
    # MainActivity: card 248 wide, right margin 14, bottom margin 58, pad 8,
    # heading ~25/28, rows 46 -> height 511, top 275 (freeze 270-786)
    hh = 16 + 25 + 28 + 28 + 10 * 46; top = H - 58 - hh; left = W - 14 - 248
    rr(d, (left, top, left + 248, top + hh), 14, '#1B2638', '#36465F'); y = top + 8
    for i, (label, ic) in enumerate(rows):
        if ic is None:
            h = 25 if i == 0 else 28
            txt(d, left + 18, y + h / 2 + 2, label, 11, '#9AA7BD', True, 'lm'); y += h
        else:
            icon(d, ic, left + 27, y + 23, 18, '#EDEDF2')
            txt(d, left + 48, y + 23, label, 14, '#EDEDF2', anchor='lm')
            if label == 'Text to diagram':
                rr(d, (left + 212, y + 16, left + 230, y + 30), 7, '#C7BFFF')
                txt(d, left + 221, y + 23, 'AI', 10, '#332A66', True, 'mm')
            y += 46
    return img

def picker():
    img = Image.new('RGB', (W, H), 'white'); d = ImageDraw.Draw(img); chrome(d, True, welcome=False, bottom=False)
    # Freeze-measured Assist surfaces (AssistPanel geometry, rendered for diff)
    rr(d, (14, 112, 376, 671), 20, '#1B2638', '#36465F')          # picker card
    items = [('Auto', 'Site default', 0), ('META DIRECT (YOUR KEY)', None, 0),
             ('muse-spark-1.3', 'Your Meta API key', 0), ('muse-ember-1.1', 'Your Meta API key', 0),
             ('muse-wonder-1.0', 'Your Meta API key', 0), ('META VIA CLOUDFLARE', None, 0),
             ('muse-wonder-1.0', 'Cloudflare server key · no setup', 0),
             ('muse-ember-1.1', 'Cloudflare server key · no setup', 0),
             ('muse-spark-1.3', 'Cloudflare server key · no setup', 1),
             ('OTHER PROVIDERS', None, 0)]
    y = 120
    for name, sub, sel in items:
        if sub is None:
            txt(d, 32, y + 15, name, 11, '#9AA7BD', True, 'lm'); y += 30
        else:
            if sel: rr(d, (22, y + 2, 368, y + 50), 12, '#37315E'); icon(d, 'check', 348, y + 26, 18, '#B7B2FF')
            txt(d, 32, y + 17, name, 15, '#B7B2FF' if sel else '#EDEDF2', anchor='lm')
            txt(d, 32, y + 38, sub, 13, '#9AA7BD', anchor='lm'); y += 52
    txt(d, 32, y + 14, 'Reasoning effort', 14, '#EDEDF2', True, 'lm'); y += 30
    rr(d, (24, y, 366, y + 44), 12, '#141E2E')
    for i, lab in enumerate(['Low', 'Medium', 'High', 'Max']):
        cx = 24 + 85.5 * i + 42.75
        if i == 0: rr(d, (28, y + 4, 24 + 85.5 - 4, y + 40), 10, '#37315E')
        txt(d, cx, y + 22, lab, 14, '#B7B2FF' if i == 0 else '#EDEDF2', anchor='mm')
    rr(d, (14, 683, 376, 786), 20, '#1B2638', '#4A4468')          # composer
    txt(d, 32, 716, 'Ask anything', 17, '#9AA7BD', anchor='lm')
    d.ellipse([24, 732, 68, 776], outline='#36465F', width=1); icon(d, 'attach', 46, 754, 20, '#C9D2E0')
    icon(d, 'mic', 300, 754, 22, '#C9D2E0')
    d.ellipse([324, 732, 368, 776], fill='#2B3A52'); icon(d, 'send', 346, 754, 20, '#EDEDF2')
    rr(d, (14, 794, 376, 835), 16, '#1B2638', '#36465F')          # shelf
    icon(d, 'gear', 48, 814, 24, '#C9D2E0'); icon(d, 'globe', 92, 814, 24, '#C9D2E0')
    icon(d, 'meta', 332, 814, 28, '#EDEDF2'); txt(d, 382, 814, '···', 16, '#C9D2E0', anchor='mm')
    return img

def library():
    img = Image.new('RGB', (W, H), '#121212'); d = ImageDraw.Draw(img); chrome(d, True, welcome=False)
    left, top, wdt = W - 12 - 340, 52, 340
    rr(d, (left, top, left + wdt, top + 658), 14, '#1B2638', '#36465F')  # 78% height cap
    txt(d, left + 18, top + 22, 'LIBRARY', 11, '#9AA7BD', True, 'lm')
    rr(d, (left + 18, top + 36, left + wdt - 18, top + 72), 9, '#232E42', '#36465F')
    txt(d, left + 30, top + 54, 'Search library', 14, '#9AA7BD', anchor='lm')
    x = left + 18
    for i, lab in enumerate(['All', 'Shapes', 'Icons', 'Templates', 'My Library']):
        tw = 18 + len(lab) * 7
        rr(d, (x, top + 82, x + tw, top + 108), 13, '#C7BFFF' if i == 0 else '#232E42')
        txt(d, x + tw / 2, top + 95, lab, 12, '#332A66' if i == 0 else '#EDEDF2', anchor='mm'); x += tw + 6
    names = ['Rectangle', 'Ellipse', 'Diamond', 'Arrow', 'Star', 'Heart', 'Flowchart', 'Mind map', 'Table']
    for i, name in enumerate(names):
        cx = left + 18 + (i % 3) * 104; cy = top + 122 + (i // 3) * 104
        if i % 3 == 0: rr(d, (cx + 8, cy + 8, cx + 80, cy + 62), 8, None, '#EDEDF2', 2)
        elif i % 3 == 1: d.ellipse([cx + 14, cy + 8, cx + 74, cy + 62], outline='#EDEDF2', width=2)
        else: d.polygon([(cx + 44, cy + 6), (cx + 80, cy + 35), (cx + 44, cy + 64), (cx + 8, cy + 35)], outline='#EDEDF2', width=2)
        txt(d, cx + 44, cy + 80, name, 11, '#EDEDF2', anchor='mm')
    y = top + 122 + 3 * 104 + 14
    txt(d, left + 18, y, 'MY LIBRARY', 11, '#9AA7BD', True, 'lm'); y += 16
    for lab in ['Save selected to library...', 'Import library / board / chats...', 'Export library']:
        txt(d, left + 48, y + 20, lab, 14, '#EDEDF2', anchor='lm'); y += 40
    return img

def properties():
    img = Image.new('RGB', (W, H), '#121212'); d = ImageDraw.Draw(img); chrome(d, True, welcome=False)
    rr(d, (60, 300, 220, 400), 10, '#E7E2FF', '#6965DB', 2)
    left, wdt, top = 12, 272, 82  # bottom margin 104, 78% cap 658
    rr(d, (left, top, left + wdt, top + 658), 14, '#1B2638', '#36465F')
    txt(d, left + 18, top + 22, 'PROPERTIES - 1 SELECTED', 11, '#9AA7BD', True, 'lm'); y = top + 40
    for head, kind in [('STROKE', 'sw'), ('BACKGROUND', 'sw'), ('STROKE WIDTH', 'chip'),
                       ('STROKE STYLE', 'chip'), ('SLOPPINESS', 'chip'), ('OPACITY', 'chip'),
                       ('FONT SIZE', 'chip'), ('ARRANGE', 'rows')]:
        txt(d, left + 18, y + 10, head, 11, '#9AA7BD', True, 'lm'); y += 24
        if kind == 'sw':
            for i, col in enumerate(['#1E1E1E', '#6965DB', '#F08C00', '#2F9E44', '#1971C2', '#E03131']):
                cx = left + 34 + i * 40
                d.ellipse([cx - 13, y, cx + 13, y + 26], fill=col, outline='#4A5A74')
            y += 38
        elif kind == 'chip':
            labs = {'STROKE WIDTH': ['Thin', 'Bold', 'Extra'], 'STROKE STYLE': ['Solid', 'Dashed'],
                    'SLOPPINESS': ['Architect', 'Artist', 'Cartoonist'],
                    'OPACITY': ['25%', '50%', '75%', '100%'], 'FONT SIZE': ['S', 'M', 'L', 'XL']}[head]
            cw = (wdt - 36 - 6 * (len(labs) - 1)) / len(labs)
            for i, lab in enumerate(labs):
                x = left + 18 + i * (cw + 6)
                rr(d, (x, y, x + cw, y + 30), 9, '#C7BFFF' if i == 1 else '#232E42')
                txt(d, x + cw / 2, y + 15, lab, 12, '#332A66' if i == 1 else '#EDEDF2', anchor='mm')
            y += 42
        else:
            for lab in ['Group', 'Ungroup', 'Lock selection', 'Flip horizontal']:
                txt(d, left + 48, y + 14, lab, 14, '#EDEDF2', anchor='lm'); y += 30
    return img


def diff(name, img, freeze_file, regions):
    ref = Image.open(os.path.join(FREEZE, freeze_file)).convert('RGB').resize((W, H))
    a, b = img.load(), ref.load()
    heat = Image.new('RGB', (W, H), (0, 0, 0)); hp = heat.load()
    total = 0; over = 0
    region_stats = {k: [0, 0, 0] for k in regions}
    for y in range(H):
        for x in range(W):
            d = max(abs(a[x, y][i] - b[x, y][i]) for i in range(3))
            total += d; over += d > 24
            hp[x, y] = (min(255, d * 3), 0, 0) if d > 24 else (20, 20, 20)
            for k, (x0, y0, x1, y1) in regions.items():
                if x0 <= x < x1 and y0 <= y < y1:
                    st = region_stats[k]; st[0] += d; st[1] += d > 24; st[2] += 1
    heat.save(os.path.join(OUT, f'diff-{name}-390.png'))
    print(f"{name}: meanAbsDiff={total / (W * H):.2f}  pixels>24: {100 * over / (W * H):.2f}%")
    for k, (t, o, n) in region_stats.items():
        print(f"  {k}: meanAbsDiff={t / n:.2f}  pixels>24: {100 * o / n:.2f}%")

if __name__ == '__main__':
    screens = [
        ('board', board(), 'board-390-stars.png',
         {'top-chrome': (0, 0, 390, 60), 'welcome': (0, 240, 390, 540), 'toolbar': (0, 750, 390, 844)}),
        ('tools', tools(), 'tools-menu-390-after.png',
         {'top-chrome': (0, 0, 390, 60), 'tools-card': (120, 260, 390, 790), 'toolbar': (0, 790, 390, 844)}),
        ('picker', picker(), 'model-picker-390-after.png',
         {'picker-card': (0, 100, 390, 680), 'composer': (0, 680, 390, 790), 'shelf': (0, 790, 390, 844)}),
    ]
    library().save(os.path.join(OUT, 'native-library-390.png'))
    properties().save(os.path.join(OUT, 'native-properties-390.png'))
    print('spec-rendered (no freeze counterpart): native-library-390.png native-properties-390.png')
    for name, img, freeze, regions in screens:
        img.save(os.path.join(OUT, f'native-{name}-390.png'))
        diff(name, img, freeze, regions)
    print('rendered 390x844:', sorted(os.listdir(OUT)))
