"""The tutorials site (docs/tutorials/, 2.200.0; picture-led since 2.201.0) and the app's link to it.

The site is built by tools/build_site.sh and published from the public copy to GitHub Pages
(.github/workflows/pages.yml).  These checks need no mkdocs: every page the nav names exists,
every picture a tutorial shows is there, and the tab row ends with a link that opens the site in a new tab.
"""

from __future__ import annotations

import re
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
TUTORIALS = DOCS / "tutorials"
SITE_URL = "https://jameskuch.github.io/heimdall/"


def _nav_files(node: object) -> list[str]:
    if isinstance(node, str):
        return [node]
    if isinstance(node, list):
        return [f for item in node for f in _nav_files(item)]
    if isinstance(node, dict):
        return [f for value in node.values() for f in _nav_files(value)]
    return []


def _mkdocs() -> dict:
    # mkdocs.yml may carry !!python tags; the safe loader is enough for nav and site_url.
    text = (ROOT / "mkdocs.yml").read_text(encoding="utf-8")
    return yaml.safe_load(text)


def test_every_tutorial_in_the_nav_exists_and_every_page_is_in_the_nav() -> None:
    nav = [f for f in _nav_files(_mkdocs()["nav"]) if f.startswith("tutorials/")]
    assert nav, "the nav has no Tutorials section"
    for rel in nav:
        assert (DOCS / rel).is_file(), rel
    pages = {p.relative_to(DOCS).as_posix() for p in TUTORIALS.rglob("*.md")}
    assert pages == set(nav), pages ^ set(nav)


def test_every_picture_a_tutorial_shows_is_there() -> None:
    pattern = re.compile(r"""(?:!\[[^\]]*\]\(|src=")([^)"\s]+\.(?:webp|png|jpg|gif))""")
    seen = 0
    for page in TUTORIALS.rglob("*.md"):
        for ref in pattern.findall(page.read_text(encoding="utf-8")):
            assert (page.parent / ref).resolve().is_file(), f"{page.name}: {ref}"
            seen += 1
    assert seen >= 60


def test_the_site_is_the_public_copys_pages() -> None:
    assert _mkdocs()["site_url"] == "https://jameskuch.github.io/heimdall/"


def test_the_tab_row_ends_with_a_link_to_the_site_in_a_new_tab() -> None:
    html = (ROOT / "src/sbfsem_web/static/index.html").read_text(encoding="utf-8")
    nav = html[html.index('<nav class="tabs"'):]
    nav = nav[: nav.index("</nav>")]
    link = re.search(r'<a id="tutorials-guide"[^>]*>', nav)
    assert link, "no Tutorials / Guide link in the tab row"
    tag = link.group(0)
    assert f'href="{SITE_URL}"' in tag
    assert 'target="_blank"' in tag and 'rel="noopener"' in tag
    assert 'class="tab-link"' in tag and "data-view" not in tag  # a link, not a tab: it switches nothing
    assert nav.index('data-view="settings"') < link.start(), "it comes after Settings"
    assert "Tutorials / Guide" in nav
    # The 3D toolbar no longer carries it.
    tools = html[html.index('id="render-tools"'):]
    assert 'id="tutorials-guide"' not in tools[: tools.index("</div>")]
