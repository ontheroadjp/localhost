export interface PortMapping {
  container_port: string
  protocol: string
  host_ip: string | null
  host_port: number | null
  url: string | null
}

export interface ContainerSummary {
  id: string
  short_id: string
  name: string
  image: string
  state: string
  status: string
  health: string | null
  created: string
  ports: PortMapping[]
  compose_project: string | null
  compose_service: string | null
}

export interface EnvVar {
  key: string
  value: string
}

export interface ContainerMount {
  type: string
  source: string
  destination: string
  mode: string
  rw: boolean
}

export interface ContainerNetwork {
  name: string
  ip_address: string
  gateway: string
  mac_address: string
  aliases: string[]
}

export interface ContainerDetail extends ContainerSummary {
  command: string[]
  entrypoint: string[]
  working_dir: string
  restart_policy: string
  started_at: string | null
  finished_at: string | null
  env: EnvVar[]
  labels: Record<string, string>
  mounts: ContainerMount[]
  networks: ContainerNetwork[]
}

export interface ContainerStats {
  id: string
  short_id: string
  name: string
  timestamp: number
  cpu_percent: number
  memory_usage: number
  memory_limit: number
  memory_percent: number
  network_rx_bytes: number
  network_tx_bytes: number
  network_rx_rate: number
  network_tx_rate: number
  block_read_bytes: number
  block_write_bytes: number
  pids: number
}

export interface StatsSnapshot {
  timestamp: number
  containers: ContainerStats[]
  total_cpu_percent: number
  total_memory_usage: number
  total_memory_limit: number
  total_network_rx_rate: number
  total_network_tx_rate: number
}

export interface SystemInfo {
  hostname: string
  os: string
  architecture: string
  docker_version: string
  cpus: number
  memory_total: number
  containers_total: number
  containers_running: number
  containers_paused: number
  containers_stopped: number
  images_count: number
  volumes_count: number
}

export interface ImageSummary {
  id: string
  short_id: string
  tags: string[]
  size: number
  created: string
  containers_using: string[]
}

export interface VolumeSummary {
  name: string
  driver: string
  mountpoint: string
  created_at: string | null
  scope: string
  labels: Record<string, string>
  containers_using: string[]
}

export interface ActionResult {
  status: string
  message: string
  container_id?: string | null
}

export type ContainerAction = 'start' | 'stop' | 'restart' | 'pause' | 'unpause'

export interface HistoryPoint {
  time: string
  timestamp: number
  cpu: number
  memoryMB: number
  rxKBps: number
  txKBps: number
}
