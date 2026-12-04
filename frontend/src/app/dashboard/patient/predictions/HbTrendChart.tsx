import { motion } from 'framer-motion';
import { hbData } from './sampleData';

export function HbTrendChart({ currentHb }: { currentHb: number }) {
  const width = 680;
  const height = 280;
  const padding = 44;
  const minLevel = 7.5;
  const maxLevel = 11.0;
  const range = maxLevel - minLevel;

  const lastActualIndex = hbData.reduce((acc, point, index) => (point.type === 'actual' ? index : acc), -1);
  const chartData = hbData.map((point, index) =>
    index === lastActualIndex && point.type === 'actual' ? { ...point, level: currentHb } : point,
  );

  const points = chartData.map((point, index) => ({
    ...point,
    x: (index * (width - padding * 2)) / (chartData.length - 1) + padding,
    y: height - ((point.level - minLevel) / range) * (height - padding * 2) - padding,
  }));

  const actualPoints = points.filter((point) => point.type === 'actual');
  const predictedPoints = points.filter((point) => point.type === 'predicted');

  const actualPath = actualPoints.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const predictedPath = [actualPoints[actualPoints.length - 1], ...predictedPoints]
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');

  return (
    <div className="w-full overflow-x-auto no-scrollbar">
      <svg width={width} height={height} className="mx-auto block overflow-visible">
        <defs>
          <filter id="hb-shadow" x="-20%" y="-20%" width="160%" height="160%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="3" />
            <feOffset dx="0" dy="4" result="offsetblur" />
            <feComponentTransfer>
              <feFuncA type="linear" slope="0.12" />
            </feComponentTransfer>
            <feMerge>
              <feMergeNode />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id="dangerZone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDECEC" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#FDECEC" stopOpacity="0.2" />
          </linearGradient>
          <linearGradient id="warningZone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFF7E1" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#FFF7E1" stopOpacity="0.18" />
          </linearGradient>
          <linearGradient id="safeZone" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#E8F7EF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#E8F7EF" stopOpacity="0.1" />
          </linearGradient>
        </defs>

        <rect x={padding} y={height - 80} width={width - padding * 2} height={80} rx="16" fill="url(#dangerZone)" />
        <rect x={padding} y={height - 145} width={width - padding * 2} height={65} rx="16" fill="url(#warningZone)" />
        <rect x={padding} y={padding} width={width - padding * 2} height={height - 210} rx="16" fill="url(#safeZone)" />

        {[8, 9, 10, 11].map((level) => {
          const y = height - ((level - minLevel) / range) * (height - padding * 2) - padding;
          const zoneLabel = level < 8 ? 'danger' : level < 10 ? 'warning' : 'safe';

          return (
            <g key={level}>
              <line x1={padding} y1={y} x2={width - padding} y2={y} stroke="#E5E7EB" strokeWidth="1" strokeDasharray={level === 9 ? '5 6' : '0'} />
              <text x={padding - 10} y={y + 4} textAnchor="end" className={`text-[10px] font-bold ${zoneLabel === 'danger' ? 'fill-red' : zoneLabel === 'warning' ? 'fill-amber' : 'fill-green'}`}>
                {level} g/dL
              </text>
            </g>
          );
        })}

        <motion.path
          d={actualPath}
          fill="none"
          stroke="#C0392B"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#hb-shadow)"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.3, ease: 'easeInOut' }}
        />

        <motion.path
          d={predictedPath}
          fill="none"
          stroke="#C0392B"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="8 7"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.5 }}
          transition={{ delay: 0.8, duration: 0.9 }}
        />

        {points.map((point, index) => (
          <motion.g
            key={`${point.date}-${index}`}
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.08 * index + 0.35 }}
          >
            <circle cx={point.x} cy={point.y} r={12} fill="transparent" />
            <circle cx={point.x} cy={point.y} r={point.type === 'predicted' ? 4 : 6} fill={point.type === 'predicted' ? '#fff' : '#C0392B'} stroke="#C0392B" strokeWidth="2.5" />
            <text x={point.x} y={height - 12} textAnchor="middle" className="text-[10px] fill-gray-500 font-bold uppercase tracking-wide">
              {point.date}
            </text>
            <text x={point.x} y={point.y - 12} textAnchor="middle" className={`text-[10px] font-bold ${point.type === 'predicted' ? 'fill-gray-400' : 'fill-red'}`}>
              {point.level.toFixed(1)}
            </text>
          </motion.g>
        ))}
      </svg>
    </div>
  );
}
