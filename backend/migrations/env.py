"""マイグレーションの実行。接続先は、API と同じ環境変数から読む。"""

import logging

from alembic import context
from sqlalchemy import NullPool, create_engine

from techinsight.config import Settings

logging.basicConfig(level=logging.INFO, format="%(message)s")

engine = create_engine(str(Settings().database_url), poolclass=NullPool)
with engine.connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()
