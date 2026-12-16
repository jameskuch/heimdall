"""A Viking volume's annotated extent (Settings → Volume alignment's Bounds): one
aggregate query of Viking's stored coordinates, scaled to µm as a load scales a cell."""

from __future__ import annotations

import pytest

from sbfsem.io.cache import DiskCache
from sbfsem.io.odata import LIVE, QUERY_POLICIES, ODataClient
from sbfsem.service.facade import SbfsemService

# RC1 as Viking answered it on 2026-12-16 (pixels and sections).
RC1 = {"n": 1368708, "z1": 371, "z0": 0, "y1": 114679.22, "y0": -1265.919, "x1": 141176.562, "x0": -12621.6}


def _client(tmp_path, monkeypatch, payload):
    client = ODataClient("RC1", cache=DiskCache(tmp_path / "odata"))
    asked: list[tuple[str, dict]] = []

    def get(url, **kwargs):
        asked.append((url, kwargs))
        return payload

    monkeypatch.setattr(client, "get", get)
    monkeypatch.setattr(client, "scale_answer", lambda: ((2.176, 2.176, 70.0), "viking"))
    return client, asked


def test_the_extent_is_one_aggregate_asked_every_time(tmp_path, monkeypatch):
    client, asked = _client(tmp_path, monkeypatch, {"value": [RC1]})
    out = client.annotation_extent()
    assert out == {k: float(v) for k, v in RC1.items()}
    ((url, kwargs),) = asked
    assert url.startswith(f"{client.base_url}Locations?$apply=aggregate(")
    for part in ("VolumeX with min as x0", "VolumeX with max as x1", "VolumeY with min as y0",
                 "VolumeY with max as y1", "Z with min as z0", "Z with max as z1", "$count as n"):
        assert part in url
    assert kwargs == {"max_age": LIVE}
    assert QUERY_POLICIES["annotation_extent"] == "live"


@pytest.mark.parametrize("payload", [{"value": []}, {"value": [{"n": 0}]}, {"value": [{"n": 3, "x0": None}]}, {}])
def test_no_annotations_or_an_unreadable_answer_is_no_extent(tmp_path, monkeypatch, payload):
    client, _ = _client(tmp_path, monkeypatch, payload)
    assert client.annotation_extent() is None


def test_the_service_scales_it_to_microns_as_a_load_does(tmp_path, monkeypatch):
    client, _ = _client(tmp_path, monkeypatch, {"value": [RC1]})
    svc = SbfsemService(cache_dir=tmp_path)
    svc._clients["RC1"] = client
    out = svc.volume_extent("RC1")
    assert out.name == "RC1" and out.n_annotations == 1368708 and out.positions == "stored"
    assert out.min_um == pytest.approx([-12621.6 * 2.176e-3, -1265.919 * 2.176e-3, 0.0])
    assert out.max_um == pytest.approx([141176.562 * 2.176e-3, 114679.22 * 2.176e-3, 371 * 0.07])
    # No annotations: no extent; a volume Viking does not serve: none either.
    monkeypatch.setattr(client, "annotation_extent", lambda: None)
    assert svc.volume_extent("RC1") is None
    assert svc.volume_extent("demo") is None
