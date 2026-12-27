"""測った値と、基準を満たしたかどうか。"""

from collections.abc import Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class Measure:
    name: str
    value: str
    limit: str
    passed: bool
    mistaken: Sequence[str] = ()  # 間違えた質問
