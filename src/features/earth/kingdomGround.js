import { cityPoint } from "./riverfront";
import { random } from "./paint";
import { tree, boat } from "./scenery";
import { sprite } from "./sprites";

const palettes={
  river:["#466344","#76834e","#766674","#b19a85"],
  coast:["#586c42","#96935d","#9b8770","#c7b09a"],
  hills:["#415339","#6c7451","#706b70","#a6a0a0"],
  forest:["#263e2c","#58734a","#675f5b","#b09a78"],
  plains:["#656b40","#9ca05c","#79747a","#bcb1a1"],
};
function polygon(c,pts,color){
  c.fillStyle=color;c.beginPath();c.moveTo(...pts[0]);for(const p of pts.slice(1))c.lineTo(...p);c.closePath();c.fill();
}
function tile(c,x,y,color){
  polygon(c,[cityPoint(x-.5,y-.5),cityPoint(x+.5,y-.5),cityPoint(x+.5,y+.5),cityPoint(x-.5,y+.5)],color);
}
export function kingdomGround(c,map,kit,gold){
  const rnd=random(map.seed);
  const [grass,light,paving,stone]=palettes[map.terrain]||palettes.plains;
  const sky=c.createLinearGradient(0,-300,0,76);
  sky.addColorStop(0,"#332548");sky.addColorStop(.67,"#815a7c");sky.addColorStop(1,"#efb190");
  c.fillStyle=sky;c.fillRect(-300,-400,1500,500);
  // Terrain silhouette: each geography changes the skyline, not just flags.
  for(let j=0;j<3;j++){
    const pts=[[-300,80]];
    for(let x=-300;x<=1080;x+=6){
      const h=(map.terrain==="hills"?60:22)+j*13+Math.sin(x/(66+j*26)+j)*21+Math.sin(x/31+j)*8+rnd()*4;
      pts.push([x,52-h]);
    }
    pts.push([1080,110],[-300,110]);polygon(c,pts,["#745671","#4e435b","#34443b"][j]);
  }
  c.fillStyle=grass;c.fillRect(-300,65,1500,640);
  for(let i=0;i<28000;i++){
    const x=rnd()*1500-300,y=65+rnd()*630;
    c.fillStyle=i%3===0?light:"#11291e36";c.fillRect(x,y,1+rnd()*2,1.1);
  }
  // Render the real navigable grid: no artwork can suggest crossing water or
  // stepping through a rock that the authoritative server forbids.
  for(let y=0;y<map.height;y++)for(let x=0;x<map.width;x++){
    const surface=map.surface(x,y);
    const [u,v]=cityPoint(x,y);
    if(surface==="grass"){
      tile(c,x,y,grass);
      for(let j=0;j<18;j++){
        c.fillStyle=j%3===0?light:"#172d2938";c.fillRect(u-6+rnd()*12,v-4+rnd()*8,1+rnd()*1.5,1);
      }
    }else if(surface==="water"){
      tile(c,x,y,["#263c61","#293f67","#23365a"][Math.floor(rnd()*3)]);
      c.fillStyle=rnd()>.84?"#aa9c9f87":"#6179a240";c.fillRect(u-5+rnd()*7,v-3+rnd()*6,1+rnd()*7,.8);
    }else if(surface==="rock"){
      tile(c,x,y,"#716579");polygon(c,[[u-7,v],[u+7,v],[u+6,v-6-rnd()*5],[u-6,v-10-rnd()*5]],"#95818a");
    }else{
      tile(c,x,y,surface==="deck"?"#9c7862":paving);
      for(let j=0;j<3;j++){
        c.fillStyle=stone+"85";c.fillRect(u-6+(j%2)*3,v-4+j*3.1,11,.65);
      }
    }
  }
  // A continuous paved promenade rings the real waterfront. Only river
  // kingdoms have a crossing; coastal kingdoms terminate at the shore.
  if(map.terrain==="river"||map.terrain==="coast"){
    const edge=map.terrain==="river"?35:34;
    for(let x=1;x<54;x++){
      const [u,v]=cityPoint(x,edge);
      c.fillStyle=stone;c.fillRect(u-6,v,13,2);
    }
    if(map.terrain==="river")for(const x of [12,43]){
      const [u,v]=cityPoint(x,39);sprite(c,kit,"bridge",u,v,"",54,gold);
    }
    const [u,v]=cityPoint(35,38);boat(c,u,v,.66);
  }
  const fountain=map.objects.find(o=>o.kind==="fountain");
  if(fountain){
    const [u,v]=cityPoint(fountain.x,fountain.y-1);
    for(let i=0;i<4;i++){
      c.strokeStyle=i%2?stone:"#4c3f4a";c.lineWidth=1.5;
      c.beginPath();c.ellipse(u,v,44+i*5,20+i*2.3,0,0,Math.PI*2);c.stroke();
    }
  }
  // Greenery beyond the traversable district creates an expandable horizon.
  for(const side of [-1,1])for(let j=0;j<(map.terrain==="forest"?30:16);j++){
    const x=370+side*(430+rnd()*78),y=60+j*20+rnd()*14;
    tree(c,x,y,35+rnd()*28,Math.floor(rnd()*9));
  }
  if(map.terrain==="forest")for(let i=0;i<40;i++)tree(c,rnd()*950-85,55+rnd()*8,30+rnd()*22,i%9);
}
