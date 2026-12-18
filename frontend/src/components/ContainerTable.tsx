import { useMemo, useState } from 'react'
import {
  ExternalLink,
  Info,
  Loader2,
  Play,
  RotateCw,
  Search,
  Square,
} from 'lucide-react'
import { formatBytes, formatRate } from '../api/client'
import type { ContainerAction, ContainerStats, ContainerSummary } from '../types/docker'

interface ContainerTableProps {
  containers: ContainerSummary[]
  statsById: Record<string, ContainerStats>
  busyIds: Record<string, boolean>
  onAction: (id: string, action: ContainerAction) => void
  onSelect: (container: ContainerSummary) => void
}

type StateFilter = 'all' | 'running' | 'stopped'

export function ContainerTable({
  containers,
  statsById,
  busyIds,
  onAction,
  onSelect,
}: ContainerTableProps) {
  const [query, setQuery] = useState('')
  const [stateFilter, setStateFilter] = useState<StateFilter>('all')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return containers.filter((c) => {
      if (stateFilter === 'running' && c.state !== 'running') return false
      if (stateFilter === 'stopped' && c.state === 'running') return false
      if (!q) return true
      return (
        c.name.toLowerCase().includes(q) ||
        c.image.toLowerCase().includes(q) ||
        c.short_id.toLowerCase().includes(q) ||
        (c.compose_project?.toLowerCase().includes(q) ?? false)
      )
    })
  }, [containers, query, stateFilter])

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-800 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="コンテナ名・イメージ・プロジェクトで検索..."
            className="w-full rounded-lg border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
          {(['all', 'running', 'stopped'] as const).map((tab) => {
            const label =
              tab === 'all'
                ? `すべて (${containers.length})`
                : tab === 'running'
                  ? `稼働中 (${containers.filter((c) => c.state === 'running').length})`
                  : `停止中 (${containers.filter((c) => c.state !== 'running').length})`
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setStateFilter(tab)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                  stateFilter === tab
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">コンテナ</th>
              <th className="px-4 py-3">ステータス</th>
              <th className="px-4 py-3">ポート / リンク</th>
              <th className="px-4 py-3 text-right">CPU</th>
              <th className="px-4 py-3 text-right">メモリ</th>
              <th className="px-4 py-3 text-right">ネット I/O</th>
              <th className="px-4 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-slate-500">
                  該当するコンテナがありません
                </td>
              </tr>
            ) : (
              filtered.map((c) => {
                const stat = statsById[c.id]
                const isRunning = c.state === 'running'
                const busy = Boolean(busyIds[c.id])
                const exposedLinks = c.ports.filter((p) => p.host_port !== null)

                return (
                  <tr
                    key={c.id}
                    className="transition hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onSelect(c)}
                        className="group text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-100 group-hover:text-sky-400">
                            {c.name}
                          </span>
                          {c.compose_project && (
                            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                              {c.compose_project}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                          <span className="max-w-[240px] truncate">{c.image}</span>
                          <span className="font-mono text-[11px] text-slate-600">{c.short_id}</span>
                        </div>
                      </button>
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            isRunning
                              ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                              : c.state === 'paused'
                                ? 'bg-amber-400'
                                : 'bg-slate-600'
                          }`}
                        />
                        <span className="text-xs font-medium capitalize text-slate-200">
                          {c.state}
                        </span>
                        {c.health && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                              c.health === 'healthy'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : c.health === 'unhealthy'
                                  ? 'bg-rose-500/15 text-rose-300'
                                  : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {c.health}
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3">
                      {exposedLinks.length === 0 ? (
                        <span className="text-xs text-slate-600">-</span>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {exposedLinks.map((p, idx) =>
                            p.url ? (
                              <a
                                key={`${p.host_port}-${p.container_port}-${idx}`}
                                href={p.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 font-mono text-xs text-sky-300 transition hover:border-sky-400 hover:bg-sky-500/20"
                                title={`${p.url} → container:${p.container_port}/${p.protocol}`}
                              >
                                :{p.host_port}
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : (
                              <span
                                key={`${p.host_port}-${p.container_port}-${idx}`}
                                className="inline-flex items-center rounded-md border border-slate-700 bg-slate-800/80 px-2 py-0.5 font-mono text-xs text-slate-400"
                              >
                                :{p.host_port}/{p.protocol}
                              </span>
                            ),
                          )}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-200">
                      {isRunning && stat ? `${stat.cpu_percent.toFixed(1)}%` : '-'}
                    </td>

                    <td className="px-4 py-3 text-right font-mono text-xs text-slate-200">
                      {isRunning && stat ? (
                        <div>
                          <div>{formatBytes(stat.memory_usage)}</div>
                          <div className="text-[10px] text-slate-500">
                            {stat.memory_percent.toFixed(1)}%
                          </div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>

                    <td className="px-4 py-3 text-right font-mono text-[11px] text-slate-300">
                      {isRunning && stat ? (
                        <div>
                          <div className="text-emerald-400">↓ {formatRate(stat.network_rx_rate)}</div>
                          <div className="text-amber-400">↑ {formatRate(stat.network_tx_rate)}</div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {busy ? (
                          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                        ) : (
                          <>
                            {!isRunning ? (
                              <button
                                type="button"
                                onClick={() => onAction(c.id, 'start')}
                                title="起動"
                                className="rounded-lg p-1.5 text-emerald-400 transition hover:bg-emerald-500/15"
                              >
                                <Play className="h-4 w-4" />
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onAction(c.id, 'restart')}
                                  title="再起動"
                                  className="rounded-lg p-1.5 text-sky-400 transition hover:bg-sky-500/15"
                                >
                                  <RotateCw className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onAction(c.id, 'stop')}
                                  title="停止"
                                  className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-500/15"
                                >
                                  <Square className="h-4 w-4" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => onSelect(c)}
                              title="詳細を表示"
                              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-slate-100"
                            >
                              <Info className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
