"""Deployment files: the SPA rewrite in vercel.json, the function files under api/, and index.html."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
FUNCTION_FILES = sorted(p for p in (ROOT / "api").rglob("*.py") if "_lib" not in p.parts)


def destination_for(path):
    """The rewrite Vercel would apply. Rewrites only apply when no file or function has the path."""
    for rule in CONFIG["rewrites"]:
        match = re.fullmatch(rule["source"], path)
        if match:
            return rule["destination"].replace("$1", match.group(1))
    return None


class RewriteTest(unittest.TestCase):
    def test_client_routes_serve_the_app(self):
        for path in ("/results", "/about", "/verification", "/trends", "/destinations", "/apis"):
            with self.subTest(path=path):
                self.assertEqual(destination_for(path), "/index.html")

    def test_api_paths_are_never_sent_to_the_app(self):
        for path in ("/api/flights/search", "/api/places/suggestions", "/api/verified-checks", "/api/nope"):
            with self.subTest(path=path):
                self.assertNotEqual(destination_for(path), "/index.html")


class FunctionTest(unittest.TestCase):
    def test_every_python_file_outside_lib_is_a_function(self):
        for path in FUNCTION_FILES:
            with self.subTest(path=path.relative_to(ROOT)):
                self.assertRegex(path.read_text(encoding="utf-8"), r"(?m)^class handler\(")

    def test_within_the_hobby_plan_function_limit(self):
        self.assertLessEqual(len(FUNCTION_FILES), 12)

    def test_every_path_the_frontend_calls_has_a_function(self):
        sources = [p for p in (ROOT / "frontend" / "src").rglob("*.js*") if not p.name.endswith(".mjs")]
        called = set()
        for source in sources:
            called.update(re.findall(r"""["'`]/api/([a-z/-]+)""", source.read_text(encoding="utf-8")))
        served = {str(p.relative_to(ROOT / "api").with_suffix("")).removesuffix("/index") for p in FUNCTION_FILES}
        self.assertIn("places/suggestions", called)
        self.assertEqual(called - served, set())

    def test_the_function_time_limit_covers_the_slowest_outgoing_timeout(self):
        self.assertEqual(CONFIG["functions"]["api/**/*.py"]["maxDuration"], 60)


class IndexHtmlTest(unittest.TestCase):
    html = (ROOT / "frontend" / "index.html").read_text(encoding="utf-8")

    def meta(self, attribute, name):
        match = re.search(rf'<meta\s+{attribute}="{name}"\s+content="([^"]+)"', self.html)
        return match and match.group(1)

    def test_title_and_description(self):
        self.assertRegex(self.html, r"<title>CoShare\.jp [^<]+</title>")
        self.assertTrue(self.meta("name", "description"))

    def test_open_graph(self):
        for name in ("og:title", "og:description", "og:type"):
            with self.subTest(name=name):
                self.assertTrue(self.meta("property", name))


if __name__ == "__main__":
    unittest.main()
