import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group } from 'three';

import { approach, between, easeInOut, mix, SCENE } from '@/lib/motion';
import type { DockState } from '@/lib/useDock';
import { KEYBOARD } from './keyboard';
import { macSurface, paintLegends, paintMacScreen, type WindowFade } from './paint';
import { LAPTOP, type Layout } from './poses';
import type { SceneProps } from './Scene';
import { face, keyboardCaps, ring, slab } from './shapes';

const CLOSED = Math.PI / 2;
const OPEN = -0.22;
const BASE = 0.2;
const LID = 0.11;
const CORNER = 0.36;
const DISPLAY = { width: LAPTOP.width - 0.3, height: LAPTOP.lid - 0.46 };
const TRACKPAD = { width: 3.45, height: 2.1 };
const FLAT = -Math.PI / 2;

type Props = { layout: Layout; progress: SceneProps['progress']; dock: DockState };

export function Laptop({ layout, progress, dock }: Props) {
  const body = useRef<Group>(null);
  const lid = useRef<Group>(null);
  const fades = useRef<WindowFade>(new Map());
  const painted = useRef<DockState | null>(null);
  const screen = useMemo(() => macSurface(), []);
  const legends = useMemo(() => paintLegends(), []);
  const shapes = useMemo(
    () => ({
      base: slab(LAPTOP.width, LAPTOP.depth, BASE, CORNER, 0.045),
      lid: slab(LAPTOP.width, LAPTOP.lid, LID, CORNER, 0.03),
      bezel: face(LAPTOP.width - 0.08, LAPTOP.lid - 0.08, CORNER - 0.04),
      display: face(DISPLAY.width, DISPLAY.height, 0.2),
      well: face(KEYBOARD.width + 0.14, KEYBOARD.height + 0.14, 0.13),
      caps: keyboardCaps(),
      legends: face(KEYBOARD.width, KEYBOARD.height, 0.02),
      trackpad: face(TRACKPAD.width, TRACKPAD.height, 0.14),
      trackpadEdge: ring(TRACKPAD.width + 0.03, TRACKPAD.height + 0.03, 0.155, 0.022),
      thumbCut: face(1.1, 0.07, 0.034),
    }),
    [],
  );

  useEffect(() => () => {
    screen.texture.dispose();
    legends.dispose();
  }, [screen, legends]);

  useFrame(({ invalidate }, seconds) => {
    if (!body.current || !lid.current) return;
    const settle = easeInOut(between(progress.current, ...SCENE.settle));
    body.current.visible = settle > 0;
    const { x, y, z, tip, swing, scale } = layout.laptop;
    body.current.position.set(x, mix(y - 10, y, settle), z);
    body.current.rotation.set(tip, swing * settle, 0);
    body.current.scale.setScalar(scale);
    lid.current.rotation.x = mix(CLOSED, OPEN, easeInOut(between(progress.current, ...SCENE.lidOpens)));

    let moving = false;
    for (const id of new Set([...fades.current.keys(), ...dock.windows])) {
      const goal = dock.windows.includes(id) ? 1 : 0;
      const shown = approach(fades.current.get(id) ?? 0, goal, goal ? 16 : 26, Math.min(seconds, 0.05));
      if (shown !== goal) moving = true;
      if (shown === 0) fades.current.delete(id);
      else fades.current.set(id, shown);
    }
    if (moving || painted.current !== dock) {
      paintMacScreen(screen, dock, fades.current);
      painted.current = moving ? null : dock;
      invalidate();
    }
  });

  return (
    <group ref={body}>
      <group rotation-x={FLAT}>
        <mesh geometry={shapes.base} position={[0, -LAPTOP.depth / 2, 0]}>
          <Aluminium />
        </mesh>
        <mesh geometry={shapes.well} position={[0, -0.62 - KEYBOARD.height / 2, 0.002]}>
          <meshBasicMaterial color="#17191c" />
        </mesh>
        <group position={[0, -0.62 - KEYBOARD.height / 2, 0.034]}>
          <mesh geometry={shapes.caps}>
            <meshLambertMaterial color="#26292e" />
          </mesh>
          <mesh geometry={shapes.legends} position-z={0.003}>
            <meshBasicMaterial map={legends} transparent toneMapped={false} />
          </mesh>
        </group>
        <group position={[0, -3.52 - TRACKPAD.height / 2, 0]}>
          <mesh geometry={shapes.trackpad} position-z={0.002}>
            <Aluminium color="#d3d7da" />
          </mesh>
          <mesh geometry={shapes.trackpadEdge} position-z={0.003}>
            <meshBasicMaterial color="#9ba1a7" />
          </mesh>
        </group>
      </group>
      <mesh geometry={shapes.thumbCut} position={[0, -0.035, LAPTOP.depth + 0.001]}>
        <meshBasicMaterial color="#8d9399" />
      </mesh>
      <mesh rotation-z={Math.PI / 2} position={[0, 0.02, -0.02]}>
        <cylinderGeometry args={[0.075, 0.075, LAPTOP.width - 1.5, 20]} />
        <meshStandardMaterial color="#2a2d31" metalness={0.4} roughness={0.5} />
      </mesh>

      <group ref={lid} position={[0, 0.05, 0]}>
        <group position={[0, LAPTOP.lid / 2, 0]}>
          <mesh geometry={shapes.lid}>
            <Aluminium />
          </mesh>
          <mesh geometry={shapes.bezel} position-z={0.003}>
            <meshBasicMaterial color="#050506" />
          </mesh>
          <mesh geometry={shapes.display} position={[0, 0.08, 0.006]}>
            <meshBasicMaterial map={screen.texture} toneMapped={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}

function Aluminium({ color = '#c8ccd0' }: { color?: string }) {
  return <meshStandardMaterial color={color} metalness={0.6} roughness={0.38} envMapIntensity={0.9} />;
}
