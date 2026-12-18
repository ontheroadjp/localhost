from __future__ import annotations

import asyncio
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.docker_service import DockerService, DockerServiceError
from app.schemas import (
    ActionResult,
    ContainerDetail,
    ContainerSummary,
    ImageSummary,
    StatsSnapshot,
    SystemInfo,
    VolumeSummary,
)

_docker_service = DockerService()


def get_docker_service() -> DockerService:
    return _docker_service


DockerServiceDep = Annotated[DockerService, Depends(get_docker_service)]


class StatsBroadcaster:
    """Broadcasts Docker stats to connected WebSocket clients without duplicate polling."""

    def __init__(self, service: DockerService, interval: float = 2.0) -> None:
        self._service = service
        self._interval = interval
        self._clients: set[WebSocket] = set()
        self._task: asyncio.Task[None] | None = None
        self._latest: StatsSnapshot | None = None

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self._clients.add(ws)
        if self._latest is not None:
            try:
                await ws.send_json(self._latest.model_dump())
            except (WebSocketDisconnect, RuntimeError, OSError):
                self._clients.discard(ws)
                return
        if self._task is None or self._task.done():
            self._task = asyncio.create_task(self._poll_loop())

    def disconnect(self, ws: WebSocket) -> None:
        self._clients.discard(ws)
        if not self._clients and self._task is not None and not self._task.done():
            self._task.cancel()
            self._task = None

    async def stop(self) -> None:
        if self._task is not None and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._task = None
        self._clients.clear()

    async def _poll_loop(self) -> None:
        try:
            while self._clients:
                try:
                    snapshot = await asyncio.to_thread(self._service.get_all_stats)
                    self._latest = snapshot
                    payload = snapshot.model_dump()
                    dead: list[WebSocket] = []
                    for client in list(self._clients):
                        try:
                            await client.send_json(payload)
                        except (WebSocketDisconnect, RuntimeError, OSError):
                            dead.append(client)
                    for client in dead:
                        self._clients.discard(client)
                except DockerServiceError as exc:
                    for client in list(self._clients):
                        try:
                            await client.send_json({"error": exc.message})
                        except (WebSocketDisconnect, RuntimeError, OSError):
                            self._clients.discard(client)
                await asyncio.sleep(self._interval)
        except asyncio.CancelledError:
            pass


broadcaster = StatsBroadcaster(_docker_service, interval=2.0)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    await broadcaster.stop()


app = FastAPI(
    title="Localhost Docker Dashboard API",
    version="0.1.0",
    lifespan=lifespan,
)

cors_origins = os.getenv(
    "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3080"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health(service: DockerServiceDep) -> dict[str, object]:
    docker_ok = service.ping()
    return {"status": "ok" if docker_ok else "degraded", "docker_connected": docker_ok}


@app.get("/api/system", response_model=SystemInfo)
def system_info(service: DockerServiceDep) -> SystemInfo:
    try:
        return service.get_system_info()
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.get("/api/containers", response_model=list[ContainerSummary])
def list_containers(
    service: DockerServiceDep,
    all: Annotated[bool, Query(description="Include stopped containers")] = True,
) -> list[ContainerSummary]:
    try:
        return service.list_containers(all_containers=all)
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.get("/api/containers/{container_id}", response_model=ContainerDetail)
def get_container_detail(
    container_id: str,
    service: DockerServiceDep,
) -> ContainerDetail:
    try:
        return service.get_container_detail(container_id)
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.post("/api/containers/{container_id}/{action}", response_model=ActionResult)
def container_action(
    container_id: str,
    action: Literal["start", "stop", "restart", "pause", "unpause"],
    service: DockerServiceDep,
) -> ActionResult:
    try:
        name = service.perform_action(container_id, action)
        return ActionResult(
            status="ok",
            message=f"コンテナ '{name}' に対して '{action}' を実行しました",
            container_id=container_id,
        )
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.get("/api/stats", response_model=StatsSnapshot)
def get_stats(service: DockerServiceDep) -> StatsSnapshot:
    try:
        return service.get_all_stats()
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.websocket("/api/ws/stats")
async def ws_stats(websocket: WebSocket) -> None:
    await broadcaster.connect(websocket)
    try:
        while True:
            # Keep connection alive; ignore client pings/messages
            await websocket.receive_text()
    except (WebSocketDisconnect, RuntimeError, OSError):
        broadcaster.disconnect(websocket)


@app.get("/api/images", response_model=list[ImageSummary])
def list_images(service: DockerServiceDep) -> list[ImageSummary]:
    try:
        return service.list_images()
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.delete("/api/images/{image_id:path}", response_model=ActionResult)
def delete_image(
    image_id: str,
    service: DockerServiceDep,
    force: Annotated[bool, Query()] = False,
) -> ActionResult:
    try:
        service.remove_image(image_id, force=force)
        return ActionResult(status="ok", message=f"イメージ '{image_id}' を削除しました")
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.get("/api/volumes", response_model=list[VolumeSummary])
def list_volumes(service: DockerServiceDep) -> list[VolumeSummary]:
    try:
        return service.list_volumes()
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@app.delete("/api/volumes/{volume_name}", response_model=ActionResult)
def delete_volume(
    volume_name: str,
    service: DockerServiceDep,
    force: Annotated[bool, Query()] = False,
) -> ActionResult:
    try:
        service.remove_volume(volume_name, force=force)
        return ActionResult(status="ok", message=f"ボリューム '{volume_name}' を削除しました")
    except DockerServiceError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


# Serve built frontend static files when available (Docker / production mode)
_static_dir_env = os.getenv("STATIC_DIR")
_default_static = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
STATIC_DIR = Path(_static_dir_env) if _static_dir_env else _default_static

if STATIC_DIR.is_dir() and (STATIC_DIR / "index.html").is_file():
    assets_dir = STATIC_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = (STATIC_DIR / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(STATIC_DIR.resolve())):
            return FileResponse(candidate)
        return FileResponse(STATIC_DIR / "index.html")
