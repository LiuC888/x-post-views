import json
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile


ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    version = manifest["version"]
    script = (ROOT / "post-views.js").read_text(encoding="utf-8")
    matches = "\n".join(
        f"// @match        {pattern}"
        for pattern in manifest["content_scripts"][0]["matches"]
    )
    header = f"""// ==UserScript==
// @name         {manifest['name']}
// @name:en      X Post Views
// @namespace    urn:x-post-views
// @version      {version}
// @description  {manifest['description']}
{matches}
// @run-at       document-start
// @sandbox      raw
// @grant        none
// @noframes
// ==/UserScript==
"""

    DIST.mkdir(exist_ok=True)
    zip_path = DIST / f"x-post-views-chrome-v{version}.zip"
    with ZipFile(zip_path, "w", compression=ZIP_DEFLATED) as archive:
        for name in ("manifest.json", "post-views.js", *manifest["icons"].values()):
            archive.write(ROOT / name, name)

    script_path = DIST / "x-post-views.user.js"
    script_path.write_text(f"{header}\n{script}", encoding="utf-8", newline="\n")
    print(zip_path.relative_to(ROOT))
    print(script_path.relative_to(ROOT))


if __name__ == "__main__":
    main()
