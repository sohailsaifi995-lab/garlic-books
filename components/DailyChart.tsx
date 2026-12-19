import { inr } from '@/lib/format';

export default function DailyChart({ data }: { data: { date: string; revenue: number; profit: number }[] }) {
  const W = 600, H = 180, pad = 24;
  const max = Math.max(1, ...data.map((d) => Math.max(d.revenue, Math.abs(d.profit))));
  const minP = Math.min(0, ...data.map((d) => d.profit));
  const top = max, bottom = minP;
  const y = (v: number) => pad + ((top - v) / (top - bottom || 1)) * (H - pad * 2);
  const bw = (W - pad * 2) / data.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Daily sales and profit, last 30 days">
      <line x1={pad} x2={W - pad} y1={y(0)} y2={y(0)} stroke="#d6d3d1" />
      {data.map((d, i) => {
        const x = pad + i * bw;
        const day = Number(d.date.slice(8));
        return (
          <g key={d.date}>
            <title>{`${d.date}: sales ${inr(d.revenue)}, profit ${inr(d.profit)}`}</title>
            {d.revenue > 0 && <rect x={x + bw * 0.1} width={bw * 0.4} y={y(d.revenue)} height={y(0) - y(d.revenue)} rx={2} fill="#a7d3b7" />}
            {d.profit !== 0 && (
              <rect x={x + bw * 0.5} width={bw * 0.4} y={d.profit > 0 ? y(d.profit) : y(0)} height={Math.abs(y(d.profit) - y(0))} rx={2}
                fill={d.profit >= 0 ? '#0b6b3a' : '#dc2626'} />
            )}
            {(i % 5 === 0 || i === data.length - 1) && (
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="11" fill="#78716c">{day}</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
