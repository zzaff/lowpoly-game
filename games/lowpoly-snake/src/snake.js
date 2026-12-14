import * as THREE from "three";
import {
  ARENA_RADIUS,
  BASE_SPEED,
  BOOST_SPEED,
  MAX_SEGMENTS,
  MIN_MASS,
  BODY_SPACING,
  START_MASS
} from "./config.js";
import { angleLerp, clamp, rand } from "./utils.js";
import { createToonMaterial, smoothGeometry, addOutlines } from "./toon.js";

const BODY_GEOMETRY = smoothGeometry(new THREE.IcosahedronGeometry(1, 1));
const BODY_MATERIAL = createToonMaterial({ color: 0xffffff });

export class Snake {
  constructor({ scene, assets, name, color, isPlayer = false, mass = START_MASS, x = 0, z = 0, angle = 0 }) {
    this.scene = scene;
    this.name = name;
    this.color = new THREE.Color(color);
    this.isPlayer = isPlayer;
    this.alive = true;
    this.mass = mass;
    this.massTarget = mass;
    this.speed = 0;
    this.boosting = false;
    this.wantBoost = false;
    this.boostTimer = 0;
    this.thinkTimer = rand(0.1, 0.6);
    this.atEdge = false;
    this.deathAt = 0;
    this.respawnAt = 0;
    this.phase = rand(0, Math.PI * 2);
    this.headRadius = 0.55;
    this.bodyRadius = 0.52;

    this.headPos = new THREE.Vector3(x, 0, z);
    this.angle = angle;
    this.targetAngle = angle;
    this.traveled = 0;
    this.distance = 0;
    this.foodEaten = 0;
    this.bonuses = 0;
    this.runCoins = 0;
    this.runGems = 0;
    this.knockouts = 0;
    this.maxWeight = mass;
    this.trail = [];
    this.bodyPoints = Array.from({ length: MAX_SEGMENTS }, () => ({ x: 0, z: 0, r: 0.4 }));
    this.bodyPointCount = 0;
    this.segmentCount = this.computeSegmentCount();

    this._sample = { x: 0, z: 0 };
    this._sampleAhead = { x: 0, z: 0 };
    this._sampleBehind = { x: 0, z: 0 };
    this._dummy = new THREE.Object3D();

    this.headPivot = new THREE.Group();
    this.headPivot.name = `${name}-head`;
    this.head = this.createHead(assets.head);
    this.headPivot.add(this.head);
    scene.add(this.headPivot);

    this.body = new THREE.InstancedMesh(BODY_GEOMETRY, BODY_MATERIAL, MAX_SEGMENTS);
    this.body.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SEGMENTS * 3), 3);
    this.body.frustumCulled = false;
    this.body.castShadow = true;
    this.body.receiveShadow = true;
    this.body.name = `${name}-body`;
    scene.add(this.body);

    this.paintBody();
    this.reset(x, z, angle, mass);
  }

  computeSegmentCount() {
    return Math.min(MAX_SEGMENTS, Math.max(10, 10 + Math.floor(this.mass * 0.42)));
  }

  computeBodyRadius() {
    return 0.5 + Math.min(0.16, this.mass * 0.00065);
  }

  createHead(asset) {
    const head = asset.scene.clone(true);
    head.traverse((object) => {
      if (!object.isMesh) return;
      object.castShadow = true;
      object.receiveShadow = true;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      const cloned = materials.map((material) => {
        if (!material) return material;
        const copy = material.clone();
        if (copy.name === "Head") {
          copy.color.copy(this.color);
        } else if (copy.name === "Crest") {
          copy.color.copy(this.color).multiplyScalar(0.72);
        } else if (copy.name === "Cheek") {
          copy.color.copy(this.color).lerp(new THREE.Color(0xffffff), 0.34);
        }
        return copy;
      });
      object.material = Array.isArray(object.material) ? cloned : cloned[0];
    });
    head.scale.setScalar(0.92);
    if (this.isPlayer) addOutlines(head, 1.05);
    return head;
  }

  paintBody() {
    const color = new THREE.Color();
    for (let i = 0; i < MAX_SEGMENTS; i += 1) {
      const t = i / (MAX_SEGMENTS - 1);
      color.copy(this.color).offsetHSL(0, -0.08 * t, 0.06 - 0.18 * t);
      this.body.setColorAt(i, color);
    }
    if (this.body.instanceColor) this.body.instanceColor.needsUpdate = true;
  }

  setColor(color) {
    this.color.set(color);
    this.paintBody();
    this.head.traverse((object) => {
      if (!object.isMesh) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        if (material.name === "Head") material.color.copy(this.color);
        else if (material.name === "Crest") material.color.copy(this.color).multiplyScalar(0.72);
        else if (material.name === "Cheek") material.color.copy(this.color).lerp(new THREE.Color(0xffffff), 0.34);
      }
    });
  }

  reset(x, z, angle, mass = START_MASS) {
    this.mass = mass;
    this.massTarget = mass;
    this.alive = true;
    this.boosting = false;
    this.wantBoost = false;
    this.boostTimer = 0;
    this.atEdge = false;
    this.deathAt = 0;
    this.respawnAt = 0;
    this.headPos.set(x, 0, z);
    this.angle = angle;
    this.targetAngle = angle;
    this.traveled = 0;
    this.distance = 0;
    this.foodEaten = 0;
    this.bonuses = 0;
    this.runCoins = 0;
    this.runGems = 0;
    this.knockouts = 0;
    this.maxWeight = mass;
    this.segmentCount = this.computeSegmentCount();
    this.bodyRadius = this.computeBodyRadius();
    this.body.count = this.segmentCount;
    this.body.visible = true;
    this.headPivot.visible = true;
    this.headPivot.position.set(x, 0.56, z);
    this.headPivot.rotation.y = angle;
    this.trail.length = 0;

    const dirX = Math.sin(angle);
    const dirZ = Math.cos(angle);
    const count = this.segmentCount + 3;
    for (let i = count; i >= 0; i -= 1) {
      this.trail.push({
        x: x - dirX * i * BODY_SPACING,
        z: z - dirZ * i * BODY_SPACING,
        d: -i * BODY_SPACING
      });
    }
    this.lastTrailX = x;
    this.lastTrailZ = z;
    this.boostTrailTimer = 0;
    this.updateBody(0, 0);
  }

  grow(value) {
    this.massTarget += value;
    // Ease the visual mass so sudden food pickups do not pop.
    this.mass = Math.min(this.massTarget, this.mass + Math.max(0.3, value * 0.9));
    this.maxWeight = Math.max(this.maxWeight, this.mass);
    this.segmentCount = this.computeSegmentCount();
    this.bodyRadius = this.computeBodyRadius();
    if (this.body.count < this.segmentCount) this.body.count = this.segmentCount;
  }

  turnTowards(target, dt) {
    const t = 1 - Math.exp(-2.65 * dt);
    this.angle = angleLerp(this.angle, target, t);
  }

  update(dt, time, game) {
    if (!this.alive) return;

    this.massTarget = Math.max(MIN_MASS, this.massTarget);
    this.mass = clamp(this.mass + (this.massTarget - this.mass) * (1 - Math.exp(-4 * dt)), MIN_MASS, 999);
    this.segmentCount = this.computeSegmentCount();
    this.bodyRadius = this.computeBodyRadius();
    this.body.count = this.segmentCount;

    if (this.wantBoost && this.mass > MIN_MASS + 0.4) {
      this.boosting = true;
      this.massTarget = Math.max(MIN_MASS, this.massTarget - 6.5 * dt);
      this.mass = Math.max(MIN_MASS, this.mass - 6.5 * dt);
    } else {
      this.boosting = false;
    }

    this.turnTowards(this.targetAngle, dt);

    const speedScale = 1 - Math.min(0.18, this.mass * 0.00055);
    this.speed = (this.boosting ? BOOST_SPEED : BASE_SPEED) * speedScale;

    const dirX = Math.sin(this.angle);
    const dirZ = Math.cos(this.angle);
    this.headPos.x += dirX * this.speed * dt;
    this.headPos.z += dirZ * this.speed * dt;
    this.distance += this.speed * dt;
    this.maxWeight = Math.max(this.maxWeight, this.mass);

    const distanceFromCenter = Math.hypot(this.headPos.x, this.headPos.z);
    const maxRadius = (game.playRadius || ARENA_RADIUS) - 1.3;
    this.atEdge = distanceFromCenter > maxRadius - 4;
    if (!game.lethalBoundary && distanceFromCenter > maxRadius) {
      const scale = maxRadius / distanceFromCenter;
      this.headPos.x *= scale;
      this.headPos.z *= scale;
    }

    const dx = this.headPos.x - this.lastTrailX;
    const dz = this.headPos.z - this.lastTrailZ;
    const moved = Math.hypot(dx, dz);
    if (moved > 0.055) {
      this.traveled += moved;
      this.trail.push({ x: this.headPos.x, z: this.headPos.z, d: this.traveled });
      this.lastTrailX = this.headPos.x;
      this.lastTrailZ = this.headPos.z;
      const maxTrail = (this.segmentCount + 4) * BODY_SPACING + 3;
      while (this.trail.length > 3 && this.trail[0].d < this.traveled - maxTrail) {
        this.trail.shift();
      }
    }

    this.updateBody(dt, time);

    this.headPivot.position.set(this.headPos.x, 0.56 + Math.sin(time * 7 + this.phase) * 0.022, this.headPos.z);
    this.headPivot.rotation.y = this.angle;
    this.head.position.y = Math.sin(time * 5.4 + this.phase) * 0.025;
    this.head.rotation.z = Math.sin(time * 4.6 + this.phase) * 0.045;
    this.head.rotation.x = Math.sin(time * 3.9 + this.phase) * 0.025;

    if (this.boosting) {
      this.boostTrailTimer -= dt;
      if (this.boostTrailTimer <= 0) {
        this.boostTrailTimer = 0.035;
        game.effects.trail(
          { x: this.headPos.x - dirX * 0.9, y: 0.42, z: this.headPos.z - dirZ * 0.9 },
          this.color
        );
      }
      if (this.isPlayer) game.audio.boost();
    }
  }

  updateBody(dt, time) {
    const count = this.segmentCount;
    const dummy = this._dummy;
    let pointIndex = 0;
    const radiusBase = this.bodyRadius;

    for (let i = 0; i < count; i += 1) {
      const distance = (i + 1) * BODY_SPACING;
      const p = this.sampleTrail(distance, this._sample);
      const ahead = this.sampleTrail(Math.max(0, distance - 0.45), this._sampleAhead);
      const behind = this.sampleTrail(distance + 0.45, this._sampleBehind);
      const tx = ahead.x - behind.x;
      const tz = ahead.z - behind.z;
      const yaw = Math.atan2(tx, tz);
      const taper = 1 - 0.58 * (count <= 1 ? 0 : i / (count - 1));
      const radius = radiusBase * (0.7 + 0.3 * taper) * (1 + Math.sin(time * 6 + i * 0.55 + this.phase) * 0.035);
      const y = 0.5 + Math.sin(time * 5 + i * 0.62 + this.phase) * 0.035;

      dummy.position.set(p.x, y, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(radius, radius * 0.86, radius * 1.32);
      dummy.updateMatrix();
      this.body.setMatrixAt(i, dummy.matrix);

      const collisionRadius = radius * 0.75;
      if (pointIndex < this.bodyPoints.length) {
        const point = this.bodyPoints[pointIndex];
        point.x = p.x;
        point.z = p.z;
        point.r = collisionRadius;
        pointIndex += 1;
      }
    }
    this.bodyPointCount = pointIndex;
    this.body.instanceMatrix.needsUpdate = true;
  }

  sampleTrail(distance, out) {
    const target = this.traveled - distance;
    const trail = this.trail;
    if (trail.length === 0) {
      out.x = this.headPos.x;
      out.z = this.headPos.z;
      return out;
    }
    const last = trail[trail.length - 1];
    if (target >= last.d) {
      out.x = last.x;
      out.z = last.z;
      return out;
    }
    const first = trail[0];
    if (target <= first.d) {
      const second = trail[Math.min(1, trail.length - 1)];
      let dx = first.x - second.x;
      let dz = first.z - second.z;
      const len = Math.hypot(dx, dz) || 1;
      dx /= len;
      dz /= len;
      const extra = first.d - target;
      out.x = first.x + dx * extra;
      out.z = first.z + dz * extra;
      return out;
    }

    let lo = 0;
    let hi = trail.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (trail[mid].d <= target) lo = mid;
      else hi = mid;
    }
    const a = trail[lo];
    const b = trail[hi];
    const span = b.d - a.d;
    const f = span > 0.0001 ? (target - a.d) / span : 0;
    out.x = a.x + (b.x - a.x) * f;
    out.z = a.z + (b.z - a.z) * f;
    return out;
  }

  updateAI(dt, time, game) {
    if (!this.alive) return;
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = rand(0.3, 0.7);
      this.think(game);
    }
    if (this.boostTimer > 0) {
      this.boostTimer -= dt;
      this.wantBoost = this.boostTimer > 0;
    }
    this.update(dt, time, game);
  }

  think(game) {
    const x = this.headPos.x;
    const z = this.headPos.z;
    const centerDist = Math.hypot(x, z);
    const boundaryRadius = game.playRadius || ARENA_RADIUS;

    if (centerDist > boundaryRadius - 13) {
      this.targetAngle = Math.atan2(-x, -z) + rand(-0.25, 0.25);
      return;
    }

    // Avoid the near body of another snake.
    for (const other of game.snakes) {
      if (other === this || !other.alive) continue;
      const headDistance = Math.hypot(other.headPos.x - x, other.headPos.z - z);
      if (headDistance > 20) continue;
      for (let i = 1; i < other.bodyPointCount; i += 4) {
        const point = other.bodyPoints[i];
        const dx = point.x - x;
        const dz = point.z - z;
        const d = Math.hypot(dx, dz);
        if (d > 6.5 || d < 0.001) continue;
        const dot = (dx / d) * Math.sin(this.angle) + (dz / d) * Math.cos(this.angle);
        if (dot > 0.05) {
          this.targetAngle = Math.atan2(-dx, -dz) + rand(-0.25, 0.25);
          return;
        }
      }
    }

    this.targetAngle = this.wanderAngle ?? rand(-Math.PI, Math.PI);
    const food = game.food.findNearest(x, z, 28);
    if (food) {
      this.targetAngle = Math.atan2(food.x - x, food.z - z) + rand(-0.15, 0.15);
      if (this.mass > 24 && Math.random() < 0.035) this.boostTimer = rand(0.5, 1.1);
    } else if (Math.random() < 0.3) {
      this.wanderAngle = rand(-Math.PI, Math.PI);
      this.targetAngle = this.wanderAngle;
    }
  }

  die() {
    this.alive = false;
    this.boosting = false;
    this.wantBoost = false;
    this.headPivot.visible = false;
    this.body.visible = false;
    this.deathAt = performance.now() / 1000;
  }

  respawn(x, z, angle, mass = START_MASS) {
    this.reset(x, z, angle, mass);
  }

  get score() {
    return Math.floor(this.mass * 10);
  }

  get boostFraction() {
    return clamp((this.mass - MIN_MASS) / 26, 0, 1);
  }

  get direction() {
    return { x: Math.sin(this.angle), z: Math.cos(this.angle) };
  }
}
