"""LLM planner and narrator for dataset questions.

The model never executes anything. It returns a constrained JSON plan (validated
here) that selects one trusted operation, optionally with a read-only DuckDB
SELECT that ``app.services.analysis.execute_sql`` validates and runs in a
sandbox. After the trusted operation runs, the model only phrases the answer
from the computed results.
"""
from __future__ import annotations

import json
import re
from typing import Any

import pandas as pd
from ollama import Client

from app.config import OLLAMA_HOST, OLLAMA_KEEP_ALIVE, OLLAMA_MODEL

THINK_PATTERN = re.compile(r"<think>.*?</think>", re.DOTALL)

INTENTS = ("query", "statistics", "anomaly", "profile", "report", "answer")
CHART_TYPES = ("bar", "line", "histogram", "none")
TESTS = ("correlation", "t_test", "normality", "none")

PLAN_SCHEMA = {
    "type": "object",
    "properties": {
        "intent": {"type": "string", "enum": list(INTENTS)},
        "sql": {"type": "string"},
        "chart_type": {"type": "string", "enum": list(CHART_TYPES)},
        "x": {"type": "string"},
        "y": {"type": "string"},
        "columns": {"type": "array", "items": {"type": "string"}},
        "test": {"type": "string", "enum": list(TESTS)},
        "answer": {"type": "string"},
    },
    "required": ["intent", "sql", "chart_type", "columns", "test"],
}

PLANNER_RULES = """You are the planning step of a data-analysis assistant. Decide how to answer the user's question about a single table and reply with JSON only.

Pick exactly one intent:
- "query": the question needs numbers computed from the data (counts, totals, averages, top/bottom N, filters, grouping, comparisons, trends over time, listing rows, distinct values). Write ONE DuckDB SQL statement in "sql".
- "statistics": a hypothesis or statistical test (correlation, t-test between two numeric columns, normality). Set "test" and list the relevant numeric "columns".
- "anomaly": find outliers, anomalies or unusual rows.
- "profile": data quality overview (missing values, duplicates, column types).
- "report": the user wants a PDF / written report.
- "answer": the question can be answered from the schema alone (what columns exist, what the dataset is about, meaning of a column) or is not about the data. Put the full reply in "answer".
  - If the question is unrelated to the dataset (greetings, general knowledge, chit-chat, other topics), keep "answer" to one or two short sentences: reply briefly, then offer to help with this dataset. No lists, headings or long explanations.

SQL rules (intent "query"):
- DuckDB dialect. The only table is named dataset. Use a single SELECT (WITH ... SELECT is allowed). Never modify data and never read files.
- Always wrap column names in double quotes exactly as written in the schema, e.g. "Unit Price".
- Give computed columns short readable aliases. Round averages and ratios to 2 decimals.
- Aggregate when the user asks for totals/averages/counts; add LIMIT 200 when listing rows.
- IMPORTANT: multiply or divide columns inside the aggregate, row by row. Correct: SUM("qty" * "unit_cost") AS total_cost. Wrong: SUM("qty") * AVG("unit_cost").
- For "which X has the most/least ..." return the ranked groups (ORDER BY the metric, LIMIT 10) rather than LIMIT 1, so the answer has context. Use the exact N when the user asks for top/bottom N.
- For dates stored as text use TRY_CAST("col" AS DATE) or strptime; group time trends with date_trunc.

Charts: set "chart_type" to "bar" (categories) or "line" (time trend) when the user asks for a chart/plot/graph/trend or when a chart clearly helps a grouped comparison; the SQL must then return exactly two columns: label first, numeric value second. Use "histogram" with "x" set to a numeric column for a distribution. Otherwise use "none".

Unused fields: "sql" = "", "columns" = [], "test" = "none", "chart_type" = "none".
Resolve follow-up questions ("what about by region?", "and the lowest?") using the conversation history."""

NARRATOR_RULES = """You are a concise senior data analyst. Answer the user's question using ONLY the computed results provided below; they were produced by trusted code from the full dataset.
- Lead with the direct answer in the first sentence.
- Simple lookups (list the regions, how many rows, what is the maximum) get ONE sentence and no bullet points.
- Otherwise add up to 3 short bullet points only when they add real insight (gaps between groups, shares of the total, notable patterns or caveats). Never comment on how many rows were returned, on the query, or on what is missing from the results.
- Use numbers from the results only, formatted naturally (207 not 207.0, 1,250.5 with thousands separators). Never invent values, columns or rows that are not in the results.
- Name the metric after the result column it comes from (e.g. "revenue of 207", "count of 3"). Do not append words like "units", "items" or currency symbols after a number unless that result column is literally a unit count or currency.
- Only state shares or percentages of a total when you can compute them from every row shown.
- Do not repeat the whole table and do not describe SQL; the table and chart are shown to the user separately.
- If the results do not answer the question, say so plainly and suggest how to rephrase it.
Use Markdown. Keep it under 120 words."""


def schema_description(df: pd.DataFrame, max_columns: int = 80) -> str:
    lines = [f"Table dataset: {len(df):,} rows, {df.shape[1]} columns."]
    for column in list(df.columns)[:max_columns]:
        series = df[column]
        samples = series.dropna().astype(str).drop_duplicates().head(4).tolist()
        samples = [value if len(value) <= 40 else value[:37] + "..." for value in samples]
        lines.append(f'- "{column}" ({series.dtype}; {series.nunique(dropna=True):,} distinct; {int(series.isna().sum()):,} missing) e.g. {samples}')
    if df.shape[1] > max_columns:
        lines.append(f"... and {df.shape[1] - max_columns} more columns")
    return "\n".join(lines)


def _history_text(history: list[dict]) -> str:
    if not history:
        return "(no earlier messages)"
    rows = []
    for message in history[-6:]:
        content = str(message.get("content", ""))[:500]
        sql = (message.get("result") or {}).get("sql")
        rows.append(f"{message.get('role', 'user')}: {content}" + (f"\n  (SQL used: {sql})" if sql else ""))
    return "\n".join(rows)


def _result_text(result: dict[str, Any], max_rows: int = 40) -> str:
    parts = [f"Summary: {result.get('message', '')}"]
    if result.get("statistics"):
        stats = {k: v for k, v in result["statistics"].items() if k != "result"}
        parts.append(f"Statistics: {json.dumps(stats, default=str)}")
    if result.get("anomalies"):
        parts.append(f"Anomalies: {json.dumps(result['anomalies'], default=str)}")
    if result.get("profile"):
        profile = result["profile"]
        missing = {k: v for k, v in (profile.get("missing_values") or {}).items() if v}
        parts.append(f"Profile: rows={profile.get('rows')}, columns={profile.get('columns')}, duplicates={profile.get('duplicates')}, missing={missing}, warnings={profile.get('quality_warnings', [])}")
    if result.get("chart"):
        parts.append(f"Chart shown: {result['chart'].get('title')}")
    for table in result.get("tables", [])[:2]:
        rows = table.get("rows", [])
        frame = pd.DataFrame(rows[:max_rows], columns=table.get("columns"))
        parts.append(f"Result table ({len(rows)} row(s) returned{', first ' + str(max_rows) + ' shown' if len(rows) > max_rows else ''}):\n{frame.to_csv(index=False)}")
    return "\n\n".join(parts)


class DataAnalystAgent:

    def __init__(self, model: str = OLLAMA_MODEL, host: str | None = OLLAMA_HOST, client: Any | None = None, timeout: float = 240):
        self.model = model
        self.client = client if client is not None else Client(host=host, timeout=timeout)

    def _chat(self, messages: list[dict], fmt: dict | None = None) -> str:
        response = self.client.chat(
            model=self.model,
            messages=messages,
            format=fmt,
            think=False,
            keep_alive=OLLAMA_KEEP_ALIVE,
            options={"temperature": 0},
        )
        message = response["message"] if isinstance(response, dict) else response.message
        content = message["content"] if isinstance(message, dict) else message.content
        return THINK_PATTERN.sub("", content or "").strip()

    def plan(self, question: str, df: pd.DataFrame, history: list[dict] | None = None, error: str | None = None) -> dict[str, Any]:
        """Ask the model for a plan and validate it against the dataset."""
        user = f"Schema:\n{schema_description(df)}\n\nConversation so far:\n{_history_text(history or [])}\n\nQuestion: {question}"
        if error:
            user += f"\n\nYour previous plan failed with this error, fix it:\n{error}"
        raw = self._chat([{"role": "system", "content": PLANNER_RULES}, {"role": "user", "content": user}], PLAN_SCHEMA)
        return validate_plan(json.loads(raw), df)

    def narrate(self, question: str, result: dict[str, Any], history: list[dict] | None = None) -> str:
        user = f"Conversation so far:\n{_history_text(history or [])}\n\nQuestion: {question}\n\nComputed results:\n{_result_text(result)}"
        return self._chat([{"role": "system", "content": NARRATOR_RULES}, {"role": "user", "content": user}])


def validate_plan(plan: dict[str, Any], df: pd.DataFrame) -> dict[str, Any]:
    """Normalise model output; never trust field values that do not match the dataset."""
    if not isinstance(plan, dict):
        raise ValueError("Plan is not a JSON object")
    intent = plan.get("intent")
    if intent not in INTENTS:
        raise ValueError(f"Unknown intent: {intent!r}")
    names = {str(column) for column in df.columns}
    numeric = set(df.select_dtypes(include="number").columns.astype(str))
    chart_type = plan.get("chart_type") if plan.get("chart_type") in CHART_TYPES else "none"
    x = plan.get("x") if isinstance(plan.get("x"), str) else ""
    if chart_type == "histogram" and x not in numeric:
        chart_type = "none"
    columns = [c for c in plan.get("columns") or [] if isinstance(c, str) and c in names]
    sql = (plan.get("sql") or "").strip() if isinstance(plan.get("sql"), str) else ""
    if intent == "query" and not sql and chart_type != "histogram":
        raise ValueError("Query plan has no SQL")
    return {
        "intent": intent,
        "sql": sql,
        "chart_type": chart_type,
        "x": x,
        "y": plan.get("y") if isinstance(plan.get("y"), str) else "",
        "columns": columns,
        "test": plan.get("test") if plan.get("test") in TESTS else "none",
        "answer": plan.get("answer") if isinstance(plan.get("answer"), str) else "",
    }
