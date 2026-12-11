"""Unpacks a downloaded dataset archive into <dir>/raw, refusing any member path
that would land outside it, then unpacks nested .zip files the same way.
Usage: python safe_unpack.py <dataset_dir>"""
import sys, zipfile
from pathlib import Path

def unpack(archive: Path, dest: Path) -> None:
    dest.mkdir(parents=True, exist_ok=True)
    root = dest.resolve()
    with zipfile.ZipFile(archive) as z:
        for m in z.infolist():
            target = (dest / m.filename).resolve()
            if not str(target).startswith(str(root)) or m.filename.startswith("/"):
                raise SystemExit(f"unsafe path in {archive.name}: {m.filename}")
            if (m.external_attr >> 16) & 0o170000 == 0o120000:
                raise SystemExit(f"symlink in {archive.name}: {m.filename}")
        z.extractall(dest)

d = Path(sys.argv[1])
unpack(d / "download.zip", d / "raw")
for inner in sorted((d / "raw").rglob("*.zip")):
    unpack(inner, inner.with_suffix(""))
    inner.unlink()
others = [p for p in (d / "raw").rglob("*") if p.suffix.lower() in {".rar", ".7z", ".tar", ".gz"}]
print(d.name, "ok", "| other archives:", [p.name for p in others])
