import * as THREE from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

/**
 * Toon look: smooth (averaged) vertex normals instead of per-face normals,
 * plus MeshToonMaterial with a stepped gradient map for cel shading.
 * Geometry density is unchanged — only the normals are re-interpolated.
 */

let gradientMap = null;
export function getToonGradient() {
  if (gradientMap) return gradientMap;
  const data = new Uint8Array([60, 115, 170, 230]);
  gradientMap = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

export function createToonMaterial(params = {}) {
  const { flatShading, roughness, metalness, ...rest } = params;
  return new THREE.MeshToonMaterial({ gradientMap: getToonGradient(), ...rest });
}

/**
 * Weld duplicated vertices and recompute smooth normals so lighting
 * interpolates across faces instead of snapping per-face.
 * Pass keepUV when the material samples a texture (uv seams then survive).
 */
export function smoothGeometry(geometry, { keepUV = false } = {}) {
  if (!geometry || !geometry.attributes.position) return geometry;
  const copy = geometry.clone();
  copy.deleteAttribute("normal");
  if (!keepUV) copy.deleteAttribute("uv");
  let merged;
  try {
    merged = mergeVertices(copy, 1e-4);
  } catch (error) {
    return geometry;
  }
  merged.computeVertexNormals();
  return merged;
}

const OUTLINE_MATERIAL = new THREE.MeshBasicMaterial({ color: 0x22382c, side: THREE.BackSide });
export function addOutlines(root, scale = 1.06) {
  const meshes = [];
  root.traverse((object) => {
    if (object.isMesh) meshes.push(object);
  });
  for (const mesh of meshes) {
    const geo = mesh.geometry;
    if (!geo) continue;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    if (!geo.boundingSphere || geo.boundingSphere.radius < 0.28) continue;
    const outline = new THREE.Mesh(geo, OUTLINE_MATERIAL);
    outline.scale.setScalar(scale);
    outline.castShadow = false;
    outline.receiveShadow = false;
    outline.raycast = () => {};
    mesh.add(outline);
  }
}
