"""Pinned copy runs as www on the production host. No git, shell or package installs."""
import json
import os
from pathlib import Path
import re
import shutil
import stat
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile


REPO = "zhangjinteng/zjt-army"
ROOT = Path("/www/wwwroot/army.irun.top")
PAGES = ("preview.html", "battle.html", "index.html")
CONFIG = "battle-config.json"
SHA = r"[0-9a-f]{40}"
REQUIRED = (*PAGES, CONFIG, "version.json", "battle-lite.js", "assets/main/index.js",
            "src/settings.json", "cocos-js/cc.js", "lab.js", "battle.css")


def head(branch):
    with urlopen("https://api.github.com/repos/" + REPO + "/commits/" + branch, timeout=15) as response:
        return json.load(response)


def unpack(archive, dest, source):
    size = 0
    for item in archive.infolist():
        if item.is_dir():
            continue
        name = item.filename.partition("/")[2]
        size += item.file_size
        if (not re.fullmatch(r"([A-Za-z0-9_-]+/)*([A-Za-z0-9_-]+\.(bundle\.js|js|json|html|css|bin|svg|png|jpg|txt|wav|woff2)|LICENSE)", name)
                or stat.S_ISLNK(item.external_attr >> 16) or size > 100 * 1024 * 1024):
            raise ValueError("Unexpected site file or size: " + name)
        target = dest / name
        target.parent.mkdir(parents=True, exist_ok=True)
        with archive.open(item) as data, target.open("xb") as out:
            shutil.copyfileobj(data, out)
    for file in REQUIRED:
        if not (dest / file).stat().st_size:
            raise ValueError(file)
    if json.loads((dest / "version.json").read_bytes()) != {"commit": source}:
        raise ValueError("Wrong release")
    json.loads((dest / CONFIG).read_bytes())
    for file in PAGES:
        if "/army-releases/" + source + "/" not in (dest / file).read_text(encoding="utf8"):
            raise ValueError("Wrong asset base: " + file)


def install(root, archive, source, previous, current):
    if not re.fullmatch(SHA, source) or (previous and not re.fullmatch(SHA, previous)):
        raise ValueError("Invalid revision")
    releases = root / "army-releases"
    releases.mkdir(exist_ok=True)
    if releases.is_symlink():
        raise ValueError("Unexpected release path")
    release = releases / source
    with tempfile.TemporaryDirectory(dir=str(releases)) as tmp:
        work = Path(tmp)
        staged = work / "site"
        staged.mkdir(mode=0o755)
        unpack(archive, staged, source)
        # Only upgrade the tracked config when the live copy has no operator changes.
        files = list(PAGES) + ["version.json"]
        config = root / CONFIG
        if not config.exists() or (previous and config.read_bytes() == (releases / previous / CONFIG).read_bytes()):
            files.insert(0, CONFIG)
        elif config.read_bytes() != (staged / CONFIG).read_bytes():
            print("Keeping live battle-config.json override")
        for name in files:
            shutil.copyfile(str(staged / name), str(work / name))
        if current() != source:
            print("Superseded", source)
            return
        # Each entry references a complete immutable directory, including during a switch.
        if not release.exists():
            staged.rename(release)
        elif release.is_symlink() or (release / "version.json").read_bytes() != (staged / "version.json").read_bytes():
            raise ValueError("Release directory conflict")
        for name in files:
            os.replace(str(work / name), str(root / name))
    print("Published", source)
    older = [p for p in releases.iterdir() if re.fullmatch(SHA, p.name) and p.name not in (source, previous)
             and not p.is_symlink() and (p / "version.json").is_file()]
    for path in sorted(older, key=lambda p: p.stat().st_mtime, reverse=True)[1:]:
        shutil.rmtree(str(path))


def main():
    os.umask(0o022)
    build = head("army-web")
    match = re.fullmatch("Deploy (" + SHA + ")", build["commit"]["message"].strip())
    if not match or not re.fullmatch(SHA, build["sha"]):
        raise ValueError("Unexpected build commit")
    source = match.group(1)
    stamp = ROOT / "version.json"
    previous = json.loads(stamp.read_bytes())["commit"] if stamp.exists() else None
    if previous == source:
        return
    url = "https://codeload.github.com/" + REPO + "/zip/" + build["sha"]
    with tempfile.TemporaryFile() as data:
        with urlopen(url, timeout=60) as response:
            shutil.copyfileobj(response, data)
        with ZipFile(data) as package:
            install(ROOT, package, source, previous, lambda: head("main")["sha"])


if __name__ == "__main__":
    main()
