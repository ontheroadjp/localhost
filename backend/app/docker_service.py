from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from typing import Any

import docker
from docker.errors import APIError, DockerException, NotFound
from docker.models.containers import Container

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


class DockerServiceError(Exception):
    def __init__(self, message: str, status_code: int = 500) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class DockerService:
    def __init__(self, client: docker.DockerClient | None = None) -> None:
        self._client = client
        self._prev_net: dict[str, tuple[float, int, int]] = {}
        self._executor = ThreadPoolExecutor(max_workers=12)

    @property
    def client(self) -> docker.DockerClient:
        if self._client is None:
            try:
                self._client = docker.from_env()
            except DockerException as exc:
                raise DockerServiceError(
                    f"Docker daemon に接続できません: {exc}", status_code=503
                ) from exc
        return self._client

    def ping(self) -> bool:
        try:
            return bool(self.client.ping())
        except DockerException:
            return False

    def get_system_info(self) -> SystemInfo:
        try:
            info = self.client.info()
            volumes = self.client.volumes.list()
        except DockerException as exc:
            raise DockerServiceError(f"システム情報の取得に失敗しました: {exc}", 503) from exc

        return SystemInfo(
            hostname=info.get("Name", "localhost"),
            os=info.get("OperatingSystem", "Unknown"),
            architecture=info.get("Architecture", "Unknown"),
            docker_version=info.get("ServerVersion", "Unknown"),
            cpus=int(info.get("NCPU", 0)),
            memory_total=int(info.get("MemTotal", 0)),
            containers_total=int(info.get("Containers", 0)),
            containers_running=int(info.get("ContainersRunning", 0)),
            containers_paused=int(info.get("ContainersPaused", 0)),
            containers_stopped=int(info.get("ContainersStopped", 0)),
            images_count=int(info.get("Images", 0)),
            volumes_count=len(volumes),
        )

    def _parse_ports(self, attrs: dict[str, Any]) -> list[PortMapping]:
        network_ports = attrs.get("NetworkSettings", {}).get("Ports") or {}
        mappings: list[PortMapping] = []
        seen: set[tuple[str, str | None, int | None]] = set()

        for port_proto, bindings in network_ports.items():
            if "/" in port_proto:
                c_port, proto = port_proto.split("/", 1)
            else:
                c_port, proto = port_proto, "tcp"

            if not bindings:
                key = (port_proto, None, None)
                if key not in seen:
                    seen.add(key)
                    mappings.append(
                        PortMapping(container_port=c_port, protocol=proto)
                    )
                continue

            for binding in bindings:
                host_ip = binding.get("HostIp") or "0.0.0.0"
                raw_port = binding.get("HostPort")
                host_port = int(raw_port) if raw_port and raw_port.isdigit() else None

                # Deduplicate IPv4 0.0.0.0 and IPv6 :: for the same host_port
                normalized_ip = "localhost" if host_ip in ("0.0.0.0", "::", "", "127.0.0.1") else host_ip
                key = (port_proto, normalized_ip, host_port)
                if key in seen:
                    continue
                seen.add(key)

                url: str | None = None
                if proto == "tcp" and host_port is not None:
                    scheme = "https" if host_port in (443, 8443) else "http"
                    url = f"{scheme}://{normalized_ip}:{host_port}"

                mappings.append(
                    PortMapping(
                        container_port=c_port,
                        protocol=proto,
                        host_ip=host_ip,
                        host_port=host_port,
                        url=url,
                    )
                )

        mappings.sort(key=lambda p: (p.host_port is None, p.host_port or 0, p.container_port))
        return mappings

    def _to_summary(self, container: Container) -> ContainerSummary:
        attrs = container.attrs or {}
        state_obj = attrs.get("State") or {}
        health_obj = state_obj.get("Health") or {}
        config_obj = attrs.get("Config") or {}
        labels = config_obj.get("Labels") or {}

        image_tags = container.image.tags if container.image else []
        image_name = image_tags[0] if image_tags else config_obj.get("Image", container.short_id)

        return ContainerSummary(
            id=container.id,
            short_id=container.short_id,
            name=container.name,
            image=image_name,
            state=state_obj.get("Status", container.status),
            status=attrs.get("Status") or state_obj.get("Status", container.status),
            health=health_obj.get("Status"),
            created=attrs.get("Created", ""),
            ports=self._parse_ports(attrs),
            compose_project=labels.get("com.docker.compose.project"),
            compose_service=labels.get("com.docker.compose.service"),
        )

    def list_containers(self, all_containers: bool = True) -> list[ContainerSummary]:
        try:
            containers = self.client.containers.list(all=all_containers)
        except DockerException as exc:
            raise DockerServiceError(f"コンテナ一覧の取得に失敗しました: {exc}", 503) from exc

        summaries = [self._to_summary(c) for c in containers]
        # Running first, then alphabetically by name
        summaries.sort(key=lambda c: (c.state != "running", c.name.lower()))
        return summaries

    def get_container_detail(self, container_id: str) -> ContainerDetail:
        try:
            container = self.client.containers.get(container_id)
        except NotFound as exc:
            raise DockerServiceError(f"コンテナ '{container_id}' が見つかりません", 404) from exc
        except DockerException as exc:
            raise DockerServiceError(f"コンテナ詳細の取得に失敗しました: {exc}", 500) from exc

        summary = self._to_summary(container)
        attrs = container.attrs or {}
        config_obj = attrs.get("Config") or {}
        host_config = attrs.get("HostConfig") or {}
        state_obj = attrs.get("State") or {}

        raw_env = config_obj.get("Env") or []
        env_vars: list[EnvVar] = []
        for item in raw_env:
            if "=" in item:
                k, v = item.split("=", 1)
                env_vars.append(EnvVar(key=k, value=v))
            else:
                env_vars.append(EnvVar(key=item, value=""))

        mounts = [
            ContainerMount(
                type=m.get("Type", "bind"),
                source=m.get("Source") or m.get("Name") or "",
                destination=m.get("Destination", ""),
                mode=m.get("Mode", ""),
                rw=bool(m.get("RW", True)),
            )
            for m in (attrs.get("Mounts") or [])
        ]

        raw_networks = (attrs.get("NetworkSettings") or {}).get("Networks") or {}
        networks = [
            ContainerNetwork(
                name=net_name,
                ip_address=net_data.get("IPAddress", ""),
                gateway=net_data.get("Gateway", ""),
                mac_address=net_data.get("MacAddress", ""),
                aliases=net_data.get("Aliases") or [],
            )
            for net_name, net_data in raw_networks.items()
        ]

        restart_policy_obj = host_config.get("RestartPolicy") or {}
        restart_policy = restart_policy_obj.get("Name") or "no"
        if restart_policy == "on-failure" and restart_policy_obj.get("MaximumRetryCount"):
            restart_policy = f"on-failure:{restart_policy_obj['MaximumRetryCount']}"

        cmd = config_obj.get("Cmd") or []
        if isinstance(cmd, str):
            cmd = [cmd]
        entrypoint = config_obj.get("Entrypoint") or []
        if isinstance(entrypoint, str):
            entrypoint = [entrypoint]

        return ContainerDetail(
            **summary.model_dump(),
            command=list(cmd),
            entrypoint=list(entrypoint),
            working_dir=config_obj.get("WorkingDir") or "",
            restart_policy=restart_policy,
            started_at=state_obj.get("StartedAt"),
            finished_at=state_obj.get("FinishedAt"),
            env=env_vars,
            labels=config_obj.get("Labels") or {},
            mounts=mounts,
            networks=networks,
        )

    def perform_action(self, container_id: str, action: str) -> str:
        try:
            container = self.client.containers.get(container_id)
            if action == "start":
                container.start()
            elif action == "stop":
                container.stop(timeout=10)
            elif action == "restart":
                container.restart(timeout=10)
            elif action == "pause":
                container.pause()
            elif action == "unpause":
                container.unpause()
            else:
                raise DockerServiceError(f"未対応のアクションです: {action}", 400)
            return container.name
        except NotFound as exc:
            raise DockerServiceError(f"コンテナ '{container_id}' が見つかりません", 404) from exc
        except APIError as exc:
            raise DockerServiceError(f"操作 '{action}' に失敗しました: {exc.explanation}", 400) from exc
        except DockerException as exc:
            raise DockerServiceError(f"操作 '{action}' に失敗しました: {exc}", 500) from exc

    def _compute_stats(self, container: Container) -> ContainerStats | None:
        try:
            raw = container.stats(stream=False)
        except DockerException:
            return None

        now = time.time()
        cpu_stats = raw.get("cpu_stats") or {}
        precpu_stats = raw.get("precpu_stats") or {}

        cpu_delta = (cpu_stats.get("cpu_usage") or {}).get("total_usage", 0) - (
            precpu_stats.get("cpu_usage") or {}
        ).get("total_usage", 0)
        system_delta = cpu_stats.get("system_cpu_usage", 0) - precpu_stats.get(
            "system_cpu_usage", 0
        )
        online_cpus = cpu_stats.get("online_cpus") or len(
            (cpu_stats.get("cpu_usage") or {}).get("percpu_usage") or []
        ) or 1

        cpu_percent = 0.0
        if system_delta > 0 and cpu_delta > 0:
            cpu_percent = (cpu_delta / system_delta) * online_cpus * 100.0

        mem_stats = raw.get("memory_stats") or {}
        mem_usage_raw = int(mem_stats.get("usage", 0))
        mem_cache = int((mem_stats.get("stats") or {}).get("cache", 0))
        # cgroups v2 uses inactive_file instead of cache
        if mem_cache == 0:
            mem_cache = int((mem_stats.get("stats") or {}).get("inactive_file", 0))
        mem_usage = max(0, mem_usage_raw - mem_cache)
        mem_limit = int(mem_stats.get("limit", 0))
        mem_percent = (mem_usage / mem_limit * 100.0) if mem_limit > 0 else 0.0

        networks = raw.get("networks") or {}
        rx_bytes = sum(int(net.get("rx_bytes", 0)) for net in networks.values())
        tx_bytes = sum(int(net.get("tx_bytes", 0)) for net in networks.values())

        rx_rate = 0.0
        tx_rate = 0.0
        prev = self._prev_net.get(container.id)
        if prev is not None:
            prev_ts, prev_rx, prev_tx = prev
            dt = now - prev_ts
            if dt > 0:
                rx_rate = max(0.0, (rx_bytes - prev_rx) / dt)
                tx_rate = max(0.0, (tx_bytes - prev_tx) / dt)
        self._prev_net[container.id] = (now, rx_bytes, tx_bytes)

        blkio = (raw.get("blkio_stats") or {}).get("io_service_bytes_recursive") or []
        block_read = sum(
            int(item.get("value", 0))
            for item in blkio
            if str(item.get("op", "")).lower() == "read"
        )
        block_write = sum(
            int(item.get("value", 0))
            for item in blkio
            if str(item.get("op", "")).lower() == "write"
        )

        pids = int((raw.get("pids_stats") or {}).get("current", 0))

        return ContainerStats(
            id=container.id,
            short_id=container.short_id,
            name=container.name,
            timestamp=now,
            cpu_percent=round(cpu_percent, 2),
            memory_usage=mem_usage,
            memory_limit=mem_limit,
            memory_percent=round(mem_percent, 2),
            network_rx_bytes=rx_bytes,
            network_tx_bytes=tx_bytes,
            network_rx_rate=round(rx_rate, 1),
            network_tx_rate=round(tx_rate, 1),
            block_read_bytes=block_read,
            block_write_bytes=block_write,
            pids=pids,
        )

    def get_all_stats(self) -> StatsSnapshot:
        try:
            running = self.client.containers.list(filters={"status": "running"})
        except DockerException as exc:
            raise DockerServiceError(f"統計情報の取得に失敗しました: {exc}", 503) from exc

        results: list[ContainerStats] = []
        if running:
            futures = [self._executor.submit(self._compute_stats, c) for c in running]
            for fut in futures:
                stat = fut.result()
                if stat is not None:
                    results.append(stat)

        # Clean up stale entries from _prev_net
        active_ids = {c.id for c in running}
        for stale_id in list(self._prev_net.keys()):
            if stale_id not in active_ids:
                self._prev_net.pop(stale_id, None)

        results.sort(key=lambda s: s.cpu_percent, reverse=True)

        total_cpu = round(sum(s.cpu_percent for s in results), 2)
        total_mem = sum(s.memory_usage for s in results)
        total_mem_limit = max((s.memory_limit for s in results), default=0)
        total_rx_rate = round(sum(s.network_rx_rate for s in results), 1)
        total_tx_rate = round(sum(s.network_tx_rate for s in results), 1)

        return StatsSnapshot(
            timestamp=time.time(),
            containers=results,
            total_cpu_percent=total_cpu,
            total_memory_usage=total_mem,
            total_memory_limit=total_mem_limit,
            total_network_rx_rate=total_rx_rate,
            total_network_tx_rate=total_tx_rate,
        )

    def list_images(self) -> list[ImageSummary]:
        try:
            images = self.client.images.list()
            containers = self.client.containers.list(all=True)
        except DockerException as exc:
            raise DockerServiceError(f"イメージ一覧の取得に失敗しました: {exc}", 503) from exc

        usage_map: dict[str, list[str]] = {}
        for c in containers:
            img_id = c.attrs.get("Image", "")
            if img_id:
                usage_map.setdefault(img_id, []).append(c.name)

        result: list[ImageSummary] = []
        for img in images:
            attrs = img.attrs or {}
            short_id = img.short_id.replace("sha256:", "")
            result.append(
                ImageSummary(
                    id=img.id,
                    short_id=short_id,
                    tags=img.tags or ["<none>:<none>"],
                    size=int(attrs.get("Size", 0)),
                    created=attrs.get("Created", ""),
                    containers_using=sorted(usage_map.get(img.id, [])),
                )
            )
        result.sort(key=lambda i: i.size, reverse=True)
        return result

    def remove_image(self, image_id: str, force: bool = False) -> None:
        try:
            self.client.images.remove(image=image_id, force=force)
        except NotFound as exc:
            raise DockerServiceError(f"イメージ '{image_id}' が見つかりません", 404) from exc
        except APIError as exc:
            raise DockerServiceError(f"イメージの削除に失敗しました: {exc.explanation}", 400) from exc
        except DockerException as exc:
            raise DockerServiceError(f"イメージの削除に失敗しました: {exc}", 500) from exc

    def list_volumes(self) -> list[VolumeSummary]:
        try:
            volumes = self.client.volumes.list()
            containers = self.client.containers.list(all=True)
        except DockerException as exc:
            raise DockerServiceError(f"ボリューム一覧の取得に失敗しました: {exc}", 503) from exc

        usage_map: dict[str, list[str]] = {}
        for c in containers:
            for mount in c.attrs.get("Mounts") or []:
                if mount.get("Type") == "volume" and mount.get("Name"):
                    usage_map.setdefault(mount["Name"], []).append(c.name)

        result: list[VolumeSummary] = []
        for vol in volumes:
            attrs = vol.attrs or {}
            result.append(
                VolumeSummary(
                    name=vol.name,
                    driver=attrs.get("Driver", "local"),
                    mountpoint=attrs.get("Mountpoint", ""),
                    created_at=attrs.get("CreatedAt"),
                    scope=attrs.get("Scope", "local"),
                    labels=attrs.get("Labels") or {},
                    containers_using=sorted(set(usage_map.get(vol.name, []))),
                )
            )
        result.sort(key=lambda v: (len(v.containers_using) == 0, v.name.lower()))
        return result

    def remove_volume(self, volume_name: str, force: bool = False) -> None:
        try:
            volume = self.client.volumes.get(volume_name)
            volume.remove(force=force)
        except NotFound as exc:
            raise DockerServiceError(f"ボリューム '{volume_name}' が見つかりません", 404) from exc
        except APIError as exc:
            raise DockerServiceError(f"ボリュームの削除に失敗しました: {exc.explanation}", 400) from exc
        except DockerException as exc:
            raise DockerServiceError(f"ボリュームの削除に失敗しました: {exc}", 500) from exc
