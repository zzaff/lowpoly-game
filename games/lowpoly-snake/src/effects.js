import * as THREE from "three";
import { rand } from "./utils.js";

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

export class ParticleField {
  constructor(scene, max = 280) {
    this.max = max;
    this.cursor = 0;
    this.items = Array.from({ length: max }, () => ({
      alive: false,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 1,
      size: 0.1,
      color: new THREE.Color(0xffffff)
    }));

    const geometry = new THREE.OctahedronGeometry(1, 0);
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.mesh = new THREE.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    scene.add(this.mesh);

    this.mesh.setColorAt(0, _color.set(0xffffff));
    for (let i = 0; i < max; i += 1) {
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  spawn(pos, color, count = 8, options = {}) {
    const {
      speed = 5,
      size = 0.16,
      life = 0.8,
      spread = 1,
      up = 2.5,
      gravity = 9
    } = options;

    for (let n = 0; n < count; n += 1) {
      const item = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % this.max;
      const angle = rand(0, Math.PI * 2);
      const elevation = rand(-0.4, 1);
      const velocity = speed * rand(0.4, 1.1);
      item.alive = true;
      item.pos.set(
        pos.x + rand(-0.25, 0.25) * spread,
        pos.y + rand(0.05, 0.5) * spread,
        pos.z + rand(-0.25, 0.25) * spread
      );
      item.vel.set(
        Math.cos(angle) * velocity * rand(0.3, 1),
        elevation * velocity + up,
        Math.sin(angle) * velocity * rand(0.3, 1)
      );
      item.life = life * rand(0.75, 1.2);
      item.maxLife = item.life;
      item.size = size * rand(0.75, 1.3);
      item.gravity = gravity;
      item.color.set(color);
    }
  }

  burst(pos, color, count = 10, options = {}) {
    this.spawn(pos, color, count, {
      speed: 6,
      size: 0.18,
      life: 0.9,
      spread: 1,
      up: 2,
      gravity: 10,
      ...options
    });
  }

  trail(pos, color) {
    this.spawn(pos, color, 1, {
      speed: 0.6,
      size: 0.1,
      life: 0.35,
      spread: 0.2,
      up: 0.6,
      gravity: -1
    });
  }

  update(dt) {
    let changed = false;
    for (let i = 0; i < this.max; i += 1) {
      const item = this.items[i];
      if (!item.alive) continue;
      changed = true;
      item.life -= dt;
      if (item.life <= 0) {
        item.alive = false;
        _dummy.position.set(0, -100, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      item.vel.y -= item.gravity * dt;
      item.vel.multiplyScalar(Math.exp(-1.4 * dt));
      item.pos.addScaledVector(item.vel, dt);
      const t = item.life / item.maxLife;
      const scale = item.size * Math.max(0, t);
      _dummy.position.copy(item.pos);
      _dummy.rotation.set(item.pos.x * 0.4, item.pos.z * 0.4, 0);
      _dummy.scale.setScalar(scale);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, item.color);
    }
    if (changed) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  clear() {
    for (let i = 0; i < this.max; i += 1) {
      this.items[i].alive = false;
      _dummy.position.set(0, -100, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
