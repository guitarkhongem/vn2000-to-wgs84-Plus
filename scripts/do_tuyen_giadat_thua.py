"""
Đường giá đất theo SỐ TỜ, SỐ THỬA (7 xã Hướng Hóa cũ: Khe Sanh, Lao Bảo, Tân Lập, Lìa, A Dơi, Hướng Phùng, Hướng Lập).

Bảng giá NQ 41/2026 chia một con đường thành nhiều đoạn bằng thửa đất ("đến hết thửa đất số 34, tờ BĐĐC số 60"). Script tìm thửa đó
trong hình thửa VBDLIS, chiếu mép thửa lên con đường cùng tên của OpenStreetMap, rồi đi theo mạng đường giữa hai đầu đoạn.
    hết thửa …, từ thửa …  → mép xa của thửa (đoạn gồm cả thửa);   giáp thửa …, từ giáp … → mép gần.
    hai thửa hai bên đường lệch nhau → lấy mép xa hơn (hết) / gần hơn (giáp).

NGUỒN:
    - Hình thửa: VBDLIS, file HinhThua_Gop7Xa_HuongHoa.json.gz của chủ ứng dụng (KHÔNG nằm trong repo; script không đọc tên chủ, địa chỉ;
      kết quả chỉ có đường tim đường, không có hình thửa).
    - Mạng đường, tên đường: © OpenStreetMap contributors (ODbL), osm_duong_quangtri.json (Overpass API, không nằm trong repo).
    - Vài đầu đoạn không ghi thửa (cầu, địa giới xã, Km): điểm đầu – cuối của liên kết Google Maps trong bảng giá 2026
      (data/giadat_2026_nq12.json). Địa giới Tân Thành – Tân Long, Thuận – Thanh suy từ tên thôn trong địa chỉ thửa → cl "xem_lai".

Kết quả data/giadat_tuyen_thua.json: [{i, duong, tu, hinh, cl, ben}] — i = chỉ số đoạn trong docs/data/giadat_nq41.json;
ben = 1 / -1: giá chỉ áp dụng cho bên phải / trái đường (theo chiều hinh), khi hai bên đường là hai đoạn giá khác nhau.

Chạy:  python scripts/do_tuyen_giadat_thua.py HinhThua_Gop7Xa_HuongHoa.json.gz osm_duong_quangtri.json
rồi chạy lại scripts/build_giadat_nq41.py.
"""
import collections
import gzip
import heapq
import json
import math
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RA = ROOT / "data" / "giadat_tuyen_thua.json"
if len(sys.argv) < 3:
    sys.exit(__doc__)
G = json.loads((ROOT / "docs" / "data" / "giadat_nq41.json").read_text(encoding="utf-8"))
D = G["doan"]
XA = {int(k): v["ten"] for k, v in G["nong_nghiep"].items()}
T = json.load(gzip.open(sys.argv[1]))
MA = {"Xã " + x["ten"]: x["ma"] for x in T["xa"]}
if isinstance(T["thua"][0], dict):   # file gốc: a = [tờ, thửa, mã xã, loại đất, …] — chỉ lấy 4 cột đầu
    T["thua"] = [[x["a"][2], x["a"][0], x["a"][1], x["a"][3], x["t"], x["g"]] for x in T["thua"]]


def bd(s):
    s = unicodedata.normalize('NFD', str(s or '').replace('đ', 'd').replace('Đ', 'D'))
    return re.sub(r'\s+', ' ', ''.join(c for c in s if unicodedata.category(c) != 'Mn').lower()).strip()


def vong(g):
    R = []
    for poly in g:
        for r in poly:
            x = y = 0
            o = []
            for i in range(0, len(r), 2):
                x += r[i]
                y += r[i + 1]
                o.append((x / 1e7, y / 1e7))
            R.append(o)
    return R


def so(s):
    m = re.search(r'\d+', str(s))
    return int(m[0]) if m else None


P = collections.defaultdict(list)
for t in T['thua']:
    P[(t[0], so(t[1]), so(t[2]))].append(t)
OSM = json.load(open(sys.argv[2], encoding='utf-8'))
LAT0 = 16.6
KX = 111320 * math.cos(math.radians(LAT0))
KY = 110650
xy = lambda p: (p[0] * KX, p[1] * KY)


def tk(n):
    n = bd(n)
    n = re.sub(r'^(duong|cau) ', '', n) if not n.startswith('duong tinh') else n
    return n.replace('si lien', 'sy lien').replace('chin thang bay', '9/7')


# do thi
E = []
ADJ = collections.defaultdict(list)


def nid(p):
    return (round(p[0], 6), round(p[1], 6))


for w in OSM['ways']:
    g = w['g']
    if isinstance(g, str):
        g = json.loads(g)
    if not any(106.45 < p[0] < 106.95 and 16.35 < p[1] < 17.0 for p in g[:: max(1, len(g) // 4)]):
        continue
    ten = {tk(x) for x in w['n'].split(';')} | {x.strip().replace('.', '').replace('ĐT', 'DT') for x in w['r'].split(';')} - {''}
    ten.discard('')
    for a, b in zip(g, g[1:]):
        a, b = nid(a), nid(b)
        if a == b:
            continue
        A, B = xy(a), xy(b)
        L = math.hypot(A[0] - B[0], A[1] - B[1])
        k = len(E)
        E.append((a, b, L, ten, w['h']))
        ADJ[a].append((b, L, k))
        ADJ[b].append((a, L, k))
CELL = collections.defaultdict(list)
for k, (a, b, L, t, h) in enumerate(E):
    A, B = xy(a), xy(b)
    n = int(L // 80) + 1
    for i in range(n + 1):
        CELL[(int((A[0] + (B[0] - A[0]) * i / n) // 100), int((A[1] + (B[1] - A[1]) * i / n) // 100))].append(k)
CAM = set()


def gan(p, ten, r=300):
    P0 = xy(p)
    best = None
    c = (int(P0[0] // 100), int(P0[1] // 100))
    R = int(r // 100) + 1
    S = set()
    for i in range(-R, R + 1):
        for j in range(-R, R + 1):
            S.update(CELL.get((c[0] + i, c[1] + j), ()))
    for k in S:
        a, b, L, t, h = E[k]
        if t & CAM:
            continue
        if ten and not (t & ten):
            continue
        A, B = xy(a), xy(b)
        u = max(0, min(1, ((P0[0] - A[0]) * (B[0] - A[0]) + (P0[1] - A[1]) * (B[1] - A[1])) / L / L))
        q = (A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u)
        d = math.hypot(P0[0] - q[0], P0[1] - q[1])
        if d <= r and (best is None or d < best[0]):
            best = (d, k, u)
    return best  # (kc, canh, vi tri)


def diem(s):
    a, b, L, t, h = E[s[1]]
    u = s[2]
    return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)


def dij(s, ten, phat=3.0, toi=30000):
    a, b, L, t, h = E[s[1]]
    f = 1 if not ten or t & ten else phat
    d = {a: s[2] * L * f, b: (1 - s[2]) * L * f}
    pr = {a: None, b: None}
    Q = [(d[a], a), (d[b], b)]
    heapq.heapify(Q)
    while Q:
        x, n = heapq.heappop(Q)
        if x > d[n]:
            continue
        if x > toi:
            break
        for m, L, k in ADJ[n]:
            if E[k][3] & CAM:
                continue
            y = x + L * (1 if not ten or E[k][3] & ten else phat)
            if y < d.get(m, 1e18):
                d[m] = y
                pr[m] = n
                heapq.heappush(Q, (y, m))
    return d, pr


def kc(d, s, s0, ten, phat=3.0):
    a, b, L, t, h = E[s[1]]
    f = 1 if not ten or t & ten else phat
    if s[1] == s0[1]:
        return abs(s[2] - s0[2]) * L * f, None
    x = d.get(a, 1e18) + s[2] * L * f
    y = d.get(b, 1e18) + (1 - s[2]) * L * f
    return (x, a) if x < y else (y, b)


def duong(s0, s1, ten, phat=3.0):
    d, pr = dij(s0, ten, phat)
    c, n = kc(d, s1, s0, ten, phat)
    if c > 1e17:
        return None
    o = [diem(s1)]
    while n:
        o.append(n)
        n = pr[n]
    o.append(diem(s0))
    o.reverse()
    r = [o[0]]
    for p in o[1:]:
        if nid(p) != nid(r[-1]):
            r.append(p)
    return r


def dai(g):
    return sum(math.hypot(xy(a)[0] - xy(b)[0], xy(a)[1] - xy(b)[1]) for a, b in zip(g, g[1:]))


def thua(xa, to, th):
    return P.get((MA[xa], to, th), [])


def dinh(t):
    o = []
    for r in vong(t[5]):
        for a, b in zip(r, r[1:] + r[:1]):
            n = max(1, int(math.hypot(xy(a)[0] - xy(b)[0], xy(a)[1] - xy(b)[1]) // 5))
            o += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(n)]
    return o


def cac_thua(txt):
    o = []
    for m in re.finditer(r'thửa(?: đất)?(?: số)?\s*(\d+)', txt, re.I):
        to = re.search(r'tờ (?:BĐĐC |bản đồ )?(?:số )?(\d+)', txt[m.end() :])
        if to:
            o.append((int(m[1]), int(to[1])))
    return o


# Mỗi đoạn: chỉ số, tên đường trên OSM (None = đường không tên, đi đường ngắn nhất), điểm đầu, điểm cuối.
# t = thửa nêu trong mô tả; g(tên) = giao với đường đó; p(kinh, vĩ, bán kính) = điểm cho sẵn; e = hết đường;
# xl = cần xem lại; cam = đường không được đi qua
HCM = {'HCM'}
Q9 = {'QL9'}


def R(*a):
    return set(a)


g = lambda *a: ('g', set(a))
p = lambda x, y, r=0: ('p', (x, y), r)
t = 't'
e = ('e',)
JN = p(106.74145, 16.63487)  # nga ba Quoc lo 9 - Ho Chi Minh - Le Duan (link Google cu)
KS = {}


def d(i, ten, a, b, **k):
    KS[i] = (ten, a, b, k)


d(5173, HCM, t, g('phan dinh phung'))
d(5174, HCM, g('phan dinh phung'), t)
d(5177, HCM, t, t)
d(5175, HCM, t, t)
d(5176, HCM, t, t)
d(5178, HCM, t, t)
d(5179, HCM, t, p(106.69912, 16.67874))
d(5180, Q9, t, t)
d(5181, Q9, t, t)
d(5182, Q9, t, t)
d(5183, Q9, t, p(106.77957, 16.63686))
L = lambda *a: g('le loi')
D_ = g('le duan')
d(5202, R('ham nghi'), L(), t)
d(5203, R('ha huy tap'), D_, t)
d(5204, None, t, t)
d(5206, R('hung vuong'), t, L())
d(5209, None, p(106.73584, 16.6287), t, cam={'hung vuong', 'le thanh tong'})
d(5210, R('le duan'), t, t)
d(5211, R('le duan'), t, p(106.72948, 16.6230))
d(5213, R('le hanh'), D_, t)
d(5214, R('le hanh'), t, ('e', {'le duan'}))
d(5217, R('le thanh tong'), L(), t)
d(5218, R('ngo sy lien'), D_, t)
d(5219, R('ngo sy lien'), t, t)
d(5225, R('nguyen huu than'), L(), t)
d(5227, None, p(106.73422, 16.62309), p(106.73515, 16.61858))
d(5228, None, p(106.73515, 16.61858), t)
d(5231, R('nguyen trai'), L(), t)
d(5233, None, ('g2', {'le duan'}, {'nguyen viet xuan'}), t)
d(5234, R('nguyen viet xuan'), D_, t)
d(5239, R('pham ngu lao'), p(106.73361, 16.62743), p(106.7305, 16.6289), xl=1)
d(5240, R('tran cao van'), D_, t)
d(5245, R('tran huu duc'), g('hai ba trung'), t)
d(5250, R('truong dinh'), p(106.73939, 16.63346), p(106.73825, 16.63345))
d(5252, R('van cao'), L(), t)
d(5254, R('vo thi sau'), L(), t)
d(5255, None, p(106.71382, 16.66108), p(106.70689, 16.65523), xl=1)
d(5256, None, t, g('HCM'))
d(5257, None, g('QL9'), t)
d(5258, None, p(106.72514, 16.6481), t, xl=1)
d(5259, None, t, t)
d(5260, None, t, t)
d(5261, None, t, t)
d(5270, Q9, t, g('nguyen tri phuong'))
d(5271, Q9, g('nguyen tri phuong'), p(106.5902, 16.62289))
d(5272, Q9, p(106.61024, 16.60968), t)
d(5273, Q9, p(106.61024, 16.60968), t)
d(5274, Q9, t, p(106.6416, 16.598, 400), xl=1)
d(5275, Q9, p(106.6416, 16.598, 400), t, xl=1)
d(5276, Q9, t, p(106.67557, 16.60067))
d(5311, R('le hong phong'), p(106.60844, 16.61475), t)
d(5312, R('le hong phong'), g('QL9'), t)
D6 = {'DT586'}
d(5384, D6, p(106.66705, 16.58737), t)
[d(i, D6, t, t) for i in (5385, 5386, 5387, 5390, 5391, 5393, 5394)]
d(5388, D6, t, p(106.6595, 16.5185, 300), xl=1)
d(5389, D6, p(106.6595, 16.5185, 300), t, xl=1)
d(5392, D6, t, ('t2', 'Từ giáp thửa đất số 110 và thửa đất số 115, tờ BĐĐC số 8'))
d(5395, D6, t, p(106.7341, 16.47671))
d(5396, None, t, t, xl=1)
d(5397, None, p(106.6585, 16.5290, 60), p(106.6623, 16.5297, 80), xl=1)
d(5136, D6, p(106.76331, 16.48327), p(106.82831, 16.55082), bo=1)
d(5137, D6, p(106.7341, 16.47671), p(106.76331, 16.48327))
d(5407, None, g('QL9'), t)
d(5408, None, t, t)
d(5409, None, t, t)
d(5412, None, p(106.6981, 16.6118), p(106.6997, 16.6113), xl=1)


# đoạn đã có hình từ liên kết Google Maps nhưng nằm chồng lên đoạn khác → dò lại
d(5153, HCM, t, p(106.5918, 16.74122))
d(5157, HCM, t, t)
d(5158, HCM, t, p(106.57515, 16.74667))
d(5215, R('le loi'), p(106.7332, 16.6262), e)
d(5237, R('phan dinh phung'), p(106.73941, 16.63346), g('HCM'))
d(5405, Q9, p(106.70375, 16.61926), p(106.70682, 16.61927))


def diem_thua(xa, txt, ten, kia, dau, r=70):
    """cac thua o dau / cuoi doan -> vi tri tren duong. giap / 'het' o dau: mep gan phia dau kia; con lai: mep xa"""
    b = txt.lower()
    gan_ = ('giáp' in b) or (dau and b.startswith('hết')) or (dau and b.startswith('đến hết')) or (dau and b.startswith('cuối'))
    ra = []
    for th, to in cac_thua(txt):
        for q in thua(xa, to, th):
            v = [s for s in (gan(x, ten, r) for x in dinh(q)) if s]
            if v:
                ra.append((min(v)[0], v, (th, to)))
    return gan_, ra


def lam(i):
    x = D[i]
    xa = XA[x['xa_id']]
    ten, a, b, k = KS[i]
    CAM.clear()
    CAM.update(k.get('cam', ()))

    def tho(sp, txt):
        if sp == 't' or sp[0] == 't2':
            g_, ra = diem_thua(xa, sp[1] if sp != 't' else txt, ten, None, False)
            if not ra:
                raise Exception('khong thua ' + txt)
            m = [min(v) for _, v, _ in ra]
            return min(m)
        if sp[0] == 'p':
            s = gan(sp[1], ten, max(sp[2], 120))
            if not s:
                raise Exception('xa duong %s' % (sp,))
            return s

    def nuttgiao(O, goc):
        """giao voi duong O: diem tren duong ten (hoac bat ky) gan O nhat, theo duong di tu goc"""
        if ten:
            A = {n for z in E if z[3] & ten for n in z[:2]}
            B = {n for z in E if z[3] & O and not z[3] & ten for n in z[:2]} or {n for z in E if z[3] & O for n in z[:2]}
            c = A & B
        else:
            c = {n for z in E if z[3] & O for n in z[:2]}
        dd, pr = dij(goc, ten)
        if not c or not any(n in dd for n in c):
            B = {n for z in E if z[3] & O for n in z[:2]}
            c = [min(A, key=lambda n: min(math.dist(xy(n), xy(m)) for m in B))]
        n = min(c, key=lambda n: dd.get(n, 1e18))
        return gan(n, ten, 5)

    sa = None if a != 't' and a[0] in ('g', 'g2') else tho(a, x['tu']) if a[0] != 'e' else None
    sb = None if b != 't' and b[0] in 'ge' else tho(b, x['den'])
    if sa is None:
        if a[0] == 'g2':
            A = {n for z in E if z[3] & a[1] for n in z[:2]} & {n for z in E if z[3] & a[2] for n in z[:2]}
            dd, _ = dij(sb, None)
            sa = gan(min(A, key=lambda n: dd.get(n, 1e18)), None, 5)
        else:
            sa = nuttgiao(a[1], sb) if sb else None
    if sb is None and b[0] == 'g':
        sb = nuttgiao(b[1], sa)
    if sa is None or (sb is None and b[0] != 'e'):
        raise Exception('thieu dau')
    if b[0] == 'e':
        dd, pr = dij(sa if len(b) < 2 else nuttgiao(b[1], sa), ten, 1000)
        A = [n for z in E if z[3] & ten for n in z[:2] if dd.get(n, 1e9) < 5000]
        n = max(A, key=lambda n: dd[n])
        sb = gan(n, ten, 5)

    # tinh lai mep thua
    def mep(sp, txt, s, kia, dau):
        if sp != 't' and sp[0] != 't2':
            return s, None
        g_, ra = diem_thua(xa, sp[1] if sp != 't' else txt, ten, None, dau)
        dd, pr = dij(kia, ten)
        vt = []
        ph = []
        for m0, v, _ in ra:
            v = [z for z in v if z[0] <= m0 + 12]
            q = [(kc(dd, z, kia, ten)[0], z) for z in v]
            vt.append((min if g_ else max)(q, key=lambda w: w[0]))
        vt.sort(key=lambda w: w[0])
        lech = vt[-1][0] - vt[0][0]
        return vt[len(vt) // 2 if len(vt) > 2 else (-1 if not g_ else 0)][1], round(lech)

    sa, la = mep(a, x['tu'], sa, sb, True)
    sb, lb = mep(b, x['den'], sb, sa, False)
    h = duong(sa, sb, ten)
    return h, la, lb


HAI_BEN = (5173, 5174, 5175, 5176, 5177)   # đường HCM nhánh Tây: một bên thuộc thị trấn Khe Sanh cũ, một bên thuộc xã Tân Hợp cũ


def ben(i, h):
    """Các thửa nêu trong mô tả nằm bên phải (1) hay trái (-1) đường đi theo chiều h."""
    d = 0
    for th, to in cac_thua(D[i]['tu'] + ' ; ' + D[i]['den']):
        for q in thua(XA[D[i]['xa_id']], to, th):
            c = xy((q[4][1], q[4][0]))
            a, b = min(zip(h, h[1:]), key=lambda z: math.dist(c, xy(z[0])) + math.dist(c, xy(z[1])) - math.dist(xy(z[0]), xy(z[1])))
            a, b = xy(a), xy(b)
            d += 1 if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0 else -1
    return 1 if d > 0 else -1


def main():
    ra = []
    for i in sorted(KS):
        h = [[round(v, 6) for v in q] for q in lam(i)[0]]
        r = {'i': i, 'duong': D[i]['duong'], 'tu': D[i]['tu'], 'hinh': h, 'dai': round(dai(h)), 'cl': 'xem_lai' if KS[i][3].get('xl') else 'tot'}
        if i in HAI_BEN:
            r['ben'] = ben(i, h)
        ra.append(r)
        print(i, r['duong'][:40], r['dai'], 'm', r['cl'], r.get('ben', ''))
    RA.write_text(json.dumps(ra, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


if __name__ == '__main__':
    main()
