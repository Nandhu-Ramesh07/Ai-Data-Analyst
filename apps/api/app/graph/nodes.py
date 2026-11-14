import logging
import re

from app.services.analysis import (
    chart_from_table,
    chart_spec,
    choose_method,
    histogram_spec,
    run_analysis,
    run_anomaly,
    run_sql,
    run_statistics,
    sql_result,
)

logger = logging.getLogger(__name__)

# Plan intents map onto the trusted operations (and the method badges in the UI)
INTENT_METHOD = {"statistics": "statistics", "anomaly": "anomaly", "profile": "profile", "report": "report", "answer": "answer"}


def _method_for(plan: dict) -> str:
    if plan["intent"] == "query":
        return "visualization" if plan["chart_type"] != "none" else "sql"
    return INTENT_METHOD[plan["intent"]]


HELP_HINT = "Ask me about this dataset, for example totals by a column, top values, trends, outliers or a data quality profile."
SMALL_TALK = [
    (re.compile(r"^(hi+|hello+|hey+|hiya|yo|greetings|good (morning|afternoon|evening|day))( there| all| everyone)?$"), f"Hi! {HELP_HINT}"),
    (re.compile(r"^(thanks|thank you|thank u|thx|ty|cheers|great|awesome|nice|cool|perfect|ok(ay)?|got it)( so much| a lot| very much)?$"), "You're welcome! Anything else you'd like to know about this dataset?"),
    (re.compile(r"^(bye|goodbye|see you|see ya|good night)$"), "Goodbye! Come back anytime to explore your data."),
    (re.compile(r"^(how are you|how are you doing|how's it going|what's up|sup)$"), f"Doing well, thanks! {HELP_HINT}"),
    (re.compile(r"^(who are you|what are you|what can you do|help)$"), f"I'm your AI data analyst. {HELP_HINT}"),
]


def small_talk_reply(question: str) -> str | None:
    """Instant canned replies for greetings and pleasantries, so they skip the LLM entirely."""
    text = re.sub(r"[^\w\s']", " ", question.lower())
    text = re.sub(r"\s+", " ", text).strip()
    for pattern, reply in SMALL_TALK:
        if pattern.match(text):
            return reply
    return None


def route(state):
    question, df, agent = state["question"], state["df"], state.get("agent")
    reply = small_talk_reply(question)
    if reply:
        plan = {"intent": "answer", "sql": "", "chart_type": "none", "x": "", "y": "", "columns": [], "test": "none", "answer": reply}
        return {"method": "answer", "plan": plan, "planner": "instant", "notice": None}
    if agent is not None and "```sql" not in question.lower():
        try:
            plan = agent.plan(question, df, state.get("history"))
            return {"method": _method_for(plan), "plan": plan, "planner": "llm", "notice": None}
        except Exception as error:  # model offline, timeout or invalid JSON
            logger.warning("LLM planning failed, using keyword routing: %s", error)
            return {"method": choose_method(question, df), "plan": None, "planner": "heuristic",
                    "notice": "The AI model could not be reached, so this answer used keyword matching. Connect the model for better answers."}
    notice = None if agent is not None else "The AI model is not connected, so this answer used keyword matching. Connect the model for better answers."
    return {"method": choose_method(question, df), "plan": None, "planner": "heuristic", "notice": notice}


# SUM(a) * AVG(b) gives wrong totals when b varies within a group; small models write it often
# when they mean the per-row product SUM(a * b), so rewrite it deterministically.
SUM_TIMES_AVG = re.compile(r"\bsum\s*\(([^()]*)\)\s*\*\s*avg\s*\(([^()]*)\)", re.IGNORECASE)
AVG_TIMES_SUM = re.compile(r"\bavg\s*\(([^()]*)\)\s*\*\s*sum\s*\(([^()]*)\)", re.IGNORECASE)


def fix_aggregate_products(sql: str) -> str:
    sql = SUM_TIMES_AVG.sub(lambda m: f"SUM({m.group(1).strip()} * {m.group(2).strip()})", sql)
    return AVG_TIMES_SUM.sub(lambda m: f"SUM({m.group(2).strip()} * {m.group(1).strip()})", sql)


def _query(state, plan):
    """Run the planned SQL; on failure let the model repair it once, then fall back."""
    df = state["df"]
    if plan["chart_type"] == "histogram" and plan["x"]:
        chart = histogram_spec(plan["x"], df)
        return {"message": chart["title"], "chart": chart, "tables": []}
    for attempt in range(2):
        try:
            result = sql_result(fix_aggregate_products(plan["sql"]), df)
            break
        except Exception as error:
            if attempt == 1:
                logger.warning("Planned SQL failed twice: %s", error)
                fallback = run_analysis(state["question"], df)
                fallback["message"] = "I couldn't build a working query for that question, so here is a general summary instead. Try naming the columns you're interested in."
                return fallback
            plan = state["agent"].plan(state["question"], df, state.get("history"), error=f"SQL: {plan['sql']}\nError: {error}")
            if plan["intent"] != "query" or not plan["sql"]:
                return run_analysis(state["question"], df)
    if plan["chart_type"] in ("bar", "line") and result["tables"]:
        chart = chart_from_table(result["tables"][0], plan["chart_type"])
        if chart:
            result["chart"] = chart
    return result


def analyst_agent(state):
    plan = state.get("plan")
    if state["method"] == "profile":
        return {"result": {"message": "Automated dataset profile.", "profile": state["profile"], "tables": []}}
    if state["method"] == "answer":
        return {"result": {"message": plan["answer"] or "I'm not sure how to answer that from this dataset.", "tables": []}}
    if plan and plan["intent"] == "query":
        return {"result": _query(state, plan)}
    if state["method"] == "sql":
        return {"result": run_sql(state["question"], state["df"])}
    return {"result": run_analysis(state["question"], state["df"])}


def visualization_agent(state):
    plan = state.get("plan")
    if plan and plan["intent"] == "query":
        return {"result": _query(state, plan)}
    chart = chart_spec(state["question"], state["df"])
    return {"result": {"message": chart["title"], "chart": chart, "tables": []}}


def statistics_agent(state):
    if state["method"] == "anomaly":
        return {"result": run_anomaly(state["df"])}
    plan = state.get("plan") or {}
    return {"result": run_statistics(state["question"], state["df"], plan.get("columns"), plan.get("test"))}


def report_agent(state):
    return {"result": {"message": "Your report is ready to download. Use the Download PDF report button to create it from this conversation.", "tables": []}}


def narrate(state):
    """Let the model phrase the answer from the trusted results."""
    result = dict(state["result"])
    if state.get("planner") == "llm" and state["method"] not in ("answer", "report"):
        try:
            text = state["agent"].narrate(state["question"], result, state.get("history"))
            if text:
                result["message"] = text
        except Exception as error:
            logger.warning("LLM narration failed: %s", error)
    if state.get("notice"):
        result["notice"] = state["notice"]
    result["planner"] = state.get("planner", "heuristic")
    return {"result": result}
