import type { FC } from "react";

interface SparklineProps {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  strokeWidth?: number;
}

const Sparkline: FC<SparklineProps> = ({
  values,
  width = 140,
  height = 36,
  color = "#4ade80",
  strokeWidth = 2,
}) => {
  const viewWidth = width;
  const viewHeight = height;

  if (!values.length) {
    return (
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        preserveAspectRatio="none"
        role="img"
        aria-hidden="true"
      >
        <line
          x1={0}
          y1={viewHeight / 2}
          x2={viewWidth}
          y2={viewHeight / 2}
          stroke="#64748b"
          strokeDasharray="4 4"
          strokeWidth={1}
        />
      </svg>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;

  const points = values.map((value, index) => {
    const x = (index / Math.max(values.length - 1, 1)) * viewWidth;
    const y = viewHeight - ((value - min) / range) * viewHeight;

    return [x, y];
  });

  const d = points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");

  return (
    <svg
      width="100%"
      height={height}
      viewBox={`0 0 ${viewWidth} ${viewHeight}`}
      preserveAspectRatio="none"
      role="img"
      aria-hidden="true"
    >
      <path
        d={`${d} L ${viewWidth.toFixed(2)},${viewHeight.toFixed(2)} L 0,${viewHeight.toFixed(2)} Z`}
        fill={`${color}20`}
        stroke="none"
      />
      <path d={d} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" />
    </svg>
  );
};

export default Sparkline;
