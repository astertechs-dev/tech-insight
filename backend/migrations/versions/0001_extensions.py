"""検索に使う拡張機能を有効にする"""

from alembic import op

revision = "0001"
down_revision = None


def upgrade() -> None:
    # 意味の近さを比べるためのベクトル型
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    # 部分一致を速くするための、3 文字ずつの索引
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")


def downgrade() -> None:
    op.execute("DROP EXTENSION IF EXISTS pg_trgm")
    op.execute("DROP EXTENSION IF EXISTS vector")
