import pandas as pd
import pytest

from app.agents.analyst import validate_plan
from app.graph.workflow import build_workflow
from app.services.analysis import execute_sql, validate_sql

DF = pd.DataFrame({"product": ["A", "B", "C", "A"], "region": ["N", "S", "N", "E"], "sales": [120, 340, 90, 60]})
workflow = build_workflow()


def plan(**changes):
    base = {"intent": "query", "sql": "", "chart_type": "none", "x": "", "y": "", "columns": [], "test": "none", "answer": ""}
    return {**base, **changes}


class FakeAgent:

    def __init__(self, plans, narration="Narrated answer.", fail_plan=False):
        self.plans = list(plans)
        self.narration = narration
        self.fail_plan = fail_plan
        self.errors = []

    def plan(self, question, df, history=None, error=None):
        if self.fail_plan:
            raise ConnectionError("ollama down")
        self.errors.append(error)
        return validate_plan(self.plans.pop(0), df)

    def narrate(self, question, result, history=None):
        return self.narration


def ask(question, agent):
    return workflow.invoke({"question": question, "df": DF, "profile": {"rows": 4}, "agent": agent, "history": []})


def test_llm_query_runs_trusted_sql_and_narrates():
    agent = FakeAgent([plan(sql='SELECT "product", SUM("sales") AS total FROM dataset GROUP BY 1 ORDER BY total DESC LIMIT 1')])
    state = ask("Which product sells most?", agent)
    assert state["method"] == "sql"
    assert state["result"]["tables"][0]["rows"] == [["B", 340.0]]
    assert state["result"]["message"] == "Narrated answer."
    assert state["result"]["planner"] == "llm"
    assert state["result"]["sql"].startswith("SELECT")


def test_llm_chart_plan_builds_bar_chart():
    agent = FakeAgent([plan(sql='SELECT "region", SUM("sales") AS total FROM dataset GROUP BY 1', chart_type="bar")])
    state = ask("Plot sales by region", agent)
    assert state["method"] == "visualization"
    assert state["result"]["chart"]["type"] == "bar"
    assert state["result"]["chart"]["x"] == "region"


def test_failed_sql_is_repaired_once():
    agent = FakeAgent([plan(sql='SELECT "missing" FROM dataset'), plan(sql='SELECT COUNT(*) AS n FROM dataset')])
    state = ask("How many rows?", agent)
    assert state["result"]["tables"][0]["rows"] == [[4]]
    assert agent.errors[1] and "missing" in agent.errors[1]


def test_product_of_aggregates_is_rewritten_per_row():
    df = pd.DataFrame({"region": ["N", "N"], "units": [5, 7], "price": [9.5, 25.0]})
    agent = FakeAgent([plan(sql='SELECT "region", SUM("units") * AVG("price") AS revenue FROM dataset GROUP BY 1')])
    state = workflow.invoke({"question": "revenue by region", "df": df, "profile": {}, "agent": agent, "history": []})
    assert 'SUM("units" * "price")' in state["result"]["sql"]
    assert state["result"]["tables"][0]["rows"] == [["N", 222.5]]


def test_planner_failure_falls_back_to_keywords():
    state = ask("find anomalies", FakeAgent([], fail_plan=True))
    assert state["method"] == "anomaly"
    assert state["result"]["planner"] == "heuristic"
    assert "keyword" in state["result"]["notice"]


@pytest.mark.parametrize("question", ["hi", "Hello!", "good morning", "thanks a lot", "How are you?"])
def test_small_talk_answers_instantly_without_llm(question):
    agent = FakeAgent([], fail_plan=True)  # any LLM call would raise
    state = ask(question, agent)
    assert state["method"] == "answer"
    assert state["result"]["planner"] == "instant"
    assert state["result"]["message"]
    assert "notice" not in state["result"]


def test_data_question_with_greeting_still_uses_llm():
    agent = FakeAgent([plan(intent="answer", answer="product, region, sales")])
    state = ask("hi, which columns exist?", agent)
    assert state["result"]["planner"] == "llm"


def test_answer_intent_skips_computation():
    state = ask("What columns?", FakeAgent([plan(intent="answer", answer="product, region, sales")]))
    assert state["result"]["message"] == "product, region, sales"


def test_statistics_plan_uses_selected_columns():
    df = pd.DataFrame({"a": range(30), "b": [x * 2 for x in range(30)], "c": [1] * 30})
    checked = validate_plan(plan(intent="statistics", columns=["a", "b", "nope"], test="correlation"), df)
    assert checked["columns"] == ["a", "b"]


def test_validate_plan_rejects_unknown_intent():
    with pytest.raises(ValueError):
        validate_plan(plan(intent="exec"), DF)


@pytest.mark.parametrize("sql", [
    "DROP TABLE dataset",
    "SELECT 1; SELECT 2",
    "COPY dataset TO 'out.csv'",
    "SELECT * FROM dataset; ATTACH 'x.db'",
])
def test_sql_validation_rejects_writes(sql):
    with pytest.raises(ValueError):
        validate_sql(sql)


def test_sql_cannot_read_files():
    with pytest.raises(Exception):
        execute_sql("SELECT * FROM read_csv('pyproject.toml')", DF)


def test_quoted_keyword_column_is_allowed():
    df = pd.DataFrame({"update": [1, 2]})
    assert execute_sql('WITH t AS (SELECT "update" FROM dataset) SELECT SUM("update") AS s FROM t', df)["s"].tolist() == [3.0]
