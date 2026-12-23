import pytest
from alembic import command
from conftest import alembic_config
from sqlalchemy import Engine, create_engine, inspect, text


def test_models_and_migrations_describe_the_same_tables(engine: Engine) -> None:
    """表の定義だけを変えて、マイグレーションを書き忘れたら失敗する。"""
    command.check(alembic_config())


def test_migrations_can_be_undone(engine: Engine, monkeypatch: pytest.MonkeyPatch) -> None:
    """ほかのテストが使う表を消さないように、別のデータベースで確かめる。"""
    with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as connection:
        connection.execute(text("CREATE DATABASE migrations"))
    url = engine.url.set(database="migrations")
    monkeypatch.setenv("DATABASE_URL", url.render_as_string(hide_password=False))
    other = create_engine(url)

    command.upgrade(alembic_config(), "head")
    command.downgrade(alembic_config(), "base")
    assert inspect(other).get_table_names() == ["alembic_version"]

    command.upgrade(alembic_config(), "head")
    assert "articles" in inspect(other).get_table_names()
    other.dispose()
