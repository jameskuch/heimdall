"""Where a volume sits in the retina (2.117.0, the analysis plan's C3): the check,
the line it is written as, and every export that names it."""

from __future__ import annotations

import json

import pytest

from sbfsem.core.retina import RetinaError, RetinaPosition, clean_retina, retina_text
from sbfsem.core.volumes import Volumes
from sbfsem.export.json_v2 import neuron_to_dict, read_neuron_json, write_neuron_json
from sbfsem.export.swc import write_swc

WHERE = {"eccentricity_mm": 1.25, "quadrant": "inferior", "eye": "right", "source": "Lab notebook, p. 4"}


def test_a_position_is_cleaned_and_an_empty_one_is_none():
    assert clean_retina({"eccentricity_mm": 1.25, "quadrant": " Inferior ", "eye": "RIGHT",
                         "source": "Lab\tnotebook,  p. 4"}) == WHERE
    assert clean_retina(RetinaPosition(eccentricity_mm=0)) == {
        "eccentricity_mm": 0.0, "quadrant": "", "eye": "", "source": ""}
    assert clean_retina({}) is None and clean_retina({"source": None}) is None
    for bad in ({"eccentricity_mm": "1"}, {"eccentricity_mm": 30.5}, {"quadrant": "upper"},
                {"eye": 1}, {"source": "x" * 301}, {"x": 1}, None, []):
        with pytest.raises(RetinaError):
            clean_retina(bad)


def test_a_position_in_words():
    assert retina_text(WHERE) == "1.25 mm eccentricity, inferior, right eye (from: Lab notebook, p. 4)"
    assert retina_text({"quadrant": "temporal"}) == "temporal"
    assert retina_text({"eccentricity_mm": None, "quadrant": "", "eye": "", "source": "a guess"}) == \
        "place not given (from: a guess)"
    assert retina_text(None) == "" and retina_text({}) == ""


def test_no_volume_has_a_position_built_in():
    """Decision A7: the lab gives the numbers; the papers' are only hints."""
    assert all(v.retina is None for v in Volumes)


def test_the_swc_header_names_the_position_only_when_there_is_one(c943, tmp_path):
    plain = write_swc(c943, tmp_path / "plain.swc").read_text(encoding="utf-8")
    assert "# RETINA" not in plain
    named = write_swc(c943, tmp_path / "named.swc", retina=WHERE).read_text(encoding="utf-8")
    lines = named.splitlines()
    assert lines[lines.index(next(x for x in lines if x.startswith("# REGION"))) + 1] == \
        "# RETINA 1.25 mm eccentricity, inferior, right eye (from: Lab notebook, p. 4)"
    # Everything else is the same file.
    assert [x for x in lines if not x.startswith("# RETINA")] == plain.splitlines()
    # An empty position is the service's way of saying none.
    assert "# RETINA" not in write_swc(c943, tmp_path / "none.swc", retina={}).read_text(encoding="utf-8")


def test_the_cell_json_keeps_the_position_and_still_reads(c943, tmp_path):
    assert "retina" not in neuron_to_dict(c943)
    path = write_neuron_json(c943, tmp_path / "c943.json", retina=WHERE)
    assert json.loads(path.read_text(encoding="utf-8"))["retina"] == WHERE
    assert read_neuron_json(path).id == c943.id


def test_the_settings_tab_offers_the_same_quadrants_and_eyes():
    """settings.js's editor checks what the server will: the lists must agree."""
    import re
    from pathlib import Path

    from sbfsem.core.retina import EYES, MAX_ECCENTRICITY_MM, QUADRANTS, SOURCE_MAX

    js = (Path(__file__).parents[2] / "src/sbfsem_web/static/js/settings.js").read_text(encoding="utf-8")

    def listed(name):
        body = re.search(rf"export const {name} = Object\.freeze\(\[(.*?)\]\);", js, re.S).group(1)
        return tuple(re.findall(r"'([^']+)'", body))

    assert listed("RETINA_QUADRANTS") == QUADRANTS
    assert listed("RETINA_EYES") == EYES
    assert re.search(r"export const RETINA_MAX_MM = (\d+);", js).group(1) == f"{MAX_ECCENTRICITY_MM:g}"
    assert re.search(r"export const RETINA_SOURCE_MAX = (\d+);", js).group(1) == str(SOURCE_MAX)
