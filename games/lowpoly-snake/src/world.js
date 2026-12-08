import * as THREE from "three";
import { ARENA_RADIUS } from "./config.js";
import { RNG } from "./utils.js";
import { cloneAsset } from "./assets.js";

const _dummy = new THREE.Object3D();

function makeCirclePatch(rng, color) {
  const geometry = new THREE.CircleGeometry(1, rng.int(5, 8));
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 1,
    metalness: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = rng.range(0, Math.PI * 2);
  mesh.receiveShadow = true;
  return mesh;
}

function addProp(group, asset, x, z, scale, rotation, options = {}) {
  const { castShadow = true, receiveShadow = true, y = 0 } = options;
  const model = cloneAsset(asset, { castShadow, receiveShadow });
  model.position.set(x, y, z);
  model.rotation.y = rotation;
  model.scale.setScalar(scale);
  group.add(model);
  return model;
}

function makeCloud(scene, rng, geometry, material) {
  const cloud = new THREE.Group();
  const blobs = rng.int(4, 6);
  for (let i = 0; i < blobs; i += 1) {
    const blob = new THREE.Mesh(geometry, material);
    blob.position.set(rng.range(-4, 4), rng.range(-1.2, 1.2), rng.range(-2.2, 2.2));
    blob.scale.set(rng.range(1.2, 2.8), rng.range(0.8, 1.8), rng.range(1.1, 2.1));
    blob.rotation.set(rng.range(0, 1), rng.range(0, 1), rng.range(0, 1));
    cloud.add(blob);
  }
  const angle = rng.range(0, Math.PI * 2);
  const radius = rng.range(10, 125);
  cloud.position.set(Math.cos(angle) * radius, rng.range(27, 38), Math.sin(angle) * radius);
  cloud.userData.speed = rng.range(0.35, 0.9);
  scene.add(cloud);
  return cloud;
}

export function buildWorld(scene, assets, { quality = "high" } = {}) {
  const low = quality === "low";
  const rng = new RNG(20261208);
  const group = new THREE.Group();
  group.name = "world";
  scene.add(group);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(158, 64),
    new THREE.MeshStandardMaterial({ color: 0x78b36b, roughness: 1, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const arena = new THREE.Mesh(
    new THREE.CircleGeometry(ARENA_RADIUS + 5, 96),
    new THREE.MeshStandardMaterial({ color: 0xe8d6a3, roughness: 1, metalness: 0 })
  );
  arena.rotation.x = -Math.PI / 2;
  arena.position.y = 0.018;
  arena.receiveShadow = true;
  group.add(arena);

  const patchColors = [0xf2e3b7, 0xe3d09b, 0xd7c28d, 0xcfe0a4, 0xbcdb9b, 0xf0dba9];
  const patchMaterials = [];
  const patchCount = low ? 32 : 60;
  for (let i = 0; i < patchCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = Math.sqrt(rng.next()) * (ARENA_RADIUS - 5);
    const patch = makeCirclePatch(rng, rng.pick(patchColors));
    patch.position.set(Math.cos(angle) * radius, 0.03, Math.sin(angle) * radius);
    patch.scale.set(rng.range(2, 8), rng.range(1.4, 5.2), 1);
    group.add(patch);
    patchMaterials.push(patch.material);
  }

  const boundary = new THREE.Mesh(
    new THREE.RingGeometry(ARENA_RADIUS - 0.4, ARENA_RADIUS + 2.2, 96),
    new THREE.MeshStandardMaterial({ color: 0xc9ad73, roughness: 1, metalness: 0 })
  );
  boundary.rotation.x = -Math.PI / 2;
  boundary.position.y = 0.045;
  boundary.receiveShadow = true;
  group.add(boundary);

  const boundaryGlow = new THREE.Mesh(
    new THREE.TorusGeometry(ARENA_RADIUS + 0.8, 0.32, 4, 128),
    new THREE.MeshStandardMaterial({
      color: 0x62d6c3,
      emissive: 0x1d8379,
      emissiveIntensity: 1.8,
      roughness: 0.35,
      metalness: 0.05
    })
  );
  boundaryGlow.rotation.x = -Math.PI / 2;
  boundaryGlow.position.y = 0.15;
  group.add(boundaryGlow);

  const dangerMaterial = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const dangerRing = new THREE.Mesh(new THREE.RingGeometry(0.965, 1.0, 96), dangerMaterial);
  dangerRing.rotation.x = -Math.PI / 2;
  dangerRing.position.y = 0.07;
  dangerRing.visible = false;
  group.add(dangerRing);

  const dangerWallMaterial = new THREE.MeshBasicMaterial({
    color: 0xff3b30,
    transparent: true,
    opacity: 0.08,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const dangerWall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.6, 96, 1, true), dangerWallMaterial);
  dangerWall.position.y = 0.8;
  dangerWall.visible = false;
  group.add(dangerWall);

  // Grass tufts, all in one instanced draw call.
  const tuftGeometry = new THREE.ConeGeometry(0.18, 0.55, 4);
  const tuftMaterial = new THREE.MeshStandardMaterial({ color: 0x5c9d54, roughness: 1, flatShading: true });
  const tuftCount = low ? 90 : 180;
  const tufts = new THREE.InstancedMesh(tuftGeometry, tuftMaterial, tuftCount);
  tufts.castShadow = false;
  tufts.receiveShadow = true;
  for (let i = 0; i < tuftCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = Math.sqrt(rng.next()) * (ARENA_RADIUS + 12);
    _dummy.position.set(Math.cos(angle) * radius, 0.2, Math.sin(angle) * radius);
    _dummy.rotation.set(rng.range(-0.15, 0.15), rng.range(0, Math.PI * 2), rng.range(-0.15, 0.15));
    _dummy.scale.set(rng.range(0.7, 1.4), rng.range(0.7, 1.5), rng.range(0.7, 1.4));
    _dummy.updateMatrix();
    tufts.setMatrixAt(i, _dummy.matrix);
  }
  tufts.instanceMatrix.needsUpdate = true;
  group.add(tufts);

  // A ring of crystals marks the safe boundary.
  const crystalCount = low ? 12 : 18;
  for (let i = 0; i < crystalCount; i += 1) {
    const angle = (i / crystalCount) * Math.PI * 2 + rng.range(-0.05, 0.05);
    const radius = ARENA_RADIUS + rng.range(2.2, 5);
    addProp(group, assets.crystal, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(1.2, 1.9), rng.range(0, Math.PI * 2), { castShadow: true });
  }

  // Trees hug the boundary and the hills beyond it.
  const pineCount = low ? 16 : 28;
  for (let i = 0; i < pineCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(76, 135);
    const asset = rng.chance(0.68) ? assets.pine : assets.pineTeal;
    addProp(group, asset, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(1.1, 1.85), rng.range(0, Math.PI * 2));
  }

  const rockCount = low ? 14 : 24;
  for (let i = 0; i < rockCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(70, 132);
    addProp(group, assets.rock, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(0.78, 2.0), rng.range(0, Math.PI * 2));
  }

  const bushCount = low ? 12 : 22;
  for (let i = 0; i < bushCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(26, 118);
    addProp(group, assets.bush, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(0.95, 1.8), rng.range(0, Math.PI * 2), { castShadow: true });
  }

  const swayingFlowers = [];
  const flowerCount = low ? 20 : 38;
  for (let i = 0; i < flowerCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(14, 112);
    const flower = addProp(group, assets.flower, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(1.35, 2.05), rng.range(0, Math.PI * 2), { castShadow: false });
    flower.userData.phase = rng.range(0, Math.PI * 2);
    swayingFlowers.push(flower);
  }

  // A few little garden landmarks inside the play field.
  const gardenRockCount = low ? 3 : 7;
  for (let i = 0; i < gardenRockCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(20, 64);
    addProp(group, assets.rock, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(0.45, 0.85), rng.range(0, Math.PI * 2), { castShadow: true });
  }
  const gardenFlowerCount = low ? 4 : 10;
  for (let i = 0; i < gardenFlowerCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(10, 52);
    const flower = addProp(group, assets.flower, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(1.55, 2.4), rng.range(0, Math.PI * 2), { castShadow: false });
    flower.userData.phase = rng.range(0, Math.PI * 2);
    swayingFlowers.push(flower);
  }

  const gardenPineCount = low ? 2 : 3;
  for (let i = 0; i < gardenPineCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = rng.range(28, 62);
    addProp(group, i % 2 === 0 ? assets.pine : assets.pineTeal, Math.cos(angle) * radius, Math.sin(angle) * radius, rng.range(0.9, 1.3), rng.range(0, Math.PI * 2));
  }

  // Distant hills.
  const hillMaterialA = new THREE.MeshStandardMaterial({ color: 0x87ad79, roughness: 1, flatShading: true });
  const hillMaterialB = new THREE.MeshStandardMaterial({ color: 0x9bb98b, roughness: 1, flatShading: true });
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2 + rng.range(-0.18, 0.18);
    const radius = rng.range(155, 195);
    const hill = new THREE.Mesh(new THREE.ConeGeometry(1, 1, rng.int(5, 7)), i % 2 ? hillMaterialA : hillMaterialB);
    hill.position.set(Math.cos(angle) * radius, rng.range(1, 7), Math.sin(angle) * radius);
    hill.scale.set(rng.range(14, 28), rng.range(12, 28), rng.range(14, 28));
    hill.rotation.y = rng.range(0, Math.PI * 2);
    group.add(hill);
  }

  // Clouds.
  const cloudGeometry = new THREE.DodecahedronGeometry(1, 0);
  const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xfffdf4, roughness: 1, flatShading: true });
  const clouds = [];
  const cloudCount = low ? 4 : 6;
  for (let i = 0; i < cloudCount; i += 1) clouds.push(makeCloud(scene, rng, cloudGeometry, cloudMaterial));

  // A big soft sun sprite.
  const sunCanvas = document.createElement("canvas");
  sunCanvas.width = 256;
  sunCanvas.height = 256;
  const sunCtx = sunCanvas.getContext("2d");
  const gradient = sunCtx.createRadialGradient(128, 128, 8, 128, 128, 126);
  gradient.addColorStop(0, "rgba(255, 246, 185, 1)");
  gradient.addColorStop(0.28, "rgba(255, 232, 135, 0.95)");
  gradient.addColorStop(0.62, "rgba(255, 217, 96, 0.28)");
  gradient.addColorStop(1, "rgba(255, 217, 96, 0)");
  sunCtx.fillStyle = gradient;
  sunCtx.fillRect(0, 0, 256, 256);
  const sunTexture = new THREE.CanvasTexture(sunCanvas);
  sunTexture.colorSpace = THREE.SRGBColorSpace;
  const sun = new THREE.Sprite(new THREE.SpriteMaterial({ map: sunTexture, transparent: true, depthWrite: false, fog: false }));
  sun.position.set(105, 62, -150);
  sun.scale.setScalar(70);
  scene.add(sun);

  // Pollen motes.
  const pollenCount = low ? 90 : 180;
  const pollenPositions = new Float32Array(pollenCount * 3);
  const pollenBase = new Float32Array(pollenCount * 3);
  for (let i = 0; i < pollenCount; i += 1) {
    const angle = rng.range(0, Math.PI * 2);
    const radius = Math.sqrt(rng.next()) * (ARENA_RADIUS + 20);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = rng.range(0.4, 7);
    pollenPositions[i * 3] = x;
    pollenPositions[i * 3 + 1] = y;
    pollenPositions[i * 3 + 2] = z;
    pollenBase[i * 3] = x;
    pollenBase[i * 3 + 1] = y;
    pollenBase[i * 3 + 2] = z;
  }
  const pollenGeometry = new THREE.BufferGeometry();
  pollenGeometry.setAttribute("position", new THREE.BufferAttribute(pollenPositions, 3));
  const pollen = new THREE.Points(
    pollenGeometry,
    new THREE.PointsMaterial({ color: 0xfff1b8, size: 0.17, transparent: true, opacity: 0.72, depthWrite: false })
  );
  group.add(pollen);

  function setTheme(theme) {
    if (!theme) return;
    ground.material.color.set(theme.ground);
    arena.material.color.set(theme.arena);
    boundary.material.color.set(theme.boundary);
    boundaryGlow.material.color.set(theme.glow);
    boundaryGlow.material.emissive.set(theme.glow);
    tuftMaterial.color.set(theme.tuft);
    for (let i = 0; i < patchMaterials.length; i += 1) {
      patchMaterials[i].color.set(theme.patches[i % theme.patches.length]);
    }
  }

  function setDanger(radius, visible) {
    dangerRing.visible = visible;
    dangerWall.visible = visible;
    boundary.visible = !visible;
    boundaryGlow.visible = !visible;
    if (!visible) return;
    dangerRing.scale.set(radius, radius, 1);
    dangerWall.scale.set(radius, 1, radius);
  }

  function update(dt, time) {
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 150) cloud.position.x = -150;
    }
    for (let i = 0; i < swayingFlowers.length; i += 1) {
      const flower = swayingFlowers[i];
      flower.rotation.z = Math.sin(time * 1.2 + flower.userData.phase) * 0.035;
    }
    const positions = pollenGeometry.attributes.position.array;
    for (let i = 0; i < pollenCount; i += 1) {
      const i3 = i * 3;
      positions[i3] = pollenBase[i3] + Math.sin(time * 0.24 + i) * 0.7;
      positions[i3 + 1] = pollenBase[i3 + 1] + Math.sin(time * 0.7 + i * 0.8) * 0.35;
      positions[i3 + 2] = pollenBase[i3 + 2] + Math.cos(time * 0.2 + i * 0.6) * 0.6;
    }
    pollenGeometry.attributes.position.needsUpdate = true;
  }

  return { group, update, setTheme, setDanger };
}
