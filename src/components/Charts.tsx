import React, { useState } from 'react';

export interface ChartPoint {
  label: string;
  fullLabel: string;
  value: number; // 0..100
  subtitle?: string;
}

export const InteractiveBarChart: React.FC<{
  data: ChartPoint[];
  height?: number;
  emptyMessage?: string;
}> = ({ data, height = 220, emptyMessage = 'No logged days yet.' }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <div
        className="flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl"
        style={{ height }}
      >
        {emptyMessage}
      </div>
    );
  }

  const maxVal = 100;

  return (
    <div className="relative select-none">
      {/* Hover Readout */}
      <div className="h-6 mb-2 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        {hoveredIdx !== null && data[hoveredIdx] ? (
          <div className="flex items-center gap-2 text-slate-800 dark:text-slate-200 font-medium">
            <span>{data[hoveredIdx].fullLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
              {data[hoveredIdx].value}%
            </span>
            {data[hoveredIdx].subtitle && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-slate-500 dark:text-slate-400 font-normal">
                  {data[hoveredIdx].subtitle}
                </span>
              </>
            )}
          </div>
        ) : (
          <span>Hover or tap a bar to inspect daily completion</span>
        )}
        <span className="font-mono-num">0–100%</span>
      </div>

      {/* Bars */}
      <div
        className="relative flex items-end gap-1.5 sm:gap-2 border-b border-slate-200 dark:border-slate-800 pb-2"
        style={{ height }}
      >
        {/* Reference horizontal lines */}
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-slate-200/70 dark:border-slate-800/70" />
        <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-slate-200/70 dark:border-slate-800/70" />

        {data.map((point, idx) => {
          const pctHeight = Math.max(4, Math.round((point.value / maxVal) * 100));
          const isHovered = hoveredIdx === idx;
          return (
            <button
              key={point.label + idx}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onClick={() => setHoveredIdx(idx)}
              className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
              aria-label={`${point.fullLabel}: ${point.value}%`}
            >
              <div
                className={`w-full max-w-[36px] rounded-t-md transition-all duration-200 ${
                  point.value === 0
                    ? 'bg-slate-200 dark:bg-slate-800'
                    : isHovered
                    ? 'bg-emerald-500 dark:bg-emerald-400'
                    : 'bg-emerald-600/85 dark:bg-emerald-500/80'
                }`}
                style={{ height: `${pctHeight}%` }}
              />
            </button>
          );
        })}
      </div>

      {/* X-Axis Labels */}
      <div className="flex items-center gap-1.5 sm:gap-2 pt-2">
        {data.map((point, idx) => (
          <div
            key={point.label + idx}
            className="flex-1 text-center text-[11px] font-mono-num text-slate-500 dark:text-slate-400 truncate"
          >
            {point.label}
          </div>
        ))}
      </div>
    </div>
  );
};
