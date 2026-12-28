import type { Vec3 } from '../types/room';

export interface ObstacleBox {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export const CHAR_RADIUS = 0.14;

export const ROOM_BOUNDS = {
  minX: -1.82,
  maxX: 1.82,
  minZ: -1.82,
  maxZ: 1.82,
};

/**
 * Exact 2D floor footprints (centered Three.js X/Z) measured from room.glb
 * at character height Y in [0.08, 1.15], with walkable corridors preserved
 * around all sides of the coffee table.
 */
export const ROOM_OBSTACLES: ObstacleBox[] = [
  { id: 'lamp', minX: -1.95, maxX: -1.58, minZ: -1.82, maxZ: -1.42 },
  { id: 'sofa', minX: -1.48, maxX: 0.62, minZ: -1.85, maxZ: -0.68 },
  { id: 'coffee_table', minX: -1.28, maxX: 0.28, minZ: -0.18, maxZ: 0.64 },
  { id: 'lounge_chair', minX: -1.02, maxX: 0.02, minZ: 0.94, maxZ: 1.82 },
  { id: 'speaker_l', minX: 1.18, maxX: 1.95, minZ: -1.85, maxZ: -1.12 },
  { id: 'tv_cabinet', minX: 0.9, maxX: 1.95, minZ: -1.04, maxZ: 1.2 },
  { id: 'plant', minX: 0.36, maxX: 0.94, minZ: 1.2, maxZ: 1.85 },
  { id: 'speaker_r', minX: 1.18, maxX: 1.95, minZ: 1.25, maxZ: 1.95 },
];

/**
 * 3D hit-test bounds for the green lounge chair inside Room_Static_Baked.
 */
export const LOUNGE_CHAIR_3D = {
  minX: -1.05,
  maxX: 0.08,
  minY: 0.05,
  maxY: 1.08,
  minZ: 0.88,
  maxZ: 1.88,
  seatPos: [-0.45, 0, 1.46] as Vec3,
  lookAtPos: [-1.73, 0.9, 0.55] as Vec3,
};

export function isPointOnLoungeChair(p: { x: number; y: number; z: number }): boolean {
  return (
    p.x >= LOUNGE_CHAIR_3D.minX &&
    p.x <= LOUNGE_CHAIR_3D.maxX &&
    p.y >= LOUNGE_CHAIR_3D.minY &&
    p.y <= LOUNGE_CHAIR_3D.maxY &&
    p.z >= LOUNGE_CHAIR_3D.minZ &&
    p.z <= LOUNGE_CHAIR_3D.maxZ
  );
}

/**
 * Resolves circle-vs-AABB collisions so the character slides smoothly around
 * furniture and never clips through walls or objects.
 */
export function resolveCollision(
  x: number,
  z: number,
  radius = CHAR_RADIUS,
  ignoreIds?: Set<string>
): [number, number] {
  let rx = Math.max(ROOM_BOUNDS.minX, Math.min(ROOM_BOUNDS.maxX, x));
  let rz = Math.max(ROOM_BOUNDS.minZ, Math.min(ROOM_BOUNDS.maxZ, z));

  for (let pass = 0; pass < 2; pass++) {
    for (const box of ROOM_OBSTACLES) {
      if (ignoreIds?.has(box.id)) continue;

      const closestX = Math.max(box.minX, Math.min(rx, box.maxX));
      const closestZ = Math.max(box.minZ, Math.min(rz, box.maxZ));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq === 0) {
        const toLeft = rx - box.minX;
        const toRight = box.maxX - rx;
        const toTop = rz - box.minZ;
        const toBottom = box.maxZ - rz;
        const m = Math.min(toLeft, toRight, toTop, toBottom);
        if (m === toLeft) rx = box.minX - radius;
        else if (m === toRight) rx = box.maxX + radius;
        else if (m === toTop) rz = box.minZ - radius;
        else rz = box.maxZ + radius;
      } else if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        const push = radius - dist;
        rx += (dx / dist) * push;
        rz += (dz / dist) * push;
      }
    }

    rx = Math.max(ROOM_BOUNDS.minX, Math.min(ROOM_BOUNDS.maxX, rx));
    rz = Math.max(ROOM_BOUNDS.minZ, Math.min(ROOM_BOUNDS.maxZ, rz));
  }

  return [rx, rz];
}

export function isPointBlocked(
  x: number,
  z: number,
  radius = CHAR_RADIUS,
  ignoreIds?: Set<string>
): boolean {
  if (
    x < ROOM_BOUNDS.minX ||
    x > ROOM_BOUNDS.maxX ||
    z < ROOM_BOUNDS.minZ ||
    z > ROOM_BOUNDS.maxZ
  ) {
    return true;
  }
  for (const box of ROOM_OBSTACLES) {
    if (ignoreIds?.has(box.id)) continue;
    if (
      x >= box.minX - radius &&
      x <= box.maxX + radius &&
      z >= box.minZ - radius &&
      z <= box.maxZ + radius
    ) {
      return true;
    }
  }
  return false;
}

const GRID_STEP = 0.1;
const GRID_MIN = -1.8;
const GRID_SIZE = Math.round((1.8 - -1.8) / GRID_STEP) + 1; // 37x37
const GRID_RADIUS = CHAR_RADIUS * 0.92;

function toGrid(v: number): number {
  return Math.max(0, Math.min(GRID_SIZE - 1, Math.round((v - GRID_MIN) / GRID_STEP)));
}

function toWorld(i: number): number {
  return GRID_MIN + i * GRID_STEP;
}

function findNearestUnblockedCell(
  cx: number,
  cz: number,
  ignoreIds?: Set<string>
): [number, number] {
  if (!isPointBlocked(toWorld(cx), toWorld(cz), GRID_RADIUS, ignoreIds)) {
    return [cx, cz];
  }
  let bestDist = Infinity;
  let best: [number, number] = [cx, cz];
  for (let r = 1; r <= 12; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
        if (!isPointBlocked(toWorld(nx), toWorld(nz), GRID_RADIUS, ignoreIds)) {
          const d = dx * dx + dz * dz;
          if (d < bestDist) {
            bestDist = d;
            best = [nx, nz];
          }
        }
      }
    }
    if (bestDist < Infinity) break;
  }
  return best;
}

/**
 * Finds the closest clear walkable world coordinate when stepping off a seat
 * (sofa or lounge chair) or recovering from inside an obstacle.
 */
export function findNearestWalkable(x: number, z: number): [number, number] {
  const [gx, gz] = findNearestUnblockedCell(toGrid(x), toGrid(z));
  return [toWorld(gx), toWorld(gz)];
}

function hasLineOfSight(
  ax: number,
  az: number,
  bx: number,
  bz: number,
  ignoreIds?: Set<string>
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  const steps = Math.max(2, Math.ceil(dist / 0.05));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (isPointBlocked(ax + (bx - ax) * t, az + (bz - az) * t, GRID_RADIUS, ignoreIds)) {
      return false;
    }
  }
  return true;
}

function smoothPath(
  startX: number,
  startZ: number,
  waypoints: Vec3[],
  ignoreIds?: Set<string>
): Vec3[] {
  if (waypoints.length <= 1) return waypoints;
  const result: Vec3[] = [];
  let curX = startX;
  let curZ = startZ;
  let i = 0;

  while (i < waypoints.length) {
    let farthest = i;
    for (let j = waypoints.length - 1; j > i; j--) {
      if (hasLineOfSight(curX, curZ, waypoints[j][0], waypoints[j][2], ignoreIds)) {
        farthest = j;
        break;
      }
    }
    result.push(waypoints[farthest]);
    curX = waypoints[farthest][0];
    curZ = waypoints[farthest][2];
    i = farthest + 1;
  }
  return result;
}

/**
 * Fine 37x37 A* pathfinder with line-of-sight smoothing:
 * - Routes smoothly around tables, chairs, plants, and cabinets through all corridors.
 * - If the target point is inside an obstacle or completely unreachable,
 *   automatically walks around obstacles to the closest reachable spot!
 */
export function findWalkPath(
  startX: number,
  startZ: number,
  rawGoalX: number,
  rawGoalZ: number,
  ignoreIds?: Set<string>
): Vec3[] {
  const [sx, sz] = findNearestUnblockedCell(toGrid(startX), toGrid(startZ), ignoreIds);

  const clampedGoalX = Math.max(ROOM_BOUNDS.minX, Math.min(ROOM_BOUNDS.maxX, rawGoalX));
  const clampedGoalZ = Math.max(ROOM_BOUNDS.minZ, Math.min(ROOM_BOUNDS.maxZ, rawGoalZ));
  const exactGoalWalkable = !isPointBlocked(clampedGoalX, clampedGoalZ, GRID_RADIUS, ignoreIds);
  const [gx, gz] = findNearestUnblockedCell(
    toGrid(clampedGoalX),
    toGrid(clampedGoalZ),
    ignoreIds
  );

  const startIdx = sz * GRID_SIZE + sx;
  const goalIdx = gz * GRID_SIZE + gx;

  if (startIdx === goalIdx) {
    if (exactGoalWalkable) return [[clampedGoalX, 0, clampedGoalZ]];
    return [[toWorld(gx), 0, toWorld(gz)]];
  }

  const total = GRID_SIZE * GRID_SIZE;
  const gScore = new Float32Array(total).fill(Infinity);
  const fScore = new Float32Array(total).fill(Infinity);
  const cameFrom = new Int32Array(total).fill(-1);
  const closed = new Uint8Array(total);
  const openSet = new Set<number>();

  gScore[startIdx] = 0;
  fScore[startIdx] = Math.hypot(gx - sx, gz - sz);
  openSet.add(startIdx);

  let bestReachedIdx = startIdx;
  let bestDistToRawGoal = Math.hypot(toWorld(sx) - clampedGoalX, toWorld(sz) - clampedGoalZ);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [1, -1, 1.414],
    [-1, 1, 1.414],
    [-1, -1, 1.414],
  ];

  let reachedGoal = false;
  while (openSet.size > 0) {
    let current = -1;
    let lowestF = Infinity;
    for (const idx of openSet) {
      if (fScore[idx] < lowestF) {
        lowestF = fScore[idx];
        current = idx;
      }
    }

    const cx = current % GRID_SIZE;
    const cz = Math.floor(current / GRID_SIZE);
    const distToRaw = Math.hypot(toWorld(cx) - clampedGoalX, toWorld(cz) - clampedGoalZ);
    if (distToRaw < bestDistToRawGoal) {
      bestDistToRawGoal = distToRaw;
      bestReachedIdx = current;
    }

    if (current === goalIdx) {
      reachedGoal = true;
      break;
    }

    openSet.delete(current);
    closed[current] = 1;

    for (const [dx, dz, cost] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nx >= GRID_SIZE || nz < 0 || nz >= GRID_SIZE) continue;
      const nIdx = nz * GRID_SIZE + nx;
      if (closed[nIdx]) continue;

      if (isPointBlocked(toWorld(nx), toWorld(nz), GRID_RADIUS, ignoreIds)) {
        continue;
      }

      if (dx !== 0 && dz !== 0) {
        if (
          isPointBlocked(toWorld(cx + dx), toWorld(cz), GRID_RADIUS, ignoreIds) ||
          isPointBlocked(toWorld(cx), toWorld(cz + dz), GRID_RADIUS, ignoreIds)
        ) {
          continue;
        }
      }

      const tentativeG = gScore[current] + cost;
      if (tentativeG < gScore[nIdx]) {
        cameFrom[nIdx] = current;
        gScore[nIdx] = tentativeG;
        fScore[nIdx] = tentativeG + Math.hypot(gx - nx, gz - nz);
        openSet.add(nIdx);
      }
    }
  }

  const endIdx = reachedGoal ? goalIdx : bestReachedIdx;
  if (endIdx === startIdx) {
    return [[toWorld(sx), 0, toWorld(sz)]];
  }

  const rawWaypoints: Vec3[] = [];
  let cur = endIdx;
  while (cur !== -1 && cur !== startIdx) {
    const cx = cur % GRID_SIZE;
    const cz = Math.floor(cur / GRID_SIZE);
    rawWaypoints.push([toWorld(cx), 0, toWorld(cz)]);
    cur = cameFrom[cur];
  }
  rawWaypoints.reverse();

  if (reachedGoal && exactGoalWalkable && rawWaypoints.length > 0) {
    rawWaypoints[rawWaypoints.length - 1] = [clampedGoalX, 0, clampedGoalZ];
  }

  return smoothPath(toWorld(sx), toWorld(sz), rawWaypoints, ignoreIds);
}
