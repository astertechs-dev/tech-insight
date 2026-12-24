"""意味検索の正確さを、正しく測れることを確かめる。近さは、記事の題名で指定する。"""

import pytest
from conftest import BACKEND, AddArticle, TitleEmbedder
from sqlalchemy.orm import Session

from techinsight import cli
from techinsight.embedding import backfill
from techinsight.evaluation.accuracy import (
    AnsweredQuestion,
    NoAnswerError,
    Questions,
    measure_accuracy,
    read_questions,
)
from techinsight.evaluation.measure import Measure
from techinsight.importing.csv_file import read_articles

QUESTIONS = Questions(
    answered=[AnsweredQuestion(q="答えのある質問", expect=["Redis", "期限"])],
    covered=["記事のある話題"],
    unrelated=["関係のない話題"],
    uncovered=["記事のない話題"],
)


@pytest.fixture
def embedder() -> TitleEmbedder:
    return TitleEmbedder()


def measure(session: Session, embedder: TitleEmbedder) -> list[Measure]:
    return measure_accuracy(session, embedder, QUESTIONS)


def test_results_are_compared_with_the_correct_articles(
    session: Session, embedder: TitleEmbedder, add_searchable: AddArticle
) -> None:
    correct = {1, 6, 11}
    for rank in range(1, 12):
        content = "Redis の期限" if rank in correct else "redis だけ"
        add_searchable(f"{0.7 - rank / 1000:.3f}", content=content)
    add_searchable("0.100", content="redis の期限")  # 正解だが、「近い」に入らない

    recall, precision, overlap, *_ = measure(session, embedder)

    assert recall.value == "0.50"  # 正解 4 件のうち、1 番目と 6 番目
    assert precision.value == "0.25"  # 正解 4 件のうち、1 番目
    assert overlap.value == "0.40"  # 2 × 3 ÷ (「近い」とした 11 件 + 正解 4 件)
    assert not any(m.passed for m in (recall, precision, overlap))


def test_perfect_results_pass(
    session: Session, embedder: TitleEmbedder, add_searchable: AddArticle
) -> None:
    add_searchable("0.700", content="Redis の期限")
    add_searchable("0.700", content="Redis の期限", author="Suzuki")  # 1 件にまとめて数える
    add_searchable("0.100", content="ほかの話題")

    shares = measure(session, embedder)[:3]

    assert [m.value for m in shares] == ["1.00", "1.00", "1.00"]
    assert all(m.passed for m in shares)


@pytest.mark.parametrize(
    ("similarity", "mistaken"),
    [
        ("0.700", [[], [], ["関係のない話題"], ["記事のない話題"]]),
        ("0.400", [[], ["答えのある質問", "記事のある話題"], ["関係のない話題"], []]),
        ("0.300", [["答えのある質問", "記事のある話題"], [], [], []]),
    ],
)
def test_wrong_judgements_are_listed(
    session: Session,
    embedder: TitleEmbedder,
    add_searchable: AddArticle,
    similarity: str,
    mistaken: list[list[str]],
) -> None:
    add_searchable(similarity, content="Redis の期限")

    judgements = measure(session, embedder)[3:]

    assert [m.mistaken for m in judgements] == mistaken
    assert [m.value for m in judgements] == [f"{len(questions)} 問" for questions in mistaken]


@pytest.mark.parametrize(("asked", "passed"), [(4, True), (5, False)])
def test_too_many_wrong_judgements_fail(
    session: Session, embedder: TitleEmbedder, add_searchable: AddArticle, asked: int, passed: bool
) -> None:
    add_searchable("0.700", content="Redis の期限")
    unrelated = [f"関係のない話題 {number}" for number in range(asked)]

    measures = measure_accuracy(
        session, embedder, QUESTIONS.model_copy(update={"unrelated": unrelated})
    )

    assert [m.passed for m in measures if "関係のない" in m.name] == [passed]


def test_near_articles_beyond_one_page_are_counted(
    session: Session, embedder: TitleEmbedder, add_searchable: AddArticle, add_article: AddArticle
) -> None:
    for number in range(120):
        add_article(title=f"0.700 {number}", content="Redis の期限")
    add_searchable("0.100", content="ほかの話題")

    assert measure(session, embedder)[2].value == "1.00"


def test_question_without_a_correct_article_is_an_error(
    session: Session, embedder: TitleEmbedder, add_searchable: AddArticle
) -> None:
    add_searchable("0.700", content="Redis だけ")

    with pytest.raises(NoAnswerError, match="答えのある質問"):
        measure(session, embedder)


def test_supplied_questions_have_answers_in_the_supplied_articles() -> None:
    questions = read_questions()
    articles = read_articles(BACKEND.parent / "data" / "articles.csv")
    texts = {f"{article.title}\n{article.content}".lower() for article in articles}

    for question in questions.answered:
        words = [word.lower() for word in question.expect]
        assert words, question.q
        assert any(all(word in text for word in words) for text in texts), question.q

    asked = [question.q for question in questions.answered]
    asked += questions.covered + questions.unrelated + questions.uncovered
    assert (len(asked), len(set(asked))) == (171, 171)


@pytest.mark.parametrize(("nearer", "exit_code"), [(0, 0), (10, 1)])
def test_command_fails_when_a_value_is_below_its_limit(
    embedder: TitleEmbedder,
    add_article: AddArticle,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
    nearer: int,
    exit_code: int,
) -> None:
    """ベクトルは用意しておかない。足りなければ、測る前に計算する。"""
    add_article(title="0.690", content="Redis の期限")
    for number in range(nearer):
        add_article(title=f"0.70{number}", content="ほかの話題")
    monkeypatch.setattr(backfill, "PATIENCE", 0)
    monkeypatch.setattr(cli, "OnnxEmbedder", lambda _: embedder)
    monkeypatch.setattr(cli, "read_questions", lambda: QUESTIONS)

    assert cli.main(["evaluate"]) == exit_code

    printed = capsys.readouterr().out
    assert ("NG" in printed) == (exit_code == 1)
    assert "      関係のない話題\n" in printed


def test_command_needs_the_supplied_articles(
    session: Session, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    monkeypatch.setattr(cli, "OnnxEmbedder", lambda _: TitleEmbedder())

    assert cli.main(["evaluate"]) == 1

    assert "articles.csv" in capsys.readouterr().err
