"""マイグレーションの実行。接続先は、API と同じ環境変数から読む。"""

import logging

from alembic import context

# 表の定義を読み込むと、Base.metadata に登録される
import techinsight.articles.models
import techinsight.embedding.models
import techinsight.importing.models  # noqa: F401
from techinsight.config import Settings
from techinsight.database import Base, build_job_engine

logging.basicConfig(level=logging.INFO, format="%(message)s")

with build_job_engine(str(Settings().database_url)).connect() as connection:
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()
