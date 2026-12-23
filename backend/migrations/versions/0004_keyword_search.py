"""キーワード検索に使う列と索引を加える"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    op.add_column(
        "articles",
        sa.Column(
            "content_key",
            sa.Uuid,
            sa.Computed("md5(title || chr(10) || body_text)::uuid", persisted=True),
            nullable=False,
            comment="題名と本文が同じ記事で、同じ値になる",
        ),
    )
    op.add_column(
        "articles",
        sa.Column(
            "search_text",
            sa.Text,
            sa.Computed("lower(normalize(title || chr(10) || body_text, NFKC))", persisted=True),
            nullable=False,
            comment="題名と本文から、全角と半角、大文字と小文字の違いをなくしたもの",
        ),
    )
    op.create_index("ix_articles_content_key", "articles", ["content_key"])
    op.create_index(
        "ix_articles_search_text",
        "articles",
        ["search_text"],
        postgresql_using="gin",
        postgresql_ops={"search_text": "gin_trgm_ops"},
        # 書き込みを後でまとめて反映する仕組みを使わない。たまった分だけ、検索が遅くなるためである
        postgresql_with={"fastupdate": "off"},
    )


def downgrade() -> None:
    op.drop_column("articles", "search_text")
    op.drop_column("articles", "content_key")
