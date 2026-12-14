# Membuat pose berdiri & jalan H: kepala H asli + badan/kaki baru gaya rata.
# python3 h-berdiri.py <skala> <frame,...> [sprite.json]  -> stand.json + stand.png
import sys, json, math; sys.path.insert(0, '.')
from pngio import write
sp = json.load(open(sys.argv[3] if len(sys.argv) > 3 else 'sprite.json'))  # peta piksel H (REF_SPRITE)
PAL = dict(sp['pal'], W='#FFFFFF')
SRC = sp['rows']
W, H = 60, 51
GROUND = 50  # baris garis bawah telapak

def blank(): return [['.'] * W for _ in range(H)], [[None] * W for _ in range(H)]

def layer(G, OWN, group, cells, paint, outline=True):
    """cells: set of (x,y); paint(x,y,cells) -> char. Outline digambar di luar
    siluet, menimpa layer lain kecuali yang segrup."""
    for (x, y) in cells:
        if 0 <= x < W and 0 <= y < H:
            G[y][x] = paint(x, y, cells); OWN[y][x] = group
    if outline:
        for (x, y) in cells:
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q in cells or not (0 <= q[0] < W and 0 <= q[1] < H): continue
                if OWN[q[1]][q[0]] == group: continue
                G[q[1]][q[0]] = 'K'; OWN[q[1]][q[0]] = group + '!'

def ell(cx, cy, rx, ry):
    return {(x, y) for y in range(H) for x in range(W) if ((x + .5 - cx) / rx) ** 2 + ((y + .5 - cy) / ry) ** 2 <= 1}

def shade(fur='k', rim='S', dark='C', far=False):
    def p(x, y, cells):
        if far: return 'C' if (x + 1, y) in cells else 'T'
        if (x - 1, y) not in cells or (x, y - 1) not in cells: return rim
        if (x + 1, y) not in cells or (x + 2, y) not in cells: return dark
        return fur
    return p

def leg(hx, hy, dx, lift, far=False):
    """kaki dari pangkal (hx,hy) ke telapak; dx geser telapak, lift angkat."""
    top, bot = hy, GROUND - 3 - lift
    cells = set()
    for y in range(top, bot + 1):
        t = (y - top) / max(1, bot - top)
        cx = hx + dx * t
        for x in range(int(round(cx - 2)), int(round(cx + 2))):
            cells.add((x, y))
    px = hx + dx - 1
    paw = {(x, y) for y in range(bot, bot + 3) for x in range(int(round(px - 3)), int(round(px + 3)))
           if not (y == bot + 2 and x in (int(round(px - 3)), int(round(px + 2))))}
    return cells, paw, (px, bot)

def paw_paint(far):
    def p(x, y, cells):
        ys = [q[1] for q in cells]; xs = [q[0] for q in cells if q[1] == y]
        if y == max(ys): return 'e' if not far else 'b'
        return 's' if far else ('c' if x > min(xs) else 'c')
    return p

def toes(G, pawinfo):
    px, bot = pawinfo
    for x in (int(round(px - 1)), int(round(px + 1))):
        G[bot + 1][x] = 'K'; G[bot + 2][x] = 'K'

def head(G, OWN, ox, oy):
    # kepala H (baris 0-26, kolom 0-29), outline belakang leher dibuka di bawah
    for y in range(27):
        for x in range(30):
            ch = SRC[y][x]
            if ch == '.': continue
            if (y >= 26 and x >= 12) or (y >= 24 and x >= 23): continue  # bagian dada H: diganti leher
            G[oy + y][ox + x] = ch; OWN[oy + y][ox + x] = 'head'
    # tepi belakang kepala menyatu dengan leher (tanpa garis)
    for y in range(oy + 12, oy + 27):
        for x in range(ox + 22, ox + 30):
            if G[y][x] == 'K' and OWN[y][x] == 'head' and OWN[y][x + 1] in ('body', 'body!') and G[y][x + 1] not in '.K':
                G[y][x] = 'C'

def frame(legs, bob=0, tail=0):
    G, OWN = blank()
    # urutan belakang ke depan: ekor, kaki jauh, badan, kaki dekat, kepala
    tx, ty = 49, 27 + bob
    tc = set()
    for y in range(ty - 9, ty + 1):
        t = (ty - y) / 9
        cx = tx + tail * t + 2 * t
        for x in range(int(round(cx - 1.5)), int(round(cx + 1.5))): tc.add((x, y))
    layer(G, OWN, 'tail', tc, lambda x, y, c: 'c' if y <= ty - 7 else ('C' if (x + 1, y) not in c else 'k'))
    info = {}
    for name in ('ff', 'bf'):
        hx, hy, dx, lift = legs[name]
        lc, pc, pi = leg(hx, hy + bob, dx, lift, far=True)
        layer(G, OWN, name, lc, shade(far=True)); layer(G, OWN, name, pc, paw_paint(True)); toes(G, pi)
    body = ell(34, 33 + bob, 12, 8.5) | ell(24, 28 + bob, 8, 9) | ell(43, 32.5 + bob, 7.5, 9) | ell(17, 30 + bob, 8, 6)
    def bp(x, y, c):
        yy = y - bob
        if x < 30 and yy >= 26 and (x - 14) + (yy - 26) * 0.5 < 15:
            return 's' if (yy == 26 and 11 <= x <= 22) or (yy == 27 and 13 <= x <= 19) or (yy == 28 and 15 <= x <= 17) else 'c'  # dada krem, bayangan di bawah dagu
        if yy > 38: return 'C' if x > 29 else 'c'
        return shade()(x, y, c)
    layer(G, OWN, 'body', body, bp)
    for name in ('bn', 'fn'):
        hx, hy, dx, lift = legs[name]
        lc, pc, pi = leg(hx, hy + bob, dx, lift)
        layer(G, OWN, name, lc, shade()); layer(G, OWN, name, pc, paw_paint(False)); toes(G, pi)
    head(G, OWN, 0, bob)
    return [''.join(r) for r in G]

STAND = {'ff': (29, 38, 0, 0), 'bf': (40, 38, 0, 0), 'fn': (22, 37, 0, 0), 'bn': (45, 38, 0, 0)}
def walk(f, n=6):
    out = {}
    for name, ph in (('fn', 0), ('bf', 0), ('ff', .5), ('bn', .5)):
        hx, hy, _, _ = STAND[name]
        a = 2 * math.pi * (f / n + ph)
        out[name] = (hx, hy, round(-3 * math.cos(a)), 2 if math.sin(a) > 0.5 else (1 if math.sin(a) > 0 else 0))
    return out

frames = {'stand': frame(STAND)}
for t in (-1, 1, 2): frames['standT%d' % t] = frame(STAND, tail=t)
for f in range(6): frames['walk%d' % f] = frame(walk(f), bob=[0, 1, 0, 0, 1, 0][f], tail=[0, 1, 2, 1, 0, -1][f])
json.dump(frames, open('stand.json', 'w'))
hexc = lambda h: tuple(int(h[k:k + 2], 16) for k in (1, 3, 5))
S = int(sys.argv[1]) if len(sys.argv) > 1 else 5
names = sys.argv[2].split(',') if len(sys.argv) > 2 else ['stand']
out = []
for y in range(H * S):
    line = bytearray()
    for n in names:
        rows = frames[n]
        for x in range(W * S):
            ch = rows[y // S][x // S]
            line += bytes(hexc(PAL[ch]) + (255,)) if ch != '.' else (bytes([250, 250, 252, 255]) if ((x // S // 4) + (y // S // 4)) % 2 else bytes([236, 238, 242, 255]))
        line += bytes([255] * 4) * 6
    out.append(bytes(line))
write('stand.png', len(out[0]) // 4, H * S, out)
