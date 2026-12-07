import { useMemo } from 'react';
import { CATEGORIES } from '../game/data/categories';
import { Showcase3D } from '../ui/components/Showcase3D';
import type { CategoryId } from '../game/types';

// Vitrine de desenvolvimento: compara os carros de todas as categorias.
export default function DevCars() {
  const colors = useMemo(() => ({ primary: '#c8102e', secondary: '#f2f2f2', accent: '#111111', helmet: '#ffd000', helmet2: '#c8102e' }), []);
  const cats: CategoryId[] = ['kart', 'f4', 'f3', 'f2', 'f1'];
  return (
    <div style={{ height: '100%', overflow: 'auto', padding: 16, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      <div className="panel" style={{ height: 470, position: 'relative', overflow: 'hidden', gridColumn: '1 / -1' }}>
        <Showcase3D spec={CATEGORIES.kart.spec} colors={colors} number={7} autoRotate={false} camera={[-0.75, 1.0, -0.62]} target={[0, 0.84, 0.13]} />
      </div>
      {cats.map((c) => (
        <div key={c} className="panel" style={{ height: 470, position: 'relative', overflow: 'hidden' }}>
          <div className="display" style={{ position: 'absolute', left: 12, top: 10, zIndex: 2, fontSize: 22 }}>
            {CATEGORIES[c].shortName}
          </div>
          <Showcase3D spec={CATEGORIES[c].spec} colors={colors} number={7} autoRotate={false} camera={c === 'kart' ? [-2.2, 1.2, -2.4] : [-4.6, 2.1, -4.4]} />
        </div>
      ))}
    </div>
  );
}
