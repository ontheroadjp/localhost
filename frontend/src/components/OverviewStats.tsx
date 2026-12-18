import { Activity, Box, Cpu, HardDrive, Network } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatBytes, formatRate } from '../api/client'
import type { HistoryPoint, StatsSnapshot, SystemInfo } from '../types/docker'

interface OverviewStatsProps {
  systemInfo: SystemInfo | null
  snapshot: StatsSnapshot | null
  history: HistoryPoint[]
}

export function OverviewStats({ systemInfo, snapshot, history }: OverviewStatsProps) {
  const running = systemInfo?.containers_running ?? snapshot?.containers.length ?? 0
  const total = systemInfo?.containers_total ?? running
  const totalCpu = snapshot?.total_cpu_percent ?? 0
  const totalMem = snapshot?.total_memory_usage ?? 0
  const memTotal = systemInfo?.memory_total ?? snapshot?.total_memory_limit ?? 0
  const memPct = memTotal > 0 ? (totalMem / memTotal) * 100 : 0
  const rxRate = snapshot?.total_network_rx_rate ?? 0
  const txRate = snapshot?.total_network_tx_rate ?? 0

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">稼働コンテナ</span>
            <Box className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-100">{running}</span>
            <span className="text-xs text-slate-400">/ {total} 合計</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            停止中: {systemInfo?.containers_stopped ?? Math.max(0, total - running)}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">合計 CPU 使用率</span>
            <Cpu className="h-4 w-4 text-sky-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-100">{totalCpu.toFixed(1)}%</span>
            {systemInfo && (
              <span className="text-xs text-slate-400">({systemInfo.cpus} cores)</span>
            )}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-sky-400 transition-all duration-300"
              style={{
                width: `${Math.min(100, systemInfo?.cpus ? totalCpu / systemInfo.cpus : totalCpu)}%`,
              }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">合計メモリ使用量</span>
            <HardDrive className="h-4 w-4 text-violet-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-100">{formatBytes(totalMem)}</span>
            <span className="text-xs text-slate-400">/ {formatBytes(memTotal)}</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-violet-400 transition-all duration-300"
              style={{ width: `${Math.min(100, memPct)}%` }}
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-400">ネットワーク I/O</span>
            <Network className="h-4 w-4 text-amber-400" />
          </div>
          <div className="mt-2 space-y-0.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs text-emerald-400">↓ RX</span>
              <span className="font-mono font-semibold text-slate-100">{formatRate(rxRate)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-amber-400">↑ TX</span>
              <span className="font-mono font-semibold text-slate-100">{formatRate(txRate)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Real-time Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-400" />
              <h3 className="text-sm font-semibold text-slate-200">CPU 使用率 (%)</h3>
            </div>
            <span className="font-mono text-xs text-sky-400">{totalCpu.toFixed(2)}%</span>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history}>
                <defs>
                  <linearGradient id="cpuGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="time" hide />
                <YAxis stroke="#64748b" fontSize={11} width={38} />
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
                  fill="url(#cpuGrad)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-violet-400" />
              <h3 className="text-sm font-semibold text-slate-200">メモリ使用量 (MB)</h3>
            </div>
            <span className="font-mono text-xs text-violet-400">{formatBytes(totalMem)}</span>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history}>
                <defs>
                  <linearGradient id="memGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#a78bfa" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#a78bfa" stopOpacity={0} />
                  </linearGradient>
                </defs>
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
                  fill="url(#memGrad)"
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Network className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-slate-200">ネットワーク (KB/s)</h3>
            </div>
            <span className="font-mono text-xs text-amber-400">
              ↓{formatRate(rxRate)} / ↑{formatRate(txRate)}
            </span>
          </div>
          <div className="h-44">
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
    </div>
  )
}
