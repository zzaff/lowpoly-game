import * as THREE from "three";
import { ARENA_RADIUS } from "./config.js";
import { rand } from "./utils.js";
import { cloneAsset } from "./assets.js";
import { createToonMaterial, smoothGeometry } from "./toon.js";

const ORB_GEOMETRY = smoothGeometry(new THREE.IcosahedronGeometry(0.18, 0));

export const FOOD_TYPES = {
  apple: {
    value: 1,
    radius: 0.40,
    scale: 1.24,
    weight: 30,
    color: "#e2473c",
    label: "苹果",
    model: "apple"
  },
  berry: {
    value: 2,
    radius: 0.36,
    scale: 1.34,
    weight: 26,
    color: "#7c43d4",
    label: "蓝莓",
    model: "berry"
  },
  mushroom: {
    value: 3,
    radius: 0.44,
    scale: 1.24,
    weight: 18,
    color: "#e75d4c",
    label: "蘑菇",
    model: "mushroom"
  },
  donut: {
    value: 5,
    radius: 0.53,
    scale: 1.18,
    weight: 12,
    color: "#f07a9d",
    label: "甜甜圈",
    model: "donut"
  },
  crystal: {
    value: 9,
    radius: 0.50,
    scale: 1.22,
    weight: 6,
    color: "#4fe0e8",
    label: "水晶",
    model: "crystal"
  }
};

const PICKUP_TYPES = {
  coin: {
    kind: "coin",
    model: "coin",
    radius: 0.30,
    scale: 1.0,
    color: "#ffcf4a",
    label: "金币",
    respawn: [7, 13]
  },
  bonus: {
    kind: "bonus",
    model: "star",
    radius: 0.38,
    scale: 1.0,
    color: "#ffd34d",
    label: "加成",
    respawn: [9, 16]
  },
  gem: {
    kind: "gem",
    model: "crystal",
    radius: 0.30,
    scale: 0.62,
    color: "#8dffd0",
    label: "宝石",
    respawn: [14, 24]
  }
};

const TYPE_KEYS = Object.keys(FOOD_TYPES);
const TOTAL_WEIGHT = TYPE_KEYS.reduce((sum, key) => sum + FOOD_TYPES[key].weight, 0);

function weightedType() {
  let roll = rand(0, TOTAL_WEIGHT);
  for (const key of TYPE_KEYS) {
    roll -= FOOD_TYPES[key].weight;
    if (roll <= 0) return key;
  }
  return TYPE_KEYS[0];
}

function tintModel(node, color, emissiveIntensity = 0) {
  node.traverse((object) => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      if (material.color) material.color.set(color);
      if (material.emissive && emissiveIntensity > 0) {
        material.emissive.set(color);
        material.emissiveIntensity = emissiveIntensity;
      }
    }
  });
}

export class FoodManager {
  constructor(scene, assets, { count = 150, coinCount = 26, bonusCount = 10, gemCount = 3, onCollect = null } = {}) {
    this.scene = scene;
    this.assets = assets;
    this.onCollect = onCollect;
    this.count = count;
    this.items = [];
    this.grid = new Map();
    this.cellSize = 12;
    this.spawnRadius = ARENA_RADIUS - 8;
    this.group = new THREE.Group();
    this.group.name = "food";
    scene.add(this.group);

    for (let i = 0; i < count; i += 1) {
      this.items.push(this.createFoodItem(weightedType()));
    }
    for (let i = 0; i < coinCount; i += 1) {
      this.items.push(this.createPickup("coin"));
    }
    for (let i = 0; i < bonusCount; i += 1) {
      this.items.push(this.createPickup("bonus"));
    }
    for (let i = 0; i < gemCount; i += 1) {
      this.items.push(this.createPickup("gem"));
    }
    this.reset();
  }

  createFoodItem(typeKey) {
    const type = FOOD_TYPES[typeKey];
    const node = cloneAsset(this.assets[type.model], { castShadow: false, receiveShadow: false });
    const evader = Math.random() < 0.08;
    if (evader) tintModel(node, "#ffd34d", 0.18);
    const item = {
      kind: "food",
      typeKey,
      type,
      node,
      value: type.value,
      radius: type.radius,
      baseScale: type.scale * (evader ? 1.16 : 1),
      active: false,
      temporary: false,
      evader,
      x: 0,
      z: 0,
      phase: rand(0, Math.PI * 2),
      spin: rand(-0.7, 0.7),
      bob: rand(0.03, 0.07),
      respawnAt: 0,
      cellKey: null,
      color: evader ? "#ffd34d" : type.color
    };
    this.group.add(node);
    return item;
  }

  createPickup(kind) {
    const type = PICKUP_TYPES[kind];
    const node = cloneAsset(this.assets[type.model], { castShadow: false, receiveShadow: false });
    if (kind === "gem") tintModel(node, "#6dffc4", 0.35);
    const coinValue = kind === "coin" ? [1, 1, 2, 2, 3, 5][Math.floor(Math.random() * 6)] : 0;
    const item = {
      kind,
      typeKey: kind,
      type,
      node,
      value: kind === "coin" ? coinValue : 0,
      coinValue,
      radius: type.radius,
      baseScale: type.scale,
      active: false,
      temporary: false,
      evader: false,
      x: 0,
      z: 0,
      phase: rand(0, Math.PI * 2),
      spin: rand(-1.4, 1.4),
      bob: kind === "bonus" ? 0.10 : 0.04,
      respawnAt: 0,
      cellKey: null,
      color: type.color
    };
    this.group.add(node);
    return item;
  }

  randomPosition(minRadius = 7, maxRadius = this.spawnRadius) {
    const angle = rand(0, Math.PI * 2);
    const radius = Math.sqrt(rand(0, 1)) * maxRadius;
    const safeRadius = Math.max(minRadius, radius);
    return {
      x: Math.cos(angle) * safeRadius,
      z: Math.sin(angle) * safeRadius
    };
  }

  randomPositionNear() {
    const angle = rand(0, Math.PI * 2);
    const radius = rand(7, Math.min(29, this.spawnRadius - 2));
    return {
      x: Math.cos(angle) * radius,
      z: Math.sin(angle) * radius
    };
  }

  place(item, x, z) {
    item.x = x;
    item.z = z;
    item.active = true;
    item.node.visible = true;
    item.phase = rand(0, Math.PI * 2);
    item.spin = rand(-1.1, 1.1);
    const scale = item.baseScale * rand(0.96, 1.12);
    item.radius = item.type.radius * (scale / item.baseScale);
    item.node.position.set(x, item.kind === "bonus" ? 0.38 : item.kind === "coin" ? 0.08 : 0.04, z);
    item.node.rotation.set(0, rand(0, Math.PI * 2), 0);
    item.node.scale.setScalar(scale);
    this.removeFromGrid(item);
    this.addToGrid(item);
  }

  reset(spawnRadius = ARENA_RADIUS - 8) {
    this.spawnRadius = spawnRadius;
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      if (!item.temporary) continue;
      this.removeFromGrid(item);
      if (item.node.parent) item.node.parent.remove(item.node);
      this.items.splice(i, 1);
    }
    let foodIndex = 0;
    for (const item of this.items) {
      let pos;
      if (item.kind === "food") {
        pos = foodIndex < 24 ? this.randomPositionNear() : this.randomPosition();
        foodIndex += 1;
      } else {
        pos = this.randomPosition(10);
      }
      this.place(item, pos.x, pos.z);
      item.respawnAt = 0;
    }
  }

  addToGrid(item) {
    const key = `${Math.floor(item.x / this.cellSize)}|${Math.floor(item.z / this.cellSize)}`;
    item.cellKey = key;
    let set = this.grid.get(key);
    if (!set) {
      set = new Set();
      this.grid.set(key, set);
    }
    set.add(item);
  }

  removeFromGrid(item) {
    if (!item.cellKey) return;
    const set = this.grid.get(item.cellKey);
    if (set) {
      set.delete(item);
      if (set.size === 0) this.grid.delete(item.cellKey);
    }
    item.cellKey = null;
  }

  moveItem(item, x, z) {
    item.x = x;
    item.z = z;
    const nextKey = `${Math.floor(x / this.cellSize)}|${Math.floor(z / this.cellSize)}`;
    if (nextKey !== item.cellKey) {
      this.removeFromGrid(item);
      this.addToGrid(item);
    }
  }

  queryNear(x, z, radius, callback) {
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minZ = Math.floor((z - radius) / this.cellSize);
    const maxZ = Math.floor((z + radius) / this.cellSize);
    for (let cx = minX; cx <= maxX; cx += 1) {
      for (let cz = minZ; cz <= maxZ; cz += 1) {
        const set = this.grid.get(`${cx}|${cz}`);
        if (!set) continue;
        for (const item of [...set]) {
          if (item.active) callback(item);
        }
      }
    }
  }

  findNearest(x, z, maxDistance = 28) {
    let best = null;
    let bestD2 = maxDistance * maxDistance;
    this.queryNear(x, z, maxDistance, (item) => {
      if (item.kind !== "food") return;
      const dx = item.x - x;
      const dz = item.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = item;
      }
    });
    return best;
  }

  consume(item, snake, time) {
    item.active = false;
    item.node.visible = false;
    this.removeFromGrid(item);

    if (item.kind === "food") {
      snake.grow(item.value);
      snake.foodEaten += 1;
    } else if (item.kind === "coin") {
      snake.runCoins += item.coinValue;
    } else if (item.kind === "bonus") {
      snake.bonuses += 1;
      snake.grow(0.8);
    } else if (item.kind === "gem") {
      snake.runGems += 1;
    }

    if (this.onCollect) this.onCollect(item, snake);

    if (item.temporary) return;
    const respawn = item.type.respawn || [5, 10];
    item.respawnAt = time + rand(respawn[0], respawn[1]);
  }

  update(dt, time, snakes) {
    for (const item of this.items) {
      if (!item.active) {
        if (!item.temporary && time >= item.respawnAt) {
          const pos = item.kind === "food" ? this.randomPosition() : this.randomPosition(10);
          this.place(item, pos.x, pos.z);
        }
        continue;
      }

      if (item.kind === "food" && item.evader) {
        let nearest = null;
        let nearestD2 = 36;
        for (const snake of snakes) {
          if (!snake.alive) continue;
          const dx = item.x - snake.headPos.x;
          const dz = item.z - snake.headPos.z;
          const d2 = dx * dx + dz * dz;
          if (d2 < nearestD2) {
            nearestD2 = d2;
            nearest = snake;
          }
        }
        if (nearest && nearestD2 > 0.1) {
          const dx = item.x - nearest.headPos.x;
          const dz = item.z - nearest.headPos.z;
          const len = Math.sqrt(nearestD2);
          const speed = 2.4;
          const nx = item.x + (dx / len) * speed * dt;
          const nz = item.z + (dz / len) * speed * dt;
          const dist = Math.hypot(nx, nz);
          if (dist < this.spawnRadius - 1.5) {
            this.moveItem(item, nx, nz);
          } else {
            const scale = (this.spawnRadius - 1.5) / Math.max(dist, 0.001);
            this.moveItem(item, nx * scale, nz * scale);
          }
        }
      }

      const baseY = item.kind === "bonus" ? 0.38 : item.kind === "coin" ? 0.08 : 0.04;
      item.node.position.y = baseY + Math.sin(time * 2.2 + item.phase) * item.bob;
      item.node.rotation.y += item.spin * dt;
      if (item.kind === "coin" || item.kind === "bonus" || item.kind === "gem") {
        item.node.rotation.z = Math.sin(time * 1.6 + item.phase) * 0.16;
      }
    }

    for (const snake of snakes) {
      if (!snake.alive) continue;
      const eatRadius = snake.headRadius * 0.82 + 0.5;
      this.queryNear(snake.headPos.x, snake.headPos.z, eatRadius, (item) => {
        if (!item.active) return;
        if (item.kind !== "food" && !snake.isPlayer) return;
        const dx = item.x - snake.headPos.x;
        const dz = item.z - snake.headPos.z;
        const reach = snake.headRadius * 0.8 + item.radius + 0.14;
        if (dx * dx + dz * dz <= reach * reach) {
          this.consume(item, snake, time);
        }
      });
    }

    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const item = this.items[i];
      if (item.temporary && !item.active) {
        if (item.node.parent) item.node.parent.remove(item.node);
        this.items.splice(i, 1);
      }
    }
  }

  addOrb(x, z, color, value, scale = 1) {
    const geometry = ORB_GEOMETRY;
    const material = createToonMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.55
    });
    const node = new THREE.Mesh(geometry, material);
    node.castShadow = true;
    node.receiveShadow = false;
    node.scale.setScalar(scale);
    this.group.add(node);
    const item = {
      kind: "food",
      typeKey: "orb",
      type: { value, radius: 0.26 * scale, scale: 1, color, label: "质量" },
      node,
      value,
      radius: 0.26 * scale,
      baseScale: scale,
      active: true,
      temporary: true,
      evader: false,
      x,
      z,
      phase: rand(0, Math.PI * 2),
      spin: rand(-1.4, 1.4),
      bob: 0.05,
      respawnAt: 0,
      cellKey: null,
      color
    };
    this.items.push(item);
    this.place(item, x, z);
    return item;
  }

  addCoin(x, z, value = 1) {
    const item = this.createPickup("coin");
    item.temporary = true;
    item.coinValue = value;
    item.value = value;
    item.baseScale = 0.9;
    this.items.push(item);
    this.place(item, x, z);
    return item;
  }

  getActiveItems() {
    return this.items.filter((item) => item.active);
  }
}
