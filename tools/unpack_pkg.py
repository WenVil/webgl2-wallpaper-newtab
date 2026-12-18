#!/usr/bin/env python3
"""Wallpaper Engine scene.pkg unpacker & .tex to PNG converter."""

from __future__ import annotations

import argparse
import io
import os
import struct
from pathlib import Path
from typing import Dict, Iterable, Tuple

import lz4.block
import numpy as np
from PIL import Image


def read_cstr(buf: bytes, offset: int) -> Tuple[str, int]:
    end = buf.index(0, offset)
    return buf[offset:end].decode("ascii", errors="replace"), end + 1


def decode_tex_bytes(data: bytes, is_flow_mask: bool = False) -> Image.Image:
    """Decode a Wallpaper Engine TEXV/TEXI/TEXB payload into a PIL Image."""
    _texv, pos = read_cstr(data, 0)
    _texi, pos = read_cstr(data, pos)
    fmt, _flags, _tex_w, _tex_h, img_w, img_h, _unk = struct.unpack_from("<7I", data, pos)
    pos += 28
    texb, pos = read_cstr(data, pos)
    _img_count = struct.unpack_from("<I", data, pos)[0]
    pos += 4

    free_fmt = -1
    if texb in ("TEXB0003", "TEXB0004"):
        free_fmt = struct.unpack_from("<i", data, pos)[0]
        pos += 4
        if texb == "TEXB0004":
            _is_video = struct.unpack_from("<I", data, pos)[0]
            pos += 4

    _mip_count = struct.unpack_from("<I", data, pos)[0]
    pos += 4
    mw, mh, is_lz4, uncomp_sz, comp_sz = struct.unpack_from("<5I", data, pos)
    pos += 20
    raw = data[pos : pos + comp_sz]
    if is_lz4:
        raw = lz4.block.decompress(raw, uncompressed_size=uncomp_sz)

    if free_fmt != -1:
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
    elif fmt == 0:
        im = Image.frombytes("RGBA", (mw, mh), raw)
    elif fmt == 4:
        im = Image.frombytes("RGBA", (mw, mh), raw, "bcn", 3)
    elif fmt == 7:
        im = Image.frombytes("RGBA", (mw, mh), raw, "bcn", 1)
    elif fmt == 8:
        arr = np.frombuffer(raw, dtype=np.uint8).reshape((mh, mw, 2))
        if is_flow_mask:
            rgba = np.zeros((mh, mw, 4), dtype=np.uint8)
            rgba[:, :, 0] = arr[:, :, 0]
            rgba[:, :, 1] = arr[:, :, 1]
            rgba[:, :, 3] = 255
        else:
            # RG88 image sprites pack Luminance in R and Alpha in G
            rgba = np.stack([arr[:, :, 0], arr[:, :, 0], arr[:, :, 0], arr[:, :, 1]], axis=-1)
        im = Image.fromarray(rgba, "RGBA")
    elif fmt == 9:
        arr = np.frombuffer(raw, dtype=np.uint8).reshape((mh, mw))
        im = Image.fromarray(arr, "L")
    else:
        raise ValueError(f"Unsupported .tex format code: {fmt}")

    if im.size != (img_w, img_h) and img_w <= im.width and img_h <= im.height:
        im = im.crop((0, 0, img_w, img_h))
    return im


def read_pkg_index(pkg_path: Path) -> Tuple[int, Dict[str, Tuple[int, int]]]:
    """Read file table from a Wallpaper Engine .pkg container."""
    with pkg_path.open("rb") as f:
        magic_len = struct.unpack("<I", f.read(4))[0]
        _magic = f.read(magic_len)
        count = struct.unpack("<I", f.read(4))[0]
        entries: Dict[str, Tuple[int, int]] = {}
        for _ in range(count):
            name_len = struct.unpack("<I", f.read(4))[0]
            name = f.read(name_len).decode("utf-8", errors="replace")
            offset, size = struct.unpack("<II", f.read(8))
            entries[name] = (offset, size)
        data_start = f.tell()
    return data_start, entries


def unpack_pkg(
    pkg_path: Path,
    out_dir: Path,
    convert_tex: bool = True,
    skip_exts: Iterable[str] = (),
) -> int:
    """Unpack all entries from pkg_path into out_dir, optionally decoding .tex to .png."""
    skip_set = {e.lower() for e in skip_exts}
    data_start, entries = read_pkg_index(pkg_path)
    out_dir.mkdir(parents=True, exist_ok=True)
    exported = 0

    with pkg_path.open("rb") as f:
        for name, (offset, size) in entries.items():
            ext = Path(name).suffix.lower()
            if ext in skip_set:
                continue
            f.seek(data_start + offset)
            payload = f.read(size)
            dst = out_dir / name
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(payload)
            exported += 1
            if convert_tex and ext == ".tex":
                im = decode_tex_bytes(payload, is_flow_mask=("masks" in name.lower()))
                im.save(dst.with_suffix(".png"))
    return exported


def main() -> None:
    parser = argparse.ArgumentParser(description="Unpack Wallpaper Engine .pkg and convert .tex files.")
    parser.add_argument("pkg", type=Path, help="Path to scene.pkg")
    parser.add_argument("out", type=Path, help="Output directory")
    parser.add_argument("--no-tex", action="store_true", help="Skip converting .tex to .png")
    parser.add_argument("--skip-audio", action="store_true", help="Skip .ogg/.mp3 files")
    args = parser.parse_args()

    skip = (".ogg", ".mp3") if args.skip_audio else ()
    count = unpack_pkg(args.pkg, args.out, convert_tex=not args.no_tex, skip_exts=skip)
    print(f"Unpacked {count} entries into {args.out}")


if __name__ == "__main__":
    main()
