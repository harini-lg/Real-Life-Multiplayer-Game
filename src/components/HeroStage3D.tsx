import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CHARACTERS } from '../shared/gameTypes';
import {
  addStudioLighting,
  afterDraw,
  applyStudioEnvironment,
  createStudioRenderer,
  detectSoftwareWebGL,
} from '../three/materials';
import { createArcadeDice3D } from '../three/dice3d';
import { createModularAnimeCharacter } from '../three/animeCharacters';

export function HeroStage3D() {
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = createStudioRenderer(container, isSoftwareGl);
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x080b1f, 0.045);
    const envTex = applyStudioEnvironment(renderer, scene);
    addStudioLighting(scene, isSoftwareGl);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 600) / (container.clientHeight || 480),
      0.1,
      60
    );
    camera.position.set(0, 3.1, 7.6);
    camera.lookAt(0, 1.35, 0);

    // Arena floor disc + neon rings
    const floorGeo = new THREE.CylinderGeometry(4.4, 4.7, 0.24, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0d1333,
      roughness: 0.35,
      metalness: 0.65,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.12;
    floor.receiveShadow = true;
    scene.add(floor);

    const ring1Geo = new THREE.RingGeometry(4.1, 4.25, 48);
    const ring1Mat = new THREE.MeshBasicMaterial({
      color: 0x00e5ff,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.x = -Math.PI / 2;
    ring1.position.y = 0.015;
    scene.add(ring1);

    const ring2Geo = new THREE.RingGeometry(2.55, 2.66, 48);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: 0x9b5cff,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.015;
    scene.add(ring2);

    // Three anime hero characters (Nova, Blaze, Volt)
    const trio = [
      { char: CHARACTERS[0], x: -2.15, z: 0.35, ry: 0.35 },
      { char: CHARACTERS[1], x: 0, z: -0.95, ry: 0 },
      { char: CHARACTERS[2], x: 2.15, z: 0.35, ry: -0.35 },
    ];

    const actors = trio.map((item) => {
      const actor = createModularAnimeCharacter(item.char, maxAniso, 6);
      actor.root.position.set(item.x, 0, item.z);
      actor.root.rotation.y = item.ry;
      scene.add(actor.root);
      return actor;
    });

    // Large glowing 3D Dice hovering in center foreground
    const dice = createArcadeDice3D(maxAniso, 1.38);
    dice.group.position.set(0, 2.65, 1.45);
    scene.add(dice.group);

    let demoRollTimer = 0;
    let demoIdx = 0;
    const demoFaces = [6, 4, 6, 5, 6];

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 600;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    const handleClick = () => {
      demoIdx = (demoIdx + 1) % demoFaces.length;
      dice.triggerRoll(demoFaces[demoIdx]);
      if (demoFaces[demoIdx] === 6) {
        actors[1].triggerJumpCelebrate();
      }
    };
    renderer.domElement.addEventListener('click', handleClick);

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      demoRollTimer += dt;
      if (demoRollTimer > 4.2) {
        demoRollTimer = 0;
        demoIdx = (demoIdx + 1) % demoFaces.length;
        dice.triggerRoll(demoFaces[demoIdx]);
      }

      dice.update(dt, elapsed);
      dice.group.rotation.y = Math.sin(elapsed * 0.7) * 0.25;
      actors.forEach((a) => a.update(dt, elapsed));

      // Gentle camera sway
      camera.position.x = Math.sin(elapsed * 0.35) * 0.45;
      camera.lookAt(0, 1.35, 0);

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
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('click', handleClick);
      dice.dispose();
      actors.forEach((a) => a.dispose());
      floorGeo.dispose();
      floorMat.dispose();
      ring1Geo.dispose();
      ring1Mat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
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
      className="w-full h-full cursor-pointer select-none"
      title="Click to test roll the 3D dice"
    />
  );
}
