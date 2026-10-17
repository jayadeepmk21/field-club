import * as THREE from 'three';
import { COUNTRY_PALETTE as P, COTTAGES, BARNS } from './countryside-layout.js';

const clamp = THREE.MathUtils.clamp;
const smoothstep = THREE.MathUtils.smoothstep;
const COURSE_HALF_WIDTH = 13.5;

function randomSource(seed) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

function rollingHeight(x, z) {
  const edge = smoothstep(Math.abs(x), COURSE_HALF_WIDTH, 125);
  const distant = smoothstep(Math.abs(x), 95, 420);
  const nearRoll = 5.7 + Math.sin(x * .017 + z * .007) * 3.3 + Math.cos(z * .012 - x * .01) * 2.2;
  const farRoll = 18 + Math.sin(x * .008 + z * .004) * 10 + Math.cos(z * .006) * 5;
  return -.075 + edge * nearRoll + distant * farRoll;
}

// The houses sit on gently levelled ground rather than on tilted fields. The
// outer falloff stays continuous, so their footings and gardens share the land.
const buildingGrounds = [
  ...COTTAGES.map(([x, z, scale]) => ({ x, z, core: 4.8 * scale, edge: 9 * scale, height: rollingHeight(x, z) })),
  ...BARNS.map(([x, z]) => ({ x, z, core: 7, edge: 12, height: rollingHeight(x, z) })),
];

export function terrainHeight(x, z) {
  if (Math.abs(x) <= COURSE_HALF_WIDTH) return -.075;
  let height = rollingHeight(x, z);
  for (const site of buildingGrounds) {
    const distance = Math.hypot(x - site.x, z - site.z);
    if (distance < site.edge) height = THREE.MathUtils.lerp(height, site.height, 1 - smoothstep(distance, site.core, site.edge));
  }
  return height;
}

function canvasTexture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function grassTexture(base, seed, mown = false) {
  const random = randomSource(seed);
  return canvasTexture(256, 256, (context) => {
    context.fillStyle = base; context.fillRect(0, 0, 256, 256);
    // Broad, almost invisible patches break the sheet before individual fibres
    // appear. These are the same green family on both sides of the fence.
    for (let index = 0; index < 100; index += 1) {
      context.fillStyle = index % 2 ? 'rgba(235,242,217,.022)' : 'rgba(36,68,35,.018)';
      context.beginPath();
      context.ellipse(random() * 256, random() * 256, 6 + random() * 30, 5 + random() * 22, random() * Math.PI, 0, Math.PI * 2); context.fill();
    }
    for (let index = 0; index < 6200; index += 1) {
      const x = random() * 256, y = random() * 256, length = .5 + random() * (mown ? 1.7 : 3.4);
      context.strokeStyle = index % 3 ? 'rgba(227,237,209,.085)' : 'rgba(37,65,34,.075)';
      context.lineWidth = .4 + random() * .55; context.beginPath(); context.moveTo(x, y);
      context.lineTo(x + (random() - .5) * 1.6, y - length); context.stroke();
    }
  });
}

export function createCourseTurf() {
  const map = grassTexture(P.turf, 4519, true);
  // Existing course geometry is 23.4 by 765 metres. The fine fibres describe
  // close-cut grass without turning the racing surface into a noisy carpet.
  map.repeat.set(4, 128);
  return new THREE.MeshStandardMaterial({ color: '#ffffff', map, roughness: 1 });
}

export function createCourseStripeMaterial() {
  return new THREE.MeshStandardMaterial({ color: P.turfStripe, roughness: 1, transparent: true, opacity: .12, depthWrite: false });
}

function landscapeGeometry() {
  // More samples near the course and buildings; broad hillside silhouettes need
  // fewer. This avoids spending dense terrain geometry behind the horizon.
  const xs = new Set([-750, -140, -50, 50, 140, 750]);
  for (let x = -750; x <= 750; x += 30) if (Math.abs(x) >= 140) xs.add(x);
  for (let x = -140; x <= 140; x += 10) if (Math.abs(x) >= 50) xs.add(x);
  for (let x = -50; x <= 50; x += 2.5) xs.add(x);
  const columns = [...xs].sort((a, b) => a - b), rows = 156;
  const positions = [], colors = [], uvs = [], indices = [];
  const base = new THREE.Color(P.meadow), light = new THREE.Color(P.meadowLight), shade = new THREE.Color(P.meadowShade), turf = new THREE.Color(P.turf), color = new THREE.Color();
  for (let row = 0; row < rows; row += 1) {
    const z = -1100 + row * 10;
    for (const x of columns) {
      const patch = Math.sin(x * .047 + Math.cos(z * .019) * 1.7) * Math.cos(z * .039 - x * .011);
      color.copy(base).lerp(patch > 0 ? light : shade, Math.abs(patch) * .20);
      // A close-mown shoulder bridges the track and meadow instead of a hard
      // yellow rectangle meeting a completely unrelated hillside colour.
      const shoulder = 1 - smoothstep(Math.abs(x), 11.7, 16.8);
      color.lerp(turf, shoulder * .62);
      positions.push(x, terrainHeight(x, z), z); color.toArray(colors, colors.length);
      uvs.push(x / 6, z / 6);
    }
  }
  for (let row = 0; row < rows - 1; row += 1) for (let col = 0; col < columns.length - 1; col += 1) {
    const a = row * columns.length + col, b = a + 1, c = a + columns.length, d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(positions.length), 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals(); geometry.computeBoundingSphere();
  return geometry;
}

function approachEndpoints() {
  return [
    ...COTTAGES.map(([x, z, scale, yaw]) => ({ x: x + Math.sin(yaw) * 9 * scale, z: z + Math.cos(yaw) * 9 * scale, yaw, width: 1.75 })),
    ...BARNS.map(([x, z]) => ({ x, z: z + 10, yaw: 0, width: 2.3 })),
  ];
}

function pathCurve(entry) {
  const side = Math.sign(entry.x);
  const start = new THREE.Vector3(side * 14.0, 0, entry.z + 5.5);
  const end = new THREE.Vector3(entry.x, 0, entry.z);
  // End at the outer edge of the village module's own entry yard, with its
  // direction lined up to the front door. No second plane under that yard.
  const controlA = new THREE.Vector3(side * 17.8, 0, entry.z + 4.8);
  const controlB = end.clone().add(new THREE.Vector3(Math.sin(entry.yaw) * 3.8, 0, Math.cos(entry.yaw) * 3.8));
  return new THREE.CubicBezierCurve3(start, controlA, controlB, end);
}

const approaches = approachEndpoints().map((entry) => {
  const curve = pathCurve(entry);
  return { ...entry, curve, samples: curve.getPoints(14) };
});

function createApproachPaths() {
  const positions = [], uvs = [], indices = [], tangent = new THREE.Vector3();
  for (const path of approaches) {
    const segments = 18, offset = positions.length / 3, length = path.curve.getLength();
    for (let index = 0; index <= segments; index += 1) {
      const t = index / segments, point = path.curve.getPoint(t);
      path.curve.getTangent(t, tangent);
      const sideways = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
      const width = path.width * (1 + Math.sin(t * 11 + path.x) * .07);
      for (const side of [-1, 1]) {
        const x = point.x + sideways.x * width * .5 * side, z = point.z + sideways.z * width * .5 * side;
        positions.push(x, terrainHeight(x, z) + .025, z); uvs.push((side + 1) * .5, t * length / 3);
      }
    }
    for (let index = 0; index < segments; index += 1) {
      const a = offset + index * 2; indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); geometry.setIndex(indices); geometry.computeVertexNormals();
  const map = canvasTexture(128, 256, (context) => {
    const random = randomSource(839), image = context.createImageData(128, 256), pigment = new THREE.Color(P.earth).convertLinearToSRGB();
    // A feathered irregular shoulder reads as trampled earth, not a new kerb.
    for (let y = 0; y < 256; y += 1) for (let x = 0; x < 128; x += 1) {
      const edge = Math.min(x / 128, 1 - x / 128), feather = smoothstep(edge + Math.sin(y * .095) * .018 + (random() - .5) * .035, .025, .24);
      const grain = .94 + random() * .12, offset = (y * 128 + x) * 4;
      // Canvas pixels are sRGB; use the authored palette rather than the linear
      // components of THREE.Color for the path's visible pigment.
      image.data[offset] = pigment.r * 255 * grain; image.data[offset + 1] = pigment.g * 255 * grain; image.data[offset + 2] = pigment.b * 255 * grain; image.data[offset + 3] = 210 * feather;
    }
    context.putImageData(image, 0, 0);
  });
  const material = new THREE.MeshStandardMaterial({ map, color: '#ffffff', roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  const paths = new THREE.Mesh(geometry, material); paths.name = 'Soft earth approaches to village entry yards'; paths.receiveShadow = true;
  return paths;
}

export function createCountrysideLandscape() {
  const group = new THREE.Group(); group.name = 'Continuous Willow Park meadow and village approaches';
  const map = grassTexture('#ffffff', 11821);
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', map, vertexColors: true, roughness: 1 });
  const ground = new THREE.Mesh(landscapeGeometry(), material); ground.name = 'One continuous rolling green landscape'; ground.receiveShadow = true;
  group.add(ground, createApproachPaths());
  return group;
}

function tuftGeometry(blades, height, seed) {
  const random = randomSource(seed), positions = [];
  for (let blade = 0; blade < blades; blade += 1) {
    const angle = blade * 2.39996 + random() * .65, ox = Math.cos(angle) * random() * .14, oz = Math.sin(angle) * random() * .14;
    const width = (.028 + random() * .035) * (height < .2 ? .7 : 1), h = height * (.58 + random() * .60);
    const wx = Math.cos(angle) * width, wz = Math.sin(angle) * width, bendX = Math.cos(angle + .75) * h * .31, bendZ = Math.sin(angle + .75) * h * .31;
    const a = [ox - wx, 0, oz - wz], b = [ox + wx, 0, oz + wz];
    const c = [ox + bendX * .4 - wx * .48, h * .57, oz + bendZ * .4 - wz * .48], d = [ox + bendX * .4 + wx * .48, h * .57, oz + bendZ * .4 + wz * .48];
    const tip = [ox + bendX, h, oz + bendZ]; positions.push(...a, ...b, ...c, ...b, ...d, ...c, ...c, ...d, ...tip);
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); geometry.computeVertexNormals();
  return geometry;
}

function flowerGeometry() {
  const positions = [], colors = [], cream = new THREE.Color('#f3eed5'), gold = new THREE.Color('#d6b16c'), stem = new THREE.Color(P.meadowShade);
  const triangle = (a, b, c, color) => { positions.push(...a, ...b, ...c); for (let i = 0; i < 3; i += 1) color.toArray(colors, colors.length); };
  triangle([-.008, 0, 0], [.008, 0, 0], [.012, .26, -.02], stem);
  triangle([0, .08, 0], [.09, .16, -.025], [.004, .13, -.005], stem);
  for (let petal = 0; petal < 5; petal += 1) {
    const angle = petal * Math.PI * .4, next = angle + Math.PI * .4;
    const a = [Math.cos(angle) * .027, .267, Math.sin(angle) * .027 - .02];
    const b = [Math.cos(angle + .26) * .093, .274, Math.sin(angle + .26) * .093 - .02];
    const c = [Math.cos(angle + .65) * .092, .274, Math.sin(angle + .65) * .092 - .02];
    const d = [Math.cos(next) * .027, .267, Math.sin(next) * .027 - .02];
    triangle(a, c, b, cream); triangle(a, d, c, cream);
    triangle([0, .275, -.02], d.map((v, index) => index === 1 ? .275 : v), a.map((v, index) => index === 1 ? .275 : v), gold);
  }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); geometry.computeVertexNormals(); return geometry;
}

function clearOfBuildings(x, z) {
  for (const [bx, bz, scale, yaw] of COTTAGES) {
    const dx = x - bx, dz = z - bz, localX = dx * Math.cos(yaw) - dz * Math.sin(yaw), localZ = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    if (Math.abs(localX) < 4.6 * scale && localZ > -4.2 * scale && localZ < 3.7 * scale) return false;
    if (Math.abs(localX) < 1.25 * scale && localZ > 2.5 * scale && localZ < 9.5 * scale) return false;
  }
  if (!BARNS.every(([bx, bz]) => Math.abs(x - bx) > 7 || z - bz < -6 || z - bz > 10)) return false;
  for (const path of approaches) {
    if (Math.abs(z - path.z) > 8) continue;
    for (let index = 1; index < path.samples.length; index += 1) {
      const a = path.samples[index - 1], b = path.samples[index], dx = b.x - a.x, dz = b.z - a.z;
      const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1);
      if (Math.hypot(x - a.x - dx * t, z - a.z - dz * t) < path.width * .34) return false;
    }
  }
  return true;
}

// Sparse clumps leave room for the green ground surface. Density follows the
// fence shoulders and garden beds, with separate loose patches in the meadow.
export function createCountrysideMeadow() {
  const group = new THREE.Group(); group.name = 'Meadow planting';
  const grass = new THREE.Group(); grass.name = 'Quality controlled meadow tufts and wildflowers'; group.add(grass);
  const random = randomSource(58017), rough = [], short = [], flowers = [];
  const clusters = Array.from({ length: 110 }, (_, index) => ({ x: (index % 2 ? -1 : 1) * (17.5 + random() * 36), z: 42 - random() * 780, radius: 1.5 + random() * 3.3 }));
  const place = (target, x, z, scale) => { if (clearOfBuildings(x, z)) target.push({ x, z, scale, yaw: random() * Math.PI * 2 }); };
  for (let index = 0; index < 2600; index += 1) {
    if (index < 1450) {
      const side = index % 2 ? -1 : 1, z = 43 - random() * 780;
      // These tussocks start outside the white rails. There is no knee-high
      // forest growing through the racing horses' legs.
      const x = side * (14.15 + Math.pow(random(), .7) * 6.3);
      const patch = Math.sin(z * .067 + side) + Math.cos(z * .129);
      if (patch > -.8 || random() < .16) place(rough, x, z, .54 + random() * .75);
    } else {
      const cluster = clusters[index % clusters.length], angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * cluster.radius;
      place(rough, cluster.x + Math.cos(angle) * radius, cluster.z + Math.sin(angle) * radius, .5 + random() * 1.12);
    }
  }
  for (let index = 0; index < 1200; index += 1) {
    const side = index % 2 ? -1 : 1, z = 43 - random() * 780, x = side * (12.05 + random() * 4.6);
    place(short, x, z, .45 + random() * .85);
  }
  // House gardens are small deliberate beds to either side of the entry path,
  // rather than another uniform flower sprinkle across the whole course.
  for (const [x, z, scale, yaw] of COTTAGES) for (const side of [-1, 1]) {
    for (let index = 0; index < 15; index += 1) {
      const lx = side * (2.0 + random() * 2.0) * scale, lz = (4.1 + random() * 2.5) * scale;
      const px = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), pz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
      place(rough, px, pz, .58 + random() * .57);
      if (index % 2 === 0) place(flowers, px + .08, pz + .07, .8 + random() * .6);
    }
  }
  for (let index = 0; index < 85; index += 1) {
    const cluster = clusters[(index * 7) % clusters.length];
    place(flowers, cluster.x + (random() - .5) * 2.5, cluster.z + (random() - .5) * 2.5, .75 + random() * .75);
  }

  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, side: THREE.DoubleSide, emissive: '#334621', emissiveIntensity: .025 });
  const dummy = new THREE.Object3D(), base = new THREE.Color(P.meadow), light = new THREE.Color(P.meadowLight), dark = new THREE.Color(P.meadowShade), color = new THREE.Color();
  const instances = (geometry, points, name, bloom = false) => {
    const mat = bloom ? new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, side: THREE.DoubleSide, roughness: 1 }) : material;
    const batch = new THREE.InstancedMesh(geometry, mat, points.length); batch.name = name; batch.receiveShadow = true; batch.castShadow = false;
    points.forEach((point, index) => {
      dummy.position.set(point.x, terrainHeight(point.x, point.z) + .012, point.z);
      dummy.rotation.set((random() - .5) * .13, point.yaw, (random() - .5) * .13);
      dummy.scale.set(point.scale * (.8 + random() * .4), point.scale, point.scale * (.8 + random() * .4)); dummy.updateMatrix(); batch.setMatrixAt(index, dummy.matrix);
      if (!bloom) { const tone = random(); color.copy(base).lerp(tone > .45 ? light : dark, tone > .45 ? (tone - .45) * .8 : (.45 - tone) * .65); batch.setColorAt(index, color); }
    });
    batch.computeBoundingSphere(); grass.add(batch); return batch;
  };
  instances(tuftGeometry(5, .43, 819), rough, 'Bent five-blade rough meadow clumps');
  instances(tuftGeometry(3, .115, 622), short, 'Low mown fence shoulders');
  instances(flowerGeometry(), flowers, 'Small cream daisies in gardens and meadow patches', true);
  grass.userData.plantCounts = { rough: rough.length, short: short.length, flowers: flowers.length };
  return { group, grass };
}
