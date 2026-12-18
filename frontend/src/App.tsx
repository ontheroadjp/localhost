import { useCallback, useEffect, useState } from 'react'
import {
  Box,
  Container,
  Database,
  Layers,
  LayoutDashboard,
  RefreshCw,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { api, formatBytes } from './api/client'
import { ContainerDetailModal } from './components/ContainerDetailModal'
import { ContainerTable } from './components/ContainerTable'
import { ImagesView } from './components/ImagesView'
import { OverviewStats } from './components/OverviewStats'
import { VolumesView } from './components/VolumesView'
import { useStatsStream } from './hooks/useStatsStream'
import type {
  ContainerAction,
  ContainerSummary,
  ImageSummary,
  SystemInfo,
  VolumeSummary,
} from './types/docker'

type NavTab = 'overview' | 'containers' | 'images' | 'volumes'

interface Toast {
  id: number
  type: 'success' | 'error'
  text: string
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview')
  const [systemInfo, setSystemInfo] = useState<SystemInfo | null>(null)
  const [containers, setContainers] = useState<ContainerSummary[]>([])
  const [images, setImages] = useState<ImageSummary[]>([])
  const [volumes, setVolumes] = useState<VolumeSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [busyContainers, setBusyContainers] = useState<Record<string, boolean>>({})
  const [busyImage, setBusyImage] = useState<string | null>(null)
  const [busyVolume, setBusyVolume] = useState<string | null>(null)
  const [selectedContainerId, setSelectedContainerId] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])

  const { snapshot, status: wsStatus, totalHistory, containerHistory, statsById } = useStatsStream()

  const addToast = useCallback((type: Toast['type'], text: string) => {
    const id = Date.now() + Math.random()
    setToasts((prev) => [...prev, { id, type, text }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4000)
  }, [])

  const fetchAll = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true)
      try {
        const [sys, list, imgs, vols] = await Promise.all([
          api.getSystemInfo(),
          api.listContainers(true),
          api.listImages(),
          api.listVolumes(),
        ])
        setSystemInfo(sys)
        setContainers(list)
        setImages(imgs)
        setVolumes(vols)
      } catch (err) {
        if (!silent) {
          addToast('error', err instanceof Error ? err.message : 'データの取得に失敗しました')
        }
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [addToast],
  )

  useEffect(() => {
    void fetchAll(false)
    const timer = window.setInterval(() => {
      void fetchAll(true)
    }, 10000)
    return () => window.clearInterval(timer)
  }, [fetchAll])

  const handleContainerAction = async (id: string, action: ContainerAction) => {
    setBusyContainers((prev) => ({ ...prev, [id]: true }))
    try {
      const res = await api.containerAction(id, action)
      addToast('success', res.message)
      await fetchAll(true)
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : '操作に失敗しました')
    } finally {
      setBusyContainers((prev) => ({ ...prev, [id]: false }))
    }
  }

  const handleDeleteImage = async (id: string) => {
    if (!window.confirm('このイメージを削除してもよろしいですか？')) return
    setBusyImage(id)
    try {
      const res = await api.deleteImage(id)
      addToast('success', res.message)
      await fetchAll(true)
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : '削除に失敗しました')
    } finally {
      setBusyImage(null)
    }
  }

  const handleDeleteVolume = async (name: string) => {
    if (!window.confirm(`ボリューム '${name}' を削除してもよろしいですか？`)) return
    setBusyVolume(name)
    try {
      const res = await api.deleteVolume(name)
      addToast('success', res.message)
      await fetchAll(true)
    } catch (err) {
      addToast('error', err instanceof Error ? err.message : '削除に失敗しました')
    } finally {
      setBusyVolume(null)
    }
  }

  const navItems = [
    { id: 'overview' as const, label: 'ダッシュボード', icon: LayoutDashboard },
    { id: 'containers' as const, label: 'コンテナ', icon: Box, count: containers.length },
    { id: 'images' as const, label: 'イメージ', icon: Layers, count: images.length },
    { id: 'volumes' as const, label: 'ボリューム', icon: Database, count: volumes.length },
  ]

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col border-r border-slate-800/80 bg-slate-950/90 md:flex">
        <div className="flex items-center gap-2.5 border-b border-slate-800/80 px-5 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
            <Container className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-100">Docker Local</div>
            <div className="text-[11px] text-slate-500">
              {systemInfo ? systemInfo.hostname : 'localhost'}
            </div>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {item.count !== undefined && (
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] text-slate-400">
                    {item.count}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {systemInfo && (
          <div className="border-t border-slate-800/80 p-4 text-[11px] text-slate-500 space-y-1">
            <div className="flex justify-between">
              <span>Docker</span>
              <span className="font-mono text-slate-300">v{systemInfo.docker_version}</span>
            </div>
            <div className="flex justify-between">
              <span>CPU / RAM</span>
              <span className="font-mono text-slate-300">
                {systemInfo.cpus}C / {formatBytes(systemInfo.memory_total)}
              </span>
            </div>
            <div className="truncate text-slate-600">{systemInfo.os}</div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-800/80 bg-slate-950/85 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-bold text-slate-100">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
            {/* Mobile tabs */}
            <div className="flex gap-1 md:hidden">
              {navItems.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`rounded-md p-1.5 ${
                      activeTab === item.id
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${
                wsStatus === 'connected'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              }`}
            >
              {wsStatus === 'connected' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <span>{wsStatus === 'connected' ? 'Live' : '再接続中...'}</span>
            </div>

            <button
              type="button"
              onClick={() => void fetchAll(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              更新
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 space-y-6">
          {loading ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Docker 情報を読み込み中...
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <>
                  <OverviewStats
                    systemInfo={systemInfo}
                    snapshot={snapshot}
                    history={totalHistory}
                  />
                  <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-slate-300">コンテナ一覧</h2>
                    <ContainerTable
                      containers={containers}
                      statsById={statsById}
                      busyIds={busyContainers}
                      onAction={handleContainerAction}
                      onSelect={(c) => setSelectedContainerId(c.id)}
                    />
                  </div>
                </>
              )}

              {activeTab === 'containers' && (
                <ContainerTable
                  containers={containers}
                  statsById={statsById}
                  busyIds={busyContainers}
                  onAction={handleContainerAction}
                  onSelect={(c) => setSelectedContainerId(c.id)}
                />
              )}

              {activeTab === 'images' && (
                <ImagesView
                  images={images}
                  busyId={busyImage}
                  onDelete={handleDeleteImage}
                />
              )}

              {activeTab === 'volumes' && (
                <VolumesView
                  volumes={volumes}
                  busyName={busyVolume}
                  onDelete={handleDeleteVolume}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Container Detail Drawer */}
      {selectedContainerId && (
        <ContainerDetailModal
          containerId={selectedContainerId}
          stats={statsById[selectedContainerId]}
          history={containerHistory[selectedContainerId] ?? []}
          busy={Boolean(busyContainers[selectedContainerId])}
          onAction={handleContainerAction}
          onClose={() => setSelectedContainerId(null)}
        />
      )}

      {/* Toasts */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-lg border px-4 py-2.5 text-xs font-medium shadow-lg ${
              t.type === 'success'
                ? 'border-emerald-500/40 bg-slate-900 text-emerald-300'
                : 'border-rose-500/40 bg-slate-900 text-rose-300'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </div>
  )
}
