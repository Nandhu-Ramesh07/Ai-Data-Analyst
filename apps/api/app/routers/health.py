from fastapi import APIRouter, Request


router = APIRouter()


@router.get("/health")
def health(request: Request):

    llm = request.app.state.llm

    return {
        "model": llm.model,
        "state": llm.state,
        # None while the model is still connecting / loading
        "model_ready": None if llm.busy else llm.ready,
    }
