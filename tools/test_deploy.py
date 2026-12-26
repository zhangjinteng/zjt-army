"""Exercise the actual web build in a disposable site, without contacting production."""
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from deploy import CONFIG, PAGES, install


class DeployTest(unittest.TestCase):
    def test_site(self):
        site = Path("build/site")
        version = json.loads((site / "version.json").read_bytes())["commit"]
        old = "0" * 40
        with tempfile.TemporaryDirectory() as tmp, tempfile.TemporaryFile() as buf, ZipFile(buf, "w") as package:
            root = Path(tmp)
            for item in site.rglob("*"):
                if item.is_file():
                    package.write(item, "archive/" + item.relative_to(site).as_posix())
            index = root / "index.html"
            index.write_text("online")
            install(root, package, version, None, lambda: old)
            self.assertEqual(index.read_text(), "online")
            with self.assertRaises(ValueError):
                install(root, package, old, None, lambda: old)
            self.assertEqual(index.read_text(), "online")

            previous = root / "army-releases" / old
            previous.mkdir()
            (previous / CONFIG).write_text("{}")
            live = root / CONFIG
            live.write_text("{}")
            install(root, package, version, old, lambda: version)
            for name in (*PAGES, CONFIG, "version.json"):
                self.assertEqual((root / name).read_bytes(), (site / name).read_bytes())
            self.assertTrue((root / "army-releases" / version / "assets/main/index.js").is_file())
            live.write_text('{"override":1}')
            install(root, package, version, old, lambda: version)
            self.assertEqual(json.loads(live.read_bytes()), {"override": 1})
            package.writestr("archive/../unexpected.php", "no")
            with self.assertRaises(ValueError):
                install(root, package, version, old, lambda: version)
            self.assertFalse((root / "unexpected.php").exists())


if __name__ == "__main__":
    unittest.main()
