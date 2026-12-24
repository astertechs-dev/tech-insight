"""答えの分かっている質問を尋ねて、意味検索がどれだけ正確かを測る。"""

from collections.abc import Sequence
from dataclasses import dataclass
from importlib.resources import files
from math import ceil
from statistics import mean

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from techinsight.articles.models import Article
from techinsight.embedding.embedder import Embedder
from techinsight.evaluation.measure import Measure
from techinsight.search.ranking import select_newest
from techinsight.search.schemas import SemanticQuery
from techinsight.search.semantic import search_by_meaning

PER_PAGE = 100


class AnsweredQuestion(BaseModel):
    q: str
    expect: list[str]  # 題名か本文に、この語をすべて含む記事を正解とする


class Questions(BaseModel):
    answered: list[AnsweredQuestion]  # 正解の記事が分かっている質問
    covered: list[str]  # 記事のある話題
    unrelated: list[str]  # 技術と関係のない話題
    uncovered: list[str]  # 技術の話題だが、記事はない


@dataclass(frozen=True)
class Results:
    ids: Sequence[int]  # 記事の番号を、近い順に並べたもの
    near: set[int]  # そのうち「近い」としたもの
    answer: str  # 近い記事があるかへの答え。「近い」「やや近い」「ない」のどれか


class NoAnswerError(Exception):
    """正解になるはずの記事が、データベースに 1 件もない。"""


def read_questions() -> Questions:
    return Questions.model_validate_json(
        files("techinsight.evaluation").joinpath("questions.json").read_bytes()
    )


def measure_accuracy(session: Session, embedder: Embedder, questions: Questions) -> list[Measure]:
    """今の正確さを、基準と比べる。

    モデルの計算は、CPU によってわずかに違うことがある。基準には、その分の余裕を持たせた。
    """
    correct = _find_correct(session, questions.answered)
    covered = [question.q for question in questions.answered] + questions.covered
    results = {
        q: _ask(session, embedder, q) for q in covered + questions.unrelated + questions.uncovered
    }

    def judge(kind: str, asked: Sequence[str], *mistakes: str, at_most: int) -> Measure:
        mistaken = [q for q in asked if results[q].answer in mistakes]
        name = f"{kind}（{len(asked)} 問）を「{'」か「'.join(mistakes)}」とした"
        return Measure(
            name, f"{len(mistaken)} 問", f"{at_most} 問まで", len(mistaken) <= at_most, mistaken
        )

    return [
        _share(
            "正解のうち、上位 10 件に入った割合",
            [len(ids.intersection(results[q].ids[:10])) / min(10, len(ids)) for q, ids in correct],
            at_least=0.74,
        ),
        _share(
            "上位 5 件のうち、正解だった割合",
            [len(ids.intersection(results[q].ids[:5])) / min(5, len(ids)) for q, ids in correct],
            at_least=0.73,
        ),
        _share(
            "「近い」とした記事と、正解との重なり（F1）",
            [
                2 * len(ids & results[q].near) / (len(ids) + len(results[q].near))
                for q, ids in correct
            ],
            at_least=0.62,
        ),
        judge("記事のある話題", covered, "ない", at_most=1),
        judge("記事のある話題", covered, "やや近い", at_most=12),
        judge("関係のない話題", questions.unrelated, "近い", "やや近い", at_most=4),
        judge("記事のない技術の話題", questions.uncovered, "近い", at_most=8),
    ]


def _find_correct(
    session: Session, questions: Sequence[AnsweredQuestion]
) -> list[tuple[str, set[int]]]:
    """質問と、正解の記事の番号を組にする。検索の結果と同じく、内容の同じ記事は 1 件にまとめる。"""
    newest = select_newest()
    articles = session.execute(
        select(Article.id, Article.title, Article.content).join(newest, newest.c.id == Article.id)
    )
    texts = {article_id: f"{title}\n{content}".lower() for article_id, title, content in articles}
    pairs = []
    for question in questions:
        words = [word.lower() for word in question.expect]
        ids = {article_id for article_id, text in texts.items() if all(w in text for w in words)}
        if not ids:
            raise NoAnswerError(question.q)
        pairs.append((question.q, ids))
    return pairs


def _ask(session: Session, embedder: Embedder, q: str) -> Results:
    results = search_by_meaning(session, embedder, SemanticQuery(q=q, per_page=PER_PAGE))
    items = list(results.items)
    for page in range(2, ceil(results.near.count / PER_PAGE) + 1):
        query = SemanticQuery(q=q, per_page=PER_PAGE, page=page)
        items += search_by_meaning(session, embedder, query).items
    ids = [item.article.id for item in items]
    answer = "近い" if results.near.strong else "やや近い" if results.near.count > 0 else "ない"
    return Results(ids, near=set(ids[: results.near.count]), answer=answer)


def _share(name: str, shares: Sequence[float], *, at_least: float) -> Measure:
    value = mean(shares)
    return Measure(name, f"{value:.2f}", f"{at_least:.2f} 以上", value >= at_least)
