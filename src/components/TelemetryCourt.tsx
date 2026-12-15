import type { TelemetryBounce } from '../types/telemetry';
import { TABLE_DEPTH_SHORT_LABELS, TABLE_SIDE_LABELS } from '../constants/tableTennis';

interface TelemetryCourtProps {
  bounces: TelemetryBounce[];
  activeRallyBounces?: TelemetryBounce[];
  tableWidthMm?: number;
  tableLengthMm?: number;
  onBounceClick?: (bounce: TelemetryBounce) => void;
}

/**
 * 毫米级精确落点投影球台（基于 Python Homography 单应性变换输出的 1525×2740 mm 坐标）
 * - 真实球台白线：端线、边线、双打白色中线（实线）
 * - 虚线网格：对手半台 3×3 战术分析分区（非真实球台划线）
 */
export function TelemetryCourt({
  bounces,
  activeRallyBounces = [],
  tableWidthMm = 1525,
  tableLengthMm = 2740,
  onBounceClick,
}: TelemetryCourtProps) {
  const tableX = 36;
  const tableY = 28;
  const tableW = 248;
  const tableH = 445; // 248/445 = 0.5573 ≈ 1525/2740 (0.5566)
  const netY = tableY + tableH / 2;
  const oppHalfH = tableH / 2;

  const toSvg = (xMm: number, yMm: number) => ({
    x: tableX + (Math.max(0, Math.min(tableWidthMm, xMm)) / tableWidthMm) * tableW,
    y: tableY + (Math.max(0, Math.min(tableLengthMm, yMm)) / tableLengthMm) * tableH,
  });

  const activeKeys = new Set(
    activeRallyBounces.map((b) => `${b.timestampSec}_${b.tableXMm}_${b.tableYMm}`),
  );

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 320 510"
        className="w-full max-w-[300px] select-none"
        role="img"
        aria-label="ITTF 球台毫米级落点投影图"
      >
        <text
          x="160"
          y="16"
          textAnchor="middle"
          className="fill-slate-600 dark:fill-slate-300 text-[10.5px] font-semibold"
        >
          ▲ 对手半台 (Y = 0 ~ 1370 mm)
        </text>

        {/* Table Outer Frame */}
        <rect
          x={tableX - 2}
          y={tableY - 2}
          width={tableW + 4}
          height={tableH + 4}
          rx="3"
          fill="#0B1F38"
        />
        <rect x={tableX} y={tableY} width={tableW} height={tableH} fill="#153E6C" />

        {/* Real ITTF Doubles Center Line (solid white) */}
        <line
          x1={tableX + tableW / 2}
          y1={tableY}
          x2={tableX + tableW / 2}
          y2={tableY + tableH}
          stroke="#FFFFFF"
          strokeWidth="1.2"
          strokeOpacity="0.45"
        />

        {/* Tactical 3x3 Overlay on Opponent Half (dashed, distinct from real lines) */}
        {[1, 2].map((i) => (
          <line
            key={`v_${i}`}
            x1={tableX + (tableW / 3) * i}
            y1={tableY}
            x2={tableX + (tableW / 3) * i}
            y2={netY}
            stroke="#CBD5E1"
            strokeWidth="0.9"
            strokeDasharray="4 3"
            strokeOpacity="0.45"
          />
        ))}
        {[1, 2].map((i) => (
          <line
            key={`h_${i}`}
            x1={tableX}
            y1={tableY + (oppHalfH / 3) * i}
            x2={tableX + tableW}
            y2={tableY + (oppHalfH / 3) * i}
            stroke="#CBD5E1"
            strokeWidth="0.9"
            strokeDasharray="4 3"
            strokeOpacity="0.45"
          />
        ))}

        {/* Real ITTF White Outer Boundary */}
        <rect
          x={tableX}
          y={tableY}
          width={tableW}
          height={tableH}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.2"
        />

        {/* Net + Overhanging Posts */}
        <rect
          x={tableX - 16}
          y={netY - 2.5}
          width={tableW + 32}
          height="5"
          fill="#0F172A"
          fillOpacity="0.9"
        />
        <line
          x1={tableX - 16}
          y1={netY}
          x2={tableX + tableW + 16}
          y2={netY}
          stroke="#F8FAFC"
          strokeWidth="1.8"
        />
        <circle cx={tableX - 16} cy={netY} r="3" fill="#94A3B8" />
        <circle cx={tableX + tableW + 16} cy={netY} r="3" fill="#94A3B8" />

        {/* Millimeter Bounce Scatter Dots */}
        {bounces.map((b, idx) => {
          const pos = toSvg(b.tableXMm, b.tableYMm);
          const key = `${b.timestampSec}_${b.tableXMm}_${b.tableYMm}`;
          const isHighlighted = activeKeys.has(key);
          const fill =
            b.half === 'opponent'
              ? isHighlighted
                ? '#F97316'
                : '#10B981'
              : isHighlighted
                ? '#38BDF8'
                : '#94A3B8';

          return (
            <g
              key={`${key}_${idx}`}
              className="cursor-pointer"
              onClick={() => onBounceClick?.(b)}
            >
              {isHighlighted && (
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r="10"
                  fill={fill}
                  fillOpacity="0.25"
                  stroke={fill}
                  strokeWidth="1.2"
                />
              )}
              <circle
                cx={pos.x}
                cy={pos.y}
                r={isHighlighted ? 5.5 : 4}
                fill={fill}
                stroke="#FFFFFF"
                strokeWidth="1.2"
              >
                <title>
                  {`${b.timestampSec.toFixed(2)}s · (${b.tableXMm.toFixed(0)}mm, ${b.tableYMm.toFixed(0)}mm) · ${TABLE_SIDE_LABELS[b.placement.side]}${TABLE_DEPTH_SHORT_LABELS[b.placement.depth]} · 置信度 ${Math.round(b.confidence * 100)}%`}
                </title>
              </circle>
            </g>
          );
        })}

        <text
          x="160"
          y={tableY + tableH + 17}
          textAnchor="middle"
          className="fill-slate-500 dark:fill-slate-400 text-[10px]"
        >
          我方半台 (Y = 1370 ~ 2740 mm) · 点击落点可跳至视频时刻
        </text>
        <text
          x="160"
          y={tableY + tableH + 31}
          textAnchor="middle"
          className="fill-slate-400 text-[9.5px]"
        >
          橙点=当前回合对手半台落点 · 绿点=其余回合 · 蓝/灰=我方半台
        </text>
      </svg>
    </div>
  );
}
