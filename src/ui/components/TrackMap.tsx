import { useMemo } from 'react';
import type { TrackModel } from '../../race3d/track/trackModel';

interface Props {
  track: TrackModel;
  size?: number;
  stroke?: number;
  color?: string;
  showStart?: boolean;
  showSectors?: boolean;
  labels?: boolean;
  dots?: { s: number; lateral?: number; color: string; r?: number; me?: boolean }[];
  className?: string;
  style?: React.CSSProperties;
}

export function trackPath(track: TrackModel, step = 4) {
  let d = '';
  for (let i = 0; i < track.n; i += step) {
    d += (i === 0 ? 'M' : 'L') + track.x[i].toFixed(1) + ' ' + track.z[i].toFixed(1);
  }
  return d + 'Z';
}

export function TrackMap({ track, size = 220, stroke, color = 'var(--text)', showStart = true, showSectors, labels, dots, className, style }: Props) {
  const d = useMemo(() => trackPath(track), [track]);
  const pad = Math.max(track.maxX - track.minX, track.maxZ - track.minZ) * 0.06 + 10;
  const vb = `${track.minX - pad} ${track.minZ - pad} ${track.maxX - track.minX + pad * 2} ${track.maxZ - track.minZ + pad * 2}`;
  const span = Math.max(track.maxX - track.minX, track.maxZ - track.minZ) + pad * 2;
  const sw = stroke ?? span / 70;
  const sx = track.x[0];
  const sz = track.z[0];
  const nx = track.nx[0];
  const nz = track.nz[0];
  const hw = sw * 1.6;
  const sector = (s: number) => {
    const i = Math.floor(s / track.ds) % track.n;
    return { x: track.x[i], z: track.z[i], nx: track.nx[i], nz: track.nz[i] };
  };
  return (
    <svg viewBox={vb} width={size} height={size} className={className} style={style}>
      <path d={d} fill="none" stroke="rgba(0,0,0,0.5)" strokeWidth={sw * 2.2} strokeLinejoin="round" />
      <path d={d} fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
      {showSectors &&
        track.sectors.map((s, i) => {
          const p = sector(s);
          return (
            <line key={i} x1={p.x - p.nx * hw} y1={p.z - p.nz * hw} x2={p.x + p.nx * hw} y2={p.z + p.nz * hw} stroke="var(--warn)" strokeWidth={sw * 0.6} />
          );
        })}
      {showStart && <line x1={sx - nx * hw} y1={sz - nz * hw} x2={sx + nx * hw} y2={sz + nz * hw} stroke="var(--accent)" strokeWidth={sw * 0.9} />}
      {labels &&
        track.vertices.map(([x, z], i) => (
          <g key={i}>
            <circle cx={x} cy={z} r={sw * 0.8} fill="var(--info)" />
            <text x={x + sw} y={z - sw} fontSize={sw * 3.2} fill="var(--info)">
              {i}
            </text>
          </g>
        ))}
      {dots?.map((dt, i) => {
        const p = sector(dt.s);
        const lat = dt.lateral ?? 0;
        return (
          <circle
            key={i}
            cx={p.x + p.nx * lat}
            cy={p.z + p.nz * lat}
            r={(dt.r ?? 1) * sw * (dt.me ? 1.5 : 1.1)}
            fill={dt.color}
            stroke={dt.me ? '#fff' : 'rgba(0,0,0,0.6)'}
            strokeWidth={sw * 0.35}
          />
        );
      })}
    </svg>
  );
}
