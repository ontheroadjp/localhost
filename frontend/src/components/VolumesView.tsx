import { useMemo, useState } from 'react'
import { Database, Loader2, Search, Trash2 } from 'lucide-react'
import { formatDate } from '../api/client'
import type { VolumeSummary } from '../types/docker'

interface VolumesViewProps {
  volumes: VolumeSummary[]
  busyName: string | null
  onDelete: (name: string) => void
}

export function VolumesView({ volumes, busyName, onDelete }: VolumesViewProps) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return volumes
    return volumes.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.mountpoint.toLowerCase().includes(q) ||
        v.driver.toLowerCase().includes(q),
    )
  }, [volumes, query])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Database className="h-4 w-4 text-violet-400" />
          <span>{volumes.length} ボリューム</span>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ボリューム名・パスで検索..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">ボリューム名</th>
              <th className="px-4 py-3">ドライバ</th>
              <th className="px-4 py-3">使用中コンテナ</th>
              <th className="px-4 py-3">マウントポイント</th>
              <th className="px-4 py-3">作成日時</th>
              <th className="px-4 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                  ボリュームがありません
                </td>
              </tr>
            ) : (
              filtered.map((vol) => {
                const inUse = vol.containers_using.length > 0
                const busy = busyName === vol.name
                return (
                  <tr key={vol.name} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-100">
                      {vol.name}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">{vol.driver}</td>
                    <td className="px-4 py-3">
                      {inUse ? (
                        <div className="flex flex-wrap gap-1">
                          {vol.containers_using.map((name) => (
                            <span
                              key={name}
                              className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300"
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-500">未使用</span>
                      )}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 font-mono text-xs text-slate-400">
                      {vol.mountpoint}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {formatDate(vol.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {busy ? (
                        <Loader2 className="ml-auto h-4 w-4 animate-spin text-sky-400" />
                      ) : (
                        <button
                          type="button"
                          disabled={inUse}
                          onClick={() => onDelete(vol.name)}
                          title={inUse ? '使用中のため削除できません' : 'ボリュームを削除'}
                          className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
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
