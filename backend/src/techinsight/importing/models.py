"""取り込みの記録の表。"""

from datetime import datetime

from sqlalchemy import BigInteger, DateTime, func
from sqlalchemy.orm import Mapped, mapped_column

from techinsight.database import Base


class ImportedRow(Base):
    """取り込みが済んだ CSV の行。

    記事を消しても、この記録は残す。次に取り込むとき、消した記事が復活したり、
    書き直した記事が元に戻ったりしないようにするためである。
    """

    __tablename__ = "imported_rows"

    csv_id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=False)
    imported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
