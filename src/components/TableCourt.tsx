import { useState } from 'react';
import type { Handedness, Placement, TableDepth, TableSide } from '../types/domain';
import type { PlacementZoneStat } from '../analytics/engine';
import { formatPct } from '../analytics/engine';
import { TABLE_DEPTH_SHORT_LABELS, TABLE_SIDE_LABELS } from '../constants/tableTennis';

interface TableCourtProps {
  mode: 'selector' | 'heatmap';
  selected?: Placement | null;
  onSelect?: (placement: Placement) => void;
  heatmapData?: PlacementZoneStat[];
  heatmapMetric?: 'count' | 'roundWinRate' | 'directWinRate';
  onZoneClick?: (zone: PlacementZoneStat) => void;
  selectedZoneKey?: string | null;
  opponentHandedness?: Handedness;
  compact?: boolean;
}

/**
 * 真实比例乒乓球台可视化（ITTF 标准比例：宽 1525 mm × 长 2740 mm）
 * - 发球方视角：下方为我方半台（发球侧），中央为球网（含超出台边 15.25cm 网柱），上方为对手半台（落点目标区）。
 * - 真实球台白线：白色边线、端线及纵向双打白色中线（实线）。
 * - 战术落点分区：仅在对手半台叠加虚线 3×3 战术网格，与真实球台划线清晰区分。
 */
export function TableCourt({
  mode,
  selected,
  onSelect,
  heatmapData = [],
  heatmapMetric = 'count',
  onZoneClick,
  selectedZoneKey,
  opponentHandedness: initialOppHand = 'right',
  compact = false,
}: TableCourtProps) {
  const [oppHand, setOppHand] = useState<Handedness>(initialOppHand);

  // Facing opponent from server's side (bottom -> top):
  // Right-handed opponent's forehand is on server's LEFT, backhand is on server's RIGHT.
  // Left-handed opponent's backhand is on server's LEFT, forehand is on server's RIGHT.
  const sideOrder: TableSide[] =
    oppHand === 'right'
      ? ['forehand', 'middle', 'backhand']
      : ['backhand', 'middle', 'forehand'];

  // Depth rows from TOP (opponent end line = long) down to NET (short)
  const depthOrder: TableDepth[] = ['long', 'half_long', 'short'];

  // SVG geometry preserving ITTF 1525:2740 ratio
  // Table rect: x=36, y=34, width=268, height=480 (268/480 = 0.558 vs 1525/2740 = 0.5565!)
  const tableX = 36;
  const tableY = 34;
  const tableW = 268;
  const tableH = compact ? 340 : 420;
  // Opponent half is top half (height = halfH); server half is bottom half (slightly condensed when compact)
  const oppHalfH = compact ? 225 : 252;
  const netY = tableY + oppHalfH;
  const cellW = tableW / 3;
  const cellH = oppHalfH / 3;

  const zoneMap = new Map<string, PlacementZoneStat>();
  for (const z of heatmapData) {
    zoneMap.set(`${z.side}_${z.depth}`, z);
  }
  const maxCount = Math.max(1, ...heatmapData.map((z) => z.count));

  const getHeatFill = (stat?: PlacementZoneStat): string => {
    if (!stat || stat.count === 0) return 'rgba(15, 42, 74, 0.08)';
    if (heatmapMetric === 'count') {
      const ratio = stat.count / maxCount;
      const alpha = 0.2 + ratio * 0.65;
      return `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
    }
    const rate =
      heatmapMetric === 'roundWinRate'
        ? stat.roundWinRate ?? 0
        : stat.directWinRate ?? 0;
    if (rate >= 0.65) return 'rgba(16, 185, 129, 0.72)';
    if (rate >= 0.48) return 'rgba(56, 189, 248, 0.52)';
    return 'rgba(217, 93, 57, 0.62)';
  };

  const viewH = tableY + tableH + 34;

  return (
    <div className="flex flex-col items-center">
      {/* Perspective & Opponent Handedness Bar */}
      <div className="w-full max-w-[360px] flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 mb-2 px-1">
        <span className="font-medium">发球方视角（自下向上）</span>
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/80 rounded-md p-0.5 border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => setOppHand('right')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
              oppHand === 'right'
                ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            右手对手
          </button>
          <button
            type="button"
            onClick={() => setOppHand('left')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
              oppHand === 'left'
                ? 'bg-[#0F2A4A] text-white dark:bg-sky-500 dark:text-slate-950'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            左手对手
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 340 ${viewH}`}
        className="w-full max-w-[360px] select-none"
        role="img"
        aria-label="乒乓球台发球落点战术分区图（发球方视角）"
      >
        {/* Top Direction Label */}
        <text
          x="170"
          y="16"
          textAnchor="middle"
          className="fill-slate-600 dark:fill-slate-300 text-[11px] font-semibold"
        >
          ▲ 对手半台（接发端线）
        </text>

        {/* Left / Right orientation markers */}
        <text
          x={tableX + cellW * 0.5}
          y="29"
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10px]"
        >
          左侧 · 对手{TABLE_SIDE_LABELS[sideOrder[0]]}
        </text>
        <text
          x={tableX + cellW * 1.5}
          y="29"
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10px]"
        >
          中路
        </text>
        <text
          x={tableX + cellW * 2.5}
          y="29"
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10px]"
        >
          右侧 · 对手{TABLE_SIDE_LABELS[sideOrder[2]]}
        </text>

        {/* Table outer drop frame */}
        <rect
          x={tableX - 2}
          y={tableY - 2}
          width={tableW + 4}
          height={tableH + 4}
          rx="3"
          fill="#0B1F38"
        />

        {/* Authentic ITTF Blue/Pine Table Surface */}
        <rect
          x={tableX}
          y={tableY}
          width={tableW}
          height={tableH}
          fill="#153E6C"
        />

        {/* Real ITTF White Center Line (Doubles Line - thin solid white line along full length) */}
        <line
          x1={tableX + tableW / 2}
          y1={tableY}
          x2={tableX + tableW / 2}
          y2={tableY + tableH}
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeOpacity="0.45"
        />

        {/* Tactical 3x3 Analysis Zones Overlay on Opponent's Half (Dashed, distinct from real lines) */}
        {depthOrder.map((depth, rowIdx) =>
          sideOrder.map((side, colIdx) => {
            const x = tableX + colIdx * cellW;
            const y = tableY + rowIdx * cellH;
            const zoneKey = `${side}_${depth}`;
            const stat = zoneMap.get(zoneKey);
            const isSelected =
              mode === 'selector'
                ? selected?.side === side && selected?.depth === depth
                : selectedZoneKey === zoneKey;

            const fill =
              mode === 'heatmap'
                ? getHeatFill(stat)
                : isSelected
                  ? 'rgba(217, 93, 57, 0.78)'
                  : 'rgba(255, 255, 255, 0.04)';

            return (
              <g
                key={zoneKey}
                className="cursor-pointer transition-opacity hover:opacity-95"
                onClick={() => {
                  if (mode === 'selector' && onSelect) {
                    onSelect({ side, depth });
                  } else if (mode === 'heatmap' && onZoneClick && stat) {
                    onZoneClick(stat);
                  }
                }}
              >
                <rect
                  x={x + 1}
                  y={y + 1}
                  width={cellW - 2}
                  height={cellH - 2}
                  fill={fill}
                  stroke={isSelected ? '#FDE047' : 'rgba(226, 232, 240, 0.45)'}
                  strokeWidth={isSelected ? '2.2' : '1'}
                  strokeDasharray={isSelected ? undefined : '4 3'}
                />

                {mode === 'selector' ? (
                  <>
                    <text
                      x={x + cellW / 2}
                      y={y + cellH / 2 - 4}
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="11"
                      fontWeight={isSelected ? '700' : '500'}
                    >
                      {TABLE_SIDE_LABELS[side]}
                    </text>
                    <text
                      x={x + cellW / 2}
                      y={y + cellH / 2 + 12}
                      textAnchor="middle"
                      fill={isSelected ? '#FEF9C3' : '#CBD5E1'}
                      fontSize="10"
                    >
                      {TABLE_DEPTH_SHORT_LABELS[depth]}
                    </text>
                  </>
                ) : (
                  <>
                    <text
                      x={x + cellW / 2}
                      y={y + cellH / 2 - 12}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize="9.5"
                    >
                      {TABLE_DEPTH_SHORT_LABELS[depth]}
                    </text>
                    <text
                      x={x + cellW / 2}
                      y={y + cellH / 2 + 5}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="13"
                      fontWeight="700"
                    >
                      {stat && stat.count > 0
                        ? heatmapMetric === 'count'
                          ? `${stat.count}次`
                          : heatmapMetric === 'roundWinRate'
                            ? formatPct(stat.roundWinRate, 0)
                            : formatPct(stat.directWinRate, 0)
                        : '0'}
                    </text>
                    <text
                      x={x + cellW / 2}
                      y={y + cellH / 2 + 20}
                      textAnchor="middle"
                      fill="#CBD5E1"
                      fontSize="9.5"
                    >
                      {stat && stat.count > 0
                        ? heatmapMetric === 'count'
                          ? `胜 ${formatPct(stat.roundWinRate, 0)}`
                          : `n=${stat.count}`
                        : '无记录'}
                    </text>
                  </>
                )}
              </g>
            );
          }),
        )}

        {/* Depth Labels on Left Margin */}
        <text
          x="18"
          y={tableY + cellH * 0.5 + 3}
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[9.5px]"
        >
          长球
        </text>
        <text
          x="18"
          y={tableY + cellH * 1.5 + 3}
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[9.5px]"
        >
          半出
        </text>
        <text
          x="18"
          y={tableY + cellH * 2.5 + 3}
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[9.5px]"
        >
          短球
        </text>

        {/* Real ITTF White Outer Boundary Lines (Side & End lines) */}
        <rect
          x={tableX}
          y={tableY}
          width={tableW}
          height={tableH}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.4"
        />

        {/* Net Assembly extending 15.25cm beyond sidelines (true ITTF net overhang) */}
        <rect
          x={tableX - 18}
          y={netY - 3}
          width={tableW + 36}
          height="6"
          fill="#0F172A"
          fillOpacity="0.88"
        />
        <line
          x1={tableX - 18}
          y1={netY}
          x2={tableX + tableW + 18}
          y2={netY}
          stroke="#F8FAFC"
          strokeWidth="2"
        />
        {/* Net Posts */}
        <circle cx={tableX - 18} cy={netY} r="3.5" fill="#94A3B8" stroke="#0F172A" strokeWidth="1" />
        <circle
          cx={tableX + tableW + 18}
          cy={netY}
          r="3.5"
          fill="#94A3B8"
          stroke="#0F172A"
          strokeWidth="1"
        />
        {/* Net tag */}
        <rect x={tableX + tableW - 44} y={netY - 9} width="40" height="15" rx="2" fill="#0F172A" />
        <text
          x={tableX + tableW - 24}
          y={netY + 2}
          textAnchor="middle"
          fill="#F8FAFC"
          fontSize="9"
          fontWeight="600"
        >
          球网 Net
        </text>

        {/* Server Half Label (Bottom) */}
        <text
          x="170"
          y={netY + (tableY + tableH - netY) / 2 - 4}
          textAnchor="middle"
          fill="#CBD5E1"
          fontSize="11.5"
          fontWeight="600"
        >
          我方半台（发球侧）
        </text>
        <text
          x="170"
          y={netY + (tableY + tableH - netY) / 2 + 13}
          textAnchor="middle"
          fill="#94A3B8"
          fontSize="9.5"
        >
          ITTF 标准比例 2740×1525 mm
        </text>

        {/* Bottom Caption */}
        <text
          x="170"
          y={tableY + tableH + 18}
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10px]"
        >
          白色实线 = 球台边线/双打中线 · 虚线格 = 战术分析分区（非球台划线）
        </text>
      </svg>
    </div>
  );
}
