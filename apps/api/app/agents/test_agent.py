"""Manual smoke test against a running Ollama: uv run python -m app.agents.test_agent"""
import pandas as pd

from app.agents.analyst import DataAnalystAgent
from app.graph.workflow import build_workflow

df = pd.DataFrame({
    "product": ["A", "B", "C", "A", "B"],
    "region": ["North", "South", "North", "East", "East"],
    "sales": [120, 340, 90, 60, 75],
})

workflow = build_workflow()
agent = DataAnalystAgent()

for question in ["Which product has the highest total sales?", "Plot total sales by region", "What columns are in this data?", "Is sales normally distributed?"]:
    state = workflow.invoke({"question": question, "df": df, "profile": {}, "agent": agent, "history": []})
    print(f"\n### {question}\nplan: {state.get('plan')}\nmethod: {state['method']}\n{state['result']['message']}")
