// Vitrine 3D: carro girando sob luzes de estúdio (menu, criação do piloto, perfil de equipe).
import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import { buildCar } from '../../race3d/render/carModel';
import type { CarColors } from '../../race3d/render/carModel';
import type { VehicleSpec } from '../../game/data/categories';

interface Props {
  spec: VehicleSpec;
  colors: CarColors;
  number: number;
  autoRotate?: boolean;
  camera?: [number, number, number];
  target?: [number, number, number];
  style?: React.CSSProperties;
}

function CarObject({ spec, colors, number, autoRotate = true }: Props) {
  const { scene } = useThree();
  const rig = useMemo(() => buildCar(spec, colors, number, true), [spec, colors, number]);
  const group = useRef<THREE.Group>(new THREE.Group());
  useEffect(() => {
    const g = group.current;
    g.add(rig.root);
    scene.add(g);
    return () => {
      g.remove(rig.root);
      scene.remove(g);
      rig.dispose();
    };
  }, [rig, scene]);
  useFrame((_, dt) => {
    if (autoRotate) group.current.rotation.y += dt * 0.35;
    for (const w of rig.wheels) w.rotation.x -= dt * 0.4;
  });
  return null;
}

function CameraAim({ target, base }: { target: [number, number, number]; base: number[] }) {
  const { camera, size } = useThree();
  const [tx, ty, tz] = target;
  const [bx, by, bz] = base;
  useEffect(() => {
    // painéis estreitos: afasta a câmera para o carro caber na largura
    const aspect = size.width / Math.max(1, size.height);
    const f = aspect < 1.2 ? Math.pow(1.2 / aspect, 0.8) : 1;
    camera.position.set(bx * f, by * f, bz * f);
    camera.lookAt(tx, ty, tz);
  }, [camera, size.width, size.height, tx, ty, tz, bx, by, bz]);
  return null;
}

export function Showcase3D(props: Props) {
  const kart = props.spec.kind === 'kart';
  const k = props.spec.length / 5.6;
  const cam = props.camera ?? (kart ? [-2.15, 1.05, -2.35] : [7.4 * Math.max(0.78, k), 2.7 * Math.max(0.8, k), 6.6 * Math.max(0.78, k)]);
  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', ...props.style }}>
      <Canvas shadows dpr={[1, 1.75]} camera={{ fov: 32, position: cam }} gl={{ antialias: true }} onCreated={({ gl }) => (gl.toneMapping = THREE.ACESFilmicToneMapping)}>
        <CameraAim target={props.target ?? [0, kart ? 0.38 : 0.45, 0]} base={cam} />
        <ambientLight intensity={0.25} />
        <spotLight position={[4, 8, 3]} angle={0.5} penumbra={0.8} intensity={120} castShadow color="#fff4e6" />
        <spotLight position={[-6, 4, -4]} angle={0.6} penumbra={1} intensity={45} color="#e6ecff" />
        <spotLight position={[0, 3, -7]} angle={0.7} penumbra={1} intensity={50} color="#ff2a3d" />
        <Environment resolution={256} frames={1}>
          <Lightformer intensity={3} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[10, 4, 1]} />
          <Lightformer intensity={2} position={[6, 2, 0]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} color="#cfe3ff" />
          <Lightformer intensity={2} position={[-6, 2, 0]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} color="#ffd9c4" />
          <Lightformer intensity={1} position={[0, 2, -6]} scale={[10, 2, 1]} color="#e8112d" />
        </Environment>
        <CarObject {...props} />
        <ContactShadows position={[0, 0.002, 0]} opacity={0.75} scale={kart ? 6 : 12} blur={2.2} far={3} />
        <mesh rotation-x={-Math.PI / 2} position={[0, -0.001, 0]} receiveShadow>
          <circleGeometry args={[kart ? 3 : 6, 64]} />
          <meshStandardMaterial color="#0b0b0e" roughness={0.42} metalness={0.35} />
        </mesh>
      </Canvas>
    </div>
  );
}
