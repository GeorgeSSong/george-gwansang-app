export function ScoreRing({
  score,
  size = 116,
  label,
}: {
  score: number;
  size?: number;
  label?: string;
}) {
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const dash = (circumference * clamped) / 100;

  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label ?? "점수"} ${clamped}점 (100점 만점)`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id="score-ring-gradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#a78bfa" />
            <stop offset="0.6" stopColor="#d9c2ff" />
            <stop offset="1" stopColor="#f2c66d" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#score-ring-gradient)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference}`}
        />
      </svg>
      <div className="absolute flex flex-col items-center leading-none">
        <span className="text-[27px] font-extrabold text-gold-soft">{clamped}</span>
        <span className="mt-1 text-[9.5px] font-bold tracking-wide text-white/45">/ 100</span>
      </div>
      {label ? (
        <span className="absolute -bottom-5 whitespace-nowrap text-[10px] font-bold text-white/50">
          {label}
        </span>
      ) : null}
    </div>
  );
}
