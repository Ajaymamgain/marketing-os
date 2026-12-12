export function DualMotionLogo({ className: e = `w-7 h-7` }) {
  return (
    <div className={`relative flex items-center justify-center ${e}`}>
      <svg
        viewBox={`0 0 32 32`}
        fill={`none`}
        className={`w-full h-full`}
        aria-hidden={`true`}
      >
        <rect
          x={`4`}
          y={`6`}
          width={`13`}
          height={`13`}
          rx={`2.5`}
          fill={`#fe551b`}
        />
        <rect
          x={`15`}
          y={`13`}
          width={`13`}
          height={`13`}
          rx={`2.5`}
          fill={`#1c1917`}
        />
        <path
          d={`M10 12.5L22 19.5`}
          stroke={`#ffffff`}
          strokeWidth={`2`}
          strokeLinecap={`round`}
        />
      </svg>
    </div>
  );
}
