from __future__ import annotations

from pydantic import BaseModel, Field


class PortMapping(BaseModel):
    container_port: str
    protocol: str
    host_ip: str | None = None
    host_port: int | None = None
    url: str | None = None


class ContainerSummary(BaseModel):
    id: str
    short_id: str
    name: str
    image: str
    state: str
    status: str
    health: str | None = None
    created: str
    ports: list[PortMapping] = Field(default_factory=list)
    compose_project: str | None = None
    compose_service: str | None = None


class EnvVar(BaseModel):
    key: str
    value: str


class ContainerMount(BaseModel):
    type: str
    source: str
    destination: str
    mode: str = ""
    rw: bool = True


class ContainerNetwork(BaseModel):
    name: str
    ip_address: str = ""
    gateway: str = ""
    mac_address: str = ""
    aliases: list[str] = Field(default_factory=list)


class ContainerDetail(ContainerSummary):
    command: list[str] = Field(default_factory=list)
    entrypoint: list[str] = Field(default_factory=list)
    working_dir: str = ""
    restart_policy: str = ""
    started_at: str | None = None
    finished_at: str | None = None
    env: list[EnvVar] = Field(default_factory=list)
    labels: dict[str, str] = Field(default_factory=dict)
    mounts: list[ContainerMount] = Field(default_factory=list)
    networks: list[ContainerNetwork] = Field(default_factory=list)


class ContainerStats(BaseModel):
    id: str
    short_id: str
    name: str
    timestamp: float
    cpu_percent: float
    memory_usage: int
    memory_limit: int
    memory_percent: float
    network_rx_bytes: int
    network_tx_bytes: int
    network_rx_rate: float = 0.0
    network_tx_rate: float = 0.0
    block_read_bytes: int = 0
    block_write_bytes: int = 0
    pids: int = 0


class StatsSnapshot(BaseModel):
    timestamp: float
    containers: list[ContainerStats]
    total_cpu_percent: float
    total_memory_usage: int
    total_memory_limit: int
    total_network_rx_rate: float
    total_network_tx_rate: float


class SystemInfo(BaseModel):
    hostname: str
    os: str
    architecture: str
    docker_version: str
    cpus: int
    memory_total: int
    containers_total: int
    containers_running: int
    containers_paused: int
    containers_stopped: int
    images_count: int
    volumes_count: int


class ImageSummary(BaseModel):
    id: str
    short_id: str
    tags: list[str] = Field(default_factory=list)
    size: int
    created: str
    containers_using: list[str] = Field(default_factory=list)


class VolumeSummary(BaseModel):
    name: str
    driver: str
    mountpoint: str
    created_at: str | None = None
    scope: str = "local"
    labels: dict[str, str] = Field(default_factory=dict)
    containers_using: list[str] = Field(default_factory=list)


class ActionResult(BaseModel):
    status: str
    message: str
    container_id: str | None = None
