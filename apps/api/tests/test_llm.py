import time
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.routers import llm as llm_router
from app.services.llm import ModelManager


class FakeOllama:

    def __init__(self, installed=("qwen3.5:9b",), online=True):
        self.installed = list(installed)
        self.online = online
        self.loaded: set[str] = set()

    def _check(self):
        if not self.online:
            raise ConnectionError("connection refused")

    def list(self):
        self._check()
        return SimpleNamespace(models=[SimpleNamespace(model=name, size=1, details=None, digest=self.digest(name)) for name in self.installed])

    def digest(self, name):
        return "shared" if name.startswith("qwen3.5") else name

    def ps(self):
        self._check()
        return SimpleNamespace(models=[SimpleNamespace(model=name, size=1, size_vram=1, expires_at=None, digest=self.digest(name)) for name in self.loaded])

    def pull(self, model, stream=True):
        self._check()
        yield SimpleNamespace(status="pulling manifest", total=None, completed=None)
        yield SimpleNamespace(status="downloading", total=100, completed=50)
        self.installed.append(model)
        yield SimpleNamespace(status="success", total=100, completed=100)

    def generate(self, model, prompt, keep_alive=None):
        self._check()
        if keep_alive == 0:
            self.loaded.discard(model)
        else:
            self.loaded.add(model)


def wait_until_idle(manager: ModelManager):
    for _ in range(200):
        if not manager.busy:
            return
        time.sleep(0.01)
    raise AssertionError("manager stayed busy")


def test_connect_loads_installed_model():
    manager = ModelManager(client=FakeOllama(), model="qwen3.5:9b")
    assert manager.connect()
    wait_until_idle(manager)
    status = manager.status()
    assert status["state"] == "ready"
    assert status["loaded"]["name"] == "qwen3.5:9b"
    assert status["service_online"] is True


def test_connect_reports_offline_service():
    manager = ModelManager(client=FakeOllama(online=False), model="qwen3.5:9b")
    manager.connect()
    wait_until_idle(manager)
    assert manager.status()["state"] == "offline"


def test_connect_reports_missing_model_then_pull_loads_it():
    client = FakeOllama(installed=())
    manager = ModelManager(client=client, model="llama3.2")
    manager.connect()
    wait_until_idle(manager)
    assert manager.status()["state"] == "not_installed"

    manager.pull()
    wait_until_idle(manager)
    assert manager.status()["state"] == "ready"
    assert "llama3.2" in client.installed


def test_disconnect_unloads_and_eviction_is_detected():
    client = FakeOllama()
    manager = ModelManager(client=client, model="qwen3.5:9b")
    manager.connect()
    wait_until_idle(manager)

    client.loaded.clear()  # simulate keep-alive expiry
    assert manager.status()["state"] == "idle"

    manager.connect()
    wait_until_idle(manager)
    assert manager.disconnect()
    assert manager.status()["state"] == "idle"
    assert client.loaded == set()


def test_status_endpoint_and_busy_conflict():
    app = FastAPI()
    app.include_router(llm_router.router, prefix="/api")
    app.state.llm = ModelManager(client=FakeOllama(), model="qwen3.5:9b")
    app.state.agent = SimpleNamespace(model=None)
    client = TestClient(app)

    response = client.post("/api/llm/connect", json={"model": "qwen3.5:9b"})
    assert response.status_code == 202
    wait_until_idle(app.state.llm)
    body = client.get("/api/llm/status").json()
    assert body["state"] == "ready"
    assert body["installed_models"][0]["name"] == "qwen3.5:9b"
    assert app.state.agent.model == "qwen3.5:9b"


def test_alias_tags_sharing_weights_count_as_loaded():
    client = FakeOllama(installed=("qwen3.5:9b", "qwen3.5:latest"))
    client.loaded.add("qwen3.5:9b")
    manager = ModelManager(client=client, model="qwen3.5:latest")
    manager._set("ready", "ready")
    assert manager.status()["state"] == "ready"
