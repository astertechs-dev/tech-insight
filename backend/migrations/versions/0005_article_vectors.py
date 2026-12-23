"""記事の内容のベクトルを保存する表を作る"""

import sqlalchemy as sa
from alembic import op
from pgvector.sqlalchemy import HALFVEC

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    op.create_table(
        "article_vectors",
        sa.Column("content_key", sa.Uuid, nullable=False, comment="articles.content_key と同じ値"),
        sa.Column("model", sa.Text, nullable=False, comment="ベクトルの作り方の名前"),
        sa.Column("embedding", HALFVEC(384), nullable=False),
        sa.PrimaryKeyConstraint("content_key", name="pk_article_vectors"),
    )


def downgrade() -> None:
    op.drop_table("article_vectors")
