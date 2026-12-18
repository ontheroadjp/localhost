import { useEffect, useRef, useState } from 'react'
import type { ContainerStats, HistoryPoint, StatsSnapshot } from '../types/docker'

const MAX_POINTS = 30

export type StreamStatus = 'connecting' | 'connected' | 'disconnected'

function formatTimeLabel(ts: number): string {
  const d = new Date(ts * 1000)
  return d.toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

export function useStatsStream() {
  const [snapshot, setSnapshot] = useState<StatsSnapshot | null>(null)
  const [status, setStatus] = useState<StreamStatus>('connecting')
  const [totalHistory, setTotalHistory] = useState<HistoryPoint[]>([])
  const [containerHistory, setContainerHistory] = useState<Record<string, HistoryPoint[]>>({})
  const [statsById, setStatsById] = useState<Record<string, ContainerStats>>({})
  const wsRef = useRef<WebSocket | null>(null)
  const retryRef = useRef<number | null>(null)

  useEffect(() => {
    let disposed = false
    let retryDelay = 1000

    const connect = () => {
      if (disposed) return
      setStatus('connecting')

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      const wsUrl = `${proto}//${window.location.host}/api/ws/stats`
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        if (disposed) return
        setStatus('connected')
        retryDelay = 1000
      }

      ws.onmessage = (event: MessageEvent<string>) => {
        if (disposed) return
        try {
          const data = JSON.parse(event.data) as StatsSnapshot & { error?: string }
          if (data.error || !Array.isArray(data.containers)) return

          setSnapshot(data)
          const timeLabel = formatTimeLabel(data.timestamp)

          const map: Record<string, ContainerStats> = {}
          for (const c of data.containers) {
            map[c.id] = c
          }
          setStatsById(map)

          setTotalHistory((prev) => {
            const next: HistoryPoint = {
              time: timeLabel,
              timestamp: data.timestamp,
              cpu: Number(data.total_cpu_percent.toFixed(2)),
              memoryMB: Number((data.total_memory_usage / (1024 * 1024)).toFixed(1)),
              rxKBps: Number((data.total_network_rx_rate / 1024).toFixed(2)),
              txKBps: Number((data.total_network_tx_rate / 1024).toFixed(2)),
            }
            return [...prev.slice(-(MAX_POINTS - 1)), next]
          })

          setContainerHistory((prev) => {
            const updated: Record<string, HistoryPoint[]> = { ...prev }
            for (const c of data.containers) {
              const list = updated[c.id] ?? []
              const point: HistoryPoint = {
                time: timeLabel,
                timestamp: c.timestamp,
                cpu: Number(c.cpu_percent.toFixed(2)),
                memoryMB: Number((c.memory_usage / (1024 * 1024)).toFixed(1)),
                rxKBps: Number((c.network_rx_rate / 1024).toFixed(2)),
                txKBps: Number((c.network_tx_rate / 1024).toFixed(2)),
              }
              updated[c.id] = [...list.slice(-(MAX_POINTS - 1)), point]
            }
            return updated
          })
        } catch {
          // ignore malformed messages
        }
      }

      ws.onclose = () => {
        if (disposed) return
        setStatus('disconnected')
        retryRef.current = window.setTimeout(() => {
          retryDelay = Math.min(retryDelay * 1.5, 10000)
          connect()
        }, retryDelay)
      }

      ws.onerror = () => {
        ws.close()
      }
    }

    connect()

    return () => {
      disposed = true
      if (retryRef.current !== null) {
        window.clearTimeout(retryRef.current)
      }
      wsRef.current?.close()
    }
  }, [])

  return {
    snapshot,
    status,
    totalHistory,
    containerHistory,
    statsById,
  }
}
