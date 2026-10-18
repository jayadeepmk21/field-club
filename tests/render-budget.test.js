import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RenderBudget } from '../client/render-budget.js';
import { RaceWorld } from '../client/world.js';

test('render budget ignores startup stalls and transient slow frames',()=> {
  const budget=new RenderBudget();
  budget.sample(200,1000); budget.sample(80,1000);
  for (let index=0;index<20;index+=1) { budget.sample(33,1000); budget.sample(16.7,1000); }
  assert.equal(budget.tier,0);
});

test('sustained render pressure steps down gradually and needs stable recovery',()=> {
  const budget=new RenderBudget();
  for (let index=0;index<5;index+=1) budget.sample(33,1000);
  assert.equal(budget.tier,1);
  for (let index=0;index<3;index+=1) budget.sample(33,1000);
  assert.equal(budget.tier,2);
  for (let index=0;index<11;index+=1) budget.sample(16.7,1000);
  assert.equal(budget.tier,2);
  budget.sample(16.7,1000); assert.equal(budget.tier,1);
  budget.sample(Number.NaN,10000); assert.equal(budget.tier,1);
  for (const workMs of [Number.NaN,Number.POSITIVE_INFINITY,-1]) {
    budget.sample(16.7,12000,workMs); assert.equal(budget.tier,1);
  }
});

test('a 30Hz compositor cap with fast render work retains full image quality',()=> {
  const budget=new RenderBudget();
  for (let index=0;index<40;index+=1) budget.sample(33.3,1000,3.5);
  assert.equal(budget.tier,0);
});

test('a 1Hz browser throttle with cheap render work does not lower image quality',()=> {
  for (const workMs of [3,5,7,8]) {
    const budget=new RenderBudget();
    for (let index=0;index<40;index+=1) budget.sample(1000,1000,workMs);
    assert.equal(budget.tier,0,`${workMs}ms render work under a 1Hz throttle`);
  }
});

test('cheap work recovers a reduced tier even while callback cadence stays throttled',()=> {
  const budget=new RenderBudget();
  for (let index=0;index<8;index+=1) budget.sample(33,1000,12);
  assert.equal(budget.tier,2);
  for (let index=0;index<11;index+=1) budget.sample(1000,1000,7);
  assert.equal(budget.tier,2);
  budget.sample(1000,1000,7); assert.equal(budget.tier,1);
  for (let index=0;index<12;index+=1) budget.sample(1000,1000,7);
  assert.equal(budget.tier,0);
});

test('sustained expensive render work still lowers quality at throttled callback rates',()=> {
  const budget=new RenderBudget();
  for (let index=0;index<5;index+=1) budget.sample(1000,1000,50);
  assert.equal(budget.tier,1);
  for (let index=0;index<3;index+=1) budget.sample(1000,1000,50);
  assert.equal(budget.tier,2);
});

test('spatial instance batches preserve every placement, tint and shadow setting',()=> {
  const environment=new THREE.Group(),geometry=new THREE.BoxGeometry(1,1,1),material=new THREE.MeshStandardMaterial(),source=new THREE.InstancedMesh(geometry,material,6),matrix=new THREE.Matrix4(),color=new THREE.Color();
  const placements=[[-20,2,-5],[20,3,-5],[-24,4,-85],[24,5,-85],[-28,6,-170],[28,7,-170]],expected=[];
  placements.forEach(([x,y,z],index)=> { matrix.makeTranslation(x,y,z); source.setMatrixAt(index,matrix); color.setHSL(index/6,.7,.5); source.setColorAt(index,color); expected.push({matrix:matrix.toArray(),color:color.toArray()}); });
  source.position.set(3,0,4); source.castShadow=true; source.receiveShadow=true; environment.add(source);
  const world={environment,grass:source}; RaceWorld.prototype.batchStaticEnvironment.call(world);
  assert.equal(world.grass.isGroup,true); assert.deepEqual(world.grass.position.toArray(),[3,0,4]);
  const actual=[];
  environment.traverse((part)=> { if (!part.isInstancedMesh) return; assert.equal(part.castShadow,true); assert.equal(part.receiveShadow,true); assert.equal(part.geometry,geometry); assert.equal(part.material,material); assert.equal(part.count,1); for (let index=0;index<part.count;index+=1) { part.getMatrixAt(index,matrix); part.getColorAt(index,color); actual.push({matrix:matrix.toArray(),color:color.toArray()}); } });
  assert.equal(actual.length,expected.length);
  actual.forEach((value,index)=> { assert.deepEqual(value.matrix,expected[index].matrix); value.color.forEach((channel,offset)=>assert.ok(Math.abs(channel-expected[index].color[offset])<1e-6)); });
});

test('small static meshes still share one draw while retaining transformed geometry',()=> {
  const environment=new THREE.Group(),material=new THREE.MeshStandardMaterial(),geometry=new THREE.BoxGeometry(1,1,1);
  for (const z of [-4,-8,-164,-168]) { const part=new THREE.Mesh(geometry,material); part.position.set(2,3,z); environment.add(part); }
  RaceWorld.prototype.batchStaticEnvironment.call({environment});
  assert.equal(environment.children.length,1);
  assert.equal(environment.children.reduce((sum,part)=>sum+part.geometry.index.count,0),4*geometry.index.count);
  const zRanges=environment.children.map((part)=> { part.geometry.computeBoundingBox(); return [part.geometry.boundingBox.min.z,part.geometry.boundingBox.max.z]; });
  assert.deepEqual(zRanges,[[-168.5,-3.5]]);
});

test('camera-controlled gate headers remain independently hideable after environment batching',()=> {
  const environment=new THREE.Group(),material=new THREE.MeshStandardMaterial(),geometry=new THREE.BoxGeometry(1,1,1);
  const header=new THREE.Mesh(geometry,material); header.userData.cameraOccluder=true; environment.add(header);
  environment.add(new THREE.Mesh(geometry,material),new THREE.Mesh(geometry,material));
  RaceWorld.prototype.batchStaticEnvironment.call({environment});
  assert.equal(header.parent,environment,'the chase camera must retain the original gate mesh');
  assert.equal(environment.children.length,2,'the other static pieces still batch together');
  header.visible=false;
  assert.equal(environment.children.filter(object=>object.visible).length,1);
});
