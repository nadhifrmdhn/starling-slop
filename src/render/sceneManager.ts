import * as THREE from 'three';
import type { GameState, UnitKind, ZoneId } from '@contracts/types';
import { getPeakZoneForTime } from '@data/config';
import { DEFAULT_NAV_GRID, DISTRICT_MAP, cellToWorld, getZoneAtWorld, isWalkable } from '@sim/navGrid';
import { createEntityMesh, disposeObject3D } from './entityMeshFactory';

const ISO_YAW_RAD = Math.PI / 4; // 45 deg
const ISO_PITCH_RAD = Math.atan(1 / Math.SQRT2); // 35.264 deg
const CAMERA_DISTANCE = 42;
const CONTEXT_LOST_FATAL_TIMEOUT_MS = 5_000;

export interface RenderStats {
  fps: number;
  drawCalls: number;
  triangles: number;
}

export interface SceneManagerOptions {
  canvas: HTMLCanvasElement;
  onContextLostPause: () => void;
  onContextRestoredResume: () => void;
  onContextLostFatal: (message: string) => void;
}

interface CustomerActor {
  mesh: THREE.Group;
  phaseOffset: number;
  zoneId: ZoneId;
}

export class SceneManager {
  private readonly canvas: HTMLCanvasElement;
  private readonly onContextLostPause: () => void;
  private readonly onContextRestoredResume: () => void;
  private readonly onContextLostFatal: (message: string) => void;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-12, 12, 12, -12, 0.1, 150);
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private hemiLight: THREE.HemisphereLight | null = null;
  private dirLight: THREE.DirectionalLight | null = null;

  private playerMesh: THREE.Group | null = null;
  private playerMeshKind: UnitKind | null = null;
  private riderMeshes = new Map<string, THREE.Group>();
  private shophouseMesh: THREE.Group | null = null;
  private shopCounterMesh: THREE.Group | null = null;
  private customers: CustomerActor[] = [];

  private peakZoneRing: THREE.Mesh | null = null;
  private onboardingBeacon: THREE.Mesh | null = null;
  private satpolAlertRing: THREE.Mesh | null = null;
  private tapMarker: THREE.Mesh | null = null;
  private tapMarkerTimerSec = 0;

  private rainPoints: THREE.Points | null = null;
  private debugGridGroup: THREE.Group | null = null;
  private debugGridVisible = false;

  private cameraTarget = new THREE.Vector3(12, 0, 12);
  private lastState: GameState | null = null;
  private contextLostTimer: number | null = null;
  private isContextLost = false;
  private animTimeSec = 0;

  // FPS smoothing
  private fpsAccumFrames = 0;
  private fpsAccumStartMs = performance.now();
  private currentFps = 60;

  private resizeHandler: (() => void) | null = null;
  private contextLostHandler: ((ev: Event) => void) | null = null;
  private contextRestoredHandler: (() => void) | null = null;

  constructor(options: SceneManagerOptions) {
    this.canvas = options.canvas;
    this.onContextLostPause = options.onContextLostPause;
    this.onContextRestoredResume = options.onContextRestoredResume;
    this.onContextLostFatal = options.onContextLostFatal;

    this.initRendererAndScene();
    this.attachCanvasLifecycle();
    this.resize();
  }

  private initRendererAndScene(): void {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'default',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.shadowMap.enabled = false;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.buildSceneContents();
  }

  private buildSceneContents(): void {
    disposeObject3D(this.scene);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dbeafe');

    this.playerMesh = null;
    this.playerMeshKind = null;
    this.riderMeshes.clear();
    this.shophouseMesh = null;
    this.shopCounterMesh = null;
    this.customers = [];

    // 2 static lights: 1 HemisphereLight + 1 DirectionalLight
    this.hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x334155, 0.95);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xfff3d6, 0.92);
    this.dirLight.position.set(18, 28, 16);
    this.scene.add(this.dirLight);

    this.buildDistrictGround();
    this.buildDistrictStructures();
    this.buildDynamicMarkers();
    this.buildRainParticles();
    this.buildAmbientCustomers();
    this.buildDebugGrid();

    if (this.lastState) {
      this.syncEntities(this.lastState);
    }
  }

  private buildDistrictGround(): void {
    const worldW = DISTRICT_MAP.cols * DISTRICT_MAP.cellSizeMeters; // 36m
    const worldD = DISTRICT_MAP.rows * DISTRICT_MAP.cellSizeMeters; // 24m
    const cell = DISTRICT_MAP.cellSizeMeters;

    // Base warm concrete/grass ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW + 12, worldD + 12),
      new THREE.MeshLambertMaterial({ color: '#cbd5e1' }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(worldW / 2, 0, worldD / 2);
    this.scene.add(ground);

    // Park green turf patch under PARK_CANTEEN
    const park = DISTRICT_MAP.zones.PARK_CANTEEN;
    const parkTurf = new THREE.Mesh(
      new THREE.PlaneGeometry(park.w * cell, park.h * cell),
      new THREE.MeshLambertMaterial({ color: '#86efac' }),
    );
    parkTurf.rotation.x = -Math.PI / 2;
    parkTurf.position.set((park.col + park.w / 2) * cell, 0.01, (park.row + park.h / 2) * cell);
    this.scene.add(parkTurf);

    // Main urban asphalt road (rows 6..10)
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW - 2 * cell, 5 * cell),
      new THREE.MeshLambertMaterial({ color: '#334155' }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(worldW / 2, 0.015, 8.5 * cell);
    this.scene.add(road);

    // Instanced dashed white road centerline (1 draw call)
    const dashGeo = new THREE.BoxGeometry(1.1, 0.02, 0.16);
    const dashMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
    const dashCount = 12;
    const dashes = new THREE.InstancedMesh(dashGeo, dashMat, dashCount);
    const m = new THREE.Matrix4();
    for (let i = 0; i < dashCount; i += 1) {
      m.makeTranslation(3.2 + i * 2.7, 0.025, 8.5 * cell);
      dashes.setMatrixAt(i, m);
    }
    dashes.instanceMatrix.needsUpdate = true;
    this.scene.add(dashes);

    // Indonesian black-and-white painted curbstone (kanstin hitam-putih) via 2 InstancedMeshes
    const curbGeo = new THREE.BoxGeometry(cell * 0.96, 0.12, 0.24);
    const whiteCurbs = new THREE.InstancedMesh(
      curbGeo,
      new THREE.MeshLambertMaterial({ color: '#f8fafc' }),
      22,
    );
    const blackCurbs = new THREE.InstancedMesh(
      curbGeo,
      new THREE.MeshLambertMaterial({ color: '#0f172a' }),
      22,
    );
    let wIdx = 0;
    let bIdx = 0;
    for (let col = 1; col < DISTRICT_MAP.cols - 1; col += 1) {
      for (const curbZ of [6 * cell, 11 * cell]) {
        // Leave shophouse doorway clear at col 18 north curb
        if (col === DISTRICT_MAP.shophouseEntrance.col && curbZ === 6 * cell) {
          continue;
        }
        m.makeTranslation((col + 0.5) * cell, 0.06, curbZ);
        if (col % 2 === 0 && wIdx < 22) {
          whiteCurbs.setMatrixAt(wIdx++, m);
        } else if (bIdx < 22) {
          blackCurbs.setMatrixAt(bIdx++, m);
        }
      }
    }
    whiteCurbs.count = wIdx;
    blackCurbs.count = bIdx;
    whiteCurbs.instanceMatrix.needsUpdate = true;
    blackCurbs.instanceMatrix.needsUpdate = true;
    this.scene.add(whiteCurbs);
    this.scene.add(blackCurbs);
  }

  private buildDistrictStructures(): void {
    const cell = DISTRICT_MAP.cellSizeMeters;
    const trees = DISTRICT_MAP.structures.filter((st) => st.assetId === 'TREE_PROP');

    // Batch repeated TREE_PROP structures via 2 InstancedMeshes to keep drawCalls <= 60 across all phases
    if (trees.length > 0) {
      const trunkGeo = new THREE.BoxGeometry(0.28, 1.26, 0.28);
      const canopyGeo = new THREE.DodecahedronGeometry(0.75, 0);
      const trunkMesh = new THREE.InstancedMesh(
        trunkGeo,
        new THREE.MeshLambertMaterial({ color: '#78350f' }),
        trees.length,
      );
      const canopyMesh = new THREE.InstancedMesh(
        canopyGeo,
        new THREE.MeshLambertMaterial({ color: '#15803d' }),
        trees.length,
      );
      const mat = new THREE.Matrix4();
      trees.forEach((st, idx) => {
        const cx = st.col * cell + st.footprintMeters[0] / 2;
        const cz = st.row * cell + st.footprintMeters[2] / 2;
        mat.makeTranslation(cx, 0.63, cz);
        trunkMesh.setMatrixAt(idx, mat);
        mat.makeTranslation(cx, 1.9, cz);
        canopyMesh.setMatrixAt(idx, mat);
      });
      trunkMesh.instanceMatrix.needsUpdate = true;
      canopyMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(trunkMesh);
      this.scene.add(canopyMesh);
    }

    for (const st of DISTRICT_MAP.structures) {
      if (st.assetId === 'TREE_PROP') {
        continue;
      }
      const mesh = createEntityMesh(st.assetId, st.footprintMeters, st.colorHex);
      const centerX = st.col * cell + st.footprintMeters[0] / 2;
      const centerZ = st.row * cell + st.footprintMeters[2] / 2;
      mesh.position.set(centerX, 0, centerZ);
      this.scene.add(mesh);

      if (st.assetId === 'SHOPHOUSE_BUILDING') {
        this.shophouseMesh = mesh;
      } else if (st.assetId === 'SHOP_COUNTER') {
        this.shopCounterMesh = mesh;
        mesh.visible = false; // Shown once Phase 3 shophouse is rented
      }
    }
  }

  private buildDynamicMarkers(): void {
    // Current peak-hour rush zone ring (gold)
    const peakGeo = new THREE.RingGeometry(1.15, 1.55, 24);
    peakGeo.rotateX(-Math.PI / 2);
    this.peakZoneRing = new THREE.Mesh(
      peakGeo,
      new THREE.MeshBasicMaterial({
        color: '#f59e0b',
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.peakZoneRing.position.y = 0.04;
    this.scene.add(this.peakZoneRing);

    // Onboarding beacon at Office Lobby for first 60s
    const beaconGeo = new THREE.RingGeometry(0.65, 1.0, 20);
    beaconGeo.rotateX(-Math.PI / 2);
    this.onboardingBeacon = new THREE.Mesh(
      beaconGeo,
      new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const lobbyWorld = cellToWorld(DISTRICT_MAP.zones.OFFICE_LOBBY.serviceCell, DEFAULT_NAV_GRID);
    this.onboardingBeacon.position.set(lobbyWorld.x, 0.05, lobbyWorld.z);
    this.scene.add(this.onboardingBeacon);

    // Satpol-X red alert ring
    const alertGeo = new THREE.RingGeometry(1.6, 2.25, 24);
    alertGeo.rotateX(-Math.PI / 2);
    this.satpolAlertRing = new THREE.Mesh(
      alertGeo,
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.satpolAlertRing.position.y = 0.06;
    this.satpolAlertRing.visible = false;
    this.scene.add(this.satpolAlertRing);

    // Tap-to-Move destination feedback ring
    const tapGeo = new THREE.RingGeometry(0.32, 0.52, 18);
    tapGeo.rotateX(-Math.PI / 2);
    this.tapMarker = new THREE.Mesh(
      tapGeo,
      new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.tapMarker.position.y = 0.06;
    this.tapMarker.visible = false;
    this.scene.add(this.tapMarker);
  }

  private buildRainParticles(): void {
    const count = 220;
    const positions = new Float32Array(count * 3);
    const worldW = DISTRICT_MAP.cols * DISTRICT_MAP.cellSizeMeters;
    const worldD = DISTRICT_MAP.rows * DISTRICT_MAP.cellSizeMeters;
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = ((i * 37.3) % worldW);
      positions[i * 3 + 1] = ((i * 5.7) % 12) + 1;
      positions[i * 3 + 2] = ((i * 23.1) % worldD);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: '#bae6fd',
      size: 0.22,
      transparent: true,
      opacity: 0.75,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  private buildAmbientCustomers(): void {
    const configs: Array<{ zoneId: ZoneId; color: string; offset: number }> = [
      { zoneId: 'OFFICE_LOBBY', color: '#3b82f6', offset: 0 },
      { zoneId: 'PARK_CANTEEN', color: '#10b981', offset: 1.7 },
      { zoneId: 'BUS_STOP', color: '#8b5cf6', offset: 3.1 },
      { zoneId: 'SHOPHOUSE_INTERIOR', color: '#ec4899', offset: 4.5 },
    ];
    for (const cfg of configs) {
      const mesh = createEntityMesh('CUSTOMER', [0.5, 1.3, 0.5], cfg.color);
      const base = cellToWorld(DISTRICT_MAP.zones[cfg.zoneId].serviceCell, DEFAULT_NAV_GRID);
      mesh.position.set(base.x + 0.9, 0, base.z + 0.4);
      this.scene.add(mesh);
      this.customers.push({ mesh, phaseOffset: cfg.offset, zoneId: cfg.zoneId });
    }
  }

  private buildDebugGrid(): void {
    const group = new THREE.Group();
    group.name = 'debug_navgrid';
    const cell = DISTRICT_MAP.cellSizeMeters;
    const total = DISTRICT_MAP.cols * DISTRICT_MAP.rows;
    const blockedGeo = new THREE.PlaneGeometry(cell * 0.9, cell * 0.9);
    blockedGeo.rotateX(-Math.PI / 2);
    const blockedMesh = new THREE.InstancedMesh(
      blockedGeo,
      new THREE.MeshBasicMaterial({
        color: '#ef4444',
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
      total,
    );
    const walkMesh = new THREE.InstancedMesh(
      blockedGeo,
      new THREE.MeshBasicMaterial({
        color: '#22c55e',
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
      total,
    );
    const m = new THREE.Matrix4();
    let bCount = 0;
    let wCount = 0;
    for (let row = 0; row < DISTRICT_MAP.rows; row += 1) {
      for (let col = 0; col < DISTRICT_MAP.cols; col += 1) {
        m.makeTranslation((col + 0.5) * cell, 0.08, (row + 0.5) * cell);
        if (isWalkable(col, row, DEFAULT_NAV_GRID)) {
          walkMesh.setMatrixAt(wCount++, m);
        } else {
          blockedMesh.setMatrixAt(bCount++, m);
        }
      }
    }
    blockedMesh.count = bCount;
    walkMesh.count = wCount;
    blockedMesh.instanceMatrix.needsUpdate = true;
    walkMesh.instanceMatrix.needsUpdate = true;
    group.add(walkMesh);
    group.add(blockedMesh);
    group.visible = this.debugGridVisible;
    this.debugGridGroup = group;
    this.scene.add(group);
  }

  private attachCanvasLifecycle(): void {
    this.resizeHandler = () => this.resize();
    window.addEventListener('resize', this.resizeHandler);

    // Sole owner of webglcontextlost and webglcontextrestored on #game-canvas
    this.contextLostHandler = (ev: Event) => {
      ev.preventDefault();
      this.isContextLost = true;
      this.onContextLostPause();

      if (this.contextLostTimer !== null) {
        window.clearTimeout(this.contextLostTimer);
      }
      this.contextLostTimer = window.setTimeout(() => {
        if (this.isContextLost) {
          this.onContextLostFatal(
            'Konteks WebGL terputus lebih dari 5 detik dan tidak pulih otomatis.',
          );
        }
      }, CONTEXT_LOST_FATAL_TIMEOUT_MS);
    };

    this.contextRestoredHandler = () => {
      this.isContextLost = false;
      if (this.contextLostTimer !== null) {
        window.clearTimeout(this.contextLostTimer);
        this.contextLostTimer = null;
      }
      if (this.renderer) {
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      }
      this.buildSceneContents();
      this.resize();
      this.onContextRestoredResume();
    };

    this.canvas.addEventListener('webglcontextlost', this.contextLostHandler, false);
    this.canvas.addEventListener('webglcontextrestored', this.contextRestoredHandler, false);
  }

  resize(): void {
    if (!this.renderer) {
      return;
    }
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.renderer.setSize(width, height, false);

    // World-meter orthographic frustum normalized for Portrait (360x640) & Landscape (1920x1080)
    const aspect = width / height;
    const halfSpan = aspect < 1 ? 10 : 12;

    if (aspect >= 1) {
      this.camera.left = -halfSpan * aspect;
      this.camera.right = halfSpan * aspect;
      this.camera.top = halfSpan;
      this.camera.bottom = -halfSpan;
    } else {
      this.camera.left = -halfSpan;
      this.camera.right = halfSpan;
      this.camera.top = halfSpan / aspect;
      this.camera.bottom = -halfSpan / aspect;
    }
    this.camera.updateProjectionMatrix();
    this.updateCameraTransform();
  }

  private updateCameraTransform(): void {
    const horizDist = CAMERA_DISTANCE * Math.cos(ISO_PITCH_RAD);
    const camX = this.cameraTarget.x + horizDist * Math.sin(ISO_YAW_RAD);
    const camY = this.cameraTarget.y + CAMERA_DISTANCE * Math.sin(ISO_PITCH_RAD);
    const camZ = this.cameraTarget.z + horizDist * Math.cos(ISO_YAW_RAD);
    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.cameraTarget);
  }

  setTapMarker(x: number, z: number): void {
    if (!this.tapMarker) {
      return;
    }
    this.tapMarker.position.set(x, 0.06, z);
    this.tapMarker.visible = true;
    this.tapMarkerTimerSec = 0.85;
  }

  setDebugGridVisible(visible: boolean): void {
    this.debugGridVisible = visible;
    if (this.debugGridGroup) {
      this.debugGridGroup.visible = visible;
    }
  }

  raycastGround(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return null;
    }
    const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit) === null) {
      return null;
    }
    return { x: hit.x, z: hit.z };
  }

  private syncEntities(state: GameState): void {
    const player = state.units.find((u) => u.id === state.playerUnitId) ?? state.units[0];
    if (player) {
      if (this.playerMesh === null || this.playerMeshKind !== player.kind) {
        if (this.playerMesh) {
          this.scene.remove(this.playerMesh);
          disposeObject3D(this.playerMesh);
        }
        const assetId = player.kind === 'EBIKE_PLAYER' ? 'EBIKE_PLAYER' : 'STARLING_BIKE';
        const color = player.kind === 'EBIKE_PLAYER' ? '#0f172a' : '#2563eb';
        this.playerMesh = createEntityMesh(assetId, [1.2, 1.7, 0.6], color);
        this.playerMeshKind = player.kind;
        this.scene.add(this.playerMesh);
      }

      // Smooth yaw orientation toward movement direction
      const dx = player.pos.x - this.playerMesh.position.x;
      const dz = player.pos.z - this.playerMesh.position.z;
      if (Math.hypot(dx, dz) > 0.01) {
        this.playerMesh.rotation.y = Math.atan2(-dz, dx);
      }
      this.playerMesh.position.set(player.pos.x, 0, player.pos.z);

      // Gentle camera follow clamped inside district bounds
      const worldW = DISTRICT_MAP.cols * DISTRICT_MAP.cellSizeMeters;
      const worldD = DISTRICT_MAP.rows * DISTRICT_MAP.cellSizeMeters;
      const targetX = Math.max(8, Math.min(worldW - 8, player.pos.x));
      const targetZ = Math.max(6, Math.min(worldD - 6, player.pos.z));
      this.cameraTarget.x += (targetX - this.cameraTarget.x) * 0.12;
      this.cameraTarget.z += (targetZ - this.cameraTarget.z) * 0.12;
      this.updateCameraTransform();

      // Discrete shophouse cutaway when playerZone === 'SHOPHOUSE_INTERIOR'
      const playerExactZone = getZoneAtWorld(player.pos, DEFAULT_NAV_GRID);
      if (this.shophouseMesh) {
        const cutaway = this.shophouseMesh.getObjectByName('hide_on_interior');
        if (cutaway) {
          cutaway.visible = playerExactZone !== 'SHOPHOUSE_INTERIOR';
        }
        const sign = this.shophouseMesh.getObjectByName('shophouse_sign');
        if (sign instanceof THREE.Mesh && sign.material instanceof THREE.MeshLambertMaterial) {
          sign.material.color.set(state.phase === 'PHASE_3_CAFE' ? '#15803d' : '#7c2d12');
        }
      }
    }

    // Sync riders
    const activeRiderIds = new Set<string>();
    for (const unit of state.units) {
      if (unit.kind !== 'EBIKE_RIDER') {
        continue;
      }
      activeRiderIds.add(unit.id);
      let mesh = this.riderMeshes.get(unit.id);
      if (!mesh) {
        mesh = createEntityMesh('EBIKE_RIDER', [1.2, 1.7, 0.6], '#1e293b');
        this.riderMeshes.set(unit.id, mesh);
        this.scene.add(mesh);
      }
      const dx = unit.pos.x - mesh.position.x;
      const dz = unit.pos.z - mesh.position.z;
      if (Math.hypot(dx, dz) > 0.01) {
        mesh.rotation.y = Math.atan2(-dz, dx);
      }
      mesh.position.set(unit.pos.x, 0, unit.pos.z);
      mesh.visible = unit.active && !(state.isSealed && state.sealedTier === 'FLEET');
    }

    for (const [id, mesh] of this.riderMeshes.entries()) {
      if (!activeRiderIds.has(id)) {
        this.scene.remove(mesh);
        disposeObject3D(mesh);
        this.riderMeshes.delete(id);
      }
    }

    // Sync shop counter + espresso & snack display upgrades
    const shopUnit = state.units.find((u) => u.kind === 'SHOP_COUNTER');
    if (this.shopCounterMesh) {
      this.shopCounterMesh.visible = Boolean(shopUnit);
      if (shopUnit) {
        const espresso = this.shopCounterMesh.getObjectByName('espresso_addon');
        if (espresso) espresso.visible = shopUnit.equipmentTier === 'ESPRESSO';
        const snack = this.shopCounterMesh.getObjectByName('snack_addon');
        if (snack) snack.visible = shopUnit.hasSnackDisplay;
      }
    }

    // Sync peak rush zone ring
    if (this.peakZoneRing) {
      const peakZone = getPeakZoneForTime(state.gameTimeSec);
      const peakPos = cellToWorld(DISTRICT_MAP.zones[peakZone].serviceCell, DEFAULT_NAV_GRID);
      this.peakZoneRing.position.set(peakPos.x, 0.04, peakPos.z);
    }

    // Onboarding beacon visible only until first cup sold
    if (this.onboardingBeacon) {
      this.onboardingBeacon.visible = state.stats.totalCupsSold === 0;
    }

    // Satpol-X red alert ring
    if (this.satpolAlertRing) {
      if (state.activeAlert) {
        const pos = cellToWorld(
          DISTRICT_MAP.zones[state.activeAlert.zoneId].serviceCell,
          DEFAULT_NAV_GRID,
        );
        this.satpolAlertRing.position.set(pos.x, 0.06, pos.z);
        this.satpolAlertRing.visible = true;
      } else {
        this.satpolAlertRing.visible = false;
      }
    }

    // Weather visuals (sky + directional tint + rain particles)
    if (state.weather === 'RAIN') {
      this.scene.background = new THREE.Color('#94a3b8');
      if (this.dirLight) this.dirLight.intensity = 0.58;
      if (this.rainPoints) this.rainPoints.visible = true;
    } else if (state.weather === 'HOT') {
      this.scene.background = new THREE.Color('#fef3c7');
      if (this.dirLight) this.dirLight.intensity = 1.15;
      if (this.rainPoints) this.rainPoints.visible = false;
    } else {
      this.scene.background = new THREE.Color('#dbeafe');
      if (this.dirLight) this.dirLight.intensity = 0.92;
      if (this.rainPoints) this.rainPoints.visible = false;
    }
  }

  renderFrame(state: GameState): void {
    this.lastState = state;
    if (this.isContextLost || !this.renderer) {
      return;
    }

    const nowMs = performance.now();
    this.fpsAccumFrames += 1;
    const elapsedFpsMs = nowMs - this.fpsAccumStartMs;
    if (elapsedFpsMs >= 500) {
      this.currentFps = Math.round((this.fpsAccumFrames * 1000) / elapsedFpsMs);
      this.fpsAccumFrames = 0;
      this.fpsAccumStartMs = nowMs;
    }

    this.animTimeSec += 0.016;
    this.syncEntities(state);

    // Subtle idle animations
    const pulse = 1 + Math.sin(this.animTimeSec * 4.5) * 0.08;
    if (this.onboardingBeacon?.visible) {
      this.onboardingBeacon.scale.set(pulse, pulse, 1);
    }
    if (this.satpolAlertRing?.visible) {
      const alertPulse = 1 + Math.sin(this.animTimeSec * 9.0) * 0.14;
      this.satpolAlertRing.scale.set(alertPulse, alertPulse, 1);
    }
    if (this.tapMarker?.visible) {
      this.tapMarkerTimerSec -= 0.016;
      if (this.tapMarkerTimerSec <= 0) {
        this.tapMarker.visible = false;
      } else {
        const s = 0.7 + (1 - this.tapMarkerTimerSec / 0.85) * 0.65;
        this.tapMarker.scale.set(s, s, 1);
      }
    }

    // Rain fall update
    if (this.rainPoints?.visible) {
      const attr = this.rainPoints.geometry.getAttribute('position');
      if (attr instanceof THREE.BufferAttribute) {
        for (let i = 0; i < attr.count; i += 1) {
          let y = attr.getY(i) - 0.32;
          if (y < 0.2) y = 12;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }
    }

    // Ambient customer bobbing near active zones
    for (const actor of this.customers) {
      const show =
        actor.zoneId !== 'SHOPHOUSE_INTERIOR' || state.phase === 'PHASE_3_CAFE';
      actor.mesh.visible = show;
      if (show) {
        const base = cellToWorld(DISTRICT_MAP.zones[actor.zoneId].serviceCell, DEFAULT_NAV_GRID);
        const sway = Math.sin(this.animTimeSec * 1.4 + actor.phaseOffset) * 0.55;
        actor.mesh.position.set(base.x + 1.05 + sway, 0, base.z + 0.35);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  getRenderStats(): RenderStats {
    if (!this.renderer) {
      return { fps: 0, drawCalls: 0, triangles: 0 };
    }
    return {
      fps: this.currentFps,
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  simulateContextLost(): void {
    const gl = this.renderer?.getContext();
    const ext = gl?.getExtension('WEBGL_lose_context');
    if (ext) {
      ext.loseContext();
      window.setTimeout(() => {
        ext.restoreContext();
      }, 1_200);
    }
  }

  dispose(): void {
    if (this.contextLostTimer !== null) {
      window.clearTimeout(this.contextLostTimer);
      this.contextLostTimer = null;
    }
    if (this.resizeHandler) {
      window.removeEventListener('resize', this.resizeHandler);
      this.resizeHandler = null;
    }
    if (this.contextLostHandler) {
      this.canvas.removeEventListener('webglcontextlost', this.contextLostHandler);
      this.contextLostHandler = null;
    }
    if (this.contextRestoredHandler) {
      this.canvas.removeEventListener('webglcontextrestored', this.contextRestoredHandler);
      this.contextRestoredHandler = null;
    }
    disposeObject3D(this.scene);
    this.renderer?.dispose();
    this.renderer = null;
  }
}
