"""Lifecycle and status tracking for the local Ollama model.

The manager runs connect / pull / unload work on background threads and keeps a
thread-safe snapshot that the API exposes, so the UI can show whether the AI
service is reachable, whether the model is installed, and whether it is loading.
"""

from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Any, Literal

from ollama import Client

from app.config import OLLAMA_HOST, OLLAMA_KEEP_ALIVE, OLLAMA_MODEL

ModelState = Literal[
    "idle",           # nothing requested yet / model unloaded on purpose
    "connecting",     # contacting the Ollama service
    "offline",        # Ollama service unreachable
    "not_installed",  # service reachable, model not pulled
    "pulling",        # downloading model weights
    "loading",        # loading weights into memory
    "ready",          # model loaded and answering
    "error",          # unexpected failure
]

BUSY_STATES = {"connecting", "pulling", "loading"}


@dataclass
class _Snapshot:
    state: ModelState = "idle"
    model: str = OLLAMA_MODEL
    message: str = "Model not connected yet."
    progress: float | None = None
    started_at: float | None = None
    updated_at: float = field(default_factory=time.time)


def _attr(item: Any, name: str, default: Any = None) -> Any:
    if isinstance(item, dict):
        return item.get(name, default)
    return getattr(item, name, default)


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    return value.isoformat() if hasattr(value, "isoformat") else str(value)


def _same_model(a: str, b: str) -> bool:
    def norm(name: str) -> str:
        return name if ":" in name else f"{name}:latest"
    return norm(a) == norm(b)


class ModelManager:

    def __init__(self, client: Any | None = None, model: str = OLLAMA_MODEL, host: str | None = OLLAMA_HOST):
        self.client = client if client is not None else Client(host=host)
        self.host = host or "http://localhost:11434"
        self._snapshot = _Snapshot(model=model)
        self._lock = threading.Lock()
        self._worker: threading.Thread | None = None

    # ------------------------------------------------------------------ state

    @property
    def model(self) -> str:
        return self._snapshot.model

    @property
    def state(self) -> ModelState:
        return self._snapshot.state

    @property
    def ready(self) -> bool:
        return self._snapshot.state == "ready"

    @property
    def busy(self) -> bool:
        return self._snapshot.state in BUSY_STATES

    def _set(self, state: ModelState, message: str, progress: float | None = None, **changes: Any) -> None:
        with self._lock:
            snap = self._snapshot
            if state in BUSY_STATES and snap.state not in BUSY_STATES:
                snap.started_at = time.time()
            elif state not in BUSY_STATES:
                snap.started_at = None
            snap.state = state
            snap.message = message
            snap.progress = progress
            snap.updated_at = time.time()
            for key, value in changes.items():
                setattr(snap, key, value)

    # ---------------------------------------------------------------- queries

    def installed_models(self) -> list[dict]:
        response = self.client.list()
        models = []
        for item in _attr(response, "models", []) or []:
            details = _attr(item, "details")
            models.append({
                "name": _attr(item, "model") or _attr(item, "name"),
                "size": _attr(item, "size"),
                "parameter_size": _attr(details, "parameter_size") if details else None,
                "quantization": _attr(details, "quantization_level") if details else None,
                "family": _attr(details, "family") if details else None,
                "digest": _attr(item, "digest"),
            })
        return models

    def loaded_model(self, installed: list[dict] | None = None) -> dict | None:
        # Several tags can share weights (e.g. qwen3.5:latest and qwen3.5:9b);
        # Ollama then reports the loaded model under whichever tag loaded it.
        digests = {m["digest"] for m in installed or [] if m.get("digest") and _same_model(m["name"] or "", self.model)}
        response = self.client.ps()
        for item in _attr(response, "models", []) or []:
            name = _attr(item, "model") or _attr(item, "name")
            if (name and _same_model(name, self.model)) or (_attr(item, "digest") and _attr(item, "digest") in digests):
                return {
                    "name": name,
                    "size": _attr(item, "size"),
                    "size_vram": _attr(item, "size_vram"),
                    "expires_at": _iso(_attr(item, "expires_at")),
                }
        return None

    def status(self) -> dict:
        with self._lock:
            snap = _Snapshot(**vars(self._snapshot))

        service_online: bool | None = None
        installed: list[dict] = []
        loaded: dict | None = None

        # Live probe only when no background job owns the connection; during a
        # pull or load Ollama can be slow to answer list/ps.
        if snap.state not in BUSY_STATES:
            try:
                installed = self.installed_models()
                loaded = self.loaded_model(installed)
                service_online = True
            except Exception:
                service_online = False

            if service_online is False and snap.state in {"ready", "idle", "not_installed"}:
                self._set("offline", "Lost connection to the Ollama service.")
                snap.state, snap.message = "offline", "Lost connection to the Ollama service."
            elif snap.state == "ready" and loaded is None:
                # Ollama evicted the model after its keep-alive expired
                self._set("idle", "Model was unloaded from memory. Connect to load it again.")
                snap.state, snap.message = "idle", "Model was unloaded from memory. Connect to load it again."

        elapsed = round(time.time() - snap.started_at, 1) if snap.started_at else None
        return {
            "state": snap.state,
            "model": snap.model,
            "host": self.host,
            "message": snap.message,
            "progress": snap.progress,
            "elapsed_seconds": elapsed,
            "service_online": service_online,
            "installed_models": installed,
            "loaded": loaded,
            "updated_at": snap.updated_at,
        }

    # ---------------------------------------------------------------- actions

    def _start(self, model: str | None, state: ModelState, message: str, target, *args) -> bool:
        """Claim the worker slot, set the initial state, and run target in the background."""
        with self._lock:
            if self._worker and self._worker.is_alive():
                return False
            if model:
                self._snapshot.model = model
            self._worker = threading.Thread(target=target, args=args, daemon=True)
        self._set(state, message.format(model=self.model, host=self.host), 0.0 if state == "pulling" else None)
        self._worker.start()
        return True

    def connect(self, model: str | None = None, pull_if_missing: bool = False) -> bool:
        """Start connecting to (and loading) a model. Returns False if busy."""
        return self._start(model, "connecting", "Connecting to Ollama at {host}…", self._connect, pull_if_missing)

    def pull(self, model: str | None = None) -> bool:
        """Download a model, then load it. Returns False if busy."""
        return self._start(model, "pulling", "Downloading {model}…", self._pull_then_load)

    def disconnect(self) -> bool:
        if self.busy:
            return False
        try:
            self.client.generate(model=self.model, prompt="", keep_alive=0)
        except Exception:
            pass
        self._set("idle", f"{self.model} unloaded from memory.")
        return True

    # ---------------------------------------------------------------- workers

    def _connect(self, pull_if_missing: bool) -> None:
        try:
            installed = self.installed_models()
        except Exception as error:
            self._set("offline", f"Ollama is not reachable at {self.host}. Start it with `ollama serve`. ({error})")
            return

        if not any(_same_model(m["name"] or "", self.model) for m in installed):
            if pull_if_missing:
                self._set("pulling", f"Downloading {self.model}…", 0.0)
                self._pull_then_load()
            else:
                self._set("not_installed", f"{self.model} is not installed. Download it to continue.")
            return

        self._load()

    def _pull_then_load(self) -> None:
        try:
            for chunk in self.client.pull(self.model, stream=True):
                total = _attr(chunk, "total")
                completed = _attr(chunk, "completed")
                status = _attr(chunk, "status") or "Downloading"
                progress = round(completed / total, 4) if total and completed is not None else None
                self._set("pulling", f"{str(status).capitalize()}…", progress)
        except Exception as error:
            self._set("error", f"Could not download {self.model}: {error}")
            return
        self._load()

    def _load(self) -> None:
        self._set("loading", f"Loading {self.model} into memory…")
        try:
            # An empty prompt loads the weights without generating tokens
            self.client.generate(model=self.model, prompt="", keep_alive=OLLAMA_KEEP_ALIVE)
        except Exception as error:
            self._set("error", f"Could not load {self.model}: {error}")
            return
        self._set("ready", f"{self.model} is loaded and ready.")
