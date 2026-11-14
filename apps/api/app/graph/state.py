import pandas as pd
from typing import Any, NotRequired, TypedDict


class AgentState(TypedDict):
    question: str
    df: pd.DataFrame
    profile: dict
    method: str
    result: dict
    # Optional LLM planner/narrator; None means keyword routing only
    agent: NotRequired[Any]
    history: NotRequired[list[dict]]
    plan: NotRequired[dict | None]
    planner: NotRequired[str]
    notice: NotRequired[str | None]
