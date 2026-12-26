import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { Group } from 'three';

import { between, easeInOut, mix, SCENE } from '@/lib/motion';
import { useTheme } from '@/lib/theme';
import type { DockState } from '@/lib/useDock';
import type { MenuTarget } from '../KeyMenu';
import { Laptop } from './Laptop';
import { loadIcons, type Icons } from './paint';
import { Phone } from './Phone';
import { layoutFor, type Layout } from './poses';

export type SceneProps = {
  progress: RefObject<number>;
  redrawRef: RefObject<() => void>;
  dock: DockState;
  textEnds: number;
  pressed: string | null;
  onOpen: (id: string) => void;
  onHold: (target: MenuTarget) => void;
};

export function Scene(props: SceneProps) {
  const [icons, setIcons] = useState<Icons | null>(null);
  useEffect(() => {
    let current = true;
    void loadIcons().then((loaded) => current && setIcons(loaded));
    return () => {
      current = false;
    };
  }, []);

  if (!icons) return null;
  return (
    <Canvas
      aria-hidden="true"
      flat
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ fov: 28, position: [0, 0, 20], near: 1, far: 60 }}
      style={{ touchAction: 'pan-y' }}
    >
      <World icons={icons} {...props} />
    </Canvas>
  );
}

function World({ icons, redrawRef, textEnds, ...props }: SceneProps & { icons: Icons }) {
  const invalidate = useThree((state) => state.invalidate);
  const { width, height } = useThree((state) => state.viewport);
  const layout = useMemo(() => layoutFor(width, height, textEnds), [width, height, textEnds]);

  useEffect(() => {
    redrawRef.current = invalidate;
    invalidate();
    return () => {
      redrawRef.current = () => {};
    };
  }, [redrawRef, invalidate]);

  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[-5, 9, 12]} intensity={1.7} />
      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#b9bfc4']} />
        <Lightformer position={[0, 8, 4]} scale={[14, 5, 1]} intensity={3.2} />
        <Lightformer position={[-9, 1, 5]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} intensity={2.4} />
        <Lightformer position={[9, -2, 3]} rotation-y={-Math.PI / 2} scale={[9, 2, 1]} intensity={1.1} color="#ffd9c7" />
      </Environment>
      <Phone icons={icons} layout={layout} {...props} />
      <Laptop layout={layout} progress={props.progress} dock={props.dock} />
      <Shadow layout={layout} progress={props.progress} />
    </>
  );
}

/** The shadow rises with the scene, so the laptop ends up standing on it. */
function Shadow({ layout, progress }: { layout: Layout; progress: RefObject<number> }) {
  const ground = useRef<Group>(null);
  const dark = useTheme() === 'dark';
  useFrame(() => {
    const settle = easeInOut(between(progress.current, ...SCENE.settle));
    if (ground.current) ground.current.position.y = mix(layout.ground.floating, layout.ground.settled, settle);
  });
  return (
    <group ref={ground}>
      <ContactShadows scale={26} blur={2.2} far={4} opacity={dark ? 0.8 : 0.34} resolution={512} color={dark ? '#000000' : '#15171a'} />
    </group>
  );
}
