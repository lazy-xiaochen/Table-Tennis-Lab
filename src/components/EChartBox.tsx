import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { useApp } from '../context/AppContext';

interface EChartBoxProps {
  option: EChartsOption;
  height?: number;
  className?: string;
  onChartClick?: (params: unknown) => void;
}

export function EChartBox({
  option,
  height = 280,
  className = '',
  onChartClick,
}: EChartBoxProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<echarts.ECharts | null>(null);
  const { isDark } = useApp();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    instanceRef.current = chart;

    const resizeObserver = new ResizeObserver(() => {
      chart.resize();
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      chart.dispose();
      instanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart) return;

    const axisTextColor = isDark ? '#CBD5E1' : '#334155';
    const subtleAxisColor = isDark ? '#94A3B8' : '#475569';

    const mergedLegend =
      option.legend && !Array.isArray(option.legend)
        ? {
            ...option.legend,
            textStyle: {
              color: axisTextColor,
              fontSize: 11,
              ...(option.legend.textStyle ?? {}),
            },
          }
        : option.legend;

    const mergedRadar =
      option.radar && !Array.isArray(option.radar)
        ? {
            ...option.radar,
            axisName: {
              color: axisTextColor,
              fontSize: 11,
              ...(typeof option.radar.axisName === 'object' ? option.radar.axisName : {}),
            },
          }
        : option.radar;

    const mergedOption: EChartsOption = {
      backgroundColor: 'transparent',
      textStyle: {
        color: axisTextColor,
        fontFamily:
          '"Inter", -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif',
      },
      ...option,
      legend: mergedLegend,
      radar: mergedRadar,
      xAxis:
        option.xAxis && !Array.isArray(option.xAxis)
          ? {
              ...option.xAxis,
              axisLabel: {
                color: subtleAxisColor,
                ...(typeof option.xAxis.axisLabel === 'object' ? option.xAxis.axisLabel : {}),
              },
            }
          : option.xAxis,
      yAxis:
        option.yAxis && !Array.isArray(option.yAxis)
          ? {
              ...option.yAxis,
              axisLabel: {
                color: subtleAxisColor,
                ...(typeof option.yAxis.axisLabel === 'object' ? option.yAxis.axisLabel : {}),
              },
            }
          : option.yAxis,
      tooltip: {
        backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
        borderColor: isDark ? '#334155' : '#DCE3EC',
        borderWidth: 1,
        textStyle: {
          color: isDark ? '#F1F5F9' : '#0F172A',
          fontSize: 12,
        },
        ...(typeof option.tooltip === 'object' && !Array.isArray(option.tooltip)
          ? option.tooltip
          : {}),
      },
    };

    chart.setOption(mergedOption, { notMerge: true });
  }, [option, isDark]);

  useEffect(() => {
    const chart = instanceRef.current;
    if (!chart || !onChartClick) return;
    chart.off('click');
    chart.on('click', onChartClick);
    return () => {
      chart.off('click');
    };
  }, [onChartClick]);

  return (
    <div
      ref={containerRef}
      style={{ height: `${height}px` }}
      className={`w-full ${className}`}
    />
  );
}
