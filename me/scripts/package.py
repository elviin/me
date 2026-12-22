"""Write a byte-stable Chrome upload from the clean store build (standard library only)."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile, ZipInfo

root = Path("release/chrome")
manifest = json.loads((root / "manifest.json").read_bytes())
version = manifest["version"]
if manifest["manifest_version"] != 3 or manifest["permissions"] != ["storage"] or "optional_permissions" in manifest:
    raise ValueError("Expected the browser-only MV3 build")
if manifest["host_permissions"] != ["https://api.frankfurter.dev/*"]:
    raise ValueError("Unexpected network access")
files = set("""manifest.json LICENSE background.js content_script.js options.html options.js
popup.html popup.js ui.css wordmark.svg""".split())
for size in (16, 32, 48, 128):
    files.add(f"icon-{size}.png")
    for theme in ("light", "dark"):
        files.add(f"toolbar-{theme}-{size}.png")
for lang in ("ar", "cs", "de", "en", "es", "fr", "zh_CN"):
    name = f"_locales/{lang}/messages.json"
    files.add(name)
    strings = json.loads((root / name).read_bytes())
    for key, limit in (("name", 75), ("description", 132), ("title", 75)):
        if not 0 < len(strings[key]["message"].strip()) <= limit:
            raise ValueError(f"{lang}: invalid {key}")
actual = {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()}
if actual != files:
    raise ValueError(f"Unexpected or missing files: {actual ^ files}")
for name in files:
    path = root / name
    if path.is_symlink() or not path.stat().st_size:
        raise ValueError(name)
    if name.endswith(".js") and any(token in path.read_text(encoding="utf-8") for token in
                                   ("sendNativeMessage", "nativeMessaging", "install:keychain", "sourceMappingURL=", "eval(", "new Function(")):
        raise ValueError(f"Forbidden code in {name}")

# A small archive stored without compression avoids zlib differences across hosts.
target = root.parent / f"ME-chrome-{version}.zip"
with ZipFile(target, "w") as archive:
    for name in sorted(files):
        entry = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
        entry.create_system = 3
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, (root / name).read_bytes())
with ZipFile(target) as archive:
    if archive.namelist() != sorted(files) or archive.testzip() is not None:
        raise ValueError("Invalid ZIP structure or CRC")
    for name in files:
        if archive.read(name) != (root / name).read_bytes():
            raise ValueError(f"Archive differs from build: {name}")
checksum = f"{sha256(target.read_bytes()).hexdigest()}  {target.name}\n"
target.with_suffix(".zip.sha256").write_bytes(checksum.encode("ascii"))
print(checksum, end="")
