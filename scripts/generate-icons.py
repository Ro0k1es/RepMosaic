#!/usr/bin/env python3
"""
RepMosaic 图标与启动图全套生成器
用法：
  python3 scripts/generate-icons.py [源图路径，默认 assets/icon-source.png]

输出：
  - public/icon-512.png, public/icon-192.png, public/apple-touch-icon.png（满幅，供 PWA/Web 使用）
  - docs/images/icon.png（带 22% 圆角，供 README 展示）
  - android/app/src/main/res/mipmap-*/ic_launcher.png（传统方形圆角图标）
  - android/app/src/main/res/mipmap-*/ic_launcher_round.png（抗锯齿圆形图标）
  - android/app/src/main/res/mipmap-*/ic_launcher_foreground.png（自适应图标前景，精准对齐 66dp 安全区）
  - android/app/src/main/res/values/ic_launcher_background.xml & drawable/ic_launcher_background.xml（自动匹配源图边缘深色）
  - android/app/src/main/res/drawable*/splash.png（#0a0c10 暗夜启动图）
"""

from __future__ import annotations

import math
import sys
from pathlib import Path
from typing import Tuple

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent

MIPMAP_SIZES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}

ADAPTIVE_FG_SIZES = {
    "mdpi": 108,
    "hdpi": 162,
    "xhdpi": 216,
    "xxhdpi": 324,
    "xxxhdpi": 432,
}

SPLASH_SIZES = {
    "drawable/splash.png": (2732, 2732),
    "drawable-port-mdpi/splash.png": (320, 480),
    "drawable-port-hdpi/splash.png": (480, 800),
    "drawable-port-xhdpi/splash.png": (720, 1280),
    "drawable-port-xxhdpi/splash.png": (960, 1600),
    "drawable-port-xxxhdpi/splash.png": (1280, 1920),
    "drawable-land-mdpi/splash.png": (480, 320),
    "drawable-land-hdpi/splash.png": (800, 480),
    "drawable-land-xhdpi/splash.png": (1280, 720),
    "drawable-land-xxhdpi/splash.png": (1600, 960),
    "drawable-land-xxxhdpi/splash.png": (1920, 1280),
}

SPLASH_BG_RGB = (10, 12, 16)  # #0a0c10 与 capacitor.config.json 保持一致


def detect_corner_bg(im: Image.Image) -> Tuple[int, int, int]:
    arr = np.array(im.convert("RGB"))
    h, w, _ = arr.shape
    patches = [
        arr[2:18, 2:18],
        arr[2:18, w - 18 : w - 2],
        arr[h - 18 : h - 2, 2:18],
        arr[h - 18 : h - 2, w - 18 : w - 2],
    ]
    avg = np.mean([p.mean(axis=(0, 1)) for p in patches], axis=0)
    return tuple(int(round(c)) for c in avg)


def recenter_and_zoom(
    im: Image.Image,
    bg_rgb: Tuple[int, int, int],
    target_size: int = 1024,
    target_fill: float = 0.64,
) -> Image.Image:
    """找到主体包围盒并精确居中，同时调节占比使其充满但不拥挤。"""
    rgb = im.convert("RGB")
    arr = np.array(rgb, dtype=np.int16)
    bg = np.array(bg_rgb, dtype=np.int16)
    diff = np.max(np.abs(arr - bg), axis=2)
    ys, xs = np.where(diff > 18)
    if len(xs) == 0:
        return rgb.resize((target_size, target_size), Image.Resampling.LANCZOS)

    x0, x1 = int(xs.min()), int(xs.max())
    y0, y1 = int(ys.min()), int(ys.max())
    subj_w = max(1, x1 - x0 + 1)
    subj_h = max(1, y1 - y0 + 1)
    max_dim = max(subj_w, subj_h)

    desired_px = target_size * target_fill
    scale = desired_px / max_dim
    # 不做过度放大，保持锐利度
    scale = min(scale, 1.35)

    # 先按主体中心扩展裁取足够大的背景区域
    cx = (x0 + x1) / 2.0
    cy = (y0 + y1) / 2.0
    half_crop = target_size / (2.0 * scale)

    canvas = Image.new("RGB", (target_size, target_size), bg_rgb)
    # 通过仿射变换一次完成平移+缩放（Lanczos 抗锯齿）
    src_resized = rgb.resize(
        (max(1, round(rgb.width * scale)), max(1, round(rgb.height * scale))),
        Image.Resampling.LANCZOS,
    )
    paste_x = round(target_size / 2.0 - cx * scale)
    paste_y = round(target_size / 2.0 - cy * scale)

    # 若原图边沿暴露在 canvas 内部，先把边沿边缘柔化到纯 bg_rgb
    canvas.paste(src_resized, (paste_x, paste_y))

    # 在四周边缘 12% 区域做平滑渐隐混合到纯 bg_rgb，保证零接缝
    c_arr = np.array(canvas, dtype=np.float32)
    yy, xx = np.mgrid[0:target_size, 0:target_size]
    nx = np.abs(xx - target_size / 2.0) / (target_size / 2.0)
    ny = np.abs(yy - target_size / 2.0) / (target_size / 2.0)
    edge = np.maximum(nx, ny)
    # 0.78 -> 0.96 平滑融合到角落主背景色
    t = np.clip((edge - 0.78) / (0.96 - 0.78), 0.0, 1.0)
    t = t * t * (3.0 - 2.0 * t)
    bg_arr = np.array(bg_rgb, dtype=np.float32)
    blended = c_arr * (1.0 - t[..., None]) + bg_arr * t[..., None]
    _ = half_crop
    return Image.fromarray(np.clip(blended, 0, 255).astype(np.uint8), mode="RGB")


def rounded_mask(size: int, radius_ratio: float = 0.225) -> Image.Image:
    scale = 4
    big = Image.new("L", (size * scale, size * scale), 0)
    draw = ImageDraw.Draw(big)
    r = round(size * scale * radius_ratio)
    draw.rounded_rectangle((0, 0, size * scale - 1, size * scale - 1), radius=r, fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def circle_mask(size: int) -> Image.Image:
    scale = 4
    big = Image.new("L", (size * scale, size * scale), 0)
    draw = ImageDraw.Draw(big)
    draw.ellipse((0, 0, size * scale - 1, size * scale - 1), fill=255)
    return big.resize((size, size), Image.Resampling.LANCZOS)


def apply_mask(im: Image.Image, mask: Image.Image) -> Image.Image:
    rgba = im.convert("RGBA")
    rgba.putalpha(mask)
    return rgba


def make_adaptive_foreground(master: Image.Image, bg_rgb: Tuple[int, int, int], size: int) -> Image.Image:
    """
    Android Adaptive Icon 前景（108dp 画布，安全圆直径 ~66dp = 61.1%，桌面裁切视口 72dp = 66.7%）。
    master 中主体占 58%，这里缩放到 0.72 倍居中，使主体占 108dp 画布约 41.8%（占 72dp 视口约 62.6%），
    保证圆形/方圆/圆角矩形桌面都留有均衡呼吸感且绝不裁切四角；边缘仅在最外圈 86%~99% 渐隐到透明。
    """
    master_1024 = master.resize((1024, 1024), Image.Resampling.LANCZOS)
    fg_1024 = Image.new("RGBA", (1024, 1024), (*bg_rgb, 0))

    inner = round(1024 * 0.72)
    scaled = master_1024.resize((inner, inner), Image.Resampling.LANCZOS).convert("RGBA")

    # 仅在最外圈纯净背景区（0.86 ~ 0.99）渐隐到透明，绝对不伤及主体任何边角
    yy, xx = np.mgrid[0:inner, 0:inner]
    nx = np.abs(xx - inner / 2.0) / (inner / 2.0)
    ny = np.abs(yy - inner / 2.0) / (inner / 2.0)
    edge = np.maximum(nx, ny)
    alpha = 1.0 - np.clip((edge - 0.86) / (0.99 - 0.86), 0.0, 1.0)
    alpha = alpha * alpha * (3.0 - 2.0 * alpha)
    alpha_img = Image.fromarray(np.clip(alpha * 255, 0, 255).astype(np.uint8), mode="L")
    scaled.putalpha(alpha_img)

    offset = (1024 - inner) // 2
    fg_1024.paste(scaled, (offset, offset), scaled)
    return fg_1024.resize((size, size), Image.Resampling.LANCZOS)


def make_splash(master: Image.Image, width: int, height: int) -> Image.Image:
    canvas = Image.new("RGBA", (width, height), (*SPLASH_BG_RGB, 255))
    short = min(width, height)
    badge_size = max(72, round(short * 0.25))

    # 柔和低饱和暖陶土中心环境光晕
    glow_size = round(badge_size * 2.1)
    glow = Image.new("RGBA", (glow_size, glow_size), (0, 0, 0, 0))
    g_draw = ImageDraw.Draw(glow)
    g_draw.ellipse(
        (glow_size * 0.15, glow_size * 0.15, glow_size * 0.85, glow_size * 0.85),
        fill=(198, 132, 108, 22),
    )
    glow = glow.filter(ImageFilter.GaussianBlur(radius=max(8, round(glow_size * 0.16))))
    canvas.alpha_composite(glow, ((width - glow_size) // 2, (height - glow_size) // 2))

    # 居中的圆角新图标徽章
    badge = master.resize((badge_size, badge_size), Image.Resampling.LANCZOS)
    badge_rgba = apply_mask(badge, rounded_mask(badge_size, 0.23))
    # 轻微描边提亮
    border_layer = Image.new("RGBA", (badge_size, badge_size), (0, 0, 0, 0))
    b_draw = ImageDraw.Draw(border_layer)
    b_draw.rounded_rectangle(
        (0, 0, badge_size - 1, badge_size - 1),
        radius=round(badge_size * 0.23),
        outline=(255, 255, 255, 26),
        width=max(1, round(badge_size * 0.01)),
    )
    badge_rgba = Image.alpha_composite(badge_rgba, border_layer)
    canvas.alpha_composite(badge_rgba, ((width - badge_size) // 2, (height - badge_size) // 2))
    return canvas.convert("RGB")


def write_android_bg_xml(hex_color: str) -> None:
    values_xml = ROOT / "android/app/src/main/res/values/ic_launcher_background.xml"
    values_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        f'    <color name="ic_launcher_background">{hex_color}</color>\n'
        "</resources>\n",
        encoding="utf-8",
    )
    drawable_xml = ROOT / "android/app/src/main/res/drawable/ic_launcher_background.xml"
    drawable_xml.write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n'
        f'    <solid android:color="{hex_color}" />\n'
        "</shape>\n",
        encoding="utf-8",
    )


def main() -> None:
    src_path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "assets/icon-source.png"
    raw = Image.open(src_path).convert("RGB")
    bg_rgb = detect_corner_bg(raw)
    hex_bg = "#{:02X}{:02X}{:02X}".format(*bg_rgb)
    print(f"Source: {src_path} ({raw.size}), detected corner bg: {hex_bg}")

    # 统一归一化成 1024x1024 主源图（主体占比 ~58%，圆形和圆角都完美居中不顶边）
    master = recenter_and_zoom(raw, bg_rgb, target_size=1024, target_fill=0.58)
    master_path = ROOT / "assets/icon-source.png"
    master_path.parent.mkdir(parents=True, exist_ok=True)
    master.save(master_path, "PNG", optimize=True)
    print(f"Wrote master: {master_path}")

    # PWA / Web 图标（满幅）
    for rel, sz in [
        ("public/icon-512.png", 512),
        ("public/icon-192.png", 192),
        ("public/apple-touch-icon.png", 180),
    ]:
        out = ROOT / rel
        master.resize((sz, sz), Image.Resampling.LANCZOS).save(out, "PNG", optimize=True)
        print(f"Wrote {rel} ({sz}x{sz})")

    # README 展示图标（带圆角透明边）
    docs_icon = ROOT / "docs/images/icon.png"
    apply_mask(master.resize((180, 180), Image.Resampling.LANCZOS), rounded_mask(180, 0.225)).save(
        docs_icon, "PNG", optimize=True
    )
    print(f"Wrote docs/images/icon.png (180x180 rounded)")

    # Android mipmap 图标
    res_dir = ROOT / "android/app/src/main/res"
    for density, sz in MIPMAP_SIZES.items():
        mdir = res_dir / f"mipmap-{density}"
        mdir.mkdir(parents=True, exist_ok=True)
        resized = master.resize((sz, sz), Image.Resampling.LANCZOS)
        apply_mask(resized, rounded_mask(sz, 0.22)).save(mdir / "ic_launcher.png", "PNG", optimize=True)
        apply_mask(resized, circle_mask(sz)).save(mdir / "ic_launcher_round.png", "PNG", optimize=True)

    for density, sz in ADAPTIVE_FG_SIZES.items():
        mdir = res_dir / f"mipmap-{density}"
        make_adaptive_foreground(master, bg_rgb, sz).save(
            mdir / "ic_launcher_foreground.png", "PNG", optimize=True
        )

    write_android_bg_xml(hex_bg)
    print(f"Updated Android mipmaps & ic_launcher_background -> {hex_bg}")

    # Android 启动图
    for rel, (w, h) in SPLASH_SIZES.items():
        out = res_dir / rel
        out.parent.mkdir(parents=True, exist_ok=True)
        make_splash(master, w, h).save(out, "PNG", optimize=True)
    print(f"Updated {len(SPLASH_SIZES)} splash screens.")


if __name__ == "__main__":
    main()
