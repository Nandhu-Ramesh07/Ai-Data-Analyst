from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.agents.analyst import DataAnalystAgent
from app.database import initialize_database
from app.routers import datasets, health, llm
from app.services.llm import ModelManager


@asynccontextmanager
async def lifespan(app: FastAPI):
    initialize_database()
    app.state.llm = ModelManager()
    app.state.agent = DataAnalystAgent(model=app.state.llm.model)

    # Connect and load the model in the background so the API starts immediately
    app.state.llm.connect()

    yield


app = FastAPI(title="AI Data Analyst API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"]
)

app.include_router(health.router, prefix="/api")
app.include_router(datasets.router, prefix="/api")
app.include_router(llm.router, prefix="/api")
