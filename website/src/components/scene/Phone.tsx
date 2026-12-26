import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Group, MeshBasicMaterial } from 'three';

import { DOCK_APPS, type App } from '@/lib/apps';
import { approach, between, easeInOut, mix, SCENE } from '@/lib/motion';
import { DOCK_KEY, dockKeyCentre, keySurface, paintAppList, paintKey, SCREEN } from './appScreens';
import { paintShine, type Icons } from './paint';
import { mixPose, PHONE, type Layout } from './poses';
import type { SceneProps } from './Scene';
import { face, slab } from './shapes';

/** Real measurements in millimetres, turned into scene units. */
const mm = (millimetres: number) => (millimetres * PHONE.length) / 149.6;
const DISPLAY = { length: mm(144.8), width: mm(66.6) };
/** One of the app's points on the iPhone's screen. */
const POINT = DISPLAY.width / SCREEN.width;
const CORNER = SCREEN.corner * POINT + (PHONE.width - DISPLAY.width) / 2;
const TOP = -PHONE.length / 2;
const RAIL = 0.036;
const FRAME_Z = -0.022;
const PRESSED_SCALE = 0.96;
const HOLD_MS = 450;

/** Buttons by how far their middle is from the top, in millimetres, on the side you see holding it upright. */
const BUTTONS = [
  { name: 'action', side: 'left', from: 30.5, length: 6.6 },
  { name: 'volume up', side: 'left', from: 44, length: 10.6 },
  { name: 'volume down', side: 'left', from: 57.5, length: 10.6 },
  { name: 'side', side: 'right', from: 50.5, length: 17.2 },
] as const;
const CAMERA_CONTROL = { from: 99.5, length: 17.4 };
const ANTENNA_LINES = [15.5, 134.1];

type Props = Omit<SceneProps, 'redrawRef' | 'textEnds'> & { icons: Icons; layout: Layout };

export function Phone({ icons, layout, progress, dock, pressed, onOpen, onHold }: Props) {
  const body = useRef<Group>(null);
  const list = useRef<MeshBasicMaterial>(null);
  const shine = useRef<MeshBasicMaterial>(null);
  const shapes = useMemo(
    () => ({
      frame: slab(PHONE.length, PHONE.width, PHONE.depth, CORNER, 0.075, 40),
      glass: slab(PHONE.length - RAIL * 2, PHONE.width - RAIL * 2, 0.05, CORNER - RAIL, 0.022, 40),
      display: face(DISPLAY.length, DISPLAY.width, SCREEN.corner * POINT),
      list: face(DISPLAY.width, DISPLAY.length, SCREEN.corner * POINT),
      island: face(37 * POINT, 126 * POINT, 18.4 * POINT),
    }),
    [],
  );
  const listTexture = useMemo(() => paintAppList(icons), [icons]);
  const shineTexture = useMemo(() => paintShine(), []);
  const front = dock.windows.at(-1);

  useFrame(() => {
    if (!body.current || !list.current) return;
    const turn = easeInOut(between(progress.current, ...SCENE.turn));
    const turned = mixPose(layout.upright, layout.sideways, turn);
    const pose = mixPose(turned, layout.settled, easeInOut(between(progress.current, ...SCENE.settle)));
    body.current.position.set(pose.x, pose.y, pose.z);
    body.current.rotation.set(pose.tip, pose.swing, pose.turn);
    body.current.scale.setScalar(pose.scale);
    list.current.opacity = 1 - between(progress.current, ...SCENE.listLeaves);
    shine.current?.map?.offset.setX(mix(0.12, -0.3, turn));
  });

  return (
    <group ref={body}>
      <mesh geometry={shapes.frame} position-z={FRAME_Z}>
        <Titanium />
      </mesh>
      {BUTTONS.map(({ name, side, from, length }) => (
        <SideButton key={name} side={side} from={from} length={length} />
      ))}
      <CameraControl />
      {ANTENNA_LINES.map((from) => (
        <mesh key={from} position={[TOP + mm(from), 0, FRAME_Z - PHONE.depth / 2]}>
          <boxGeometry args={[mm(0.9), PHONE.width + 0.003, PHONE.depth - 0.16]} />
          <meshStandardMaterial color="#8f887d" roughness={0.7} />
        </mesh>
      ))}

      <mesh geometry={shapes.glass}>
        <meshBasicMaterial color="#020203" />
      </mesh>
      <mesh geometry={shapes.display} position-z={0.003}>
        <meshBasicMaterial color="#0e0f11" />
      </mesh>
      <mesh geometry={shapes.list} rotation-z={Math.PI / 2} position-z={0.006}>
        <meshBasicMaterial ref={list} map={listTexture} transparent toneMapped={false} />
      </mesh>
      {DOCK_APPS.map((app, index) => (
        <Key
          key={app.id}
          app={app}
          index={index}
          icon={icons.get(app.id)!}
          progress={progress}
          running={dock.running.includes(app.id)}
          front={app.id === front}
          pressed={app.id === pressed}
          onOpen={onOpen}
          onHold={onHold}
        />
      ))}
      <group position={[-DISPLAY.length / 2 + 32.5 * POINT, 0, 0.014]}>
        <mesh geometry={shapes.island}>
          <meshBasicMaterial color="#000000" />
        </mesh>
        <mesh position={[0, 44 * POINT, 0.002]}>
          <circleGeometry args={[5.4 * POINT, 32]} />
          <meshBasicMaterial color="#0d1220" />
        </mesh>
      </group>
      <mesh geometry={shapes.display} position-z={0.02} renderOrder={2} raycast={() => null}>
        <meshBasicMaterial ref={shine} map={shineTexture} transparent opacity={0.6} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

function SideButton({ side, from, length }: { side: 'left' | 'right'; from: number; length: number }) {
  const shape = useMemo(() => slab(mm(length), mm(3.1), 0.09, mm(1.5), 0.028, 14), [length]);
  const outward = side === 'right' ? 1 : -1;
  return (
    <mesh
      geometry={shape}
      rotation-x={(-Math.PI / 2) * outward}
      position={[TOP + mm(from), outward * (PHONE.width / 2 + 0.03), FRAME_Z - PHONE.depth / 2]}
    >
      <Titanium />
    </mesh>
  );
}

/** Sits level with the frame, unlike the other buttons. */
function CameraControl() {
  const shape = useMemo(() => face(mm(CAMERA_CONTROL.length), mm(3.4), mm(1.7)), []);
  return (
    <mesh
      geometry={shape}
      rotation-x={-Math.PI / 2}
      position={[TOP + mm(CAMERA_CONTROL.from), PHONE.width / 2 + 0.002, FRAME_Z - PHONE.depth / 2]}
    >
      <meshStandardMaterial color="#6f6a62" metalness={0.5} roughness={0.25} />
    </mesh>
  );
}

function Titanium() {
  return <meshStandardMaterial color="#a69f93" metalness={0.72} roughness={0.36} />;
}

type KeyProps = Pick<SceneProps, 'progress' | 'onOpen' | 'onHold'> & {
  app: App;
  index: number;
  icon: HTMLImageElement;
  running: boolean;
  front: boolean;
  pressed: boolean;
};

function Key({ app, index, icon, progress, running, front, pressed, onOpen, onHold }: KeyProps) {
  const key = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const state = useRef({ down: false, held: false, press: 0, timer: 0 });
  const drawing = useMemo(() => keySurface(), []);
  const centre = dockKeyCentre(index);
  const invalidate = useThree((three) => three.invalidate);

  useEffect(() => {
    paintKey(drawing, icon, running, front);
    invalidate();
  }, [drawing, icon, running, front, invalidate]);
  useEffect(() => {
    const { current } = state;
    return () => clearTimeout(current.timer);
  }, []);

  useFrame((_, seconds) => {
    if (!key.current || !material.current) return;
    const [from, to] = SCENE.keysRise;
    const delay = index * SCENE.keyDelay;
    const shown = easeInOut(between(progress.current, from + delay, to + delay));
    const down = state.current.down || pressed;
    const goal = down ? 1 : 0;
    state.current.press = approach(state.current.press, goal, down ? 38 : 20, Math.min(seconds, 0.05));
    if (state.current.press !== goal) invalidate();
    key.current.visible = shown > 0;
    key.current.scale.setScalar(mix(0.94, 1, shown) * mix(1, PRESSED_SCALE, state.current.press));
    material.current.opacity = shown;
  });

  const playable = () => progress.current >= SCENE.playable;
  const press = (event: ThreeEvent<PointerEvent>) => {
    if (!playable() || event.button !== 0) return;
    event.stopPropagation();
    const { clientX: x, clientY: y } = event.nativeEvent;
    Object.assign(state.current, { down: true, held: false });
    state.current.timer = window.setTimeout(() => {
      state.current.held = true;
      if (running) onHold({ id: app.id, name: app.name, x, y });
      else onOpen(app.id);
    }, HOLD_MS);
    invalidate();
  };
  const release = () => {
    clearTimeout(state.current.timer);
    state.current.down = false;
    invalidate();
  };

  return (
    <group ref={key} position={[centre.x * POINT, centre.y * POINT, 0.009]}>
      <mesh
        onPointerDown={press}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerOver={(event) => {
          if (playable() && event.pointerType !== 'touch') document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          release();
          document.body.style.cursor = '';
        }}
        onClick={(event) => {
          if (!playable() || state.current.held) return;
          event.stopPropagation();
          onOpen(app.id);
        }}
      >
        <planeGeometry args={[DOCK_KEY.width * POINT, DOCK_KEY.height * POINT]} />
        <meshBasicMaterial ref={material} map={drawing.texture} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}
