import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createToonMaterial, smoothGeometry } from "./toon.js";

export const MODEL_FILES = {
  head: "assets/models/snake-head.glb",
  apple: "assets/models/apple.glb",
  berry: "assets/models/berry.glb",
  mushroom: "assets/models/mushroom.glb",
  donut: "assets/models/donut.glb",
  crystal: "assets/models/crystal.glb",
  coin: "assets/models/coin.glb",
  star: "assets/models/star.glb",
  rock: "assets/models/rock.glb",
  pine: "assets/models/pine.glb",
  pineTeal: "assets/models/pine-teal.glb",
  bush: "assets/models/bush.glb",
  flower: "assets/models/flower.glb"
};

function toToonMaterial(material) {
  if (!material || material.isMeshToonMaterial) return material;
  const toon = createToonMaterial({
    color: material.color ? material.color.clone() : new THREE.Color(0xffffff),
    emissive: material.emissive ? material.emissive.clone() : new THREE.Color(0x000000),
    emissiveIntensity: material.emissiveIntensity ?? 1,
    transparent: Boolean(material.transparent),
    opacity: material.opacity ?? 1
  });
  toon.name = material.name || "";
  return toon;
}

function prepare(root, { castShadow = true, receiveShadow = true } = {}) {
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = castShadow;
    object.receiveShadow = receiveShadow;
    object.frustumCulled = true;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const hasTexture = materials.some((m) => m && m.map);
    // smooth normals: weld shared vertices and recompute averaged normals
    if (object.geometry) {
      object.geometry = smoothGeometry(object.geometry, { keepUV: hasTexture });
    }
    const converted = materials.map((material) => {
      if (!material) return material;
      material.side = THREE.FrontSide;
      material.shadowSide = THREE.DoubleSide;
      const toon = toToonMaterial(material);
      toon.side = THREE.FrontSide;
      toon.shadowSide = THREE.DoubleSide;
      return toon;
    });
    object.material = Array.isArray(object.material) ? converted : converted[0];
  });
  return root;
}

export async function loadAssets(onProgress = () => {}) {
  const loader = new GLTFLoader();
  const entries = Object.entries(MODEL_FILES);
  const total = entries.length;
  let done = 0;
  const result = {};

  await Promise.all(
    entries.map(async ([key, url]) => {
      const gltf = await loader.loadAsync(url);
      const scene = prepare(gltf.scene);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(scene);
      result[key] = { scene, box, gltf };
      done += 1;
      onProgress(done / total, key);
    })
  );

  return result;
}

export function cloneAsset(asset, { castShadow = true, receiveShadow = true } = {}) {
  const clone = asset.scene.clone(true);
  clone.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = castShadow;
    object.receiveShadow = receiveShadow;
    if (Array.isArray(object.material)) {
      object.material = object.material.map((m) => m.clone());
    } else if (object.material) {
      object.material = object.material.clone();
    }
  });
  return clone;
}
