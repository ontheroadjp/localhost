import type {
  ActionResult,
  ContainerAction,
  ContainerDetail,
  ContainerSummary,
  ImageSummary,
  StatsSnapshot,
  SystemInfo,
  VolumeSummary,
} from '../types/docker'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const body = (await res.json()) as { detail?: string }
      if (body.detail) detail = body.detail
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail)
  }
  return (await res.json()) as T
}

export const api = {
  getSystemInfo: () => request<SystemInfo>('/api/system'),
  listContainers: (all = true) => request<ContainerSummary[]>(`/api/containers?all=${all}`),
  getContainerDetail: (id: string) => request<ContainerDetail>(`/api/containers/${encodeURIComponent(id)}`),
  containerAction: (id: string, action: ContainerAction) =>
    request<ActionResult>(`/api/containers/${encodeURIComponent(id)}/${action}`, { method: 'POST' }),
  getStats: () => request<StatsSnapshot>('/api/stats'),
  listImages: () => request<ImageSummary[]>('/api/images'),
  deleteImage: (id: string, force = false) =>
    request<ActionResult>(`/api/images/${encodeURIComponent(id)}?force=${force}`, { method: 'DELETE' }),
  listVolumes: () => request<VolumeSummary[]>('/api/volumes'),
  deleteVolume: (name: string, force = false) =>
    request<ActionResult>(`/api/volumes/${encodeURIComponent(name)}?force=${force}`, { method: 'DELETE' }),
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1)
  const val = bytes / Math.pow(1024, i)
  return `${val >= 100 ? val.toFixed(0) : val >= 10 ? val.toFixed(1) : val.toFixed(2)} ${units[i]}`
}

export function formatRate(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`
}

export function formatDate(iso?: string | null): string {
  if (!iso || iso.startsWith('0001-01-01')) return '-'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}
