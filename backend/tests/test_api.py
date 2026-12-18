from __future__ import annotations

from fastapi.testclient import TestClient

from app.docker_service import DockerServiceError
from app.main import app, get_docker_service
from app.schemas import (
    ContainerDetail,
    ContainerMount,
    ContainerNetwork,
    ContainerStats,
    ContainerSummary,
    EnvVar,
    ImageSummary,
    PortMapping,
    StatsSnapshot,
    SystemInfo,
    VolumeSummary,
)


class FakeDockerService:
    def ping(self) -> bool:
        return True

    def get_system_info(self) -> SystemInfo:
        return SystemInfo(
            hostname="test-host",
            os="Ubuntu 24.04",
            architecture="x86_64",
            docker_version="29.0.0",
            cpus=8,
            memory_total=16_000_000_000,
            containers_total=2,
            containers_running=1,
            containers_paused=0,
            containers_stopped=1,
            images_count=3,
            volumes_count=1,
        )

    def list_containers(self, all_containers: bool = True) -> list[ContainerSummary]:
        items = [
            ContainerSummary(
                id="abc123456789",
                short_id="abc123456789",
                name="jellyfin",
                image="jellyfin/jellyfin:latest",
                state="running",
                status="Up 2 days (healthy)",
                health="healthy",
                created="2026-12-15T00:00:00Z",
                ports=[
                    PortMapping(
                        container_port="8096",
                        protocol="tcp",
                        host_ip="0.0.0.0",
                        host_port=8096,
                        url="http://localhost:8096",
                    )
                ],
                compose_project="media",
                compose_service="jellyfin",
            ),
            ContainerSummary(
                id="def987654321",
                short_id="def987654321",
                name="stopped-app",
                image="nginx:alpine",
                state="exited",
                status="Exited (0) 1 hour ago",
                created="2026-12-14T00:00:00Z",
            ),
        ]
        return items if all_containers else [c for c in items if c.state == "running"]

    def get_container_detail(self, container_id: str) -> ContainerDetail:
        if container_id != "abc123456789":
            raise DockerServiceError("Not found", 404)
        base = self.list_containers()[0]
        return ContainerDetail(
            **base.model_dump(),
            command=["/jellyfin/jellyfin"],
            entrypoint=[],
            working_dir="/",
            restart_policy="unless-stopped",
            env=[EnvVar(key="TZ", value="Asia/Tokyo")],
            labels={"com.docker.compose.project": "media"},
            mounts=[
                ContainerMount(
                    type="bind",
                    source="/srv/media",
                    destination="/media",
                    rw=False,
                )
            ],
            networks=[
                ContainerNetwork(
                    name="media_default",
                    ip_address="172.18.0.2",
                    gateway="172.18.0.1",
                )
            ],
        )

    def perform_action(self, container_id: str, action: str) -> str:
        if container_id != "abc123456789":
            raise DockerServiceError("Not found", 404)
        return "jellyfin"

    def get_all_stats(self) -> StatsSnapshot:
        return StatsSnapshot(
            timestamp=1700000000.0,
            containers=[
                ContainerStats(
                    id="abc123456789",
                    short_id="abc123456789",
                    name="jellyfin",
                    timestamp=1700000000.0,
                    cpu_percent=4.5,
                    memory_usage=256_000_000,
                    memory_limit=16_000_000_000,
                    memory_percent=1.6,
                    network_rx_bytes=10240,
                    network_tx_bytes=20480,
                    network_rx_rate=512.0,
                    network_tx_rate=1024.0,
                    pids=24,
                )
            ],
            total_cpu_percent=4.5,
            total_memory_usage=256_000_000,
            total_memory_limit=16_000_000_000,
            total_network_rx_rate=512.0,
            total_network_tx_rate=1024.0,
        )

    def list_images(self) -> list[ImageSummary]:
        return [
            ImageSummary(
                id="sha256:111",
                short_id="111",
                tags=["jellyfin/jellyfin:latest"],
                size=950_000_000,
                created="2026-12-01T00:00:00Z",
                containers_using=["jellyfin"],
            )
        ]

    def remove_image(self, image_id: str, force: bool = False) -> None:
        return None

    def list_volumes(self) -> list[VolumeSummary]:
        return [
            VolumeSummary(
                name="media_config",
                driver="local",
                mountpoint="/var/lib/docker/volumes/media_config/_data",
                containers_using=["jellyfin"],
            )
        ]

    def remove_volume(self, volume_name: str, force: bool = False) -> None:
        return None


app.dependency_overrides[get_docker_service] = lambda: FakeDockerService()
client = TestClient(app)


def test_health() -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "docker_connected": True}


def test_system_info() -> None:
    res = client.get("/api/system")
    assert res.status_code == 200
    data = res.json()
    assert data["hostname"] == "test-host"
    assert data["containers_running"] == 1


def test_list_containers() -> None:
    res = client.get("/api/containers")
    assert res.status_code == 200
    assert len(res.json()) == 2

    res_running = client.get("/api/containers?all=false")
    assert res_running.status_code == 200
    assert len(res_running.json()) == 1


def test_container_detail_and_404() -> None:
    res = client.get("/api/containers/abc123456789")
    assert res.status_code == 200
    assert res.json()["env"][0]["key"] == "TZ"

    res_404 = client.get("/api/containers/nonexistent")
    assert res_404.status_code == 404


def test_container_action() -> None:
    res = client.post("/api/containers/abc123456789/restart")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_stats_images_volumes() -> None:
    assert client.get("/api/stats").status_code == 200
    assert len(client.get("/api/images").json()) == 1
    assert len(client.get("/api/volumes").json()) == 1
