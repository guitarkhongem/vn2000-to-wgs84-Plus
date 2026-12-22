"""
Bảng giá đất tỉnh Quảng Trị theo Nghị quyết 41/2026/NQ-HĐND → dữ liệu WebGIS (docs/data/giadat_nq41.json).

NGUỒN:
    - Nghị quyết 41/2026/NQ-HĐND ngày 09/12/2026 của HĐND tỉnh Quảng Trị (hiệu lực 01/01/2027) sửa đổi, bổ sung
      Quy định Bảng giá đất ban hành kèm Nghị quyết 12/2025/NQ-HĐND: Phụ lục I đất ở, II đất TMDV + cơ sở SXKD phi
      nông nghiệp, III khu kinh tế / cửa khẩu / cảng hàng không / cao tốc, IV KCN – CCN, V minh hoạ.
    - Giá đất nông nghiệp, khoáng sản: Nghị quyết 12/2025/NQ-HĐND (không bị NQ 41 sửa đổi).
    - Số liệu dạng bảng: file "Tra_cuu_gia_dat_Quang_Tri_NQ41.html" do chủ ứng dụng cung cấp (KHÔNG nằm trong repo),
      đã đối chiếu với bản quét PDF của các phụ lục (22/12/2026): nhận dạng số Phụ lục I + II khớp 5 750 / 5 782 đoạn,
      các đoạn còn lại soi mắt; Phụ lục III, IV soi mắt.
    - Giá NQ 12/2025 (g12, để so sánh 2027 với 2026): cột giá cũ của file trên, đã đối chiếu từng đoạn với bản quét gốc
      Phụ lục II, III, VI của NQ 12/2025/NQ-HĐND (22/12/2026). Chỗ file ghi sai hoặc thiếu: data/giadat_nq12_doi_chieu.json
      ("sua" đoạn đường, "kcn" cụm công nghiệp, "con" các dòng NQ 12 không còn dòng tương ứng ở NQ 41).
    - Hình tuyến: lấy lại từ data/giadat_2026_nq12.json (scripts/build_giadat_2026.py; mạng đường © OpenStreetMap
      contributors, ODbL) cho các đoạn TRÙNG xã + tên đường + điểm đầu – cuối. KHÔNG lấy giá từ file đó.

    - 7 xã Hướng Hóa cũ: hình tuyến theo số tờ, số thửa, data/giadat_tuyen_thua.json (scripts/do_tuyen_giadat_thua.py) — thay hình ở trên.

Ghép hình tuyến: "dung" = cùng từ khoá, cùng mọi con số (giữ nguyên chất lượng "cl" của tuyến);
"gan" = mô tả gần giống, các con số vẫn phải trùng → cl "xem_lai". Tuyến chỉ trùng xã + tên đường → "tuyen_chung"
(vẽ nét đứt, người dùng tự chọn đoạn). Không ghép được → chỉ tra cứu, không vẽ.

Chạy:  python scripts/build_giadat_nq41.py "đường/dẫn/Tra_cuu_gia_dat_Quang_Tri_NQ41.html"
"""
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HINH = ROOT / "data" / "giadat_2026_nq12.json"
DOI_CHIEU = ROOT / "data" / "giadat_nq12_doi_chieu.json"
TUYEN_THUA = ROOT / "data" / "giadat_tuyen_thua.json"
RA = ROOT / "docs" / "data" / "giadat_nq41.json"

NGUON = {
    "van_ban": "Nghị quyết 41/2026/NQ-HĐND ngày 09/12/2026 của HĐND tỉnh Quảng Trị, hiệu lực từ 01/01/2027 — sửa đổi, "
               "bổ sung Quy định Bảng giá đất ban hành kèm Nghị quyết 12/2025/NQ-HĐND ngày 11/12/2025 (Phụ lục I–V)",
    "nong_nghiep": "Giá đất nông nghiệp, khoáng sản: Nghị quyết 12/2025/NQ-HĐND (không bị sửa đổi)",
    "du_lieu": "Bảng số liệu do chủ ứng dụng cung cấp, đã đối chiếu với bản quét các phụ lục",
    "nq12": "Giá năm 2026 để so sánh: Phụ lục I–VII Nghị quyết 12/2025/NQ-HĐND, đã đối chiếu với bản quét gốc",
    "hinh_hoc": "Hình đoạn đường: mạng đường © OpenStreetMap contributors (ODbL), dò theo điểm đầu – cuối; 7 xã Hướng Hóa cũ "
                "chia đoạn theo số tờ, số thửa (hình thửa VBDLIS); chỉ để tham khảo",
    "luu_y": "Vị trí (1–4) của thửa đất do cơ quan có thẩm quyền xác định.",
}

BO = set("tu den het giap duong thua dat so to bddc ban do cu tai giao voi va".split())


def bo_dau(s):
    s = unicodedata.normalize("NFD", str(s or "")).replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in s if unicodedata.category(c) != "Mn").lower()


def tu_khoa(s):
    """Mô tả → (tập từ khoá, tập con số). '05' = '5'; bỏ từ nối (từ, đến, hết, thửa đất số…)."""
    t = re.findall(r"[a-z]+|\d+", bo_dau(s))
    return frozenset(x for x in t if not x.isdigit() and x not in BO), frozenset(str(int(x)) for x in t if x.isdigit())


def giong(a, b):
    """Độ giống 0…1 của hai mô tả (đã qua tu_khoa); 0 khi con số khác nhau."""
    if a[1] != b[1]:
        return 0.0
    if not a[0] and not b[0]:
        return 1.0
    return len(a[0] & b[0]) / len(a[0] | b[0])


def diem_doan(moi, cu):
    """(tên, đầu, cuối) mới – cũ → độ giống nhỏ nhất của ba phần; điểm đầu – cuối đảo chiều vẫn là một đoạn."""
    ten = giong(moi[0], cu[0])
    return min(ten, max(min(giong(moi[1], cu[1]), giong(moi[2], cu[2])),
                        min(giong(moi[1], cu[2]), giong(moi[2], cu[1]))))


def doc_html(path):
    h = Path(path).read_text(encoding="utf-8")

    def lay(i):
        return json.loads(re.search(r'id="%s">(.*?)</script>' % i, h, re.S).group(1))
    return lay("d-seg"), lay("d-oth")


def ghep_hinh(seg, xa, cu):
    """{chỉ số đoạn mới: (đoạn cũ, 'dung' | 'gan')} — mỗi đoạn cũ dùng một lần, điểm cao ghép trước."""
    theo_xa = defaultdict(list)
    for j, d in enumerate(cu):
        if len(d.get("hinh") or []) > 1:
            theo_xa[bo_dau(d["xa"])].append((j, tuple(map(tu_khoa, (d["duong"], d["tu"], d["den"])))))
    cap = []
    for i, s in enumerate(seg):
        mo_ta = [tuple(map(tu_khoa, s[2:5]))]
        if any(s[20:23]):                       # mô tả theo NQ 12 (đoạn đã sửa mô tả)
            mo_ta.append(tuple(map(tu_khoa, (s[20] or s[2], s[21] or s[3], s[22] or s[4]))))
        chung = not (mo_ta[0][0][0] - {"tuyen", "cac"}) and not mo_ta[0][0][1]   # tên chung "Tuyến đường"
        for j, k in theo_xa[bo_dau(xa[s[0]])]:
            d = max(diem_doan(m, k) for m in mo_ta)
            if d == 1 or (d >= 0.6 and not chung):
                gia = s[18] is not None and s[18] * 1000 == cu[j]["o"][0]
                cap.append((-d, not gia, i, j))
    ra, dung_cu = {}, set()
    for d, _, i, j in sorted(cap):
        if i not in ra and j not in dung_cu:
            ra[i] = (cu[j], "dung" if d == -1 else "gan")
            dung_cu.add(j)
    return ra, dung_cu


def tuyen_chung(seg, xa, cu, ghep, dung_cu):
    """Tuyến cũ không trùng mô tả đoạn mới nào nhưng cùng xã + cùng tên đường: [{duong, xa, hinh, ds: chỉ số đoạn mới}].
    Bản đồ vẫn vẽ (nét đứt) và liệt kê các đoạn của đường đó để người dùng tự chọn — không gán giá của một đoạn."""
    theo_ten = defaultdict(list)
    for i, s in enumerate(seg):
        k = tu_khoa(s[2])
        if (k[0] - {"tuyen", "cac", "con", "lai"}) or k[1]:
            theo_ten[(bo_dau(xa[s[0]]), k)].append(i)
    ra = []
    for j, d in enumerate(cu):
        if j in dung_cu or len(d.get("hinh") or []) < 2 or d["cl"] == "thang":
            continue
        ds = theo_ten.get((bo_dau(d["xa"]), tu_khoa(d["duong"])))
        if ds:
            ra.append({"duong": seg[ds[0]][2], "i": ds, "hinh": d["hinh"]})
    return ra


def main(src):
    seg, oth = doc_html(src)
    cu = json.loads(HINH.read_text(encoding="utf-8"))
    xa = oth["wards"]
    ma = {v["ten"]: (int(k), v) for k, v in cu["nong_nghiep"].items()}
    ghep, dung_cu = ghep_hinh(seg, xa, cu["doan"])
    chung = tuyen_chung(seg, xa, cu["doan"], ghep, dung_cu)
    dc = json.loads(DOI_CHIEU.read_text(encoding="utf-8"))
    sua = {x["i"]: x for x in dc["sua"]}
    for i, x in sua.items():
        if (seg[i][2], seg[i][3]) != (x["duong"], x["tu"]):
            raise SystemExit(f"giadat_nq12_doi_chieu.json: đoạn {i} không còn là {x['duong']} — file nguồn đã đổi")
    d1000 = lambda a: [None if v is None else round(v * 1000) for v in a]  # noqa: E731
    doan = []
    for i, s in enumerate(seg):
        r = {"xa_id": ma[xa[s[0]]][0], "stt": s[1], "duong": s[2], "tu": s[3], "den": s[4],
             "o": d1000(s[5:9]), "tm": d1000(s[9:13]), "sx": d1000(s[13:17])}
        if s[23]:
            r["xa_cu"] = s[23].replace("Huyện Huyện", "Huyện")
        if s[17]:
            r["gc"] = s[17]
        if s[18] is not None:
            r["g12"] = round(s[18] * 1000)
        if i in sua:
            r.pop("g12", None)
            if sua[i]["g12"] is not None:
                r["g12"] = sua[i]["g12"]
            r["ghi12"] = sua[i]["ghi"]
        if s[19] is not None and s[19] != 1:
            r["k"] = s[19]
        if any(s[20:23]):
            r["mt12"] = [s[20] or s[2], s[21] or s[3], s[22] or s[4]]
        if i in ghep:
            d, kieu = ghep[i]
            r["hinh"], r["dai"] = d["hinh"], d.get("dai")
            r["cl"] = d["cl"] if kieu == "dung" or d["cl"] == "thang" else "xem_lai"
            if d.get("ten_osm"):
                r["ten_osm"] = d["ten_osm"]
        doan.append(r)
    for x in json.loads(TUYEN_THUA.read_text(encoding="utf-8")):
        r = doan[x["i"]]
        if (r["duong"], r["tu"]) != (x["duong"], x["tu"]):
            raise SystemExit(f"giadat_tuyen_thua.json: đoạn {x['i']} không còn là {x['duong']} — chạy lại do_tuyen_giadat_thua.py")
        r.pop("ten_osm", None)
        r.update(hinh=x["hinh"], dai=x["dai"], cl=x["cl"], theo="thua", **({"ben": x["ben"]} if "ben" in x else {}))
    # đường đã chia được đoạn theo thửa → bỏ tuyến "chỉ biết tên đường"
    chung = [t for t in chung if not any(doan[i].get("theo") for i in t["i"])]
    ks = {k["w"]: k["p"] for k in oth["ks"]}
    nn = {}
    for x in oth["nn"]:
        m, v = ma[x["w"]]
        nn[m] = {"ten": x["w"], "nhom": x["g"], "huyen_cu": v["huyen_cu"], "hnk": d1000(x["ha"]), "cln": d1000(x["ln"]),
                 "nts": d1000(x["ts"]), "rsx": d1000([x["rsx"]])[0], "lmu": d1000([x["lm"]])[0], "ks": d1000([ks.get(x["w"])])[0]}
    rieng = {}
    for k, v in oth["rules"].items():
        rieng[ma[xa[int(k)]][0]] = [list(t) for t in dict.fromkeys((a, b) for a, b in v)]
    kkt = [{"khu": x["sec"], "stt": x["stt"], "ten": x["area"], "doan": x["seg"], "tm": d1000(x["m"]), "sx": d1000(x["k"])} for x in oth["p3"]]
    kcn = [{"loai": x["g"], "stt": x["stt"], "ten": x["n"], "o_dau": x["loc"], "gia": x["p"] * 1000, "g12": x["old"] and x["old"] * 1000}
           for x in oth["p4"]]
    for x in kkt:                               # NQ 12 Phụ lục IV: các khu khác cùng giá, các mục này chưa có
        if x["stt"] in dc["kkt_moi"]:
            x["moi"] = True
    for x in dc["kcn"]:
        k = next(k for k in kcn if k["stt"] == x["stt"] and x["ten"] in k["ten"])
        k["g12"] = x["g12"]
    con = [{"xa_id": ma[x["xa"]][0], **{k: x[k] for k in ("stt", "duong", "tu", "den", "o")}} for x in dc["con"]]
    RA.write_text(json.dumps({"nguon": NGUON, "hieu_luc": "2027-01-01", "nong_nghiep": nn, "rieng": rieng, "kkt": kkt, "kcn": kcn,
                              "nq41": oth["nq41"], "pl5": oth["pl5"], "tuyen_chung": chung, "con12": con, "doan": doan}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n = len(ghep)
    print(f"{len(doan)} đoạn, {len(nn)} xã, {len(kkt)} dòng PL III, {len(kcn)} KCN/CCN; có hình tuyến {n} "
          f"(đúng mô tả {sum(k == 'dung' for _, k in ghep.values())}, gần đúng {sum(k == 'gan' for _, k in ghep.values())}), "
          f"{len(chung)} tuyến chỉ biết tên đường; "
          f"{RA.stat().st_size / 1e6:.2f} MB")
    return seg, ghep


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1])
