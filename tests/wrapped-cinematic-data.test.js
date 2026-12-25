import assert from "node:assert/strict";
import test from "node:test";
import { isCinematicWrapped } from "../src/features/wrapped/wrappedCinematicData.js";
import { faceRotation, nearestWrappedFace, projectWrappedGlobe, wrappedFaceAtPoint, WRAPPED_FACES } from "../src/features/wrapped/wrappedGlobe.js";

const chapters = [
  { id:"totals",kind:"stat",scope:"community",title:"Totals",beats:[{headline:"Your season",style:"tease"},{value:"34",detail:"Matches",style:"stat"}] },
  { id:"identity",kind:"identity",scope:"community",title:"Next season",beats:[{value:"2027",headline:"See you on the pitch",style:"identity"}] },
];
const face = (faceIndex,chapterId) => ({faceIndex,chapterId,scope:"community",title:"Story",value:"34",detail:"Matches",eyebrow:"2026"});
const data = {chapters,keepsake:[face(0,"opening"),face(10,"totals"),face(19,"identity")]};

test("cinematic payload validates sparse physical faces and every replay destination", () => {
  assert.equal(isCinematicWrapped(data),true);
  assert.equal(isCinematicWrapped({...data,keepsake:[face(0,"opening"),{...face(10,"totals"),beatIndex:1},face(19,"identity")]}),true);
  for (const invalid of [
    { ...data, keepsake: [face(0,"opening"),face(10,"totals"),face(18,"identity")] },
    { ...data, keepsake: [face(0,"opening"),face(10,"totals"),face(10,"unknown"),face(19,"identity")] },
    { ...data, keepsake: [face(0,"opening"),face(19,"identity")] },
    { ...data, keepsake: [face(0,"opening"),face(10,"unknown"),face(19,"identity")] },
    { ...data, chapters:[{...chapters[0],beats:[{value:42}]},chapters[1]] },
    { ...data, chapters:[{...chapters[0],beats:[{value:"4",items:[{label:"Wrong",value:2}]}]},chapters[1]] },
    { ...data,keepsake:[face(0,"opening"),{...face(10,"totals"),beatIndex:2},face(19,"identity")] },
    { slides:[] },
  ]) assert.equal(isCinematicWrapped(invalid),false);
});

test("the opening and closing prints are antipodal, sparse faces never settle on blank surfaces", () => {
  const a=WRAPPED_FACES[0].normal,b=WRAPPED_FACES[19].normal;
  assert.ok(a.every((n,i)=>Math.abs(n+b[i])<1e-8));
  const indices=[0,10,19];
  for (let i=0;i<20;i++) {
    const selected=nearestWrappedFace(faceRotation(i),indices,0);
    assert.ok(indices.includes(selected));
  }
  assert.equal(nearestWrappedFace(faceRotation(19),indices,0),19);
});

test("actual projected face hit-testing supports any visible printed panel and rejects blank/star/outside taps", () => {
  const viewport={width:390,height:844},v={radius:175,x:195,y:405};
  for(let index=0;index<20;index++) {
    const p=projectWrappedGlobe(viewport,faceRotation(index),v);
    assert.equal(wrappedFaceAtPoint(p,v.x,v.y,[index]),index);
    assert.equal(wrappedFaceAtPoint(p,v.x,v.y,[ (index+1)%20 ]),null);
    assert.equal(wrappedFaceAtPoint(p,0,0,[index]),null);
    assert.equal(p.radius,175);
  }
  const projection=projectWrappedGlobe(viewport,faceRotation(19),v);
  const neighbor=projection.faces.findIndex((face,i)=>i!==19&&face.normal[2]>.55&&face.visible);
  const n=projection.faces[neighbor].normal;
  assert.equal(wrappedFaceAtPoint(projection,v.x+n[0]*v.radius,v.y-n[1]*v.radius,[19,neighbor]),neighbor);
});

test("validates optional personalized displays and complete evidence groups without truncating rows", () => {
  const rows=Array.from({length:40},(_,i)=>({label:"Player "+i,value:String(i),rank:i+1,mine:i===12}));
  const b={style:"list",headline:"Full list",personal:{label:"Your results",value:"12"},groups:[{label:"Ranking",rows}]};
  const update=beat=>({...data,chapters:[{...chapters[0],beats:[beat]},chapters[1]]});
  assert.ok(isCinematicWrapped(update(b)));
  assert.ok(isCinematicWrapped(update({...b,style:"stat",inline:true,value:"12"})));
  assert.equal(isCinematicWrapped(update({...b,style:"stat",inline:true})),false);
  assert.equal(isCinematicWrapped(update({...b,style:"stat",inline:true,value:"12",groups:undefined})),false);
  assert.equal(isCinematicWrapped(update({...b,style:"stat",value:"12"})),false);
  assert.equal(isCinematicWrapped(update({...b,personal:{label:"Own",value:2}})),false);
  assert.equal(isCinematicWrapped(update({...b,groups:[{label:"Ranking",rows:[{label:"Wrong",value:"2",rank:0}]}]})),false);
  assert.equal(isCinematicWrapped(update({...b,groups:[{label:"Ranking",rows:[{label:"Wrong",value:"2",mine:"yes"}]}]})),false);
});
