import { ExtrudeGeometry, Shape, ShapeGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { keyboardKeys } from './keyboard';

function roundedRect(width: number, height: number, radius: number) {
  const [x, y] = [width / 2, height / 2];
  const shape = new Shape();
  shape.moveTo(-x + radius, -y);
  shape.lineTo(x - radius, -y).absarc(x - radius, -y + radius, radius, -Math.PI / 2, 0, false);
  shape.lineTo(x, y - radius).absarc(x - radius, y - radius, radius, 0, Math.PI / 2, false);
  shape.lineTo(-x + radius, y).absarc(-x + radius, y - radius, radius, Math.PI / 2, Math.PI, false);
  shape.lineTo(-x, -y + radius).absarc(-x + radius, -y + radius, radius, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/** A slab with rounded corners and soft edges. Its front face is at z = 0. */
export function slab(width: number, height: number, depth: number, radius: number, bevel: number, detail = 24) {
  const geometry = new ExtrudeGeometry(roundedRect(width - bevel * 2, height - bevel * 2, radius - bevel), {
    depth: depth - bevel * 2,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: Math.ceil(detail / 4),
    curveSegments: detail,
  });
  geometry.translate(0, 0, bevel - depth);
  return geometry;
}

/** A flat rounded face whose texture covers it once. */
export function face(width: number, height: number, radius: number) {
  const geometry = new ShapeGeometry(roundedRect(width, height, radius), 24);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / width + 0.5, position.getY(i) / height + 0.5);
  }
  return geometry;
}

/** A thin rounded outline. */
export function ring(width: number, height: number, radius: number, thickness: number) {
  const shape = roundedRect(width, height, radius);
  shape.holes.push(roundedRect(width - thickness * 2, height - thickness * 2, radius - thickness));
  return new ShapeGeometry(shape, 24);
}

/** All the laptop's keys as one mesh, so they are drawn in one go. */
export function keyboardCaps(): BufferGeometry {
  const caps = keyboardKeys().map(({ x, y, width, height }) =>
    slab(width, height, 0.05, 0.055, 0.012, 4).translate(x, y, 0),
  );
  return mergeGeometries(caps);
}
