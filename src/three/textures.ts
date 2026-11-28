import * as THREE from 'three';
import type { CharacterDefinition } from '../shared/gameTypes';

const faceTextureCache = new Map<string, THREE.CanvasTexture>();
const diceTextureCache = new Map<string, THREE.CanvasTexture>();
let contactShadowTexture: THREE.CanvasTexture | null = null;

export function getAnimeFaceTexture(
  char: CharacterDefinition,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const key = char.id;
  const cached = faceTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Warm anime skin base
  ctx.fillStyle = char.skinColor;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle cheek shading & anime blush
  const leftBlush = ctx.createRadialGradient(145, 318, 6, 145, 318, 46);
  leftBlush.addColorStop(0, 'rgba(255, 115, 145, 0.36)');
  leftBlush.addColorStop(1, 'rgba(255, 115, 145, 0)');
  ctx.fillStyle = leftBlush;
  ctx.fillRect(90, 270, 110, 96);

  const rightBlush = ctx.createRadialGradient(367, 318, 6, 367, 318, 46);
  rightBlush.addColorStop(0, 'rgba(255, 115, 145, 0.36)');
  rightBlush.addColorStop(1, 'rgba(255, 115, 145, 0)');
  ctx.fillStyle = rightBlush;
  ctx.fillRect(312, 270, 110, 96);

  // Draw expressive anime eyes
  const drawEye = (cx: number, cy: number, flip: number) => {
    ctx.save();
    ctx.translate(cx, cy);

    // Sclera
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(0, 0, 42, 48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Iris gradient
    const irisGrad = ctx.createLinearGradient(0, -34, 0, 38);
    irisGrad.addColorStop(0, '#0F172A');
    irisGrad.addColorStop(0.45, char.eyeColor);
    irisGrad.addColorStop(1, '#FFFFFF');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(flip * -2, 3, 28, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark pupil
    ctx.fillStyle = '#090D24';
    ctx.beginPath();
    ctx.ellipse(flip * -2, 2, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Glossy anime highlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(-11, -15, 10, 11, -0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(11, 14, 5, 0, Math.PI * 2);
    ctx.fill();

    // Bold upper eyelash arc
    ctx.strokeStyle = '#11162B';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, -4, 44, 44, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();

    // Eyelash wing
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(flip * 40, -14);
    ctx.lineTo(flip * 52, -24);
    ctx.stroke();

    // Expressive eyebrow
    ctx.strokeStyle = char.hairColor;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-36, -62);
    ctx.quadraticCurveTo(0, -76, 36, -60);
    ctx.stroke();

    ctx.restore();
  };

  drawEye(172, 250, -1);
  drawEye(340, 250, 1);

  // Cute anime nose dot
  ctx.fillStyle = 'rgba(180, 100, 90, 0.55)';
  ctx.beginPath();
  ctx.arc(256, 304, 4, 0, Math.PI * 2);
  ctx.fill();

  // Confident arcade grin
  ctx.strokeStyle = '#4A202A';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(256, 336, 26, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  faceTextureCache.set(key, texture);
  return texture;
}

export function getDiceFaceTexture(
  value: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const key = `dice_${value}`;
  const cached = diceTextureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const isSix = value === 6;

  // Deep obsidian arcade face
  const bg = ctx.createRadialGradient(256, 256, 40, 256, 256, 340);
  bg.addColorStop(0, isSix ? '#1D1446' : '#12183B');
  bg.addColorStop(1, '#080B1F');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Glowing inner border frame
  ctx.strokeStyle = isSix ? '#FF8A24' : '#00E5FF';
  ctx.lineWidth = isSix ? 16 : 10;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.strokeStyle = isSix ? 'rgba(0, 229, 255, 0.75)' : 'rgba(155, 92, 255, 0.55)';
  ctx.lineWidth = 4;
  ctx.strokeRect(42, 42, 428, 428);

  const pipPositions: Record<number, [number, number][]> = {
    1: [[256, 256]],
    2: [[146, 146], [366, 366]],
    3: [[146, 146], [256, 256], [366, 366]],
    4: [[146, 146], [366, 146], [146, 366], [366, 366]],
    5: [[146, 146], [366, 146], [256, 256], [146, 366], [366, 366]],
    6: [[154, 130], [358, 130], [154, 256], [358, 256], [154, 382], [358, 382]],
  };

  const pips = pipPositions[value] || pipPositions[1];
  for (const [px, py] of pips) {
    const glow = ctx.createRadialGradient(px, py, 6, px, py, 56);
    if (isSix) {
      glow.addColorStop(0, '#FFF7ED');
      glow.addColorStop(0.45, '#FF8A24');
      glow.addColorStop(1, 'rgba(255, 138, 36, 0)');
    } else {
      glow.addColorStop(0, '#FFFFFF');
      glow.addColorStop(0.45, '#00E5FF');
      glow.addColorStop(1, 'rgba(0, 229, 255, 0)');
    }
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, 56, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isSix ? '#FF9F43' : '#00E5FF';
    ctx.beginPath();
    ctx.arc(px, py, value === 1 ? 48 : 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(px - 8, py - 8, value === 1 ? 14 : 10, 0, Math.PI * 2);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  diceTextureCache.set(key, texture);
  return texture;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTexture) return contactShadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(8, 11, 31, 0.35)');
  grad.addColorStop(1, 'rgba(8, 11, 31, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  contactShadowTexture = tex;
  return tex;
}
