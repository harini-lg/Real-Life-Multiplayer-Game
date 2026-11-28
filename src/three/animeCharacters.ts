import * as THREE from 'three';
import type { CharacterDefinition } from '../shared/gameTypes';
import { getAnimeFaceTexture, getContactShadowTexture } from './textures';

export interface ModularAnimeCharacter3D {
  root: THREE.Group;
  setAssemblyStage: (stage: number) => void;
  setHighlighted: (highlighted: boolean) => void;
  setEliminated: (eliminated: boolean) => void;
  triggerHitFlash: () => void;
  triggerJumpCelebrate: () => void;
  getWorldAimPosition: (target: THREE.Vector3) => THREE.Vector3;
  getWorldBlasterMuzzle: (target: THREE.Vector3) => THREE.Vector3;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function createModularAnimeCharacter(
  char: CharacterDefinition,
  maxAnisotropy: number,
  initialStage = 6
): ModularAnimeCharacter3D {
  const root = new THREE.Group();
  const actorBody = new THREE.Group();
  root.add(actorBody);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Contact shadow grounded at y = 0.01
  const shadowGeo = trackGeo(new THREE.PlaneGeometry(1.45, 1.45));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.01;
  root.add(shadowPlane);

  // Selection ring beneath feet
  const ringGeo = trackGeo(new THREE.RingGeometry(0.62, 0.74, 32));
  const ringMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(char.primaryColor),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
    })
  );
  const selectRing = new THREE.Mesh(ringGeo, ringMat);
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.025;
  root.add(selectRing);

  // Shared PBR material palette for consistent 3D anime look
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(char.skinColor),
      roughness: 0.55,
      metalness: 0.02,
    })
  );
  const primaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(char.primaryColor),
      roughness: 0.25,
      metalness: 0.45,
      emissive: new THREE.Color(char.primaryColor),
      emissiveIntensity: 0.18,
    })
  );
  const suitMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(char.secondaryColor),
      roughness: 0.6,
      metalness: 0.15,
    })
  );
  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(char.accentColor),
      roughness: 0.28,
      metalness: 0.55,
      emissive: new THREE.Color(char.accentColor),
      emissiveIntensity: 0.25,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(char.hairColor),
      roughness: 0.35,
      metalness: 0.2,
    })
  );
  const whiteTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.3,
      metalness: 0.2,
    })
  );

  // Holographic blueprint silhouette (visible when partsUnlocked < 6)
  const silhouetteGroup = new THREE.Group();
  const holoMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      wireframe: true,
      transparent: true,
      opacity: 0.18,
    })
  );
  const holoHead = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.36, 12, 10)), holoMat);
  holoHead.position.y = 1.62;
  const holoBody = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.56, 10)), holoMat);
  holoBody.position.y = 0.96;
  const holoLegs = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.62, 0.24)), holoMat);
  holoLegs.position.y = 0.34;
  silhouetteGroup.add(holoHead, holoBody, holoLegs);
  actorBody.add(silhouetteGroup);

  // ==============================================================
  // PART 1: ANIME HEAD (y center ~ 1.62)
  // ==============================================================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.62, 0);

  // Sculpted anime head
  const headSphere = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.37, 24, 20)), skinMat);
  headSphere.scale.set(1.04, 0.98, 0.95);
  headSphere.castShadow = true;
  headGroup.add(headSphere);

  // Front expressive anime face plate curved nicely over front of head
  const faceMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: getAnimeFaceTexture(char, maxAnisotropy),
      roughness: 0.45,
      metalness: 0.02,
    })
  );
  const faceCap = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.373, 24, 20, Math.PI * 0.22, Math.PI * 0.56, Math.PI * 0.24, Math.PI * 0.56)),
    faceMat
  );
  faceCap.rotation.y = Math.PI * 0.0; // faces +Z when rotated properly: SphereGeometry phi=0 is +X, so rotate +PI/2? Wait: phi=PI/2 is +Z!
  // Let's orient faceCap cleanly using rotation.y = 0 on phi [PI*0.22 .. PI*0.78]
  faceCap.geometry.dispose();
  const alignedFaceGeo = trackGeo(
    new THREE.SphereGeometry(0.373, 24, 20, Math.PI * 0.16, Math.PI * 0.68, Math.PI * 0.22, Math.PI * 0.62)
  );
  const faceMesh = new THREE.Mesh(alignedFaceGeo, faceMat);
  // In Three.js SphereGeometry, phi=0 is +X, phi=PI/2 is +Z! Wait: x = -r * cos(phi) * sin(theta), z = r * sin(phi) * sin(theta).
  // So phi = PI/2 has x=0, z=+r! Wait: phiStart = 0.16*PI, phiLength = 0.68*PI centers at phi = 0.5*PI (+Z)!
  faceMesh.scale.set(1.04, 0.98, 0.95);
  headGroup.add(faceMesh);

  // Back hair crown
  const hairCrown = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.405, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    hairMat
  );
  hairCrown.position.set(0, 0.03, -0.02);
  hairCrown.rotation.x = -0.22;
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  // Anime front bangs (3 sculpted spikes)
  const bangGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.28, 8));
  for (let i = -1; i <= 1; i++) {
    const bang = new THREE.Mesh(bangGeo, hairMat);
    bang.position.set(i * 0.13, 0.22, 0.31 - Math.abs(i) * 0.03);
    bang.rotation.set(Math.PI * 0.78, 0, i * -0.22);
    headGroup.add(bang);
  }

  // Character-specific anime hair & signature accessory
  if (char.id === 'nova') {
    // Cyber twin-crests & glowing visor
    for (const side of [-1, 1]) {
      const crest = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.11, 0.48, 8)), hairMat);
      crest.position.set(side * 0.34, 0.26, -0.06);
      crest.rotation.z = side * -0.75;
      headGroup.add(crest);
    }
    const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.12, 0.24)), primaryMat);
    visor.position.set(0, 0.14, 0.24);
    headGroup.add(visor);
  } else if (char.id === 'blaze') {
    // Spiky flame hair + bandana
    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.1, 0.36, 7)), hairMat);
      const angle = (i - 2) * 0.38;
      spike.position.set(Math.sin(angle) * 0.26, 0.36, Math.cos(angle) * -0.08);
      spike.rotation.z = -angle * 0.9;
      spike.rotation.x = -0.3;
      headGroup.add(spike);
    }
    const band = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.38, 0.045, 8, 24)), primaryMat);
    band.rotation.x = Math.PI / 2 - 0.15;
    band.position.y = 0.16;
    headGroup.add(band);
  } else if (char.id === 'volt') {
    // Glowing cat-ear headphones
    const arc = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.41, 0.035, 8, 24, Math.PI)), accentMat);
    arc.position.y = 0.05;
    headGroup.add(arc);
    for (const side of [-1, 1]) {
      const cup = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16)), primaryMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.4, 0.02, 0);
      headGroup.add(cup);
      const ear = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.08, 0.18, 4)), primaryMat);
      ear.position.set(side * 0.26, 0.42, 0);
      ear.rotation.z = side * -0.35;
      headGroup.add(ear);
    }
  } else if (char.id === 'echo') {
    // Starlight bob + holo goggles on forehead
    for (const side of [-1, 1]) {
      const bob = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.18, 12, 12)), hairMat);
      bob.scale.set(0.75, 1.4, 0.85);
      bob.position.set(side * 0.34, -0.05, -0.04);
      headGroup.add(bob);
      const lens = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.07, 16)), accentMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(side * 0.14, 0.24, 0.29);
      headGroup.add(lens);
    }
  } else if (char.id === 'crimson') {
    // Swept ronin hair + scarf collar
    const topSweep = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.45, 8)), hairMat);
    topSweep.position.set(0.08, 0.34, -0.1);
    topSweep.rotation.z = -0.6;
    topSweep.rotation.x = -0.4;
    headGroup.add(topSweep);
    const scarf = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.25, 0.075, 10, 20)), primaryMat);
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = -0.33;
    headGroup.add(scarf);
  } else {
    // Jade high ponytail
    const ponytail = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.56, 10)), hairMat);
    ponytail.position.set(0, 0.16, -0.42);
    ponytail.rotation.x = -Math.PI * 0.65;
    headGroup.add(ponytail);
    const mask = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.36, 0.14, 0.14)), primaryMat);
    mask.position.set(0, -0.12, 0.3);
    headGroup.add(mask);
  }

  actorBody.add(headGroup);

  // ==============================================================
  // PART 2: UPPER BODY & JACKET (y center ~ 0.96)
  // ==============================================================
  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(0, 0.96, 0);

  const torso = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.52, 16)), suitMat);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Stylish collar & chest armor plate
  const chestPlate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.26, 0.26)), primaryMat);
  chestPlate.position.set(0, 0.08, 0.06);
  chestPlate.castShadow = true;
  bodyGroup.add(chestPlate);

  // Glowing chest core emblem
  const coreGem = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.085, 0)), accentMat);
  coreGem.position.set(0, 0.08, 0.2);
  bodyGroup.add(coreGem);

  // Waist belt
  const belt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 16)), whiteTrimMat);
  belt.position.set(0, -0.22, 0);
  bodyGroup.add(belt);

  actorBody.add(bodyGroup);

  // ==============================================================
  // PART 3: FIRST ARM (Left Arm)
  // ==============================================================
  const leftArmGroup = new THREE.Group();
  leftArmGroup.position.set(-0.31, 1.12, 0);

  const leftShoulder = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 12, 12)), primaryMat);
  leftArmGroup.add(leftShoulder);

  const leftSleeve = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.075, 0.34, 12)), suitMat);
  leftSleeve.position.set(-0.04, -0.18, 0.02);
  leftSleeve.rotation.z = -0.18;
  leftSleeve.castShadow = true;
  leftArmGroup.add(leftSleeve);

  const leftGauntlet = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.095, 12, 12)), whiteTrimMat);
  leftGauntlet.position.set(-0.08, -0.37, 0.05);
  leftArmGroup.add(leftGauntlet);

  actorBody.add(leftArmGroup);

  // ==============================================================
  // PART 4: CYBER LEGS & BOOTS (grounded at y = 0)
  // ==============================================================
  const legsGroup = new THREE.Group();
  legsGroup.position.set(0, 0, 0);

  const pelvis = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.2, 0.17, 0.14, 14)), suitMat);
  pelvis.position.set(0, 0.65, 0);
  legsGroup.add(pelvis);

  for (const side of [-1, 1]) {
    const legCol = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.075, 0.44, 12)), suitMat);
    legCol.position.set(side * 0.13, 0.38, 0);
    legCol.castShadow = true;
    legsGroup.add(legCol);

    const kneePad = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.13, 0.11, 0.14)), primaryMat);
    kneePad.position.set(side * 0.13, 0.36, 0.04);
    legsGroup.add(kneePad);

    // Chunky futuristic sneaker resting cleanly on y = 0
    const bootUpper = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.17, 0.16, 0.27)), whiteTrimMat);
    bootUpper.position.set(side * 0.14, 0.09, 0.04);
    bootUpper.castShadow = true;
    legsGroup.add(bootUpper);

    const bootSole = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.185, 0.04, 0.29)), primaryMat);
    bootSole.position.set(side * 0.14, 0.02, 0.04);
    legsGroup.add(bootSole);
  }

  actorBody.add(legsGroup);

  // ==============================================================
  // PART 5: SECOND ARM + TOY PAINTBALL BLASTER
  // ==============================================================
  const rightArmBlasterGroup = new THREE.Group();
  rightArmBlasterGroup.position.set(0.31, 1.12, 0);

  const rightShoulder = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 12, 12)), primaryMat);
  rightArmBlasterGroup.add(rightShoulder);

  const rightArm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.075, 0.34, 12)), suitMat);
  rightArm.position.set(0.05, -0.1, 0.16);
  rightArm.rotation.x = Math.PI * 0.36;
  rightArm.castShadow = true;
  rightArmBlasterGroup.add(rightArm);

  const rightGlove = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 12, 12)), whiteTrimMat);
  rightGlove.position.set(0.07, -0.18, 0.32);
  rightArmBlasterGroup.add(rightGlove);

  // Colorful futuristic toy paintball blaster
  const blasterGroup = new THREE.Group();
  blasterGroup.position.set(0.08, -0.15, 0.44);

  const blasterMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(char.blasterColor),
      roughness: 0.2,
      metalness: 0.5,
      emissive: new THREE.Color(char.blasterColor),
      emissiveIntensity: 0.3,
    })
  );
  const blasterBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.16, 0.18, 0.42)), whiteTrimMat);
  blasterBody.castShadow = true;
  blasterGroup.add(blasterBody);

  const barrel = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.065, 0.08, 0.24, 14)), blasterMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, 0.26);
  blasterGroup.add(barrel);

  const muzzleTip = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.065, 0.02, 8, 16)), accentMat);
  muzzleTip.position.set(0, 0.02, 0.38);
  blasterGroup.add(muzzleTip);

  const grip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.09, 0.16, 0.1)), suitMat);
  grip.position.set(0, -0.14, -0.06);
  grip.rotation.x = -0.25;
  blasterGroup.add(grip);

  rightArmBlasterGroup.add(blasterGroup);
  actorBody.add(rightArmBlasterGroup);

  // ==============================================================
  // PART 6: PAINTBALL AMMO HOPPER + ORBITING PAINTBALL ORBS
  // ==============================================================
  const ammoGroup = new THREE.Group();
  ammoGroup.position.set(0.39, 0.97, 0.44);

  const hopperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(char.blasterColor),
      roughness: 0.15,
      metalness: 0.2,
      emissive: new THREE.Color(char.blasterColor),
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.92,
    })
  );
  const hopperOrb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.12, 16, 14)), hopperMat);
  hopperOrb.position.set(0, 0.16, -0.02);
  ammoGroup.add(hopperOrb);

  const orbitOrbs: THREE.Mesh[] = [];
  const orbColors = [0x00e5ff, 0xff8a24, 0x9b5cff];
  for (let i = 0; i < 3; i++) {
    const orbMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: orbColors[i],
        emissive: orbColors[i],
        emissiveIntensity: 0.7,
        roughness: 0.15,
      })
    );
    const orb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 12, 10)), orbMat);
    ammoGroup.add(orb);
    orbitOrbs.push(orb);
  }
  actorBody.add(ammoGroup);

  // ==============================================================
  // MODULAR ASSEMBLY STATE & ANIMATION
  // ==============================================================
  const parts = [
    { group: headGroup, targetY: 1.62 },
    { group: bodyGroup, targetY: 0.96 },
    { group: leftArmGroup, targetY: 1.12 },
    { group: legsGroup, targetY: 0 },
    { group: rightArmBlasterGroup, targetY: 1.12 },
    { group: ammoGroup, targetY: 0.97 },
  ];
  const partScales: number[] = parts.map((_, idx) => (idx < initialStage ? 1 : 0.001));
  let currentStage = initialStage;
  let isHighlighted = false;
  let isEliminated = false;
  let hitFlashTimer = 0;
  let jumpCelebrateTimer = 0;

  const setAssemblyStage = (stage: number) => {
    currentStage = Math.max(0, Math.min(6, stage));
    silhouetteGroup.visible = currentStage < 6;
    parts.forEach((p, idx) => {
      const unlocked = idx < currentStage;
      if (unlocked && !p.group.visible) {
        p.group.visible = true;
        partScales[idx] = 0.05;
        p.group.position.y = p.targetY + 0.55;
      } else if (!unlocked) {
        p.group.visible = false;
        partScales[idx] = 0.001;
      }
    });
  };

  setAssemblyStage(initialStage);

  const setHighlighted = (highlighted: boolean) => {
    isHighlighted = highlighted;
    ringMat.opacity = highlighted ? 0.9 : 0;
  };

  const setEliminated = (eliminated: boolean) => {
    isEliminated = eliminated;
  };

  const triggerHitFlash = () => {
    hitFlashTimer = 0.45;
  };

  const triggerJumpCelebrate = () => {
    jumpCelebrateTimer = 1.4;
  };

  const getWorldAimPosition = (target: THREE.Vector3) => {
    root.updateMatrixWorld(true);
    return target.set(0, 1.1, 0).applyMatrix4(root.matrixWorld);
  };

  const getWorldBlasterMuzzle = (target: THREE.Vector3) => {
    muzzleTip.updateWorldMatrix(true, false);
    return target.setFromMatrixPosition(muzzleTip.matrixWorld);
  };

  const update = (dt: number, elapsed: number) => {
    // Animate assembly pop-in via exponential damping
    parts.forEach((p, idx) => {
      if (idx < currentStage) {
        p.group.visible = true;
        partScales[idx] = THREE.MathUtils.damp(partScales[idx], 1, 10, dt);
        p.group.scale.setScalar(partScales[idx]);
        p.group.position.y = THREE.MathUtils.damp(p.group.position.y, p.targetY, 9, dt);
      }
    });

    // Orbiting paintball ammo spheres
    if (ammoGroup.visible) {
      orbitOrbs.forEach((orb, idx) => {
        const a = elapsed * 3.2 + (idx * Math.PI * 2) / 3;
        orb.position.set(Math.cos(a) * 0.24, 0.18 + Math.sin(a * 2) * 0.05, Math.sin(a) * 0.24);
      });
    }

    // Idle breathing / bounce / elimination state
    if (isEliminated) {
      actorBody.rotation.x = THREE.MathUtils.damp(actorBody.rotation.x, -Math.PI * 0.45, 7, dt);
      actorBody.position.y = THREE.MathUtils.damp(actorBody.position.y, 0.25, 7, dt);
      actorBody.scale.setScalar(THREE.MathUtils.damp(actorBody.scale.x, 0.78, 7, dt));
    } else {
      actorBody.rotation.x = THREE.MathUtils.damp(actorBody.rotation.x, 0, 8, dt);
      actorBody.scale.setScalar(THREE.MathUtils.damp(actorBody.scale.x, 1, 8, dt));
      if (jumpCelebrateTimer > 0) {
        jumpCelebrateTimer = Math.max(0, jumpCelebrateTimer - dt);
        actorBody.position.y = Math.abs(Math.sin(elapsed * 8)) * 0.35;
        actorBody.rotation.y += dt * 4.5;
      } else {
        actorBody.rotation.y = THREE.MathUtils.damp(actorBody.rotation.y, 0, 6, dt);
        actorBody.position.y = Math.sin(elapsed * 2.5 + char.name.length) * 0.035;
      }
    }

    if (hitFlashTimer > 0) {
      hitFlashTimer = Math.max(0, hitFlashTimer - dt);
      actorBody.position.x = Math.sin(elapsed * 55) * 0.09 * (hitFlashTimer / 0.45);
    } else {
      actorBody.position.x = 0;
    }

    if (isHighlighted && !isEliminated) {
      ringMat.opacity = 0.65 + Math.sin(elapsed * 6) * 0.25;
      selectRing.rotation.z = elapsed * 0.8;
    }
  };

  const dispose = () => {
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
  };

  return {
    root,
    setAssemblyStage,
    setHighlighted,
    setEliminated,
    triggerHitFlash,
    triggerJumpCelebrate,
    getWorldAimPosition,
    getWorldBlasterMuzzle,
    update,
    dispose,
  };
}
