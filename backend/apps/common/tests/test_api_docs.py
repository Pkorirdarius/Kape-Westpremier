from __future__ import annotations

from config.urls import api_docs_patterns


def test_api_docs_are_absent_when_disabled() -> None:
    assert api_docs_patterns(False) == []


def test_api_docs_are_available_when_enabled() -> None:
    patterns = api_docs_patterns(True)

    assert [pattern.name for pattern in patterns] == ["schema", "swagger-ui"]
    assert str(patterns[0].pattern) == "api/schema/"
    assert str(patterns[1].pattern) == "api/docs/"
