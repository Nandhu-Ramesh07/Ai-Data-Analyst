from fastapi import APIRouter, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.services.llm import ModelManager

router = APIRouter(prefix="/llm")


class ModelRequest(BaseModel):
    model: str | None = Field(default=None, min_length=1, max_length=200)
    pull_if_missing: bool = False


def manager(request: Request) -> ModelManager:
    return request.app.state.llm


@router.get("/status")
async def status(request: Request):
    return await run_in_threadpool(manager(request).status)


@router.post("/connect", status_code=202)
async def connect(request: Request, body: ModelRequest):
    llm = manager(request)
    if not llm.connect(body.model, body.pull_if_missing):
        raise HTTPException(status_code=409, detail="The model is busy. Wait for the current operation to finish.")
    request.app.state.agent.model = llm.model
    return await run_in_threadpool(llm.status)


@router.post("/pull", status_code=202)
async def pull(request: Request, body: ModelRequest):
    llm = manager(request)
    if not llm.pull(body.model):
        raise HTTPException(status_code=409, detail="The model is busy. Wait for the current operation to finish.")
    request.app.state.agent.model = llm.model
    return await run_in_threadpool(llm.status)


@router.post("/disconnect")
async def disconnect(request: Request):
    llm = manager(request)
    if not await run_in_threadpool(llm.disconnect):
        raise HTTPException(status_code=409, detail="Cannot unload while the model is loading.")
    return await run_in_threadpool(llm.status)
