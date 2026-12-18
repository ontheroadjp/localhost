import { useMemo, useState } from 'react'
import { Layers, Loader2, Search, Trash2 } from 'lucide-react'
import { formatBytes, formatDate } from '../api/client'
import type { ImageSummary } from '../types/docker'

interface ImagesViewProps {
  images: ImageSummary[]
  busyId: string | null
  onDelete: (id: string) => void
}

export function ImagesView({ images, busyId, onDelete }: ImagesViewProps) {
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return images
    return images.filter(
      (img) =>
        img.tags.some((t) => t.toLowerCase().includes(q)) ||
        img.short_id.toLowerCase().includes(q),
    )
  }, [images, query])

  const totalSize = useMemo(() => images.reduce((acc, i) => acc + i.size, 0), [images])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Layers className="h-4 w-4 text-sky-400" />
          <span>
            {images.length} イメージ · 合計 {formatBytes(totalSize)}
          </span>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="イメージ名・タグ・ID で検索..."
            className="w-full rounded-lg border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus:border-sky-500 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-800 bg-slate-900/70">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <th className="px-4 py-3">リポジトリ / タグ</th>
              <th className="px-4 py-3">ID</th>
              <th className="px-4 py-3">使用中コンテナ</th>
              <th className="px-4 py-3 text-right">サイズ</th>
              <th className="px-4 py-3">作成日時</th>
              <th className="px-4 py-3 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filtered.map((img) => {
              const inUse = img.containers_using.length > 0
              const busy = busyId === img.id
              return (
                <tr key={img.id} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      {img.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-200"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-400">{img.short_id}</td>
                  <td className="px-4 py-3">
                    {inUse ? (
                      <div className="flex flex-wrap gap-1">
                        {img.containers_using.map((name) => (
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
                  <td className="px-4 py-3 text-right font-mono text-xs text-slate-200">
                    {formatBytes(img.size)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">{formatDate(img.created)}</td>
                  <td className="px-4 py-3 text-right">
                    {busy ? (
                      <Loader2 className="ml-auto h-4 w-4 animate-spin text-sky-400" />
                    ) : (
                      <button
                        type="button"
                        disabled={inUse}
                        onClick={() => onDelete(img.id)}
                        title={inUse ? '使用中のため削除できません' : 'イメージを削除'}
                        className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-500/15 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
