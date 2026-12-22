"""Test ghép hình tuyến của scripts/build_giadat_nq41.py — không cần file HTML gốc."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scripts"))
import build_giadat_nq41 as G  # noqa: E402

H = [[106.7, 16.6], [106.71, 16.61]]


def seg(duong, tu, den, cu=("", "", "")):
    return [0, "1.1", duong, tu, den] + [0] * 12 + ["", 1000, 1, *cu, "", ""]


def cu(duong, tu, den):
    return {"xa": "Xã A", "duong": duong, "tu": tu, "den": den, "o": [1000000], "hinh": H, "cl": "tot"}


def test_ghep_dung_dao_chieu_va_so_khac():
    s = [seg("Lê Duẩn", "Cầu A", "Thửa đất số 05, tờ BĐĐC số 7"), seg("Lê Duẩn", "Cầu B", "Thửa đất số 6, tờ BĐĐC số 7")]
    g, dung = G.ghep_hinh(s, ["Xã A"], [cu("Lê Duẩn", "Đến hết thửa đất 5, tờ BĐĐC số 7", "Cầu A")])
    assert {i: k for i, (_, k) in g.items()} == {0: "dung"} and dung == {0}


def test_ten_chung_phai_trung_hoan_toan():
    s = [seg("Tuyến đường", "Nhà văn hoá thôn Một", "Cầu Đá")]
    assert G.ghep_hinh(s, ["Xã A"], [cu("Tuyến đường", "Nhà văn hoá thôn Hai", "Cầu Đá")])[0] == {}


def test_mo_ta_cu_va_tuyen_chung():
    s = [seg("Hùng Vương", "Hồ mới", "Chợ", cu=("", "Cổng trường", "Ga")), seg("Hùng Vương", "Chợ", "Đình")]
    c = [cu("Hùng Vương", "Cổng trường", "Ga"), cu("Hùng Vương", "Bến xe", "Sân bóng"), cu("Lê Lợi", "X", "Y")]
    g, dung = G.ghep_hinh(s, ["Xã A"], c)
    assert list(g) == [0]
    assert [(t["duong"], t["i"]) for t in G.tuyen_chung(s, ["Xã A"], c, g, dung)] == [("Hùng Vương", [0, 1])]


def test_doi_chieu_nq12_da_vao_du_lieu():
    """Các chỗ sửa theo bản gốc NQ 12 phải có trong dữ liệu đã dựng; tỉ lệ TMDV 55 %, SXKD 50 % khớp khi giá không đổi."""
    import json
    d = json.loads(G.RA.read_text(encoding="utf-8"))
    dc = json.loads(G.DOI_CHIEU.read_text(encoding="utf-8"))
    for x in dc["sua"]:
        o = d["doan"][x["i"]]
        assert (o["duong"], o["tu"], o.get("g12"), o["ghi12"]) == (x["duong"], x["tu"], x["g12"], x["ghi"])
    assert next(k for k in d["kcn"] if k["stt"] == "2.20")["g12"] == 420000
    assert len(d["con12"]) == len(dc["con"]) and all(x["o"] > 0 for x in d["con12"])
    for o in d["doan"]:
        if o.get("g12") == o["o"][0]:
            assert abs(o["tm"][0] - o["g12"] * 0.55) <= 501 and abs(o["sx"][0] - o["g12"] * 0.5) <= 501


def test_tuyen_theo_thua_da_vao_du_lieu():
    """Đoạn chia theo thửa: đúng mô tả, đường liền mạch, không còn tuyến "chỉ biết tên đường" cho cùng đoạn; không lộ dữ liệu thửa."""
    import json
    import math
    d = json.loads(G.RA.read_text(encoding="utf-8"))
    tuyen = json.loads(G.TUYEN_THUA.read_text(encoding="utf-8"))
    chung = {i for t in d["tuyen_chung"] for i in t["i"]}
    for x in tuyen:
        assert set(x) <= {"i", "duong", "tu", "hinh", "dai", "cl", "ben"}
        o = d["doan"][x["i"]]
        assert (o["duong"], o["tu"], o["hinh"], o["theo"]) == (x["duong"], x["tu"], x["hinh"], "thua") and x["i"] not in chung
        dai = sum(math.hypot((a[0] - b[0]) * 106700, (a[1] - b[1]) * 110650) for a, b in zip(x["hinh"], x["hinh"][1:]))
        assert abs(dai - x["dai"]) < 0.01 * dai + 2
    # hai đoạn nối nhau tại thửa 34, tờ 60 (đường Hồ Chí Minh nhánh Tây, Khe Sanh)
    t = {x["i"]: x for x in tuyen}
    assert t[5174]["hinh"][-1] == t[5177]["hinh"][0] and t[5174]["ben"] == -t[5175]["ben"]
