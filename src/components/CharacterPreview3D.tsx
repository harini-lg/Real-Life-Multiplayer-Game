import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CHARACTERS, type CharacterId } from '../shared/gameTypes';
import {
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createStudioRenderer,
  detectSoftwareWebGL,
} from '../three/materials';
import { createModularAnimeCharacter, type ModularAnimeCharacter3D } from '../three/animeCharacters';

interface CharacterPreview3DProps {
  characterId: CharacterId;
  celebrate?: boolean;
  partsUnlocked?: number;
}

export function CharacterPreview3D({
  characterId,
  celebrate = false,
  partsUnlocked = 6,
}: CharacterPreview3DProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const characterIdRef = useRef<CharacterId>(characterId);
  const celebrateRef = useRef<boolean>(celebrate);
  const partsRef = useRef<number>(partsUnlocked);
  const swapRef = useRef<((id: CharacterId, stage: number) => void) | null>(null);

  characterIdRef.current = characterId;
  celebrateRef.current = celebrate;
  partsRef.current = partsUnlocked;

  useEffect(() => {
    if (swapRef.current) {
      swapRef.current(characterId, partsUnlocked);
    }
  }, [characterId, partsUnlocked]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = createStudioRenderer(container, isSoftwareGl);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    const envTex = applyStudioEnvironment(renderer, scene);
    addStudioLighting(scene, isSoftwareGl);

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 320) / (container.clientHeight || 320),
      0.1,
      40
    );
    camera.position.set(0, 1.55, 4.1);
    camera.lookAt(0, 1.05, 0);

    // Pedestal disc
    const pedGeo = new THREE.CylinderGeometry(1.15, 1.3, 0.18, 32);
    const pedMat = new THREE.MeshStandardMaterial({
      color: 0x10173d,
      roughness: 0.25,
      metalness: 0.75,
    });
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.y = -0.09;
    ped.receiveShadow = true;
    scene.add(ped);

    const ringGeo = new THREE.RingGeometry(1.06, 1.16, 36);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);

    let currentActor: ModularAnimeCharacter3D | null = null;
    let activeId: CharacterId | null = null;

    const loadCharacter = (id: CharacterId, stage: number) => {
      if (activeId === id && currentActor) {
        currentActor.setAssemblyStage(stage);
        return;
      }
      if (currentActor) {
        scene.remove(currentActor.root);
        currentActor.dispose();
      }
      const def = CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
      ringMat.color.set(def.primaryColor);
      currentActor = createModularAnimeCharacter(def, maxAniso, stage);
      if (celebrateRef.current) {
        currentActor.triggerJumpCelebrate();
      }
      scene.add(currentActor.root);
      activeId = id;
    };

    swapRef.current = loadCharacter;
    loadCharacter(characterIdRef.current, partsRef.current);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (currentActor) {
        currentActor.update(dt, elapsed);
        currentActor.root.rotation.y = Math.sin(elapsed * 0.9) * 0.45;
      }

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
      swapRef.current = null;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      if (currentActor) currentActor.dispose();
      pedGeo.dispose();
      pedMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full" />;
}
