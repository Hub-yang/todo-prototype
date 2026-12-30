"""展示文件的豁免只适用于已核对的两个入口。"""
import re
import unittest
from pathlib import Path
from urllib.parse import unquote, urlsplit

from classify_changes import DISPLAY

ROOT = Path(__file__).resolve().parents[2]


class Guides(unittest.TestCase):
    def test_links(self):
        self.assertEqual(set(DISPLAY), {b".docs/README.md", b".docs/progress.md"})
        for name in DISPLAY:
            page = ROOT / name.decode()
            links = re.findall(r"\]\(([^)\s]+)\)", page.read_text(encoding="utf-8"))
            self.assertTrue(links)
            for target in links:
                with self.subTest(page=name, url=target):
                    url = urlsplit(target)
                    if url.scheme == "https":
                        continue
                    self.assertFalse(url.scheme or url.netloc)
                    path = (page.parent / unquote(url.path)).resolve() if url.path else page
                    self.assertTrue(path.is_relative_to(ROOT) and path.exists())
                    self.assertIn(path.name, {entry.name for entry in path.parent.iterdir()})
                    if url.fragment:
                        headings = re.findall(r"^#+ (.+)$", path.read_text(encoding="utf-8"), re.M)
                        self.assertIn(unquote(url.fragment), {h.lower().replace(" ", "-") for h in headings})
