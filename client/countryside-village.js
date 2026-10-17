import * as THREE from 'three';
import { COUNTRY_PALETTE as P, COTTAGES, BARNS } from './countryside-layout.js';

const UP = new THREE.Vector3(0, 1, 0);

function seeded(seed) {
  return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
}

function paintedTexture(kind) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d'), random = seeded(kind === 'roof' ? 702 : kind === 'stone' ? 119 : 381);
  ctx.fillStyle = '#eeeeee'; ctx.fillRect(0, 0, 256, 256);
  if (kind === 'roof') {
    for (let row = 0; row < 8; row += 1) {
      for (let column = -1; column < 8; column += 1) {
        const x = column * 37 + (row % 2 ? 18.5 : 0), y = row * 32;
        const value = 204 + Math.floor(random() * 35);
        ctx.fillStyle = `rgb(${value},${value},${value})`; ctx.fillRect(x + 1, y + 1, 35, 30);
        ctx.fillStyle = 'rgba(35,35,35,.16)'; ctx.fillRect(x, y + 30, 37, 2);
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x + 2, y + 2, 32, 1);
      }
    }
  } else if (kind === 'stone') {
    for (let row = 0; row < 5; row += 1) {
      for (let column = -1; column < 5; column += 1) {
        const x = column * 58 + (row % 2 ? 29 : 0), y = row * 52;
        const value = 207 + Math.floor(random() * 28);
        ctx.fillStyle = `rgb(${value},${value},${value})`; ctx.fillRect(x + 2, y + 2, 54, 48);
        ctx.strokeStyle = 'rgba(65,60,50,.12)'; ctx.lineWidth = 2; ctx.strokeRect(x + 2, y + 2, 54, 48);
      }
    }
  } else if (kind === 'wood') {
    for (let board = 0; board < 8; board += 1) {
      const value = 213 + Math.floor(random() * 25);
      ctx.fillStyle = `rgb(${value},${value},${value})`; ctx.fillRect(board * 32, 0, 31, 256);
      ctx.fillStyle = 'rgba(50,45,35,.16)'; ctx.fillRect(board * 32, 0, 1, 256);
      for (let grain = 0; grain < 7; grain += 1) {
        ctx.strokeStyle = `rgba(65,55,42,${.025 + random() * .04})`; ctx.lineWidth = .5;
        const x = board * 32 + 3 + random() * 26;
        ctx.beginPath(); ctx.moveTo(x, -2); ctx.bezierCurveTo(x - 3, 80, x + 4, 180, x, 258); ctx.stroke();
      }
    }
  }
  for (let mark = 0; mark < 2400; mark += 1) {
    ctx.fillStyle = mark % 2 ? 'rgba(255,255,255,.06)' : 'rgba(50,45,40,.035)';
    ctx.fillRect(random() * 256, random() * 256, 1 + random() * 2, 1 + random() * 2);
  }
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 4;
  if (kind === 'roof') map.repeat.set(2.2, 1.4);
  if (kind === 'stone') map.repeat.set(.6, .6);
  return map;
}

function materials() {
  const wood = paintedTexture('wood'), roof = paintedTexture('roof');
  const mat = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: .9, ...extra });
  return {
    plaster: mat(P.plaster, { map: paintedTexture('plaster') }),
    sage: mat(P.sage, { map: wood }), timber: mat(P.timber, { map: wood }),
    stone: mat(P.stone, { map: paintedTexture('stone') }),
    slate: mat(P.slate, { map: roof }), tile: mat(P.tile, { map: roof }),
    barn: mat(P.barn, { map: wood }), trim: mat(P.trim),
    glass: mat(P.glass, { roughness: .24, metalness: .1 }),
    iron: mat('#4c5350', { roughness: .65, metalness: .35 }),
    hay: mat('#c6ad71', { map: wood }), foliage: mat('#607447'),
    earth: mat(P.earth),
  };
}

function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material); object.position.set(x, y, z);
  object.castShadow = true; object.receiveShadow = true; parent.add(object); return object;
}

function box(parent, w, h, d, material, x = 0, y = 0, z = 0) {
  return add(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
}

function beam(parent, start, end, width, material, depth = width) {
  const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end), vector = b.clone().sub(a);
  const piece = box(parent, width, vector.length(), depth, material);
  piece.position.copy(a).add(b).multiplyScalar(.5); piece.quaternion.setFromUnitVectors(UP, vector.normalize()); return piece;
}

// A single watertight extruded gable replaces the old unsupported triangle caps.
function gabledWalls(parent, width, depth, floor, eave, ridge, material, x = 0, z = 0) {
  const outline = new THREE.Shape(); outline.moveTo(-width / 2, floor);
  outline.lineTo(width / 2, floor); outline.lineTo(width / 2, eave);
  outline.lineTo(0, ridge); outline.lineTo(-width / 2, eave); outline.closePath();
  const geometry = new THREE.ExtrudeGeometry(outline, { depth, steps: 1, bevelEnabled: true, bevelSegments: 1, bevelThickness: .025, bevelSize: .025, curveSegments: 1 });
  geometry.translate(0, 0, -depth / 2); return add(parent, geometry, material, x, 0, z);
}

function gabledRoof(parent, width, depth, eave, ridge, material, trim, { x = 0, z = 0, overhang = .36 } = {}) {
  const half = width / 2 + overhang, rise = ridge - eave;
  const slope = Math.atan2(rise, width / 2), run = half / Math.cos(slope);
  for (const side of [-1, 1]) {
    const roof = box(parent, run, .23, depth + overhang * 2, material, x + side * half / 2, ridge - Math.tan(slope) * half / 2, z);
    roof.rotation.z = -side * slope;
    for (const end of [-1, 1]) beam(parent, [x, ridge + .04, z + end * (depth / 2 + overhang)], [x + side * half, ridge - Math.tan(slope) * half + .04, z + end * (depth / 2 + overhang)], .12, trim, .13);
    box(parent, .14, .20, depth + .78, trim, x + side * half, ridge - Math.tan(slope) * half - .03, z);
  }
  box(parent, .19, .16, depth + .83, material, x, ridge + .16, z);
}

function hippedRoof(parent, width, depth, eave, ridge, material, trim) {
  const x = width / 2 + .4, z = depth / 2 + .4, r = depth * .21;
  const top = [[-x,eave,z],[x,eave,z],[x,eave,-z],[-x,eave,-z],[0,ridge,r],[0,ridge,-r]];
  const vertices = [], uvs = [];
  const triangle = (a, b, c) => {
    for (const index of [a,b,c]) { vertices.push(...top[index]); uvs.push(top[index][0] / width + .5, top[index][2] / depth + .5); }
  };
  triangle(0,1,4); triangle(1,2,5); triangle(1,5,4); triangle(2,3,5); triangle(3,0,4); triangle(3,4,5);
  // Close the roof's thickness below all four eaves.
  const bottom = top.slice(0,4).map(([vx,vy,vz]) => [vx,vy-.24,vz]);
  for (let i = 0; i < 4; i += 1) {
    const next = (i + 1) % 4;
    for (const point of [top[i],bottom[i],bottom[next],top[i],bottom[next],top[next]]) { vertices.push(...point); uvs.push(point[0]/width+.5,point[2]/depth+.5); }
  }
  for (const index of [0,2,1,0,3,2]) { vertices.push(...bottom[index]); uvs.push(bottom[index][0]/width+.5,bottom[index][2]/depth+.5); }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2)); geometry.computeVertexNormals(); add(parent,geometry,material);
  for (const side of [-1,1]) {
    box(parent,.14,.17,depth+.85,trim,side*x,eave-.12,0);
    box(parent,width+.85,.17,.14,trim,0,eave-.12,side*z);
    beam(parent,[0,ridge,side*r],[-x,eave,side*z],.12,material);
    beam(parent,[0,ridge,side*r],[x,eave,side*z],.12,material);
  }
  box(parent,.19,.16,r*2+.14,material,0,ridge+.07,0);
}

// All window layers have physical depth: dark inset, glass, frame, crossbars,
// projecting sill, and hinged shutters. Front faces point along local +Z.
function windowUnit(parent, m, x, y, z, { width = 1.18, height = 1.5, shutters = true, yaw = 0, flowerBox = false } = {}) {
  const unit = new THREE.Group(); unit.position.set(x,y,z); unit.rotation.y = yaw; parent.add(unit);
  box(unit,width+.22,height+.22,.13,m.timber,0,0,.015);
  box(unit,width,height,.08,m.glass,0,0,.09);
  for (const side of [-1,1]) {
    box(unit,.10,height+.12,.13,m.trim,side*width/2,0,.155);
    box(unit,width+.10,.10,.13,m.trim,0,side*height/2,.155);
    if (shutters) {
      const shutterX=side*(width/2+.31);
      box(unit,.43,height+.16,.12,m.sage,shutterX,0,.12);
      for (const stripe of [-.23,0,.23]) box(unit,.35,.045,.045,m.trim,shutterX,stripe*height,.20);
      for (const hingeY of [-height*.32,height*.32]) box(unit,.15,.035,.04,m.iron,side*(width/2+.12),hingeY,.21);
    }
  }
  box(unit,.065,height,.085,m.trim,0,0,.18); box(unit,width,.065,.085,m.trim,0,.04,.18);
  box(unit,width+.38,.14,.34,m.stone,0,-height/2-.13,.13);
  if (flowerBox) {
    box(unit,width+.12,.25,.36,m.timber,0,-height/2-.37,.25);
    for (let i=0;i<4;i+=1) {
      const plant=add(unit,new THREE.IcosahedronGeometry(.19,0),m.foliage,-width*.36+i*width*.24,-height/2-.18,.28); plant.scale.y=.7;
      add(unit,new THREE.IcosahedronGeometry(.07,0),m.trim,-width*.36+i*width*.24,-height/2+.01,.30);
    }
  }
}

function frontDoor(parent,m,{x=0,z=0,width=1.18,height=2.35,bottom=.48}={}) {
  box(parent,width+.30,height+.14,.17,m.trim,x,bottom+height/2,z+.08);
  box(parent,width,height,.12,m.sage,x,bottom+height/2,z+.19);
  for(const insetY of [.55,1.30]) box(parent,width-.25,.48,.04,m.timber,x,bottom+insetY,z+.27);
  box(parent,width-.27,.35,.045,m.glass,x,bottom+height-.35,z+.27);
  box(parent,.055,height-.12,.04,m.trim,x-width*.35,bottom+height/2,z+.27);
  const knob=add(parent,new THREE.SphereGeometry(.065,8,6),m.iron,x+width*.31,bottom+1.05,z+.31); knob.scale.z=.65;
  box(parent,width+.45,.13,.62,m.stone,x,bottom-.03,z+.30);
  return z+.60;
}

function chimney(parent,m,x,z,top=7.0,bottom=3.7) {
  box(parent,.66,top-bottom,.74,m.stone,x,(top+bottom)/2,z);
  for (const y of [top-.32,top+.02]) box(parent,.83,.12,.91,m.trim,x,y,z);
  for (const dx of [-.18,.18]) {
    add(parent,new THREE.CylinderGeometry(.11,.13,.35,8),m.tile,x+dx,top+.20,z);
    add(parent,new THREE.CylinderGeometry(.125,.125,.025,8),m.iron,x+dx,top+.39,z);
  }
}

function yardSurface(parent, sample, x, z, w, d, material, lift=.035) {
  const geometry = new THREE.PlaneGeometry(w,d,Math.max(1,Math.ceil(w)),Math.max(1,Math.ceil(d))).rotateX(-Math.PI/2);
  const positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i+=1) positions.setY(i,sample(positions.getX(i)+x,positions.getZ(i)+z)+lift);
  geometry.computeVertexNormals(); return add(parent,geometry,material,x,0,z);
}

function localTerrain(x,z,scale,yaw,baseY,terrainHeight) {
  const cosine=Math.cos(yaw),sine=Math.sin(yaw);
  return (lx,lz) => (terrainHeight(x+scale*(lx*cosine+lz*sine),z+scale*(lz*cosine-lx*sine))-baseY)/scale;
}

function groundedBase(group,m,sample,width,depth,top=.48) {
  let low=Infinity;
  for(const x of [-width/2,width/2]) for(const z of [-depth/2,depth/2]) low=Math.min(low,sample(x,z));
  const bottom=low-.28;
  box(group,width+.16,top-bottom,depth+.16,m.stone,0,(top+bottom)/2,0);
  box(group,width+.26,.15,depth+.26,m.stone,0,top-.04,0);
}

function cottageYard(group,m,sample,front,variant) {
  const end=9, start=front+.35,doorX=variant===1?.9:0;
  yardSurface(group,sample,doorX,(start+end)/2,1.48,end-start,m.earth);
  for(let i=0;i<3;i+=1) {
    const z=front+.45+i*.47, y=Math.max(.05,.40-i*.12);
    box(group,1.65-i*.06,.14,.5,m.stone,doorX,Math.max(sample(doorX,z)+.08,y),z);
  }
  for(const side of [-1,1]) {
    const bedX=side*2.3,bedZ=front+(variant===1?2.1:.9);
    yardSurface(group,sample,bedX,bedZ,2.55,1.18,m.earth,.055);
    for(const dz of [-.62,.62]) {
      const z=bedZ+dz;
      beam(group,[bedX-1.32,sample(bedX-1.32,z)+.13,z],[bedX+1.32,sample(bedX+1.32,z)+.13,z],.16,m.stone);
    }
    for(let shrub=0;shrub<5;shrub+=1) {
      const x=bedX-1+shrub*.5,z=bedZ+(shrub%2?.15:-.1),y=sample(x,z)+.25;
      const plant=add(group,new THREE.IcosahedronGeometry(.33,1),m.foliage,x,y,z); plant.scale.set(.75,.85+shrub%2*.2,.8);
      for(let bloom=0;bloom<2;bloom+=1) add(group,new THREE.IcosahedronGeometry(.065,0),variant===1?m.hay:m.trim,x+(bloom-.5)*.13,y+.29,z);
    }
    const fenceX=side*4.45;
    for(const z of [front+.2,front+2.1,front+4.0]) {
      const y=sample(fenceX,z);
      box(group,.14,1.12,.14,m.trim,fenceX,y+.49,z);
      add(group,new THREE.ConeGeometry(.12,.13,4),m.trim,fenceX,y+1.1,z).rotation.y=Math.PI/4;
    }
    for(const rise of [.38,.78]) beam(group,[fenceX,sample(fenceX,front+.2)+rise,front+.2],[fenceX,sample(fenceX,front+4)+rise,front+4],.09,m.trim);
  }
}

function cottage(parent,m,terrainHeight,[x,z,scale,yaw,variant]) {
  const width=variant===2?7.2:7,depth=variant===1?5.6:5.8;
  const sampleWorld=localTerrain(x,z,scale,yaw,0,terrainHeight);
  let baseY=-Infinity;
  for(const lx of [-width/2,width/2]) for(const lz of [-depth/2,depth/2]) baseY=Math.max(baseY,sampleWorld(lx,lz)*scale);
  if(variant===1) for(const lx of [-3.075,-.225]) for(const lz of [depth/2-.805,depth/2+1.345]) baseY=Math.max(baseY,sampleWorld(lx,lz)*scale);
  baseY+=.025;
  const sample=localTerrain(x,z,scale,yaw,baseY,terrainHeight),house=new THREE.Group();
  house.name=`Cottage_${variant}_${x}_${z}`; house.position.set(x,baseY,z); house.scale.setScalar(scale);house.rotation.y=yaw;parent.add(house);
  groundedBase(house,m,sample,width,depth);
  const front=depth/2;
  if(variant===0) {
    gabledWalls(house,width,depth,.48,3.88,6.15,m.plaster);
    gabledRoof(house,width,depth,3.88,6.15,m.tile,m.trim);
    box(house,width+.05,.14,.15,m.timber,0,3.83,front+.06);
    for(const side of [-1,1]) {
      box(house,.14,3.35,.15,m.timber,side*3.43,2.16,front+.06);
      beam(house,[0,6.08,front+.07],[side*3.4,3.87,front+.07],.13,m.timber);
      beam(house,[0,6.04,front+.07],[0,3.88,front+.07],.13,m.timber);
      windowUnit(house,m,side*2.16,2.45,front,{flowerBox:true});
    }
    windowUnit(house,m,0,4.75,front,{width:.76,height:.85,shutters:false});
    frontDoor(house,m,{z:front});
    const porchRoof=box(house,2.3,.17,1.35,m.tile,0,3.05,front+.57);porchRoof.rotation.x=.13;
    for(const side of [-1,1]) {
      box(house,.13,2.55,.13,m.timber,side*1.0,1.76,front+1.04);
      beam(house,[side*1,2.45,front+1.04],[side*.65,2.94,front+1.04],.09,m.timber);
    }
    chimney(house,m,2.15,-.85,6.75,3.2);
  } else if(variant===1) {
    // Broad cross-gabled cottage: a perpendicular front wing changes massing,
    // rather than applying a different color to the same building.
    gabledWalls(house,width,depth,.48,3.62,5.76,m.plaster);
    gabledRoof(house,width,depth,3.62,5.76,m.slate,m.trim);
    const wing=new THREE.Group();wing.position.set(-1.65,0,front+.27);house.add(wing);
    groundedBase(wing,m,(lx,lz)=>sample(lx-1.65,lz+front+.27),2.85,2.15);
    gabledWalls(wing,2.85,2.15,.48,3.30,4.65,m.sage);
    gabledRoof(wing,2.85,2.15,3.30,4.65,m.slate,m.trim,{overhang:.24});
    windowUnit(wing,m,0,2.12,1.09,{width:1.36,height:1.46,shutters:false,flowerBox:true});
    box(wing,2.72,.13,.13,m.trim,0,3.31,1.13);
    beam(wing,[-1.32,3.33,1.13],[0,4.59,1.13],.11,m.trim);beam(wing,[1.32,3.33,1.13],[0,4.59,1.13],.11,m.trim);
    frontDoor(house,m,{x:.9,z:front});
    // Entry canopy connects the main door to the gabled bay.
    const canopy=box(house,2.15,.18,1.32,m.slate,.92,3.07,front+.55);canopy.rotation.x=.11;
    box(house,.13,2.52,.13,m.timber,1.85,1.73,front+1.02);
    windowUnit(house,m,0,4.57,front,{width:.75,height:.82,shutters:false});
    chimney(house,m,-2.20,-.95,6.40,3.0);
  } else {
    // The orchard house uses a four-slope hip roof and a small real dormer.
    box(house,width,3.16,depth,m.plaster,0,2.06,0);
    hippedRoof(house,width,depth,3.77,5.94,m.tile,m.trim);
    box(house,width+.1,.14,depth+.1,m.sage,0,3.52,0);
    const dormer=new THREE.Group();dormer.position.set(0,0,1.55);house.add(dormer);
    gabledWalls(dormer,2.05,1.85,3.84,4.83,5.67,m.plaster);
    gabledRoof(dormer,2.05,1.85,4.83,5.67,m.tile,m.trim,{overhang:.16});
    windowUnit(dormer,m,0,4.44,.95,{width:1.12,height:.74,shutters:false});
    for(const side of [-1,1]) windowUnit(house,m,side*2.21,2.32,front,{width:1.13,height:1.42,flowerBox:side===-1});
    frontDoor(house,m,{z:front,width:1.24});
    // Deep slate porch contrasts with the hip silhouette, keeping the entrance legible.
    const porch=box(house,2.25,.18,1.5,m.slate,0,3.03,front+.60);porch.rotation.x=.13;
    for(const side of [-1,1]) box(house,.13,2.54,.13,m.sage,side*.97,1.75,front+1.16);
    chimney(house,m,2.15,-1,6.43,3.0);
  }
  // Both side elevations are finished because the course reveals each in passing.
  for(const side of [-1,1]) windowUnit(house,m,side*width/2,2.35,-.65,{yaw:side*Math.PI/2,width:1.12,height:1.38,shutters:true});
  cottageYard(house,m,sample,front,variant);
}

function hayBale(parent,m,x,y,z,rotation=.2) {
  const bale=add(parent,new THREE.CylinderGeometry(.60,.60,1.12,12),m.hay,x,y,z);bale.rotation.set(0,0,Math.PI/2);
  const group=new THREE.Group();group.position.set(x,y,z);group.rotation.y=rotation;parent.add(group);bale.position.set(0,0,0);group.add(bale);
  for(const side of [-1,1]) {
    const band=add(group,new THREE.TorusGeometry(.604,.025,4,12),m.timber,side*.36,0,0);band.rotation.y=Math.PI/2;
  }
}

function milkCan(parent,m,x,y,z) {
  add(parent,new THREE.CylinderGeometry(.20,.24,.63,10),m.iron,x,y+.315,z);
  add(parent,new THREE.CylinderGeometry(.12,.19,.18,10),m.iron,x,y+.71,z);
  add(parent,new THREE.CylinderGeometry(.16,.16,.045,10),m.stone,x,y+.82,z);
  for(const side of [-1,1]) {
    const handle=add(parent,new THREE.TorusGeometry(.09,.018,4,8,Math.PI),m.iron,x+side*.20,y+.58,z);handle.rotation.z=side*Math.PI/2;
  }
}

function barn(parent,m,terrainHeight,[x,z],index) {
  const width=10,depth=8,yaw=x<0?.3:-.5,scale=1;
  const preliminary=localTerrain(x,z,1,yaw,0,terrainHeight);
  let baseY=-Infinity;
  for(const lx of [-5,5]) for(const lz of [-4,4]) baseY=Math.max(baseY,preliminary(lx,lz));
  baseY+=.03;
  const sample=localTerrain(x,z,scale,yaw,baseY,terrainHeight),group=new THREE.Group();
  group.name=`Stable_${index}`;group.position.set(x,baseY,z);group.rotation.y=yaw;parent.add(group);
  groundedBase(group,m,sample,width,depth,.35);
  gabledWalls(group,width,depth,.35,5.15,7.85,m.barn);
  gabledRoof(group,width,depth,5.15,7.85,m.slate,m.trim,{overhang:.46});
  for(const side of [-1,1]) {
    box(group,.17,4.72,.18,m.trim,side*4.91,2.73,4.07);
    for(const end of [-1,1]) box(group,.18,4.72,.18,m.trim,side*4.91,2.73,end*3.91);
    box(group,2.27,3.78,.18,m.sage,side*1.17,2.25,4.11);
    for(const y of [.50,4.05]) box(group,2.26,.14,.10,m.trim,side*1.17,y,4.25);
    beam(group,[side*.10,.56,4.26],[side*2.23,3.97,4.26],.13,m.trim,.11);
    for(const y of [1.20,3.29]) box(group,.35,.08,.12,m.iron,side*2.18,y,4.30);
    box(group,.10,.35,.12,m.iron,side*.19,2.20,4.32);
    for(const row of [-1,1]) windowUnit(group,m,side*5.04,3.19,row*2,{yaw:side*Math.PI/2,width:1.18,height:1.34,shutters:false});
    beam(group,[0,7.78,4.04],[side*4.85,5.17,4.04],.16,m.trim);
  }
  box(group,4.85,.20,.25,m.trim,0,4.27,4.18);
  box(group,.14,3.89,.12,m.trim,0,2.25,4.26);
  box(group,10.05,.16,.17,m.trim,0,5.12,4.09);
  // A hayloft with a proper framed hatch, not a floating label panel.
  box(group,1.58,1.34,.14,m.trim,0,6.12,4.08);
  box(group,1.30,1.10,.12,m.sage,0,6.12,4.18);
  for(const side of [-1,1]) beam(group,[side*.57,5.65,4.27],[-side*.57,6.59,4.27],.08,m.trim,.08);
  box(group,.18,2.59,.18,m.trim,0,6.46,4.12);
  for(const y of [5.51,5.78,6.05]) box(group,.75,.08,.10,m.timber,3.13,y,4.08);
  // Roof ventilator: a small louvered cupola with a closed pitched cap.
  box(group,.95,.55,1.10,m.trim,0,8.13,-1.0);
  for(const side of [-1,1]) for(const y of [8.0,8.15,8.30]) box(group,.80,.055,.06,m.sage,0,y,-1+side*.57);
  gabledRoof(group,1.18,1.32,8.39,8.95,m.slate,m.trim,{z:-1,overhang:.12});
  // Open-sided hay shelter stays physically attached to the stable's rear side.
  const shedX=-6.45,shedZ=-.4;
  const shedRoof=box(group,3.17,.20,4.65,m.slate,shedX,3.12,shedZ);shedRoof.rotation.z=.15;
  for(const postX of [-7.74,-5.20]) for(const postZ of [-2.42,1.62]) {
    const bottom=sample(postX,postZ),top=3.12+Math.tan(.15)*(postX-shedX)-.10;
    box(group,.16,top-bottom,.16,m.timber,postX,(top+bottom)/2,postZ);
  }
  for(let i=0;i<3;i+=1) hayBale(group,m,shedX-.30,sample(shedX,shedZ)+.63,shedZ-1.25+i*1.25,.08);
  hayBale(group,m,shedX-.30,sample(shedX,shedZ)+1.72,shedZ,.08);
  const yardStart=4.25,yardEnd=9;
  yardSurface(group,sample,0,(yardStart+yardEnd)/2,4.6,yardEnd-yardStart,m.earth,.04);
  for(const side of [-1,1]) {
    const doorX=side*3.6;
    milkCan(group,m,doorX,sample(doorX,4.65)+.03,4.65);
    if(side<0) milkCan(group,m,doorX-.5,sample(doorX-.5,4.8)+.03,4.8);
  }
}

/** The shared layout is in world coordinates. Front entrances face local +Z. */
export function createCountrysideVillage({ terrainHeight = () => 0 } = {}) {
  const group=new THREE.Group();group.name='WillowParkVillage';const m=materials();
  COTTAGES.forEach((placement)=>cottage(group,m,terrainHeight,placement));
  BARNS.forEach((placement,index)=>barn(group,m,terrainHeight,placement,index));
  let meshes=0,triangles=0;const materialSet=new Set();
  group.traverse((object)=>{if(object.isMesh){meshes+=1;triangles+=(object.geometry.index?.count??object.geometry.attributes.position.count)/3;materialSet.add(object.material);}});
  group.userData={...group.userData,cottages:COTTAGES.length,barns:BARNS.length,meshes,triangles,materials:materialSet.size,frontAxis:'+Z',yardEnd:9};
  return group;
}
