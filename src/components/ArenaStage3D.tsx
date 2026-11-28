import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CHARACTERS, type RoomState } from '../shared/gameTypes';
import {
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createStudioRenderer,
  detectSoftwareWebGL,
} from '../three/materials';
import { createArcadeDice3D, type Dice3DController } from '../three/dice3d';
import { createModularAnimeCharacter, type ModularAnimeCharacter3D } from '../three/animeCharacters';

interface ArenaStage3DProps {
  room: RoomState;
  localPlayerId: string;
  canSelectTarget: boolean;
  selectedTargetId: string | null;
  onSelectTarget: (targetId: string) => void;
}

interface PaintballShot {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  progress: number;
  duration: number;
  color: THREE.Color;
}

interface SplatParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export function ArenaStage3D({
  room,
  localPlayerId,
  canSelectTarget,
  selectedTargetId,
  onSelectTarget,
}: ArenaStage3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<RoomState>(room);
  const localIdRef = useRef<string>(localPlayerId);
  const canTargetRef = useRef<boolean>(canSelectTarget);
  const selectedTargetRef = useRef<string | null>(selectedTargetId);
  const onSelectTargetRef = useRef(onSelectTarget);

  roomRef.current = room;
  localIdRef.current = localPlayerId;
  canTargetRef.current = canSelectTarget;
  selectedTargetRef.current = selectedTargetId;
  onSelectTargetRef.current = onSelectTarget;

  const syncStateRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncStateRef.current?.();
  }, [room, canSelectTarget, selectedTargetId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = createStudioRenderer(container, isSoftwareGl);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080b1f, 0.032);
    const envTex = applyStudioEnvironment(renderer, scene);
    addStudioLighting(scene, isSoftwareGl);

    const camera = new THREE.PerspectiveCamera(
      45,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.1,
      80
    );
    camera.position.set(0, 6.2, 10.2);
    camera.lookAt(0, 1.1, 0);

    // Arena base floor
    const arenaGeo = new THREE.CylinderGeometry(7.2, 7.6, 0.35, 56);
    const arenaMat = new THREE.MeshStandardMaterial({
      color: 0x0c1130,
      roughness: 0.4,
      metalness: 0.6,
    });
    const arenaFloor = new THREE.Mesh(arenaGeo, arenaMat);
    arenaFloor.position.y = -0.175;
    arenaFloor.receiveShadow = true;
    scene.add(arenaFloor);

    // Neon floor rings (with polygonOffset to avoid Z-fighting)
    const outerRingGeo = new THREE.RingGeometry(6.6, 6.82, 56);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.015;
    scene.add(outerRing);

    const innerRingGeo = new THREE.RingGeometry(1.9, 2.05, 48);
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0x9b5cff,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.015;
    scene.add(innerRing);

    // Central glowing holo-pedestal for the 3D dice
    const centerPedGeo = new THREE.CylinderGeometry(1.1, 1.35, 0.25, 24);
    const centerPedMat = new THREE.MeshStandardMaterial({
      color: 0x151d4a,
      roughness: 0.25,
      metalness: 0.75,
    });
    const centerPed = new THREE.Mesh(centerPedGeo, centerPedMat);
    centerPed.position.y = 0.125;
    scene.add(centerPed);

    const dice: Dice3DController = createArcadeDice3D(maxAniso, 1.32);
    dice.group.position.set(0, 1.65, 0);
    scene.add(dice.group);

    // Active turn spotlight beam
    const turnSpotGeo = new THREE.CylinderGeometry(0.85, 1.15, 3.8, 24, 1, true);
    const turnSpotMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const turnBeam = new THREE.Mesh(turnSpotGeo, turnSpotMat);
    turnBeam.position.y = 1.9;
    turnBeam.visible = false;
    scene.add(turnBeam);

    // Actor registry keyed by playerId
    const actorMap = new Map<
      string,
      {
        controller: ModularAnimeCharacter3D;
        characterId: string;
        hitBox: THREE.Mesh;
        padMesh: THREE.Mesh;
        padMat: THREE.MeshBasicMaterial;
      }
    >();

    const hitBoxGeo = new THREE.CylinderGeometry(0.7, 0.7, 2.3, 10);
    const hitBoxMat = new THREE.MeshBasicMaterial({ visible: false });
    const padGeo = new THREE.RingGeometry(0.75, 0.92, 28);

    const activeShots: PaintballShot[] = [];
    const activeSplats: SplatParticle[] = [];
    const projectileGeo = new THREE.SphereGeometry(0.18, 12, 12);
    const splatGeo = new THREE.SphereGeometry(0.09, 8, 8);

    let lastRollSeq = -1;
    let lastBlastSeq = -1;

    const spawnSplatter = (pos: THREE.Vector3, colorHex: string) => {
      const col = new THREE.Color(colorHex);
      for (let i = 0; i < 14; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 1 });
        const mesh = new THREE.Mesh(splatGeo, mat);
        mesh.position.copy(pos);
        scene.add(mesh);
        activeSplats.push({
          mesh,
          vel: new THREE.Vector3(
            (Math.random() - 0.5) * 6.5,
            Math.random() * 4.5 + 1.2,
            (Math.random() - 0.5) * 6.5
          ),
          life: 0,
          maxLife: 0.65 + Math.random() * 0.25,
        });
      }
    };

    const _startVec = new THREE.Vector3();
    const _endVec = new THREE.Vector3();

    const syncFromRoom = () => {
      const r = roomRef.current;
      const presentIds = new Set(r.players.map((p) => p.id));

      // Remove departed players
      for (const [pid, entry] of actorMap.entries()) {
        if (!presentIds.has(pid)) {
          scene.remove(entry.controller.root);
          scene.remove(entry.padMesh);
          entry.controller.dispose();
          entry.padMat.dispose();
          actorMap.delete(pid);
        }
      }

      const count = Math.max(1, r.players.length);
      const radius = count <= 2 ? 3.5 : 4.6;

      r.players.forEach((player, idx) => {
        let entry = actorMap.get(player.id);
        if (!entry || entry.characterId !== player.characterId) {
          if (entry) {
            scene.remove(entry.controller.root);
            scene.remove(entry.padMesh);
            entry.controller.dispose();
            entry.padMat.dispose();
          }
          const def = CHARACTERS.find((c) => c.id === player.characterId) || CHARACTERS[0];
          const controller = createModularAnimeCharacter(def, maxAniso, player.partsUnlocked);

          const hitBox = new THREE.Mesh(hitBoxGeo, hitBoxMat);
          hitBox.position.y = 1.15;
          hitBox.userData.playerId = player.id;
          hitBox.layers.set(1);
          controller.root.add(hitBox);

          const padMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(def.primaryColor),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.55,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -1,
          });
          const padMesh = new THREE.Mesh(padGeo, padMat);
          padMesh.rotation.x = -Math.PI / 2;
          scene.add(padMesh);
          scene.add(controller.root);

          entry = {
            controller,
            characterId: player.characterId,
            hitBox,
            padMesh,
            padMat,
          };
          actorMap.set(player.id, entry);
        }

        // Position players evenly in an open semi-circle/circle facing inward
        const angle = (idx / count) * Math.PI * 2 + Math.PI * 0.5;
        const px = Math.cos(angle) * radius;
        const pz = Math.sin(angle) * radius;
        entry.controller.root.position.set(px, 0, pz);
        entry.controller.root.lookAt(0, 0, 0);
        entry.padMesh.position.set(px, 0.02, pz);

        entry.controller.setAssemblyStage(player.partsUnlocked);
        entry.controller.setEliminated(player.eliminated);

        const isSelectedTarget = selectedTargetRef.current === player.id;
        const isCurrentTurn = r.currentTurnPlayerId === player.id;
        const isTargetable =
          canTargetRef.current && player.id !== localIdRef.current && !player.eliminated;

        entry.controller.setHighlighted(isSelectedTarget || isCurrentTurn || isTargetable);
        entry.padMat.opacity = player.eliminated ? 0.12 : isCurrentTurn ? 0.95 : 0.45;
      });

      // Position active turn light beam
      if (r.currentTurnPlayerId && actorMap.has(r.currentTurnPlayerId)) {
        const activeEntry = actorMap.get(r.currentTurnPlayerId)!;
        turnBeam.visible = true;
        turnBeam.position.x = activeEntry.controller.root.position.x;
        turnBeam.position.z = activeEntry.controller.root.position.z;
      } else {
        turnBeam.visible = false;
      }

      // Trigger dice roll animation if a new roll arrived
      if (r.lastRoll && r.lastRoll.seq !== lastRollSeq) {
        lastRollSeq = r.lastRoll.seq;
        dice.triggerRoll(r.lastRoll.value);
        if (r.lastRoll.unlockedPart && actorMap.has(r.lastRoll.playerId)) {
          actorMap.get(r.lastRoll.playerId)!.controller.triggerJumpCelebrate();
        }
      }

      // Trigger paintball projectile if a new blast arrived
      if (r.lastBlast && r.lastBlast.seq !== lastBlastSeq) {
        lastBlastSeq = r.lastBlast.seq;
        const shooterEntry = actorMap.get(r.lastBlast.shooterId);
        const targetEntry = actorMap.get(r.lastBlast.targetId);
        if (shooterEntry && targetEntry) {
          shooterEntry.controller.getWorldBlasterMuzzle(_startVec);
          targetEntry.controller.getWorldAimPosition(_endVec);
          const col = new THREE.Color(r.lastBlast.color);
          const projMat = new THREE.MeshStandardMaterial({
            color: col,
            emissive: col,
            emissiveIntensity: 0.9,
            roughness: 0.15,
          });
          const mesh = new THREE.Mesh(projectileGeo, projMat);
          mesh.position.copy(_startVec);
          scene.add(mesh);
          activeShots.push({
            mesh,
            start: _startVec.clone(),
            end: _endVec.clone(),
            progress: 0,
            duration: 0.34,
            color: col,
          });
          targetEntry.controller.triggerHitFlash();
        }
      }
    };

    syncStateRef.current = syncFromRoom;
    syncFromRoom();

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycaster on dedicated layer 1 for clicking opponents directly in 3D
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();

    const handlePointerDown = (e: PointerEvent) => {
      if (!canTargetRef.current) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(scene.children, true);
      for (const hit of hits) {
        const pid = hit.object.userData.playerId as string | undefined;
        if (pid && pid !== localIdRef.current) {
          const targetPlayer = roomRef.current.players.find((p) => p.id === pid);
          if (targetPlayer && !targetPlayer.eliminated) {
            onSelectTargetRef.current(pid);
            break;
          }
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 600;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const _arcPos = new THREE.Vector3();

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      dice.update(dt, elapsed);
      for (const entry of actorMap.values()) {
        entry.controller.update(dt, elapsed);
      }

      // Animate paintball projectiles
      for (let i = activeShots.length - 1; i >= 0; i--) {
        const shot = activeShots[i];
        shot.progress += dt / shot.duration;
        const t = Math.min(1, shot.progress);
        _arcPos.lerpVectors(shot.start, shot.end, t);
        _arcPos.y += Math.sin(t * Math.PI) * 0.9;
        shot.mesh.position.copy(_arcPos);
        if (t >= 1) {
          spawnSplatter(shot.end, `#${shot.color.getHexString()}`);
          scene.remove(shot.mesh);
          (shot.mesh.material as THREE.Material).dispose();
          activeShots.splice(i, 1);
        }
      }

      // Animate paintball splatter particles
      for (let i = activeSplats.length - 1; i >= 0; i--) {
        const p = activeSplats[i];
        p.life += dt;
        p.vel.y -= 9.5 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = alpha;
        p.mesh.scale.setScalar(Math.max(0.1, alpha));
        if (p.life >= p.maxLife) {
          scene.remove(p.mesh);
          (p.mesh.material as THREE.Material).dispose();
          activeSplats.splice(i, 1);
        }
      }

      // Subtle arena orbit camera motion
      camera.position.x = Math.sin(elapsed * 0.18) * 0.7;
      camera.lookAt(0, 1.15, 0);

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(renderer, tick, (id) => {
          frameId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      syncStateRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);

      for (const entry of actorMap.values()) {
        entry.controller.dispose();
        entry.padMat.dispose();
      }
      actorMap.clear();
      for (const s of activeShots) {
        (s.mesh.material as THREE.Material).dispose();
      }
      for (const sp of activeSplats) {
        (sp.mesh.material as THREE.Material).dispose();
      }

      dice.dispose();
      arenaGeo.dispose();
      arenaMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      innerRingGeo.dispose();
      innerRingMat.dispose();
      centerPedGeo.dispose();
      centerPedMat.dispose();
      turnSpotGeo.dispose();
      turnSpotMat.dispose();
      hitBoxGeo.dispose();
      hitBoxMat.dispose();
      padGeo.dispose();
      projectileGeo.dispose();
      splatGeo.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className={`w-full h-full select-none ${canSelectTarget ? 'cursor-crosshair' : 'cursor-default'}`}
    />
  );
}
