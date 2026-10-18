import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RenderBudget } from './render-budget.js';
import { createJayfrontForest } from './jayfront-vegetation.js';
import { terrainHeight, createCountrysideLandscape, createCountrysideMeadow, createCourseTurf, createCourseStripeMaterial } from './countryside-ground.js';
import { createCountrysideVillage } from './countryside-village.js';
import { COUNTRY_PALETTE as COUNTRY } from './countryside-layout.js';
import { raceCameraFrame, gateBlocksRider } from './race-view.js';

const ROUTE = 650;
const PALETTE = ['#6b8059', '#c59155', '#6d87a0', '#bd7363', '#92789b', '#e8dfc8'];
const CHARACTERS = ['woody', 'buzz', 'jessie', 'rex', 'alien', 'bopeep'];
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
const UP = new THREE.Vector3(0, 1, 0);

function randomSource(seed = 94731) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
}

function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  return object;
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height; draw(canvas.getContext('2d'));
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function standard(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: .88, ...extra });
}

function beam(parent, a, b, width, material) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b), direction = end.clone().sub(start);
  const part = mesh(new THREE.BoxGeometry(width, direction.length(), width), material);
  part.position.copy(start).add(end).multiplyScalar(.5);
  part.quaternion.setFromUnitVectors(UP, direction.normalize()); parent.add(part);
}

/** A participant owns each horse. The menu horse is an explicitly local preview. */
export class RaceWorld {
  constructor(canvas, { onReady } = {}) {
    Object.assign(this, { canvas, players: new Map(), selfId: null, phase: 'idle', focus: 'home', quality: 'high', disposed: false, elapsed: 0, model: null, clips: [], flags: [] });
    canvas.dataset.assetState='loading'; canvas.dataset.sceneVersion='countryside-v2';
    this.clock = new THREE.Clock();
    this.renderStats = { since: performance.now(), frames: 0, workMs: 0, calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0, shadowFrames: 0 };
    this.renderBudget = new RenderBudget(); this.adaptiveTier=0; this.nextShadowAt=0;
    this.lodSections=[]; this.courseHeaders=[]; this.forestWind={value:0}; this.raceCameraNeedsSnap=false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = true;
    this.renderer.info.autoReset = false;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(COUNTRY.horizon); this.scene.fog = new THREE.Fog(COUNTRY.horizon, 125, 620);
    this.camera = new THREE.PerspectiveCamera(48, 1, .1, 2200);
    this.camera.position.set(4.8, 2.9, 5.5); this.lookAt = new THREE.Vector3(0, 1.4, 0);
    this.targetCamera = new THREE.Vector3(); this.targetLook = new THREE.Vector3(); this.camera.lookAt(this.lookAt);
    this.environment = new THREE.Group(); this.scene.add(this.environment);
    this.buildLighting(); this.buildSky(); this.buildLandscape(); this.buildTrack(); this.buildVillage(); this.buildTrees(); this.buildMeadow(); this.batchStaticEnvironment();
    this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(canvas); this.resize();
    this.animate = this.animate.bind(this);
    this.handleVisibility = () => {
      cancelAnimationFrame(this.frame); this.clock.stop();
      this.renderStats = { since: performance.now(), frames: 0, workMs: 0, calls: 0, triangles: 0, shadowCalls: 0, shadowTriangles: 0, shadowFrames: 0 };
      this.canvas.dataset.renderState=document.hidden?'paused':'running';
      if (!document.hidden&&!this.disposed) { this.clock.start(); this.nextShadowAt=0; this.frame=requestAnimationFrame(this.animate); }
    };
    document.addEventListener('visibilitychange',this.handleVisibility); this.handleVisibility();
    new GLTFLoader().load('/assets/racehorse.glb', (gltf) => {
      if (this.disposed) return;
      this.assetError = null;
      this.model = gltf.scene; this.clips = gltf.animations;
      // Animated transforms and skeletons remain intact for independent mixers.
      this.model.traverse((object) => { if (object.isMesh) { object.castShadow = true; object.receiveShadow = false; } });
      for (const racer of this.players.values()) this.attachHorse(racer);
      this.nextShadowAt=0;
      this.canvas.dataset.assetState='ready';
      onReady?.();
    }, undefined, (cause) => {
      if (this.disposed) return;
      this.assetError = new Error('The horse and character models could not load. Refresh the page to try again.', { cause });
      this.canvas.dataset.assetState='error';
      console.warn('Field Club model loading failed:', this.assetError);
      onReady?.(this.assetError);
    });
  }

  buildLighting() {
    this.scene.add(new THREE.HemisphereLight('#e0eced', '#5c7848', 1.3));
    this.sun = new THREE.DirectionalLight('#fff2dd', 2.4); this.sun.position.set(-20, 32, 16); this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -29, right: 29, top: 29, bottom: -29, near: 1, far: 105 });
    this.sun.shadow.bias = -.0003; this.sun.shadow.normalBias = .045; this.sun.shadow.radius = 4;
    this.scene.add(this.sun, this.sun.target);
    const fill = new THREE.DirectionalLight('#d7e9ff', .5); fill.position.set(30, 14, -40); this.scene.add(fill);
  }

  buildSky() {
    const sky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(COUNTRY.sky) }, horizon: { value: new THREE.Color(COUNTRY.horizon) } },
      vertexShader: 'varying vec3 vPosition;void main(){vPosition=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec3 vPosition;uniform vec3 top,horizon;void main(){float h=normalize(vPosition).y;vec3 c=mix(horizon,top,smoothstep(-.02,.7,h));gl_FragColor=vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const dome=mesh(new THREE.SphereGeometry(1600, 32, 16),sky); dome.renderOrder=-1000;
    // Three normally resets info after shadows. Record that pass before the
    // first color draw so diagnostics include the real geometry submission.
    dome.onBeforeRender=()=> { this.shadowDrawCalls=this.renderer.info.render.calls; this.shadowTriangles=this.renderer.info.render.triangles; };
    this.scene.add(dome);
    const random = randomSource(31), cloudMaterial = new THREE.MeshBasicMaterial({ color: '#fffdf0', fog: false }), cloudGeometry = new THREE.SphereGeometry(1, 12, 9);
    const clouds = new THREE.InstancedMesh(cloudGeometry, cloudMaterial, 70), dummy = new THREE.Object3D();
    let cloudIndex = 0;
    for (let index = 0; index < 14; index += 1) {
      const x = (random() - .5) * 1500, y = 140 + random() * 110, z = -250 - random() * 950;
      for (let lobe = 0; lobe < 5; lobe += 1) {
        dummy.position.set(x + (lobe - 2) * 19, y + Math.sin(lobe * 2) * 4, z + random() * 8);
        dummy.scale.set(25 + random() * 16, 10 + random() * 9, 13 + random() * 12); dummy.updateMatrix(); clouds.setMatrixAt(cloudIndex++, dummy.matrix);
      }
    }
    this.scene.add(clouds);
  }

  buildLandscape() {
    this.environment.add(createCountrysideLandscape());
  }

  buildTrack() {
    const track = mesh(new THREE.PlaneGeometry(23.4, 765).rotateX(-Math.PI / 2), createCourseTurf(), 0, .035, -325);
    track.receiveShadow = true; this.environment.add(track);
    const earth = standard(COUNTRY.earth);
    for (const side of [-1, 1]) this.environment.add(mesh(new THREE.BoxGeometry(1.1, .06, 765), earth, side * 12.2, -.015, -325));
    const stripe = createCourseStripeMaterial();
    for (let lane = 0; lane < 6; lane += 2) this.environment.add(mesh(new THREE.PlaneGeometry(3.5, 765).rotateX(-Math.PI / 2), stripe, (lane - 2.5) * 3.5, .041, -325));
    const ivory = standard('#f4edda'), posts = new THREE.InstancedMesh(new THREE.BoxGeometry(.18, 1.45, .18), ivory, 390);
    const dummy = new THREE.Object3D(); let count = 0;
    for (const side of [-1, 1]) {
      for (let index = 0; index < 195; index += 1) { dummy.position.set(side * 12.9, .69, 49 - index * 4); dummy.updateMatrix(); posts.setMatrixAt(count++, dummy.matrix); }
      for (const height of [.54, 1.12]) this.environment.add(mesh(new THREE.BoxGeometry(.14, .14, 780), ivory, side * 12.9, height, -340));
    }
    posts.castShadow = true; posts.receiveShadow = true; this.environment.add(posts);
    const chalk = standard('#f3eddb');
    for (const z of [2, -ROUTE]) this.environment.add(mesh(new THREE.BoxGeometry(23.7, .012, .24), chalk, 0, .053, z));
    this.courseSign(-17, false); this.courseSign(-ROUTE - 1, true);
    for (let index = 1; index < 7; index += 1) {
      const group = new THREE.Group(); group.position.set(15.4, 0, -index * 100);
      group.add(mesh(new THREE.CylinderGeometry(.09, .12, 3.4, 8), ivory, 0, 1.6, 0));
      const sign = this.textSign(`${index * 100}`, '#f5eedc', '#354e3d', 256, 128, 1.6, .8); sign.position.y = 3; group.add(sign); this.environment.add(group);
    }
  }

  textSign(text, background, foreground, width = 512, height = 128, scaleX = 4, scaleY = 1) {
    const texture = canvasTexture(width, height, (context) => {
      context.fillStyle = background; context.fillRect(0, 0, width, height); context.strokeStyle = foreground; context.lineWidth = 4; context.strokeRect(9, 9, width - 18, height - 18);
      context.fillStyle = foreground; context.textAlign = 'center'; context.textBaseline = 'middle'; context.font = `600 ${height * .40}px Georgia,serif`; context.fillText(text, width / 2, height * .52);
    });
    return mesh(new THREE.PlaneGeometry(scaleX, scaleY), new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide }));
  }

  courseSign(z, finish) {
    const group = new THREE.Group(); group.position.z = z;
    const white = standard('#f3ebd7'), green = standard('#49684b');
    for (const side of [-1, 1]) {
      group.add(mesh(new THREE.BoxGeometry(.46, 5.4, .46), white, side * 12.8, 2.6, 0));
      group.add(mesh(new THREE.SphereGeometry(.36, 12, 8), white, side * 12.8, 5.5, 0));
      group.add(mesh(new THREE.BoxGeometry(.9, .28, .9), green, side * 12.8, .14, 0)); this.addFlag(side * 13.7, 5.0, z, side === 1 ? '#d7aa67' : '#799375');
    }
    const crossbar = mesh(new THREE.BoxGeometry(25.8, .58, .35), green, 0, 4.9, 0);
    const sign = this.textSign(finish ? 'THE FINISH' : 'WILLOW PARK', '#f3ebd7', '#3f5943', 768, 128, 6.9, 1.15); sign.position.set(0, 4.9, .22);
    for (const part of [crossbar,sign]) { part.userData.cameraOccluder=true; group.add(part); }
    this.courseHeaders.push({z,parts:[crossbar,sign]}); this.environment.add(group);
  }

  addFlag(x, y, z, color) {
    this.environment.add(mesh(new THREE.CylinderGeometry(.035, .055, y + .4, 8), standard('#f1e8d4'), x, (y + .4) / 2, z));
    const geometry = new THREE.PlaneGeometry(1.35, .76, 9, 3); geometry.translate(.675, -.38, 0);
    const flag = mesh(geometry, standard(color, { side: THREE.DoubleSide }), x, y, z); flag.rotation.y = -.5; flag.userData.base = geometry.attributes.position.array.slice();
    this.flags.push(flag); this.scene.add(flag);
  }

  buildVillage() {
    this.environment.add(createCountrysideVillage({terrainHeight}));
  }

  buildTrees() {
    const forest=createJayfrontForest({wind:this.forestWind,terrainHeight});
    this.environment.add(forest.group);
    this.canvas.dataset.treeSource='jayfront';
    this.canvas.dataset.treeInstances=String(forest.treeCount);
  }

  buildMeadow() {
    const meadow=createCountrysideMeadow();
    this.grass=meadow.grass;
    this.environment.add(meadow.group);
  }

  batchStaticEnvironment() {
    // Route-wide instance bounds previously submitted every tree to the tiny
    // shadow frustum. Small course sections preserve instancing and allow culling.
    const instances=[]; this.environment.traverse((object)=> { if (object.isInstancedMesh) instances.push(object); });
    const matrix=new THREE.Matrix4(),color=new THREE.Color();
    for (const source of instances) {
      const sections=new Map();
      for (let index=0;index<source.count;index+=1) {
        source.getMatrixAt(index,matrix); const sectionLength=source.castShadow?80:240,key=`${matrix.elements[12]<0?'left':'right'}:${Math.floor(matrix.elements[14]/sectionLength)}`;
        if (!sections.has(key)) sections.set(key,[]); sections.get(key).push(index);
      }
      if (sections.size<2) continue;
      const group=new THREE.Group(); group.name=source.name; group.position.copy(source.position); group.quaternion.copy(source.quaternion); group.scale.copy(source.scale); group.visible=source.visible;
      for (const indices of sections.values()) {
        const part=new THREE.InstancedMesh(source.geometry,source.material,indices.length); part.castShadow=source.castShadow; part.receiveShadow=source.receiveShadow;
        indices.forEach((index,offset)=> { source.getMatrixAt(index,matrix); part.setMatrixAt(offset,matrix); if (source.instanceColor) { source.getColorAt(index,color); part.setColorAt(offset,color); } });
        part.computeBoundingSphere(); group.add(part);
        if (source.userData.farGeometry) {
          (this.lodSections??=[]).push({part,near:source.geometry,far:source.userData.farGeometry,center:part.boundingSphere.center.clone()});
        }
      }
      source.parent.add(group); source.removeFromParent(); if (this.grass===source) this.grass=group; source.dispose();
    }
    this.environment.updateMatrixWorld(true); const buckets=new Map();
    for (const section of this.lodSections||[]) section.center.applyMatrix4(section.part.matrixWorld);
    this.environment.traverse((object)=> { if (!object.isMesh||object.isInstancedMesh||object.userData.cameraOccluder||Array.isArray(object.material)) return; const key=object.material.uuid; if (!buckets.has(key)) buckets.set(key,[]); buckets.get(key).push(object); });
    for (const objects of buckets.values()) {
      if (objects.length<2||objects[0].material.transparent) continue;
      const geometries=objects.map((object)=> {
        const geometry=object.geometry.clone(); geometry.applyMatrix4(object.matrixWorld);
        if (!geometry.index) geometry.setIndex(Array.from({length:geometry.attributes.position.count},(_,index)=>index));
        for (const name of Object.keys(geometry.attributes)) if (!['position','normal','uv'].includes(name)) geometry.deleteAttribute(name);
        if (!geometry.attributes.uv) geometry.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
        return geometry;
      });
      const geometry=mergeGeometries(geometries); geometries.forEach((part)=>part.dispose()); if (!geometry) continue;
      const batch=mesh(geometry,objects[0].material); batch.castShadow=true; batch.receiveShadow=true; for (const object of objects) object.parent.remove(object); this.environment.add(batch);
    }
  }

  createRacer(player,lane) {
    const group=new THREE.Group(),mount=new THREE.Group(); group.add(mount); this.scene.add(group);
    const racer={id:player.id,data:player,lane,color:player.color||PALETTE[lane%6],character:player.character||'woody',group,mount,progress:0,target:0,velocity:0,mixer:null,idle:null,gallop:null,materials:new Set(),fallback:false,label:null,name:null,seed:lane*1.71};
    group.position.set((lane-2.5)*3.5,.055,0); this.attachHorse(racer); this.setName(racer,(player.name||'Rider')+(player.isBot?' · AI':'')); return racer;
  }

  attachHorse(racer) {
    racer.mixer?.stopAllAction(); if (racer.model) racer.mixer?.uncacheRoot(racer.model);
    if (racer.fallback) racer.mount.traverse((object)=>object.geometry?.dispose());
    for (const material of racer.materials) material.dispose(); racer.materials.clear(); racer.mount.clear(); racer.fallback=!this.model;
    if (!this.model) { this.attachFallbackHorse(racer); return; }
    const model=cloneSkeleton(this.model),materialCopies=new Map(); racer.model=model;
    model.traverse((object)=> {
      if (!object.isMesh) return;
      const source=Array.isArray(object.material)?object.material:[object.material],copies=source.map((material)=> {
        if (materialCopies.has(material.uuid)) return materialCopies.get(material.uuid);
        const copy=material.clone(); racer.materials.add(copy); materialCopies.set(material.uuid,copy);
        if (material.name==='Accent') copy.color.set(racer.color);
        return copy;
      });
      object.material=Array.isArray(object.material)?copies:copies[0]; object.castShadow=true;
    });
    racer.mount.add(model); racer.mixer=new THREE.AnimationMixer(model);
    const idleClip=THREE.AnimationClip.findByName(this.clips,'Idle'),gallopClip=THREE.AnimationClip.findByName(this.clips,'Gallop');
    if (idleClip) { racer.idle=racer.mixer.clipAction(idleClip); racer.idle.play(); }
    if (gallopClip) { racer.gallop=racer.mixer.clipAction(gallopClip); racer.gallop.play().setEffectiveWeight(0); }
    racer.mixer.setTime(racer.seed*.2); this.selectCharacter(racer);
  }

  selectCharacter(racer) {
    racer.model?.traverse((object)=> { const match=object.name.toLowerCase().match(/^(?:character|rider)[_-](woody|buzz|jessie|rex|alien|bopeep)(?:$|[_\.])/); if (match) object.visible=match[1]===racer.character; });
  }

  attachFallbackHorse(racer) {
    const brown=standard('#97623e'),dark=standard('#483a2f'),cream=standard('#eadbbd'),silk=standard(racer.color); [brown,dark,cream,silk].forEach((material)=>racer.materials.add(material));
    const ellipsoid=(x,y,z,sx,sy,sz,material)=> { const part=mesh(new THREE.SphereGeometry(1,16,12),material,x,y,z); part.scale.set(sx,sy,sz); part.castShadow=true; racer.mount.add(part); return part; };
    ellipsoid(0,1.25,0,.45,.5,.9,brown); const neck=ellipsoid(0,1.8,-.62,.28,.68,.34,brown); neck.rotation.x=-.36; ellipsoid(0,2.15,-1.02,.24,.28,.45,brown);
    for (const side of [-1,1]) {
      racer.mount.add(mesh(new THREE.ConeGeometry(.085,.31,8),brown,side*.15,2.5,-.89));
      for (const z of [-.56,.58]) { const leg=mesh(new THREE.CapsuleGeometry(.09,.91,4,8),brown,side*.29,.58,z); leg.castShadow=true; racer.mount.add(leg,mesh(new THREE.BoxGeometry(.18,.16,.25),dark,side*.29,.1,z-.03)); }
    }
    const tail=mesh(new THREE.CapsuleGeometry(.10,.85,4,8),dark,0,1.17,1.03); tail.rotation.x=-.4; racer.mount.add(tail,mesh(new THREE.BoxGeometry(.72,.12,.67),silk,0,1.73,.1));
    // This loading mount is replaced by the authored animated GLB.
    ellipsoid(0,2.05,.13,.21,.35,.19,silk); ellipsoid(0,2.52,.04,.19,.22,.19,cream); racer.mount.add(mesh(new THREE.CylinderGeometry(.32,.32,.07,20),silk,0,2.7,.05));
  }

  setName(racer,name) {
    if (racer.name===name) return; racer.name=name;
    if (racer.label) { racer.label.material.map.dispose(); racer.label.material.dispose(); racer.group.remove(racer.label); }
    const texture=canvasTexture(512,96,(context)=> { context.fillStyle='rgba(247,241,222,.94)'; context.beginPath(); context.roundRect(25,12,462,70,12); context.fill(); context.fillStyle=racer.color; context.beginPath(); context.arc(62,47,7,0,Math.PI*2); context.fill(); context.fillStyle='#354b38'; context.textAlign='center'; context.textBaseline='middle'; context.font='600 30px sans-serif'; context.fillText(String(name).slice(0,18),275,49); });
    racer.label=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthWrite:false})); racer.label.position.set(0,3.7,0); racer.label.scale.set(2.6,.49,1); racer.group.add(racer.label);
  }

  setPlayers(players,selfId) {
    this.selfId=selfId; const active=new Set();
    players.slice(0,6).forEach((player,index)=> {
      if (player.id==null) return; active.add(player.id);
      const lane=Number.isInteger(player.lane)?clamp(player.lane,0,5):index; let racer=this.players.get(player.id);
      if (!racer) { racer=this.createRacer(player,lane); this.players.set(player.id,racer); }
      racer.data=player; racer.lane=lane;
      const character=CHARACTERS.includes(player.character)?player.character:'woody'; if (racer.character!==character) { racer.character=character; this.selectCharacter(racer); }
      if (player.color&&racer.color!==player.color) {
        racer.color=player.color; racer.model?.traverse((object)=> { if (object.isMesh) for (const material of Array.isArray(object.material)?object.material:[object.material]) if (material.name==='Accent') material.color.set(racer.color); }); racer.name=null;
      }
      this.setName(racer,(player.name||'Rider')+(player.isBot?' · AI':'')); racer.target=clamp(Number(player.progress)||0,0,1);
    });
    for (const [id,racer] of this.players) if (!active.has(id)) { this.releaseRacer(racer); this.players.delete(id); }
  }

  setProgress(players,selfId=this.selfId) {
    this.selfId=selfId; for (const player of players) { const racer=this.players.get(player.id); if (racer) { racer.data=player; racer.target=clamp(Number(player.progress)||0,0,1); } }
  }

  setPhase(status) {
    this.phase=status;
    if (['racing','race','countdown','finished','results'].includes(status)) this.setFocus('race'); else if (status==='waiting') this.setFocus('lobby');
    if (['lobby','waiting','idle'].includes(status)) for (const racer of this.players.values()) { racer.target=racer.progress=0; racer.velocity=0; }
  }

  setFocus(focus) {
    const next=['home','lobby','race'].includes(focus)?focus:'home';
    if (next==='race' && this.focus!=='race') this.raceCameraNeedsSnap=true;
    this.focus=next;
  }

  setQuality(quality) {
    this.quality=quality==='low'?'low':'high'; this.renderBudget.reset(); this.adaptiveTier=0; this.applyRenderBudget();
  }

  applyRenderBudget() {
    const caps=[1.5,1.2,1],shadowSizes=[2048,1536,1024],shadowRates=[30,24,18],high=this.quality==='high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,high?caps[this.adaptiveTier]:1));
    this.renderer.shadowMap.enabled=high; this.grass.visible=high; this.shadowInterval=1000/shadowRates[this.adaptiveTier];
    const size=shadowSizes[this.adaptiveTier];
    if (this.sun.shadow.mapSize.x!==size) { this.sun.shadow.mapSize.set(size,size); this.sun.shadow.map?.dispose(); this.sun.shadow.map=null; }
    this.nextShadowAt=0; this.resize();
  }

  resize() {
    if (this.disposed) return; const rectangle=this.canvas.getBoundingClientRect(),width=Math.max(1,rectangle.width),height=Math.max(1,rectangle.height);
    let top=12,bottom=height-12;
    if (this.focus==='race' && document.body.dataset.screen==='race') {
      const panel=document.getElementById('typing-panel')?.getBoundingClientRect();
      if (panel?.height) bottom=panel.top-rectangle.top-12;
      for (const selector of ['.timer','.leaderboard']) {
        const hud=document.querySelector(selector)?.getBoundingClientRect();
        if (hud?.height && hud.left<rectangle.left+width*.65 && hud.right>rectangle.left+width*.35) top=Math.max(top,hud.bottom-rectangle.top+12);
      }
    }
    this.raceFrame=raceCameraFrame({width,height,top,bottom});
    this.camera.aspect=width/height; this.camera.updateProjectionMatrix(); this.renderer.setSize(width,height,false);
  }

  animate() {
    if (this.disposed||document.hidden) return; this.frame=requestAnimationFrame(this.animate);
    const frameStarted=performance.now();
    const dt=Math.min(this.clock.getDelta(),.05); this.elapsed+=dt; const time=this.elapsed,raceView=this.focus==='race'; this.forestWind.value=time;
    for (const flag of this.flags) { const position=flag.geometry.attributes.position,base=flag.userData.base; for (let index=0;index<position.count;index+=1) position.setZ(index,base[index*3+2]+Math.sin(time*3.1+base[index*3]*4)*.12*(base[index*3]/1.35)); position.needsUpdate=true; }
    for (const racer of this.players.values()) {
      const previous=racer.progress; racer.progress=lerp(racer.progress,racer.target,1-Math.exp(-dt*9)); const speed=Math.abs(racer.progress-previous)*ROUTE/Math.max(dt,.001); racer.velocity=lerp(racer.velocity,speed,1-Math.exp(-dt*4.5));
      racer.group.visible=this.focus!=='home'||racer.id===this.selfId;
      const targetX=this.focus==='home'?0:(racer.lane-2.5)*3.5; racer.group.position.x=lerp(racer.group.position.x,targetX,1-Math.exp(-dt*6)); racer.group.position.z=raceView?-racer.progress*ROUTE:0;
      racer.mount.rotation.y=lerp(racer.mount.rotation.y,this.focus==='home'?3.3:0,1-Math.exp(-dt*6));
      const galloping=raceView&&['racing','race'].includes(this.phase)?clamp((racer.velocity-.12)/3.2,0,1):0;
      if (racer.group.visible) { racer.idle?.setEffectiveWeight(1-galloping); racer.gallop?.setEffectiveWeight(galloping); if (racer.gallop) racer.gallop.timeScale=.9+clamp(racer.velocity/20,0,.5); racer.mixer?.update(dt); }
      racer.label.visible=this.focus==='race'||(this.focus==='lobby'&&racer.id!==this.selfId);
    }
    const self=this.players.get(this.selfId)||this.players.values().next().value;
    if (raceView && this.raceCameraNeedsSnap) for (const racer of this.players.values()) racer.group.position.x=(racer.lane-2.5)*3.5;
    const distance=raceView&&self?self.progress*ROUTE:0,x=raceView&&self?self.group.position.x:0;
    if (raceView) {
      const frame=this.raceFrame;
      this.targetCamera.set(x,frame.elevation,frame.distance-distance); this.targetLook.set(x,frame.lookHeight,-distance);
      this.camera.setViewOffset(frame.width,frame.height,0,frame.offsetY,frame.width,frame.height);
    }
    else {
      this.camera.clearViewOffset();
      if (this.focus==='lobby') { this.targetCamera.set(12.8,7.1,16.5); this.targetLook.set(1.3,1.15,-3); }
      else { this.targetCamera.set(4.8+Math.sin(time*.08)*.09,2.9,5.5); this.targetLook.set(0,1.4,0); }
    }
    const smoothing=raceView&&this.raceCameraNeedsSnap?1:1-Math.exp(-dt*5.2); this.camera.position.lerp(this.targetCamera,smoothing); this.lookAt.lerp(this.targetLook,smoothing); this.camera.lookAt(this.lookAt); this.raceCameraNeedsSnap=false;
    for (const header of this.courseHeaders) for (const part of header.parts) part.visible=!raceView||!gateBlocksRider(header.z,this.camera.position.z,-distance);
    for (const section of this.lodSections) section.part.geometry=this.camera.position.distanceToSquared(section.center)>120*120?section.far:section.near;
    this.sun.position.set(x-20,32,16-distance); this.sun.target.position.set(x,0,-distance);
    const shadowFrame=this.renderer.shadowMap.enabled&&frameStarted>=this.nextShadowAt;
    if (shadowFrame) { this.renderer.shadowMap.needsUpdate=true; this.nextShadowAt=Math.max(this.nextShadowAt+(this.shadowInterval||1000/30),frameStarted); }
    this.renderer.info.reset(); this.shadowDrawCalls=0; this.shadowTriangles=0;
    this.renderer.render(this.scene,this.camera);
    const stats=this.renderStats; stats.frames+=1; stats.workMs+=performance.now()-frameStarted; stats.calls+=this.renderer.info.render.calls-this.shadowDrawCalls; stats.triangles+=this.renderer.info.render.triangles-this.shadowTriangles; stats.shadowCalls+=this.shadowDrawCalls; stats.shadowTriangles+=this.shadowTriangles; if (shadowFrame) stats.shadowFrames+=1;
    if (frameStarted-stats.since>=1000) {
      const interval=frameStarted-stats.since;
      const frameMs=interval/stats.frames,workMs=stats.workMs/stats.frames;
      Object.assign(this.canvas.dataset,{renderFps:(stats.frames*1000/interval).toFixed(1),frameMs:frameMs.toFixed(1),renderMs:workMs.toFixed(1),drawCalls:Math.round(stats.calls/stats.frames).toString(),triangles:Math.round(stats.triangles/stats.frames).toString(),totalDrawCalls:Math.round((stats.calls+stats.shadowCalls)/stats.frames).toString(),totalTriangles:Math.round((stats.triangles+stats.shadowTriangles)/stats.frames).toString(),renderQuality:this.quality,renderTier:String(this.adaptiveTier),pixelRatio:this.renderer.getPixelRatio().toFixed(2),shadowFps:(stats.shadowFrames*1000/interval).toFixed(1)});
      if (this.quality==='high') { const tier=this.renderBudget.sample(frameMs,interval,workMs); if (tier!==this.adaptiveTier) { this.adaptiveTier=tier; this.applyRenderBudget(); } }
      stats.since=frameStarted; stats.frames=0; stats.workMs=0; stats.calls=0; stats.triangles=0; stats.shadowCalls=0; stats.shadowTriangles=0; stats.shadowFrames=0;
    }
  }

  releaseRacer(racer) {
    racer.mixer?.stopAllAction(); if (racer.model) racer.mixer?.uncacheRoot(racer.model);
    if (racer.fallback) racer.mount.traverse((object)=>object.geometry?.dispose()); for (const material of racer.materials) material.dispose();
    if (racer.label) { racer.label.material.map.dispose(); racer.label.material.dispose(); } this.scene.remove(racer.group);
  }

  dispose() {
    this.disposed=true; cancelAnimationFrame(this.frame); document.removeEventListener('visibilitychange',this.handleVisibility); this.resizeObserver.disconnect(); for (const racer of this.players.values()) this.releaseRacer(racer);
    const geometries=new Set(),materials=new Set(),textures=new Set();
    const collect=(object)=> { if (object.geometry) geometries.add(object.geometry); if (object.material) for (const material of Array.isArray(object.material)?object.material:[object.material]) { materials.add(material); for (const value of Object.values(material)) if (value?.isTexture) textures.add(value); } };
    this.scene.traverse(collect); this.model?.traverse(collect); for (const section of this.lodSections) { geometries.add(section.near); geometries.add(section.far); } for (const geometry of geometries) geometry.dispose(); for (const material of materials) material.dispose(); for (const texture of textures) texture.dispose(); this.sun.shadow.dispose(); this.renderer.dispose(); this.players.clear();
  }
}
