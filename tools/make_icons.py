#!/usr/bin/env python3
"""アプリアイコン（PNG）を生成する。外部画像は使わない。 python3 tools/make_icons.py"""
import math, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def icon(size):
    s = size * 4
    im = Image.new("RGB", (s, s), "#2d5d55")
    d = ImageDraw.Draw(im)
    cx = cy = s / 2
    r = s * 0.28
    w = int(s * 0.07)
    # 一周しかけの輪（何周目？）
    d.arc([cx - r, cy - r, cx + r, cy + r], start=-60, end=250, fill="#f6f3ee", width=w)
    # 矢印の先端
    a = math.radians(250)
    tip = (cx + r * math.cos(a), cy + r * math.sin(a))
    ang = a + math.pi / 2
    L = s * 0.11
    p1 = (tip[0] + L * math.cos(ang), tip[1] + L * math.sin(ang))
    p2 = (tip[0] + L * 0.9 * math.cos(ang - 2.3), tip[1] + L * 0.9 * math.sin(ang - 2.3))
    p3 = (tip[0] + L * 0.9 * math.cos(ang + 2.3), tip[1] + L * 0.9 * math.sin(ang + 2.3))
    d.polygon([p1, p2, p3], fill="#f6f3ee")
    # 中心の点（いまの自分）
    dr = s * 0.06
    d.ellipse([cx - dr, cy - dr, cx + dr, cy + dr], fill="#e8b04b")
    return im.resize((size, size), Image.LANCZOS)

os.makedirs(os.path.join(ROOT, "icons"), exist_ok=True)
for name, size in [("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)]:
    icon(size).save(os.path.join(ROOT, "icons", name))
print("ok")
