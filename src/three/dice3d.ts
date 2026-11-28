import * as THREE from 'three';
import { getDiceFaceTexture } from './textures';

export interface Dice3DController {
  group: THREE.Group;
  triggerRoll: (targetValue: number) => void;
  setFaceImmediate: (targetValue: number) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

// Target Euler rotations that put face N facing +Z (toward camera)
// BoxGeometry material order: +X(right)=1, -X(left)=2, +Y(top)=3, -Y(bottom)=4, +Z(front)=6, -Z(back)=5
const FACE_ORIENTATIONS: Record<number, THREE.Euler> = {
  1: new THREE.Euler(0, -Math.PI / 2, 0),
  2: new THREE.Euler(0, Math.PI / 2, 0),
  3: new THREE.Euler(Math.PI / 2, 0, 0),
  4: new THREE.Euler(-Math.PI / 2, 0, 0),
  5: new THREE.Euler(0, Math.PI, 0),
  6: new THREE.Euler(0, 0, 0),
};

export function createArcadeDice3D(maxAnisotropy: number, size = 1.55): Dice3DController {
  const group = new THREE.Group();
  const diceMeshGroup = new THREE.Group();
  group.add(diceMeshGroup);

  const faceValues = [1, 2, 3, 4, 5, 6];
  const materials = faceValues.map((val) => {
    const tex = getDiceFaceTexture(val, maxAnisotropy);
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.22,
      metalness: 0.35,
      emissive: new THREE.Color(val === 6 ? 0xff8a24 : 0x00e5ff),
      emissiveMap: tex,
      emissiveIntensity: val === 6 ? 0.55 : 0.25,
    });
  });

  const coreGeo = new THREE.BoxGeometry(size, size, size);
  const coreMesh = new THREE.Mesh(coreGeo, materials);
  coreMesh.castShadow = true;
  coreMesh.receiveShadow = true;
  diceMeshGroup.add(coreMesh);

  // Neon metallic edge frame for multi-part depth
  const edgesGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(size * 1.015, size * 1.015, size * 1.015));
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.85 });
  const wireframe = new THREE.LineSegments(edgesGeo, edgeMat);
  diceMeshGroup.add(wireframe);

  // Corner bumper spheres (8 parts)
  const cornerGeo = new THREE.SphereGeometry(size * 0.085, 12, 12);
  const cornerMat = new THREE.MeshStandardMaterial({
    color: 0x9b5cff,
    roughness: 0.2,
    metalness: 0.8,
    emissive: 0x9b5cff,
    emissiveIntensity: 0.35,
  });
  const half = size * 0.5;
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(cornerGeo, cornerMat);
        corner.position.set(sx * half, sy * half, sz * half);
        diceMeshGroup.add(corner);
      }
    }
  }

  let rolling = false;
  let rollTime = 0;
  const rollDuration = 0.88;
  const startQuat = new THREE.Quaternion();
  const targetQuat = new THREE.Quaternion().setFromEuler(FACE_ORIENTATIONS[6]);
  let spinAxis = new THREE.Vector3(1, 1.3, 0.7).normalize();
  let lastLandedValue = 6;
  let sixGlowTimer = 0;

  const tempQuat = new THREE.Quaternion();

  const setFaceImmediate = (targetValue: number) => {
    const euler = FACE_ORIENTATIONS[targetValue] || FACE_ORIENTATIONS[6];
    targetQuat.setFromEuler(euler);
    diceMeshGroup.quaternion.copy(targetQuat);
    rolling = false;
    lastLandedValue = targetValue;
  };

  const triggerRoll = (targetValue: number) => {
    const euler = FACE_ORIENTATIONS[targetValue] || FACE_ORIENTATIONS[6];
    targetQuat.setFromEuler(euler);
    startQuat.copy(diceMeshGroup.quaternion);
    spinAxis = new THREE.Vector3(
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
      Math.random() * 2 - 1
    ).normalize();
    if (spinAxis.lengthSq() < 0.01) spinAxis.set(1, 1, 0).normalize();
    rolling = true;
    rollTime = 0;
    lastLandedValue = targetValue;
    if (targetValue === 6) {
      sixGlowTimer = 1.6;
    }
  };

  const update = (dt: number, elapsed: number) => {
    if (rolling) {
      rollTime += dt;
      const t = Math.min(rollTime / rollDuration, 1);
      // Ease out cubic
      const eased = 1 - Math.pow(1 - t, 3);
      // Bounce arc on Y
      const bounce = Math.sin(t * Math.PI) * 0.85;
      diceMeshGroup.position.y = bounce;

      if (t < 0.72) {
        const spinProgress = t / 0.72;
        const spinAngle = spinProgress * Math.PI * 5.2;
        tempQuat.setFromAxisAngle(spinAxis, spinAngle);
        diceMeshGroup.quaternion.copy(startQuat).multiply(tempQuat);
      } else {
        const settleT = (t - 0.72) / 0.28;
        const smoothSettle = 1 - Math.pow(1 - settleT, 2);
        diceMeshGroup.quaternion.slerp(targetQuat, Math.min(1, smoothSettle * 0.45 + 0.15));
      }

      const scalePulse = 1 + Math.sin(eased * Math.PI) * 0.14;
      diceMeshGroup.scale.setScalar(scalePulse);

      if (t >= 1) {
        rolling = false;
        diceMeshGroup.quaternion.copy(targetQuat);
        diceMeshGroup.position.y = 0;
        diceMeshGroup.scale.setScalar(1);
      }
    } else {
      // Gentle arcade hover bob
      diceMeshGroup.position.y = Math.sin(elapsed * 2.4) * 0.09;
      if (sixGlowTimer > 0) {
        sixGlowTimer = Math.max(0, sixGlowTimer - dt);
        edgeMat.color.setHex(0xff8a24);
        const pulse = 1 + Math.sin(elapsed * 14) * 0.04;
        diceMeshGroup.scale.setScalar(pulse);
      } else {
        edgeMat.color.setHex(lastLandedValue === 6 ? 0xff8a24 : 0x00e5ff);
        diceMeshGroup.scale.setScalar(1);
      }
    }
  };

  const dispose = () => {
    coreGeo.dispose();
    edgesGeo.dispose();
    cornerGeo.dispose();
    edgeMat.dispose();
    cornerMat.dispose();
    materials.forEach((m) => m.dispose());
  };

  setFaceImmediate(6);

  return { group, triggerRoll, setFaceImmediate, update, dispose };
}
