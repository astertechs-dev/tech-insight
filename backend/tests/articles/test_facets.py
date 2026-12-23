from datetime import UTC, datetime
from typing import Any

from conftest import AddArticle
from fastapi.testclient import TestClient

ARTICLES = "/api/v1/articles"


def facets(client: TestClient, **selected: str | int) -> dict[str, dict[str, int]]:
    response = client.get(f"{ARTICLES}/facets", params=selected)
    assert response.status_code == 200, response.text
    body: dict[str, list[dict[str, Any]]] = response.json()
    return {
        kind: {option["name"]: option["count"] for option in options}
        for kind, options in body.items()
    }


def test_counts_articles_for_every_option(client: TestClient, add_article: AddArticle) -> None:
    add_article(author="Sato", published_at=datetime(2024, 12, 31, 14, 59, tzinfo=UTC))
    add_article(author="Ito", published_at=datetime(2024, 12, 31, 15, 0, tzinfo=UTC))
    add_article(author="Ito", published_at=datetime(2025, 6, 1, tzinfo=UTC))

    assert facets(client) == {
        "categories": {"Backend": 3, "Frontend": 0},
        "authors": {"Ito": 2, "Sato": 1},
        "years": {"2024": 1, "2025": 2},
    }


def test_counts_match_the_list_after_switching(client: TestClient, add_article: AddArticle) -> None:
    for number in range(24):
        add_article(
            category=("Backend", "Frontend")[number % 2],
            author=("Ito", "Sato", "Tanaka")[number % 3],
            published_at=datetime(2023 + number % 4 % 3, 6, 1, tzinfo=UTC),
        )
    selected: dict[str, str | int] = {"category": "Backend", "author": "Sato", "year": 2023}

    counted = facets(client, **selected)

    for kind, options in zip(selected, counted.values(), strict=True):
        assert len(options) > 1
        for name, count in options.items():
            listed = client.get(ARTICLES, params=selected | {kind: name}).json()
            assert listed["total"] == count, (kind, name)


def test_selected_options_remain_even_when_nothing_matches(
    client: TestClient, add_article: AddArticle
) -> None:
    add_article(category="Backend", author="Sato")
    add_article(category="Frontend", author="Ito")

    assert facets(client, category="Frontend", author="Sato", year=2023) == {
        "categories": {"Backend": 0, "Frontend": 0},
        "authors": {"Sato": 0},
        "years": {"2023": 0},
    }
