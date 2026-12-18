import * as THREE from 'three';
import type { AssetId } from '@contracts/types';

function lambert(color: string | number, opacity = 1): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({
    color,
    transparent: opacity < 1,
    opacity,
  });
}

function createBlobShadow(radiusX: number, radiusZ: number): THREE.Mesh {
  const geo = new THREE.CircleGeometry(1, 14);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(geo, mat);
  shadow.scale.set(radiusX, 1, radiusZ);
  shadow.position.y = 0.02;
  shadow.name = 'blob_shadow';
  return shadow;
}

function makeBox(
  w: number,
  h: number,
  d: number,
  color: string | number,
  x: number,
  y: number,
  z: number,
  name?: string,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  mesh.position.set(x, y, z);
  if (name) {
    mesh.name = name;
  }
  return mesh;
}

/**
 * Single swappable procedural 3D visual factory for V1.
 * Replaced by GLTFLoader (.glb) in V1.2 without touching src/sim/ or src/runtime/.
 */
export function createEntityMesh(
  assetId: AssetId,
  footprintMeters: readonly [number, number, number],
  colorHex: string,
): THREE.Group {
  const [w, h, d] = footprintMeters;
  const group = new THREE.Group();
  group.name = `entity_${assetId}`;

  switch (assetId) {
    case 'STARLING_BIKE': {
      group.add(createBlobShadow(0.72, 0.52));
      // Bicycle chassis & coffee basket
      group.add(makeBox(1.15, 0.38, 0.42, colorHex, 0, 0.42, 0, 'bike_frame'));
      // Hot water thermos + sachet rack on rear
      group.add(makeBox(0.46, 0.62, 0.52, '#f59e0b', -0.26, 0.85, 0, 'thermos_rack'));
      // Barista torso + cap
      group.add(makeBox(0.38, 0.68, 0.36, '#1e3a8a', 0.14, 1.02, 0, 'rider_body'));
      group.add(makeBox(0.32, 0.32, 0.32, '#f8d5b0', 0.14, 1.54, 0, 'rider_head'));
      break;
    }

    case 'EBIKE_PLAYER':
    case 'EBIKE_RIDER': {
      const boxColor = assetId === 'EBIKE_PLAYER' ? '#0d9488' : '#ea580c';
      const bodyColor = assetId === 'EBIKE_PLAYER' ? '#0f766e' : '#9a3412';
      group.add(createBlobShadow(0.82, 0.58));
      group.add(makeBox(1.3, 0.44, 0.5, colorHex, 0, 0.42, 0, 'ebike_chassis'));
      // Chilled coffee cooler box
      group.add(makeBox(0.68, 0.72, 0.66, boxColor, -0.28, 0.92, 0, 'cooler_box'));
      // Rider + helmet
      group.add(makeBox(0.4, 0.68, 0.38, bodyColor, 0.22, 1.04, 0, 'rider_body'));
      group.add(makeBox(0.36, 0.34, 0.36, '#f8fafc', 0.22, 1.56, 0, 'rider_helmet'));
      break;
    }

    case 'CUSTOMER': {
      group.add(createBlobShadow(0.38, 0.38));
      group.add(makeBox(0.42, 0.78, 0.34, colorHex, 0, 0.62, 0, 'customer_torso'));
      group.add(makeBox(0.32, 0.32, 0.32, '#f4cfa8', 0, 1.2, 0, 'customer_head'));
      break;
    }

    case 'OFFICE_BUILDING': {
      group.add(makeBox(w, h, d, colorHex, 0, h / 2, 0, 'office_core'));
      // Warm glass band + lobby awning
      group.add(makeBox(w * 0.94, h * 0.45, d + 0.08, '#93c5fd', 0, h * 0.58, 0, 'office_windows'));
      group.add(makeBox(w * 0.6, 0.22, 1.1, '#1e40af', 0, 1.7, d / 2 + 0.5, 'office_awning'));
      break;
    }

    case 'PARK_KIOSK': {
      // Canteen pavilion counter + pitched green roof
      group.add(makeBox(w * 0.82, h * 0.52, d * 0.72, '#fef3c7', 0, h * 0.26, 0, 'kiosk_base'));
      group.add(makeBox(w, h * 0.24, d, colorHex, 0, h * 0.82, 0, 'kiosk_roof'));
      break;
    }

    case 'BUS_SHELTER': {
      group.add(makeBox(w * 0.9, h * 0.65, 0.22, '#cbd5e1', 0, h * 0.35, -d * 0.3, 'shelter_back'));
      group.add(makeBox(w, 0.24, d, colorHex, 0, h * 0.88, 0, 'shelter_canopy'));
      break;
    }

    case 'WHOLESALE_DEPOT': {
      group.add(makeBox(w, h * 0.84, d, colorHex, 0, h * 0.42, 0, 'depot_body'));
      group.add(makeBox(w * 0.96, 0.45, d * 0.22, '#facc15', 0, h * 0.72, -d / 2 - 0.04, 'depot_sign'));
      group.add(makeBox(w * 0.85, 0.25, 0.85, '#1d4ed8', 0, h * 0.58, -d / 2 - 0.42, 'depot_awning'));
      break;
    }

    case 'COMPETITOR_BUILDING': {
      group.add(makeBox(w, h, d, colorHex, 0, h / 2, 0, 'competitor_body'));
      group.add(makeBox(w * 0.85, 0.55, 0.14, '#fef08a', 0, h * 0.74, -d / 2 - 0.06, 'competitor_banner'));
      break;
    }

    case 'SHOPHOUSE_BUILDING': {
      // Interior warm tile floor slab (always visible)
      group.add(makeBox(w - 0.2, 0.14, d - 0.2, '#f5e6cc', 0, 0.07, 0, 'shophouse_floor'));
      // Back, left, and right walls (always visible)
      const wallThick = 0.28;
      group.add(makeBox(w, h * 0.84, wallThick, '#fff7ed', 0, h * 0.42, -d / 2 + wallThick / 2, 'wall_back'));
      group.add(makeBox(wallThick, h * 0.84, d, '#ffedd5', -w / 2 + wallThick / 2, h * 0.42, 0, 'wall_left'));
      group.add(makeBox(wallThick, h * 0.84, d, '#ffedd5', w / 2 - wallThick / 2, h * 0.42, 0, 'wall_right'));

      // Discrete cutaway group hidden automatically when playerZone === 'SHOPHOUSE_INTERIOR'
      const cutawayGroup = new THREE.Group();
      cutawayGroup.name = 'hide_on_interior';
      // Roof slab
      cutawayGroup.add(makeBox(w + 0.3, 0.36, d + 0.3, colorHex, 0, h * 0.88, 0, 'shophouse_roof'));
      // Front facade wall with open doorway gap near col 18
      cutawayGroup.add(makeBox(w * 0.42, h * 0.82, wallThick, '#fed7aa', -w * 0.29, h * 0.41, d / 2 - wallThick / 2, 'front_left'));
      cutawayGroup.add(makeBox(w * 0.4, h * 0.82, wallThick, '#fed7aa', w * 0.3, h * 0.41, d / 2 - wallThick / 2, 'front_right'));
      // Front cafe signage header (toggled color when rented!)
      cutawayGroup.add(makeBox(w * 0.72, 0.56, 0.2, '#7c2d12', 0, h * 0.72, d / 2 + 0.1, 'shophouse_sign'));
      group.add(cutawayGroup);
      break;
    }

    case 'SHOP_COUNTER': {
      group.add(makeBox(w, h, d, colorHex, 0, h / 2, 0, 'bar_counter'));
      // Espresso machine upgrade (hidden until equipmentTier === 'ESPRESSO')
      const espresso = makeBox(0.9, 0.72, 0.55, '#e2e8f0', -w * 0.24, h + 0.36, 0, 'espresso_addon');
      espresso.visible = false;
      group.add(espresso);
      // Snack display upgrade (hidden until hasSnackDisplay === true)
      const snack = makeBox(0.95, 0.56, 0.58, '#fde68a', w * 0.26, h + 0.28, 0, 'snack_addon');
      snack.visible = false;
      group.add(snack);
      break;
    }

    case 'ESPRESSO_MACHINE': {
      group.add(makeBox(w, h, d, colorHex, 0, h / 2, 0, 'espresso_machine'));
      break;
    }

    case 'SNACK_DISPLAY': {
      group.add(makeBox(w, h, d, colorHex, 0, h / 2, 0, 'snack_display'));
      break;
    }

    case 'TREE_PROP': {
      group.add(createBlobShadow(0.75, 0.75));
      group.add(makeBox(0.28, h * 0.45, 0.28, '#78350f', 0, h * 0.22, 0, 'tree_trunk'));
      const canopy = new THREE.Mesh(
        new THREE.DodecahedronGeometry(Math.max(0.65, w * 0.62), 0),
        lambert(colorHex),
      );
      canopy.position.set(0, h * 0.68, 0);
      canopy.name = 'tree_canopy';
      group.add(canopy);
      break;
    }

    case 'SAFE_ALLEY_SIGN': {
      group.add(makeBox(0.14, h * 0.8, 0.14, '#64748b', 0, h * 0.4, 0, 'sign_pole'));
      group.add(makeBox(0.8, 0.45, 0.14, colorHex, 0, h * 0.85, 0, 'sign_board'));
      break;
    }
  }

  return group;
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        for (const mat of obj.material) {
          mat.dispose();
        }
      } else {
        obj.material.dispose();
      }
    }
  });
}
