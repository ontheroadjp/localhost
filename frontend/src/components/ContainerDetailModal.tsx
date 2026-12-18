import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ExternalLink,
  Eye,
  EyeOff,
  FolderGit2,
  Loader2,
  Network,
  Play,
  RotateCw,
  Square,
  Tag,
  Terminal,
  X,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, formatBytes, formatDate, formatRate } from '../api/client'
import type {
  ContainerAction,
  ContainerDetail,
  ContainerStats,
  HistoryPoint,
} from '../types/docker'

interface ContainerDetailModalProps {
  containerId: string
  stats?: ContainerStats
  history: HistoryPoint[]
  busy: boolean
  onAction: (id: string, action: ContainerAction) => void
  onClose: () => void
}

type DetailTab = 'metrics' | 'env' | 'mounts' | 'labels'

const SENSITIVE_PATTERN = /(pass|secret|token|key|auth|pwd)/i

export function ContainerDetailModal({
  containerId,
  stats,
  history,
  busy,
  onAction,
  onClose,
}: ContainerDetailModalProps) {
  const [detail, setDetail] = useState<ContainerDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<DetailTab>('metrics')
  const [envQuery, setEnvQuery] = useState('')
  const [showSecrets, setShowSecrets] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    api
      .getContainerDetail(containerId)
      .then((res) => {
        if (active) setDetail(res)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : '取得に失敗しました')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [containerId])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const filteredEnv = useMemo(() => {
    if (!detail) return []
    const q = envQuery.trim().toLowerCase()
    if (!q) return detail.env
    return detail.env.filter(
      (e) => e.key.toLowerCase().includes(q) || e.value.toLowerCase().includes(q),
    )
  }, [detail, envQuery])

  const isRunning = detail?.state === 'running'

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col border-l border-slate-800 bg-slate-950 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-800 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h2 className="truncate text-lg font-bold text-slate-100">
                {detail?.name ?? 'コンテナ詳細'}
              </h2>
              {detail && (
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    isRunning
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {detail.state}
                </span>
              )}
            </div>
            {detail && (
              <p className="mt-1 truncate font-mono text-xs text-slate-400">
                {detail.image} · {detail.short_id}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            {detail && (
              <>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                ) : !isRunning ? (
                  <button
                    type="button"
                    onClick={() => onAction(detail.id, 'start')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <Play className="h-3.5 w-3.5" /> 起動
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onAction(detail.id, 'restart')}
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-500/15 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/25"
                    >
                      <RotateCw className="h-3.5 w-3.5" /> 再起動
                    </button>
                    <button
                      type="button"
                      onClick={() => onAction(detail.id, 'stop')}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/25"
                    >
                      <Square className="h-3.5 w-3.5" /> 停止
                    </button>
                  </>
                )}
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-800 px-6 pt-2">
          {(
            [
              ['metrics', 'メトリクス', Activity],
              ['env', '構成・環境変数', Terminal],
              ['mounts', 'マウント・ネットワーク', FolderGit2],
              ['labels', 'ラベル', Tag],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
                tab === id
                  ? 'border-sky-400 text-sky-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="flex h-48 items-center justify-center text-slate-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> 読み込み中...
            </div>
          ) : error ? (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
              {error}
            </div>
          ) : detail ? (
            <>
              {tab === 'metrics' && (
                <div className="space-y-5">
                  {/* Port links */}
                  {detail.ports.some((p) => p.host_port !== null) && (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                        公開ポート
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {detail.ports
                          .filter((p) => p.host_port !== null)
                          .map((p, idx) =>
                            p.url ? (
                              <a
                                key={idx}
                                href={p.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-1.5 font-mono text-xs text-sky-300 hover:bg-sky-500/20"
                              >
                                {p.url} → {p.container_port}/{p.protocol}
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            ) : (
                              <span
                                key={idx}
                                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-mono text-xs text-slate-300"
                              >
                                {p.host_ip}:{p.host_port} → {p.container_port}/{p.protocol}
                              </span>
                            ),
                          )}
                      </div>
                    </div>
                  )}

                  {/* Quick stats */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                      <div className="text-[11px] text-slate-400">CPU</div>
                      <div className="mt-1 font-mono text-lg font-bold text-sky-400">
                        {stats ? `${stats.cpu_percent.toFixed(2)}%` : '-'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                      <div className="text-[11px] text-slate-400">メモリ</div>
                      <div className="mt-1 font-mono text-lg font-bold text-violet-400">
                        {stats ? formatBytes(stats.memory_usage) : '-'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                      <div className="text-[11px] text-slate-400">Block I/O</div>
                      <div className="mt-1 font-mono text-xs text-slate-200">
                        {stats
                          ? `R ${formatBytes(stats.block_read_bytes)} / W ${formatBytes(stats.block_write_bytes)}`
                          : '-'}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                      <div className="text-[11px] text-slate-400">PIDs</div>
                      <div className="mt-1 font-mono text-lg font-bold text-slate-200">
                        {stats ? stats.pids : '-'}
                      </div>
                    </div>
                  </div>

                  {/* Charts */}
                  {isRunning ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                        <div className="mb-2 flex justify-between text-xs">
                          <span className="font-semibold text-slate-200">CPU 使用率 (%)</span>
                          <span className="font-mono text-sky-400">
                            {stats ? `${stats.cpu_percent.toFixed(2)}%` : '-'}
                          </span>
                        </div>
                        <div className="h-36">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={history}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                              <XAxis dataKey="time" hide />
                              <YAxis stroke="#64748b" fontSize={11} width={36} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0f172a',
                                  borderColor: '#334155',
                                  borderRadius: '8px',
                                  fontSize: '12px',
                                }}
                              />
                              <Area
                                type="monotone"
                                dataKey="cpu"
                                name="CPU %"
                                stroke="#38bdf8"
                                fill="#38bdf8"
                                fillOpacity={0.2}
                                strokeWidth={2}
                                isAnimationActive={false}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                        <div className="mb-2 flex justify-between text-xs">
                          <span className="font-semibold text-slate-200">メモリ使用量 (MB)</span>
                          <span className="font-mono text-violet-400">
                            {stats ? formatBytes(stats.memory_usage) : '-'}
                          </span>
                        </div>
                        <div className="h-36">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={history}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                              <XAxis dataKey="time" hide />
                              <YAxis stroke="#64748b" fontSize={11} width={44} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0f172a',
                                  borderColor: '#334155',
                                  borderRadius: '8px',
                                  fontSize: '12px',
                                }}
                              />
                              <Area
                                type="monotone"
                                dataKey="memoryMB"
                                name="Memory (MB)"
                                stroke="#a78bfa"
                                fill="#a78bfa"
                                fillOpacity={0.2}
                                strokeWidth={2}
                                isAnimationActive={false}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                        <div className="mb-2 flex justify-between text-xs">
                          <span className="font-semibold text-slate-200">ネットワーク (KB/s)</span>
                          <span className="font-mono text-amber-400">
                            {stats
                              ? `↓${formatRate(stats.network_rx_rate)} / ↑${formatRate(stats.network_tx_rate)}`
                              : '-'}
                          </span>
                        </div>
                        <div className="h-36">
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={history}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                              <XAxis dataKey="time" hide />
                              <YAxis stroke="#64748b" fontSize={11} width={44} />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0f172a',
                                  borderColor: '#334155',
                                  borderRadius: '8px',
                                  fontSize: '12px',
                                }}
                              />
                              <Area
                                type="monotone"
                                dataKey="rxKBps"
                                name="RX (KB/s)"
                                stroke="#34d399"
                                fill="#34d399"
                                fillOpacity={0.18}
                                strokeWidth={2}
                                isAnimationActive={false}
                              />
                              <Area
                                type="monotone"
                                dataKey="txKBps"
                                name="TX (KB/s)"
                                stroke="#fbbf24"
                                fill="#fbbf24"
                                fillOpacity={0.18}
                                strokeWidth={2}
                                isAnimationActive={false}
                              />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-500">
                      コンテナが停止しているためリアルタイムメトリクスはありません
                    </div>
                  )}
                </div>
              )}

              {tab === 'env' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4 text-xs sm:grid-cols-2">
                    <div>
                      <span className="text-slate-400">作成日時</span>
                      <div className="mt-0.5 font-mono text-slate-200">{formatDate(detail.created)}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">起動日時</span>
                      <div className="mt-0.5 font-mono text-slate-200">{formatDate(detail.started_at)}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">再起動ポリシー</span>
                      <div className="mt-0.5 font-mono text-slate-200">{detail.restart_policy}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">作業ディレクトリ</span>
                      <div className="mt-0.5 font-mono text-slate-200">{detail.working_dir || '/'}</div>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-slate-400">コマンド / Entrypoint</span>
                      <div className="mt-1 rounded bg-slate-950 p-2 font-mono text-slate-300 break-all">
                        {[...detail.entrypoint, ...detail.command].join(' ') || '-'}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        環境変数 ({filteredEnv.length})
                      </h3>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={envQuery}
                          onChange={(e) => setEnvQuery(e.target.value)}
                          placeholder="フィルタ..."
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecrets((s) => !s)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:bg-slate-800"
                        >
                          {showSecrets ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          {showSecrets ? 'マスクする' : 'シークレット表示'}
                        </button>
                      </div>
                    </div>

                    <div className="overflow-hidden rounded-xl border border-slate-800">
                      <table className="w-full text-left font-mono text-xs">
                        <tbody className="divide-y divide-slate-800/70">
                          {filteredEnv.map((item) => {
                            const masked = !showSecrets && SENSITIVE_PATTERN.test(item.key)
                            return (
                              <tr key={item.key} className="bg-slate-900/40">
                                <td className="w-1/3 px-3 py-2 font-semibold text-sky-300 break-all">
                                  {item.key}
                                </td>
                                <td className="px-3 py-2 text-slate-300 break-all">
                                  {masked ? '••••••••••••' : item.value}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {tab === 'mounts' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <FolderGit2 className="h-3.5 w-3.5" /> マウント ({detail.mounts.length})
                    </h3>
                    {detail.mounts.length === 0 ? (
                      <p className="text-xs text-slate-500">マウントはありません</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.mounts.map((m, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 font-mono text-xs"
                          >
                            <div className="mb-1 flex items-center gap-2">
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase text-sky-300">
                                {m.type}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] ${
                                  m.rw
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : 'bg-amber-500/15 text-amber-300'
                                }`}
                              >
                                {m.rw ? 'RW' : 'RO'}
                              </span>
                            </div>
                            <div className="text-slate-300 break-all">{m.source}</div>
                            <div className="mt-0.5 text-slate-500 break-all">→ {m.destination}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      <Network className="h-3.5 w-3.5" /> ネットワーク ({detail.networks.length})
                    </h3>
                    {detail.networks.length === 0 ? (
                      <p className="text-xs text-slate-500">ネットワーク情報はありません</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.networks.map((n) => (
                          <div
                            key={n.name}
                            className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs"
                          >
                            <div className="font-semibold text-slate-100">{n.name}</div>
                            <div className="mt-1 grid grid-cols-2 gap-2 font-mono text-slate-400">
                              <div>IP: {n.ip_address || '-'}</div>
                              <div>Gateway: {n.gateway || '-'}</div>
                              <div>MAC: {n.mac_address || '-'}</div>
                              <div>Aliases: {n.aliases.join(', ') || '-'}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'labels' && (
                <div className="overflow-hidden rounded-xl border border-slate-800">
                  {Object.keys(detail.labels).length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">ラベルはありません</div>
                  ) : (
                    <table className="w-full text-left font-mono text-xs">
                      <tbody className="divide-y divide-slate-800/70">
                        {Object.entries(detail.labels).map(([k, v]) => (
                          <tr key={k} className="bg-slate-900/40">
                            <td className="w-2/5 px-3 py-2 text-sky-300 break-all">{k}</td>
                            <td className="px-3 py-2 text-slate-300 break-all">{v}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
