"""マイグレーションの実行。接続先は、API と同じ環境変数から読む。"""

import logging

from alembic import context
from sqlalchemy import NullPool, create_engine

# 表の定義を読み込むと、Base.metadata に登録される
import techinsight.articles.models
import techinsight.importing.models  # noqa: F401
from techinsight.config import Settings
from techinsight.database import Base

logging.basicConfig(level=logging.INFO, format="%(message)s")

engine = create_engine(str(Settings().database_url), poolclass=NullPool)
with engine.connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
