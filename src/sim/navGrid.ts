import type { DistrictMapData, GridCoord, WorldPos2D, ZoneId } from '@contracts/types';
import districtMapJson from '@data/districtMap.json';

export const DISTRICT_MAP: DistrictMapData = districtMapJson as unknown as DistrictMapData;

export interface NavGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cellSizeMeters: number;
  readonly occupancy: Uint8Array;
  readonly map: DistrictMapData;
}

const CARDINAL_DIRS: readonly GridCoord[] = [
  { col: 0, row: -1 },
  { col: 0, row: 1 },
  { col: -1, row: 0 },
  { col: 1, row: 0 },
];

export function createNavGrid(map: DistrictMapData = DISTRICT_MAP): NavGrid {
  const occupancy = new Uint8Array(map.cols * map.rows);
  for (const cell of map.blockedCells) {
    if (cell.col >= 0 && cell.col < map.cols && cell.row >= 0 && cell.row < map.rows) {
      occupancy[cell.row * map.cols + cell.col] = 1;
    }
  }
  return {
    cols: map.cols,
    rows: map.rows,
    cellSizeMeters: map.cellSizeMeters,
    occupancy,
    map,
  };
}

export const DEFAULT_NAV_GRID: NavGrid = createNavGrid(DISTRICT_MAP);

export function isInBounds(col: number, row: number, grid: NavGrid = DEFAULT_NAV_GRID): boolean {
  return col >= 0 && col < grid.cols && row >= 0 && row < grid.rows;
}

export function isWalkable(col: number, row: number, grid: NavGrid = DEFAULT_NAV_GRID): boolean {
  if (!isInBounds(col, row, grid)) {
    return false;
  }
  return grid.occupancy[row * grid.cols + col] === 0;
}

export function cellToWorld(cell: GridCoord, grid: NavGrid = DEFAULT_NAV_GRID): WorldPos2D {
  return {
    x: (cell.col + 0.5) * grid.cellSizeMeters,
    z: (cell.row + 0.5) * grid.cellSizeMeters,
  };
}

export function worldToCell(pos: WorldPos2D, grid: NavGrid = DEFAULT_NAV_GRID): GridCoord {
  return {
    col: Math.floor(pos.x / grid.cellSizeMeters),
    row: Math.floor(pos.z / grid.cellSizeMeters),
  };
}

export function getZoneAtCell(cell: GridCoord, map: DistrictMapData = DISTRICT_MAP): ZoneId | null {
  const zoneValues = Object.values(map.zones);
  for (const zone of zoneValues) {
    if (
      cell.col >= zone.col &&
      cell.col < zone.col + zone.w &&
      cell.row >= zone.row &&
      cell.row < zone.row + zone.h
    ) {
      return zone.id;
    }
  }
  return null;
}

export function getZoneAtWorld(pos: WorldPos2D, grid: NavGrid = DEFAULT_NAV_GRID): ZoneId | null {
  return getZoneAtCell(worldToCell(pos, grid), grid.map);
}

export function isStreetZone(zoneId: ZoneId, map: DistrictMapData = DISTRICT_MAP): boolean {
  return map.zones[zoneId].isStreetZone;
}

export function snapToWalkableCell(
  target: GridCoord,
  grid: NavGrid = DEFAULT_NAV_GRID,
  maxManhattanDist = 2,
): GridCoord | null {
  if (isWalkable(target.col, target.row, grid)) {
    return { col: target.col, row: target.row };
  }

  for (let dist = 1; dist <= maxManhattanDist; dist += 1) {
    let best: GridCoord | null = null;
    let bestSq = Number.POSITIVE_INFINITY;

    for (let dr = -dist; dr <= dist; dr += 1) {
      const absDr = Math.abs(dr);
      const dcAbs = dist - absDr;
      const dcCandidates = dcAbs === 0 ? [0] : [-dcAbs, dcAbs];
      for (const dc of dcCandidates) {
        const col = target.col + dc;
        const row = target.row + dr;
        if (!isWalkable(col, row, grid)) {
          continue;
        }
        const sq = dc * dc + dr * dr;
        if (
          best === null ||
          sq < bestSq ||
          (sq === bestSq && (row < best.row || (row === best.row && col < best.col)))
        ) {
          best = { col, row };
          bestSq = sq;
        }
      }
    }

    if (best !== null) {
      return best;
    }
  }

  return null;
}

export function findPath(
  start: GridCoord,
  goal: GridCoord,
  grid: NavGrid = DEFAULT_NAV_GRID,
  maxSnapManhattan = 2,
): GridCoord[] {
  const snappedGoal = snapToWalkableCell(goal, grid, maxSnapManhattan);
  if (snappedGoal === null) {
    return [];
  }

  const snappedStart = snapToWalkableCell(start, grid, maxSnapManhattan);
  if (snappedStart === null) {
    return [];
  }

  if (snappedStart.col === snappedGoal.col && snappedStart.row === snappedGoal.row) {
    return [];
  }

  const totalCells = grid.cols * grid.rows;
  const startIdx = snappedStart.row * grid.cols + snappedStart.col;
  const goalIdx = snappedGoal.row * grid.cols + snappedGoal.col;

  const gScore = new Int32Array(totalCells);
  gScore.fill(1_000_000_000);
  gScore[startIdx] = 0;

  const fScore = new Int32Array(totalCells);
  fScore.fill(1_000_000_000);
  fScore[startIdx] =
    Math.abs(snappedStart.col - snappedGoal.col) + Math.abs(snappedStart.row - snappedGoal.row);

  const cameFrom = new Int32Array(totalCells);
  cameFrom.fill(-1);

  const closed = new Uint8Array(totalCells);
  const inOpen = new Uint8Array(totalCells);
  const openList: number[] = [startIdx];
  inOpen[startIdx] = 1;

  while (openList.length > 0) {
    let bestOpenPos = 0;
    let current = openList[0] ?? -1;
    let bestF = fScore[current] ?? 1_000_000_000;

    for (let i = 1; i < openList.length; i += 1) {
      const candidate = openList[i] ?? -1;
      const candF = fScore[candidate] ?? 1_000_000_000;
      if (candF < bestF || (candF === bestF && candidate < current)) {
        bestF = candF;
        current = candidate;
        bestOpenPos = i;
      }
    }

    if (current === goalIdx) {
      const reversed: GridCoord[] = [];
      let cursor = current;
      while (cursor !== -1 && cursor !== startIdx) {
        const col = cursor % grid.cols;
        const row = Math.floor(cursor / grid.cols);
        reversed.push({ col, row });
        cursor = cameFrom[cursor] ?? -1;
      }
      reversed.reverse();
      return reversed;
    }

    openList.splice(bestOpenPos, 1);
    inOpen[current] = 0;
    closed[current] = 1;

    const curCol = current % grid.cols;
    const curRow = Math.floor(current / grid.cols);
    const curG = gScore[current] ?? 0;

    for (const dir of CARDINAL_DIRS) {
      const nextCol = curCol + dir.col;
      const nextRow = curRow + dir.row;
      if (!isWalkable(nextCol, nextRow, grid)) {
        continue;
      }
      const nextIdx = nextRow * grid.cols + nextCol;
      if (closed[nextIdx] === 1) {
        continue;
      }
      const tentativeG = curG + 1;
      if (tentativeG < (gScore[nextIdx] ?? 1_000_000_000)) {
        cameFrom[nextIdx] = current;
        gScore[nextIdx] = tentativeG;
        const h = Math.abs(nextCol - snappedGoal.col) + Math.abs(nextRow - snappedGoal.row);
        fScore[nextIdx] = tentativeG + h;
        if (inOpen[nextIdx] === 0) {
          openList.push(nextIdx);
          inOpen[nextIdx] = 1;
        }
      }
    }
  }

  return [];
}

function isFootprintWalkable(
  x: number,
  z: number,
  radiusMeters: number,
  grid: NavGrid,
): boolean {
  const offsets: readonly [number, number][] = [
    [-radiusMeters, -radiusMeters],
    [radiusMeters, -radiusMeters],
    [-radiusMeters, radiusMeters],
    [radiusMeters, radiusMeters],
  ];
  for (const [ox, oz] of offsets) {
    const col = Math.floor((x + ox) / grid.cellSizeMeters);
    const row = Math.floor((z + oz) / grid.cellSizeMeters);
    if (!isWalkable(col, row, grid)) {
      return false;
    }
  }
  return true;
}

export function moveWithSlidingCollision(
  pos: WorldPos2D,
  dx: number,
  dz: number,
  speedMps: number,
  dtSec: number,
  grid: NavGrid = DEFAULT_NAV_GRID,
  radiusMeters = 0.35,
): WorldPos2D {
  if (!Number.isFinite(dx) || !Number.isFinite(dz) || dtSec <= 0 || speedMps <= 0) {
    return { x: pos.x, z: pos.z };
  }
  const len = Math.hypot(dx, dz);
  if (len <= 1e-6) {
    return { x: pos.x, z: pos.z };
  }

  const scale = len > 1 ? 1 / len : 1;
  const stepX = dx * scale * speedMps * dtSec;
  const stepZ = dz * scale * speedMps * dtSec;

  const fullX = pos.x + stepX;
  const fullZ = pos.z + stepZ;
  if (isFootprintWalkable(fullX, fullZ, radiusMeters, grid)) {
    return { x: fullX, z: fullZ };
  }
  if (Math.abs(stepX) > 1e-6 && isFootprintWalkable(fullX, pos.z, radiusMeters, grid)) {
    return { x: fullX, z: pos.z };
  }
  if (Math.abs(stepZ) > 1e-6 && isFootprintWalkable(pos.x, fullZ, radiusMeters, grid)) {
    return { x: pos.x, z: fullZ };
  }
  return { x: pos.x, z: pos.z };
}
