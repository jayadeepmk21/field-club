import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COUNTRY_PALETTE, COTTAGES, BARNS } from './countryside-layout.js';

// Reused from MK Jayadeep's JAYFRONT, src/game/environment.ts: seeded painted
// leaf cards, cylindrical branches, bark painting, crossed pines and breeze.
// Species profiles and the deliberate village groves are Field Club adaptations.
const seed = (n) => { const x = Math.sin(n * 127.1 + 31.7) * 43758.5453; return x - Math.floor(x); };
const UP = new THREE.Vector3(0, 1, 0);

function texture(width, height, draw) {
  const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; draw(canvas.getContext('2d'));
  const result = new THREE.CanvasTexture(canvas); result.colorSpace = THREE.SRGBColorSpace; result.anisotropy = 2; return result;
}

function merge(parts) {
  const geometry = mergeGeometries(parts); parts.forEach((part) => part.dispose()); return geometry;
}

function breeze(properties, wind, amplitude = .1) {
  const material = new THREE.MeshStandardMaterial(properties);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBreeze = wind;
    shader.vertexShader = 'uniform float uBreeze;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float phase=0.0;
      #ifdef USE_INSTANCING
        phase=instanceMatrix[3].x*.37;
      #endif
      float weight=smoothstep(2.0,5.0,position.y);
      transformed.x+=sin(uBreeze*1.45+phase+position.y*.65)*${amplitude.toFixed(3)}*weight;
      transformed.z+=sin(uBreeze*2.1+phase+position.x*2.0)*${(amplitude * .35).toFixed(3)}*weight;`);
  };
  material.customProgramCacheKey = () => `jayfront-gameplay-leaves-${amplitude}`;
  return material;
}

function paintedLeaves(hue, lightness) {
  return texture(256, 256, (context) => {
    for (let i = 0; i < 780; i++) {
      const angle = seed(i) * Math.PI * 2, radius = Math.sqrt(seed(i + 811)) * 106;
      context.fillStyle = `hsl(${hue + seed(i + 2) * 24} 28% ${lightness + seed(i + 3) * 30}%)`;
      context.beginPath(); context.ellipse(128 + Math.cos(angle) * radius, 128 + Math.sin(angle) * radius * .83, 3 + seed(i + 4) * 6, 2 + seed(i + 5) * 3, angle, 0, Math.PI * 2); context.fill();
    }
  });
}

function paintedBark(birch = false) {
  const map = texture(256, 512, (context) => {
    context.fillStyle = birch ? '#e6e2cb' : '#958675'; context.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 150; i++) {
      context.strokeStyle = birch ? (i % 4 ? '#675d494a' : '#4c4b3bc0') : (i % 3 ? '#40352970' : '#dfc9a655');
      context.lineWidth = birch ? 1 + seed(i) * 2 : 1 + seed(i) * 3; context.beginPath();
      if (birch) { const x = seed(i + 17) * 256, y = seed(i + 31) * 512; context.moveTo(x, y); context.lineTo(x + 3 + seed(i + 8) * 16, y + seed(i) * 2); }
      else for (let y = 0; y <= 512; y += 12) context.lineTo(i * 1.74 + Math.sin(y * .04 + i) * 2, y);
      context.stroke();
    }
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(birch ? 1 : 2, birch ? 1 : 2); return map;
}

function branchGeometry(species) {
  const parts = [];
  const limb = (startArray, endArray, radius, tip) => {
    const start = new THREE.Vector3(...startArray), end = new THREE.Vector3(...endArray);
    const geometry = new THREE.CylinderGeometry(tip ?? (radius > .15 ? .09 : .018), radius, start.distanceTo(end), 8);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, end.clone().sub(start).normalize()));
    geometry.translate(...start.clone().add(end).multiplyScalar(.5).toArray()); parts.push(geometry);
  };
  if (species === 'birch') {
    limb([0,0,0],[.12,6.3,.08],.12,.035);
    for (let i = 0; i < 4; i++) { const angle = i * 2.4; limb([.07,3.1+i*.5,0],[Math.cos(angle)*.9,5.3+i*.45,Math.sin(angle)*.9],.046,.012); }
  } else if (species === 'orchard') {
    limb([0,0,0],[.12,2.2,.05],.20,.085);
    for (let i = 0; i < 5; i++) { const angle = i * 2.4; limb([0,1.1+i*.1,0],[Math.cos(angle)*1.15,2.5+i*.13,Math.sin(angle)*1.15],.08,.023); }
  } else {
    limb([0,0,0],[.18,3.8,.1],.21,.09);
    for (let i = 0; i < 6; i++) { const angle = i * 2.4; limb([.1,1.8+i*.28,0],[Math.cos(angle)*1.7,3.5+i*.28,Math.sin(angle)*1.7],.1,.018); }
  }
  return merge(parts);
}

function crownGeometry(species) {
  const count = species === 'oak' ? 36 : 24;
  const pieces = Array.from({ length: count }, (_, i) => {
    const angle = i * 2.3999;
    const radius = species === 'birch' ? .22 + seed(i+91)*.78 : species === 'orchard' ? .35 + seed(i+91)*.9 : .45 + seed(i+91)*1.55;
    const width = species === 'birch' ? 1.15 + seed(i+17)*.55 : species === 'orchard' ? 1.35 + seed(i+17)*.5 : 2.1 + seed(i+17);
    const height = species === 'birch' ? 1.7 + seed(i+23)*.55 : species === 'orchard' ? 1.2 + seed(i+23)*.5 : 1.8 + seed(i+23);
    const y = species === 'birch' ? 4.0 + seed(i+51)*3.0 : species === 'orchard' ? 2.25 + seed(i+51)*1.2 : 3.1 + seed(i+51)*2.9;
    const geometry = new THREE.PlaneGeometry(width, height);
    geometry.rotateY(angle); geometry.rotateX((seed(i+61)-.5)*(species === 'birch' ? .85 : 1.3));
    geometry.translate(Math.cos(angle)*radius,y,Math.sin(angle)*radius); return geometry;
  });
  const far = merge(pieces.filter((_, i) => i % 2 === 0).map((part) => part.clone()));
  return { near: merge(pieces), far };
}

function createAssets(wind) {
  const barkMap = paintedBark(), birchMap = paintedBark(true);
  const barkTint = new THREE.Color(COUNTRY_PALETTE.timber).lerp(new THREE.Color('#ffffff'),.57);
  const bark = new THREE.MeshStandardMaterial({ map: barkMap, color: barkTint, roughness: 1 });
  const birchBark = new THREE.MeshStandardMaterial({ map: birchMap, color: '#fff9e9', roughness: 1 });
  const foliage = (hue, lightness, emissive) => breeze({ map: paintedLeaves(hue,lightness), alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1, color: '#f4f2df', emissive, emissiveIntensity: .08 },wind);
  const profiles = {};
  for (const [name,hue,lightness] of [['oak',85,34],['birch',76,40],['orchard',89,37]]) {
    const crown = crownGeometry(name);
    profiles[name] = { trunk: branchGeometry(name), crown: crown.near, far: crown.far, bark: name === 'birch' ? birchBark : bark, leaves: foliage(hue,lightness,name === 'birch' ? '#839354' : '#647745') };
  }
  const pineTexture = texture(256,512,(context) => {
    context.fillStyle = '#78634d'; context.fillRect(125,30,6,465);
    for (let layer=0;layer<28;layer++) for (let k=0;k<95;k++) {
      const px=128+(seed(layer*100+k)-.5)*(8+layer*3.65)*2;
      const py=28+layer*15+Math.abs(px-128)*.19+seed(k+layer+60)*18;
      context.fillStyle=`hsl(${105+seed(k+layer)*20} 21% ${32+seed(k+layer*27)*25}%)`;
      context.beginPath(); context.ellipse(px,py,2+seed(k+80)*5,1.5,Math.sign(px-128)*.4,0,7); context.fill();
    }
  });
  profiles.pine = {
    crown: merge([0,1,2].map((i) => { const geometry=new THREE.PlaneGeometry(4,9); geometry.translate(0,4.5,0); geometry.rotateY(i*Math.PI/3); return geometry; })),
    leaves: breeze({ map:pineTexture,alphaTest:.4,alphaToCoverage:true,side:THREE.DoubleSide,roughness:1,color:'#edf1e2',emissive:'#5d704b',emissiveIntensity:.06 },wind,.12),
  };
  return profiles;
}

function speciesBatch(name, profile, count) {
  const crowns = new THREE.InstancedMesh(profile.crown,profile.leaves,count);
  crowns.name=`JAYFRONT ${name} crowns`; crowns.castShadow=true; crowns.receiveShadow=false;
  if (profile.far) crowns.userData.farGeometry=profile.far;
  const trunks = profile.trunk ? new THREE.InstancedMesh(profile.trunk,profile.bark,count) : null;
  if (trunks) { trunks.name=`JAYFRONT ${name} trunks`; trunks.castShadow=true; trunks.receiveShadow=true; }
  return {crowns,trunks};
}

// Kept for earlier callers; all new scenery uses the composed forest below.
export function createJayfrontVegetation(wind,treeCount=168,pineCount=64) {
  const profiles=createAssets(wind),oak=speciesBatch('oak',profiles.oak,treeCount),pine=speciesBatch('pine',profiles.pine,pineCount);
  for (const name of ['birch','orchard']) { const profile=profiles[name]; profile.trunk.dispose(); profile.crown.dispose(); profile.far.dispose(); profile.leaves.map.dispose(); profile.leaves.dispose(); }
  profiles.birch.bark.map.dispose(); profiles.birch.bark.dispose();
  return {trunks:oak.trunks,crowns:oak.crowns,pines:pine.crowns};
}

export function createJayfrontForest({wind,terrainHeight}) {
  const group=new THREE.Group(); group.name='JAYFRONT village groves';
  const profiles=createAssets(wind),counts={oak:88,birch:64,pine:56,orchard:24},batches={};
  for (const [name,count] of Object.entries(counts)) {
    const batch=speciesBatch(name,profiles[name],count); batches[name]=batch;
    if (batch.trunks) group.add(batch.trunks); group.add(batch.crowns);
  }
  const occupied=[],dummy=new THREE.Object3D(),color=new THREE.Color(),placements=[];
  const clear=(x,z,radius)=>Math.abs(x)-radius>14 && !COTTAGES.some(([houseX,houseZ,scale])=>Math.hypot(x-houseX,z-houseZ)<Math.max(10.5*scale,6*scale+radius+2)) && !BARNS.some(([barnX,barnZ])=>Math.hypot(x-barnX,z-barnZ)<9+radius+2) && !occupied.some((other)=>Math.hypot(x-other.x,z-other.z)<Math.min(6,other.radius+radius+.5));
  const put=(name,index,x,z,scale,yaw=seed(index+44)*Math.PI*2)=> {
    const radius=(name==='oak'?2.7:name==='birch'?1.45:name==='pine'?1.8:1.9)*scale;
    const batch=batches[name]; dummy.position.set(x,terrainHeight(x,z)-.035,z); dummy.scale.set(scale*(.94+seed(index+71)*.12),scale,scale); dummy.rotation.y=yaw; dummy.updateMatrix();
    batch.crowns.setMatrixAt(index,dummy.matrix); batch.trunks?.setMatrixAt(index,dummy.matrix);
    color.setHSL(name==='birch'?.215:name==='pine'?.25:.23,.09,.87+seed(index+97)*.1); batch.crowns.setColorAt(index,color);
    occupied.push({x,z,radius}); placements.push({species:name,x,z,scale,radius});
  };
  // Rows beside two cottage clearings, rather than random fruit trees everywhere.
  for (let index=0;index<counts.orchard;index++) {
    const bank=index<12?1:-1,n=index%12,x=bank*((bank>0?49:55)+(n%3)*6.5),z=(bank>0?-88:-176)-Math.floor(n/3)*7;
    put('orchard',index,x,z,.98+seed(index+761)*.12,bank>0?.1:-.1);
  }
  const foreground=[[-20,-10,1.5],[20,-9,1.4],[-22,-43,1.45],[21,-84,1.35],[-20,-124,1.5],[22,-174,1.4],[-19,-257,1.45],[22,-322,1.4],[-20,-444,1.5],[21,-528,1.45],[-20,-614,1.4],[21,-689,1.5]];
  foreground.forEach(([x,z,scale],index)=>put('oak',index,x,z,scale));
  const groves={
    oak:[[-40,18],[39,-49],[-51,-132],[44,-227],[-47,-303],[49,-423],[-46,-505],[45,-592],[-47,-700],[49,-731]],
    birch:[[-49,-79],[58,-161],[-58,-242],[62,-357],[-56,-421],[60,-523],[-60,-600],[60,-689]],
    pine:[[-85,-33],[86,-116],[-94,-211],[96,-300],[-85,-390],[90,-492],[-94,-605]],
  };
  for (const name of ['oak','birch','pine']) {
    const start=name==='oak'?foreground.length:0;
    for (let index=start;index<counts[name];index++) {
      const anchors=groves[name],anchor=anchors[(index-start)%anchors.length];
      const scale=name==='oak'?1+seed(index+183)*.42:name==='birch'?.88+seed(index+279)*.28:.88+seed(index+391)*.4;
      const radius=(name==='oak'?2.7:name==='birch'?1.45:1.8)*scale;
      let found=false;
      for (let attempt=0;attempt<96;attempt++) {
        const n=index*193+attempt*13+(name==='birch'?319:name==='pine'?737:17),angle=seed(n)*Math.PI*2,spread=(name==='oak'?15:name==='birch'?10:15)*(1+Math.floor(attempt/24)*.5),distance=Math.sqrt(seed(n+1))*spread;
        const x=anchor[0]+Math.cos(angle)*distance,z=anchor[1]+Math.sin(angle)*distance;
        if (clear(x,z,radius)) { put(name,index,x,z,scale); found=true; break; }
      }
      // Bounded deterministic outer-field fallback still checks every clearing.
      if (!found) for (let attempt=0;attempt<256;attempt++) {
        const n=index*271+attempt*19,x=(anchor[0]<0?-1:1)*(45+seed(n+31)*80),z=35-seed(n+79)*780;
        if (clear(x,z,radius)) { put(name,index,x,z,scale); found=true; break; }
      }
      if (!found) throw new Error(`Could not place ${name} ${index} outside the village clearings.`);
    }
  }
  group.userData.treeSpecies=counts; group.userData.treePlacements=placements;
  return {group,treeCount:Object.values(counts).reduce((sum,count)=>sum+count,0)};
}
