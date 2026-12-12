"""Generate the book-specific stroke labels. Inputs and sources are in STROKE-NAMES.md."""

import argparse
import json
import re
import tarfile
from collections import defaultdict
from pathlib import Path

PACKAGE = Path(__file__).resolve().parents[1]
FONT = PACKAGE / "node_modules/hanzi-writer-data"
DEST = PACKAGE / "src/utils/stroke-names.json"

# hanzi-writer-data 2.0.1 has these pairs reversed. One-based, with an
# input fingerprint so the correction never runs on an updated stroke order.
SWAPS = {"盖": ("ec99ac13", 5), "滚": ("51651944", 6)}

# GF 0023 table and the matching medians, reviewed in STROKE-NAMES.md.
# These strokes are unusually slanted or compressed. Keep the general
# trajectory thresholds for all other strokes. Positions are one-based.
REVIEWED = {
    "寓": ("6c3aca61", {11: "i"}),
    "盆": ("cd9e6a8b", {5: "f"}),
    "罩": ("85326c26", {1: "f"}),
    "蓑": ("7c0eab49", {2: "f"}),
    "袋": ("e973e9b9", {4: "y"}),
    "鸢": ("db51a383", {2: "y"}),
    "德": ("50e33152", {5: "f"}),  # GF 0023 p. 465, no. 3272: 竖, not 撇.
}

# cnchar-order codes. Uppercase distinguishes forms merged in the source.
NAMES = {
    "a": "横折折撇", "b": "竖折", "B": "竖弯", "c": "横折", "E": "横钩", "e": "横撇",
    "f": "竖", "g": "竖钩", "h": "竖提", "i": "提", "j": "横", "k": "点", "l": "捺",
    "m": "撇点", "n": "撇折", "o": "横斜钩", "O": "横折弯钩", "p": "横折提",
    "q": "横折折折", "r": "横折钩", "s": "撇", "t": "弯钩", "u": "竖弯钩",
    "V": "横折弯", "v": "横折折", "w": "横折折折钩", "W": "横撇弯钩",
    "x": "竖折撇", "X": "竖折折", "y": "斜钩", "Y": "卧钩", "z": "竖折折钩",
}
FAMILIES = {key: str(i) for i, group in enumerate(("ji", "fg", "s", "kl", "abcehmnopqrtuvwxyz"), 1)
            for key in group}
# The second detailed index also merges these pairs. Only compare at its own granularity.
CHECK_NAMES = {**NAMES, "o": "横折弯钩"}
# Per-character decisions for merged forms in the school books. Multiple
# occurrences of a code in a character are listed in writing order.
FORMS = {
    "b": {
        "B": "四西尊晒洒酉酱酷酸醉醒蹲",
        "b": "世乐亡仙匹区卧喘喝密山岁岛岩岭岸峡峰巨微忘忙悔慌摇断柜梅母每毒泄海淘渠渴灿炖炬炭璃甚画矩离秽竭端繁继缺脑芒茫莓萄葛蝶诲谣距蹦遥陆顿驱龄",
        "bb": "出窟茁藏",
    },
    "e": {
        "E": "买亭亮你停傍党写军农冠劳卖叮吹咛咨啼堂塞壳壶宁它宇守安宋完宗宙定宝实审室害宵家容宽宿寄寅密富寒寓寞尝帚帝带常您按挖挥掀掌探控撑旁案楚榕次欲歌沉泞浑浓深滑演漱灾熔牢牵疏砍称稼穴究穷穹空穿突窄窖窜窝窟管粽续膀荣莹莺营蒙虎虚蛇蛋蜜觉读谊赏赛踪蹄软辉雪雷需霜饥饰饱饲饺饼饿驼骨鹤",
        "e": "久之了争互仅今仔令修假像免兔冬冰冷净凌凳初劝务努劲勇危厦又友反发叔取变叹各名含咏咚唤嘴囱图坚处备复夏夕外夜好子孔存孙孟季孤孩对将履岁岭峰度径念怜急怨怪慢戏技拔拨挣换搬支教敢敲晚暖最服李条板枝树格桶梦橙橡死段毁水永汉没泉泛泳泼泽浮涌涣渔渡游烈然熟版猛琴疼痛登确礼祖祝神祥福秽稳竖筝篷籽紧终经绝绦翅聚脆舞般艰色芝落蓬蜂补袄袍袜裂裙裤观视角解触设象趣路踏轻通邓邻酱酸释铃锋降隐难静领颈骆鱼鲈鲜鸡鹭麦鼓龄龟",
        "Ee": "勃受坡婆字学客寂披波爱玻疲皮破碗窗窿簸脖菠雾霞露额饭",
        "eE": "予凝序柔欢疑舒野",
        "ee": "双多够祭移蒸餐",
        "eee": "桑",
        "eEe": "被",
        "Eee": "察擦",
        "EE": "饮馆",
    },
    "o": {"O": "九乞亮凳吃坑壳挖机沉究航艺虎饥几丸乙亿", "o": "帆恐枫气汽热熟筑风飘飞执"},
    "v": {"V": "搬朵段毁没沿般船设躲铅"},
    "w": {"w": "仍奶扔携秀透乃场杨汤荡", "W": "哪啊坠帮窿荫邓那邦邻郁郊郎部都队防阳阴阵阿附际陆降陡除随隐隔"},
    "x": {"x": "专传转", "X": "鼎"},
    "y": {
        "Y": "密德心必志忘忠念忽态怎思急怨总恋恐恩息悠您想意愿慈稳葱蜜闷隐",
        "y": "代低减喊城底式戌戏成我或战戚截戴找晓栽氏民浅浇烧盏盛眠纸线绕腻茂藏袋裁试诚赋越钱饿鸢鼠",
        "yY": "感",
    },
}


def resolved(char, code, index):
    key = code[index]
    if key not in FORMS:
        return key
    for sequence, group in FORMS[key].items():
        if char in group and len(sequence) == code.count(key):
            return sequence[code[:index].count(key)]
    return "?"


def compatible(key, points):
    # Reject conflicting pen trajectories. Geometry never invents a label.
    x, y = points[0]
    dx, dy = points[-1][0] - x, y - points[-1][1]
    right = max(a for a, _ in points) - x
    down = y - min(b for _, b in points)
    if key == "j":
        return dx > 0 and abs(dy) < dx * .5 and down < dx * .4
    if key == "i":
        return dx > 0 and -dy > dx * .18
    if key == "f":
        return dy > 0 and abs(dx) < dy * .5
    if key == "g":
        return down > 0 and points[-1][0] < max(a for a, _ in points) - 25
    if key == "s":
        return dx < 0 and dy > -dx * .08
    if key == "k":
        return dy > 0 and abs(dx) < 370 and dy < 360
    if key == "l":
        return dx > 0 and dy > 0
    if key == "E":
        return right > 40 and 25 < right - dx < .8 * right and 18 < down < 230
    if key == "e":
        return right > 40 and right - dx > max(25, .22 * right) and down > 25
    if key in "rc":
        return right > 0 and down > 0
    if key in "yY":
        return dx > 0 and down > 0 and (down < right if key == "Y" else down >= right)
    return True


def signature(medians):
    # Same integer fingerprint as strokeName.ts. Do not bind names to a changed animation.
    value = 0
    for ch in json.dumps(medians, separators=(",", ":")):
        value = (value * 31 + ord(ch)) & 0xFFFFFFFF
    return f"{value:08x}"


def generate(archive, orders, reference):
    with tarfile.open(archive, "r:gz") as source:
        text = source.extractfile("package/cnchar.order.min.js").read().decode()
        license_text = source.extractfile("package/LICENSE").read().decode()
    # Read JSON literals only. Never run third-party package code.
    codes, _ = map(json.loads, re.findall(r"JSON\.parse\('(.*?)'\)", text))
    chars = set()
    # Pull only learning content, excluding annotations, pinyin and metadata.
    sources = {
        "chars": r'"char":\s*"(.)"',
        "lesson-chars": r'"(?:recognize|write)":\s*\[([^\]]+)\]',
        "poems": r'"lines":\s*\[([^\]]+)\]',
        "accumulation": r'"text":\s*"([^"]+)"',
        "pinyin-write-words": r'(?:word:\s*"|(?=[\u3400-\u9fff]+/))([\u3400-\u9fff]+)',
        "pinyin-write-words-textbook": r'word:\s*"([^"]+)"',
    }
    for book in ("g1b", "g2a", "g2b"):
        for stem, pattern in sources.items():
            path = PACKAGE / "src/utils" / book / (stem + ".ts")
            if not path.exists():
                continue
            values = re.findall(pattern, re.sub(r"//.*", "", path.read_text()))
            chars.update(re.findall(r"[\u3400-\u9fff]", "".join(values)))
    chars.update(re.search(r"const firstSemester = '([^']+)'", (PACKAGE / "src/special/bank.ts").read_text())[1])
    rows = {}
    held = defaultdict(str)
    for char in sorted(chars):
        file = FONT / (char + ".json")
        if char not in codes or char not in orders or char not in reference or not file.exists():
            held["missing"] += char
            continue
        code = codes[char].replace("d", "k")
        glyph = json.loads(file.read_text())
        medians = glyph["medians"]
        if not (len(code) == len(medians) == len(glyph["strokes"]) == len(reference[char])):
            held["count"] += char
            continue
        if [CHECK_NAMES[k] for k in code] != reference[char]:
            held["names"] += char
            continue
        if char in SWAPS:
            fingerprint, at = SWAPS[char]
            if signature(medians) != fingerprint:
                raise ValueError(f"Review updated paths for {char} before regenerating")
            medians[at - 1], medians[at] = medians[at], medians[at - 1]
        fingerprint = signature(medians)
        reviewed = {}
        if char in REVIEWED:
            expected, reviewed = REVIEWED[char]
            if fingerprint != expected:
                raise ValueError(f"Review updated paths for {char} before regenerating")
        # The two name indexes agree on 撇 for 德 (5). Use the reviewed 竖
        # and still require every position to match the five-category order.
        if "".join(FAMILIES[reviewed.get(i, k)] for i, k in enumerate(code, 1)) != orders[char]:
            held["order"] += char
            continue
        labels = []
        for i, points in enumerate(medians):
            if i + 1 in reviewed:
                labels.append(reviewed[i + 1])
                continue
            label = resolved(char, code, i)
            if label == "?" or not compatible(label, points):
                label = "?"
            labels.append(label)
        rows[char] = fingerprint + "".join(labels)
    payload = {"names": NAMES, "swaps": SWAPS, "entries": rows}
    DEST.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n")
    (PACKAGE / "CNCHAR-LICENSE.txt").write_text(license_text)
    total = sum(len(s) - 8 for s in rows.values())
    unknown = sum(s.count("?") for s in rows.values())
    print(f"{len(rows)} characters, {total - unknown}/{total} strokes named, held by character: {dict(held)}")
    print("Unresolved:", " ".join(c + str(i) for c, row in rows.items()
                                  for i, k in enumerate(row[8:], 1) if k == "?"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cnchar", type=Path)
    parser.add_argument("order", type=Path)
    parser.add_argument("reference", type=Path)
    args = parser.parse_args()
    orders = {r[1]: r[4] for line in args.order.read_text().splitlines()
              if len(r := line.split("\t")) >= 5 and r[3] == str(len(r[4]))}
    ref = {c: v["stroke_list"] for c, v in json.loads(args.reference.read_text()).items()}
    generate(args.cnchar, orders, ref)
