import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { raceResultView, raceCameraFrame, gateBlocksRider } from '../client/race-view.js';

test('a confirmed finisher sees results while other humans retain their active race', () => {
  const room = { status:'racing', kind:'private', hostId:'one', players:[
    {id:'one', finishedAt:5000}, {id:'two', finishedAt:null, dnf:false},
  ] };
  assert.deepEqual(raceResultView(room,'one'), {visible:true,fieldRacing:true,remaining:1,replay:null});
  assert.equal(raceResultView(room,'two').visible,false);
  room.status='finished';
  assert.equal(raceResultView(room,'one').replay,'rematch');
  assert.equal(raceResultView(room,'two').visible,true);
  assert.equal(raceResultView(room,'two').replay,null,'private host still controls the next round');
});

test('public finishers can play again without becoming host or waiting for the pack', () => {
  const room={status:'racing',kind:'public',hostId:'someone-else',players:[{id:'me',finishedAt:3000}]};
  assert.equal(raceResultView(room,'me').replay,'matchmake');
  room.status='finished';
  assert.equal(raceResultView(room,'me').replay,'matchmake');
  room.status='countdown';
  assert.equal(raceResultView(room,'me').visible,false,'an old finish must not cover a new countdown');
});

test('camera keeps the whole local rider and nameplate inside the usable field in every lane', () => {
  const viewports=[
    {width:1920,height:1080,top:164,bottom:765},
    {width:390,height:740,top:146,bottom:540},
    {width:320,height:568,top:140,bottom:370},
    {width:390,height:360,top:84,bottom:170},
    {width:740,height:360,top:84,bottom:170},
  ];
  for (const viewport of viewports) for (let lane=0;lane<6;lane++) for (const progress of [0,.025,.5,1]) {
    const frame=raceCameraFrame(viewport),x=(lane-2.5)*3.5,z=-650*progress;
    const camera=new THREE.PerspectiveCamera(48,viewport.width/viewport.height,.1,2200);
    camera.position.set(x,frame.elevation,z+frame.distance);
    camera.lookAt(x,frame.lookHeight,z);
    camera.setViewOffset(frame.width,frame.height,0,frame.offsetY,frame.width,frame.height);
    camera.updateMatrixWorld(true);
    for (const dx of [-1.3,1.3]) for (const y of [.05,4]) for (const dz of [-1.5,1.5]) {
      const point=new THREE.Vector3(x+dx,y,z+dz).project(camera);
      const sx=(point.x+1)*viewport.width/2,sy=(1-point.y)*viewport.height/2;
      assert.ok(sx>8 && sx<viewport.width-8,`rider clipped horizontally at ${viewport.width}×${viewport.height}, lane ${lane}`);
      assert.ok(sy>viewport.top && sy<viewport.bottom,`rider covered by HUD at ${viewport.width}×${viewport.height}: y=${sy}`);
    }
  }
});

test('overhead gate cannot hide the horse as the chase camera passes through it', () => {
  assert.equal(gateBlocksRider(-17,-7,-21),true);
  assert.equal(gateBlocksRider(-17,-20,-34),false,'gate behind the camera can be restored');
  assert.equal(gateBlocksRider(-17,12,0),false,'start sign remains visible ahead of the rider');
  assert.equal(gateBlocksRider(-651,-637,-650),false,'finish remains visible ahead of the line');
});
