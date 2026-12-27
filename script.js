const viewport=document.getElementById('viewport');
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x08111b);
scene.fog=new THREE.FogExp2(0x08111b,.006);

const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.1,500);
camera.position.set(0,3.05,34.5);
camera.lookAt(0,1.78,16.8);

const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.08;
viewport.appendChild(renderer.domElement);

// Clean, direct scene rendering: avoid the unused low-resolution reflection
// and screen-space post-processing passes that softened the whole image.
scene.add(new THREE.HemisphereLight(0xc8ddf4,0x514638,.92));
const sun=new THREE.DirectionalLight(0xffedcf,2.15);
sun.position.set(-24,34,18);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-58;sun.shadow.camera.right=58;
sun.shadow.camera.top=48;sun.shadow.camera.bottom=-48;
sun.shadow.camera.near=1;sun.shadow.camera.far=110;
sun.shadow.bias=-0.00018;sun.shadow.normalBias=.025;
sun.shadow.radius=3;
scene.add(sun);
const stadiumFill=new THREE.DirectionalLight(0x9abce0,.48);
stadiumFill.position.set(24,16,-26);scene.add(stadiumFill);
const warmRim=new THREE.DirectionalLight(0xffd5a0,.62);
warmRim.position.set(0,18,-48);scene.add(warmRim);

const mat=(color,rough=.8)=>new THREE.MeshStandardMaterial({color,roughness:rough,metalness:.05});

// Procedural PBR field and infield materials.
function makeSurfaceMaps(kind){
  const size=512, colorCanvas=document.createElement('canvas'), heightCanvas=document.createElement('canvas');
  colorCanvas.width=colorCanvas.height=heightCanvas.width=heightCanvas.height=size;
  const c=colorCanvas.getContext('2d'), h=heightCanvas.getContext('2d');
  const image=c.createImageData(size,size), heightImage=h.createImageData(size,size);
  let seed=kind==='grass'?73421:91277;
  const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4, n=(rand()-.5);
    if(kind==='grass'){
      const stripe=((Math.floor(x/48)%2)===0)?1.025:.975;
      const blade=(rand()-.5)*11;
      image.data[i]=Math.max(0,Math.min(255,48+blade+n*18))*stripe;
      image.data[i+1]=Math.max(0,Math.min(255,103+blade*1.6+n*15))*stripe;
      image.data[i+2]=Math.max(0,Math.min(255,43+blade+n*12))*stripe;
      heightImage.data[i]=heightImage.data[i+1]=heightImage.data[i+2]=Math.max(0,Math.min(255,145+n*75+blade*2));
    }else{
      const grain=n*25+Math.sin(x*.11+Math.sin(y*.07)*2)*5;
      image.data[i]=Math.max(0,Math.min(255,145+grain));
      image.data[i+1]=Math.max(0,Math.min(255,99+grain*.78));
      image.data[i+2]=Math.max(0,Math.min(255,66+grain*.55));
      heightImage.data[i]=heightImage.data[i+1]=heightImage.data[i+2]=Math.max(0,Math.min(255,132+n*95));
    }
    image.data[i+3]=255;heightImage.data[i+3]=255;
  }
  c.putImageData(image,0,0);h.putImageData(heightImage,0,0);
  const color=new THREE.CanvasTexture(colorCanvas), bump=new THREE.CanvasTexture(heightCanvas);
  color.wrapS=color.wrapT=bump.wrapS=bump.wrapT=THREE.RepeatWrapping;
  color.repeat.set(kind==='grass'?9:5,kind==='grass'?9:5);bump.repeat.copy(color.repeat);
  if(THREE.SRGBColorSpace)color.colorSpace=THREE.SRGBColorSpace;
  color.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  bump.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  return {map:color,bumpMap:bump,bumpScale:kind==='grass'?.075:.11,roughness:kind==='grass'?.94:.88,metalness:0};
}
const grassPBR=makeSurfaceMaps('grass'), dirtPBR=makeSurfaceMaps('dirt');



const field=new THREE.Mesh(new THREE.PlaneGeometry(90,90),new THREE.MeshStandardMaterial({color:0xffffff,...grassPBR}));
field.rotation.x=-Math.PI/2;field.position.z=-18;field.receiveShadow=true;scene.add(field);

// The field uses a continuous PBR surface; removing oversized flat blade
// triangles keeps the turf from reading as scattered green confetti.


const infield=new THREE.Mesh(new THREE.CircleGeometry(18,64),new THREE.MeshStandardMaterial({color:0xffffff,...dirtPBR}));
infield.rotation.x=-Math.PI/2;infield.rotation.z=Math.PI/4;infield.position.set(0,.012,-4);infield.scale.set(1,.72,1);scene.add(infield);

[{x:11.5,z:0},{x:0,z:-18},{x:-11.5,z:0}].forEach(p=>{
  const base=new THREE.Mesh(new THREE.BoxGeometry(1.15,.08,1.15),mat(0xf1eee2,.55));
  base.position.set(p.x,.06,p.z);base.rotation.y=Math.PI/4;scene.add(base);
});

// MLB home plate: a 17-inch-wide front with tapered shoulders and a rear point.
const plateShape=new THREE.Shape();
plateShape.moveTo(-1.05,0);
plateShape.lineTo(1.05,0);
plateShape.lineTo(1.05,-.72);
plateShape.lineTo(0,-1.55);
plateShape.lineTo(-1.05,-.72);
plateShape.closePath();
const plateGeometry=new THREE.ShapeGeometry(plateShape);
plateGeometry.rotateX(-Math.PI/2);
const plate=new THREE.Mesh(plateGeometry,mat(0xf2f0df,.35));
plate.position.set(0,.075,17.95);
plate.receiveShadow=true;
scene.add(plate);

// Keep home plate on the same physically lit material system as the field.


const stand=new THREE.Mesh(new THREE.BoxGeometry(110,18,18),mat(0x20252c,.7));
stand.position.set(0,8,-42);scene.add(stand);
const fanGeometry=new THREE.BoxGeometry(.22,.32,.16);
const fanMaterials=[0x6e8ba3,0xc2ad91,0x3e5268,0xb96c55].map(color=>mat(color));
const fanPositions=[[],[],[],[]];
for(let r=0;r<7;r++){
  const tier=new THREE.Mesh(new THREE.BoxGeometry(112,2+r*.15,3),mat(r%2?0x29323b:0x343e49));
  tier.position.set(0,2+r*2,-34-r*.9);scene.add(tier);
  for(let c=0;c<85;c++){
    fanPositions[(c+r)%4].push(new THREE.Vector3(-54+c*1.28,3+r*1.85,-33-r*.9));
  }
}
// Instance the crowd figures by material instead of creating 595 individual draw calls.
fanPositions.forEach((positions,index)=>{
  const fans=new THREE.InstancedMesh(fanGeometry,fanMaterials[index],positions.length);
  const transform=new THREE.Object3D();
  positions.forEach((position,instanceIndex)=>{
    transform.position.copy(position);
    transform.updateMatrix();
    fans.setMatrixAt(instanceIndex,transform.matrix);
  });
  fans.instanceMatrix.needsUpdate=true;
  scene.add(fans);
});
// Add a clearly visible upper-deck seating tier above the lower center-field crowd.
const upperDeckFanPositions=[[],[],[],[]];
for(let row=0;row<2;row++){
  const deckY=14.9+row*1.25;
  const deckZ=-38.7-row*2.45;
  const upperTier=new THREE.Mesh(new THREE.BoxGeometry(112,1.05,3.0),mat(row%2?0x3b4650:0x303b46,.68));
  upperTier.position.set(0,deckY,deckZ);
  scene.add(upperTier);
  for(let seat=0;seat<85;seat++){
    const x=-54+seat*1.28;
    upperDeckFanPositions[(seat+row)%4].push(new THREE.Vector3(x,deckY+.62,deckZ+.72));
  }
}
upperDeckFanPositions.forEach((positions,index)=>{
  const fans=new THREE.InstancedMesh(fanGeometry,fanMaterials[index],positions.length);
  const transform=new THREE.Object3D();
  positions.forEach((position,instanceIndex)=>{
    transform.position.copy(position);
    transform.updateMatrix();
    fans.setMatrixAt(instanceIndex,transform.matrix);
  });
  fans.instanceMatrix.needsUpdate=true;
  scene.add(fans);
});
// Add two visible side grandstands so the field feels enclosed by a crowd.
// Tier steps run along the foul-line sides and angle upward away from the field.
const sideFanPositions=[[],[],[],[]];
for(const sideSign of [-1,1]){
  const sideBase=sideSign*47;
  const sideStructure=new THREE.Mesh(new THREE.BoxGeometry(15,15,46),mat(0x202a34,.72));
  sideStructure.position.set(sideSign*55,7.5,-11);scene.add(sideStructure);
  for(let row=0;row<7;row++){
    const tier=new THREE.Mesh(new THREE.BoxGeometry(2.5,1.25,47),mat(row%2?0x303b46:0x3b4650,.68));
    tier.position.set(sideSign*(45.5+row*1.45),2.1+row*1.82,-11);
    scene.add(tier);
    for(let seat=0;seat<29;seat++){
      const z=-32+seat*1.48;
      const colorIndex=(seat+row+(sideSign>0?1:0))%4;
      sideFanPositions[colorIndex].push({x:sideSign*(44.7+row*1.45),y:3.0+row*1.82,z,rotationY:sideSign<0?Math.PI/2:-Math.PI/2});
    }
  }
}
sideFanPositions.forEach((positions,index)=>{
  const fans=new THREE.InstancedMesh(fanGeometry,fanMaterials[index],positions.length);
  const transform=new THREE.Object3D();
  positions.forEach((position,instanceIndex)=>{
    transform.position.set(position.x,position.y,position.z);
    transform.rotation.y=position.rotationY;
    transform.updateMatrix();
    fans.setMatrixAt(instanceIndex,transform.matrix);
  });
  fans.instanceMatrix.needsUpdate=true;
  scene.add(fans);
});
const wall=new THREE.Mesh(new THREE.BoxGeometry(110,1.2,.8),mat(0x153f61));
wall.position.set(0,2.1,-30.2);scene.add(wall);


// Stadium architecture: a continuous upper canopy, support beams, and
// a readable center-field video board create a stronger sense of place.
const canopy=new THREE.Mesh(new THREE.BoxGeometry(114,1.25,22),mat(0x27333d,.62));
canopy.position.set(0,18.2,-41.5);canopy.rotation.x=-.035;canopy.receiveShadow=true;scene.add(canopy);
const fascia=new THREE.Mesh(new THREE.BoxGeometry(112,1.1,1.1),mat(0x132b3d,.55));
fascia.position.set(0,15.8,-31.5);scene.add(fascia);
[-48,-32,32,48].forEach(x=>{
  const support=new THREE.Mesh(new THREE.BoxGeometry(.55,17,.65),mat(0x46515a,.5));
  support.position.set(x,9,-39);scene.add(support);
  const truss=new THREE.Mesh(new THREE.BoxGeometry(.24,1.2,20),mat(0x68737a,.48));
  truss.position.set(x,17.2,-40);scene.add(truss);
});
const mound=new THREE.Mesh(new THREE.CylinderGeometry(5.2,7.2,1.15,48),mat(0x9b704f));
mound.position.set(0,.575,-13.2);scene.add(mound);
const moundTop=new THREE.Mesh(new THREE.CylinderGeometry(2.2,2.2,.08,32),mat(0x92704d));
moundTop.position.set(0,1.18,-13.2);scene.add(moundTop);

[-42,42].forEach(x=>{
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.18,.25,22,12),mat(0x7f8a91,.35));
  pole.position.set(x,11,-31);scene.add(pole);
  for(let i=0;i<12;i++){
    const bulb=new THREE.Mesh(new THREE.BoxGeometry(.55,.32,.18),new THREE.MeshBasicMaterial({color:0xffffff}));
    bulb.position.set(x+(i%4-1.5)*.7,21+Math.floor(i/4)*.45,-30.6);scene.add(bulb);
  }
});

function person(uniform=0xdddeda,skin=0x916149){
  const g=new THREE.Group();
  const jerseyMat=mat(uniform,.72),pantsMat=mat(0xe8e5dc,.82),skinMat=mat(skin,.88);
  const body=new THREE.Mesh(new THREE.SphereGeometry(1,24,18),jerseyMat);
  body.scale.set(.66,.92,.43);body.position.y=2.35;g.add(body);
  const waist=new THREE.Mesh(new THREE.CylinderGeometry(.43,.48,.32,16),pantsMat);
  waist.position.y=1.62;g.add(waist);
  const belt=new THREE.Mesh(new THREE.CylinderGeometry(.45,.45,.10,20),mat(0x24282c,.48));
  belt.position.y=1.78;g.add(belt);
  const collar=new THREE.Mesh(new THREE.TorusGeometry(.19,.045,8,20),mat(0xd9d5c8,.7));
  collar.position.set(0,3.05,.015);collar.rotation.x=Math.PI/2;g.add(collar);
  const head=new THREE.Mesh(new THREE.SphereGeometry(.38,20,16),skinMat);
  head.scale.set(.88,1.08,.9);head.position.y=3.65;g.add(head);
  [-.13,.13].forEach(x=>{
    const eye=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),new THREE.MeshBasicMaterial({color:0xf4eee1}));
    eye.position.set(x,3.68,.33);g.add(eye);
    const pupil=new THREE.Mesh(new THREE.SphereGeometry(.016,8,6),new THREE.MeshBasicMaterial({color:0x17191c}));
    pupil.position.set(x,3.68,.36);g.add(pupil);
  });
  const hair=new THREE.Mesh(new THREE.SphereGeometry(.395,16,10,0,Math.PI*2,0,Math.PI*.48),mat(0x241b16));
  hair.position.set(0,3.72,0);g.add(hair);
  [-.34,.34].forEach(x=>{
    // Pivot the complete leg at the hip so the batter can lift his lead knee.
    const leg=new THREE.Group();
    leg.position.set(x,1.55,-.08);leg.userData.personLeg=x>0?'right':'left';
    const upperLeg=new THREE.Mesh(new THREE.CylinderGeometry(.25,.21,.82,16),pantsMat);
    upperLeg.position.y=-.41;leg.add(upperLeg);
    const calf=new THREE.Mesh(new THREE.CylinderGeometry(.205,.16,.76,16),pantsMat);
    calf.position.set(0,-1.20,0);leg.add(calf);
    const shoe=new THREE.Mesh(new THREE.BoxGeometry(.36,.18,.66),mat(0x25292d,.58));
    shoe.position.set(0,-1.53,.18);leg.add(shoe);
    g.add(leg);
  });
  [-.7,.7].forEach(x=>{
    const sleeve=new THREE.Mesh(new THREE.SphereGeometry(.27,14,12),jerseyMat);
    sleeve.scale.set(.92,.88,.9);sleeve.position.set(x,2.82,0);g.add(sleeve);
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(.16,.13,1.65,14),skinMat);
    arm.position.set(x,2.35,0);arm.rotation.z=x>0?-.35:.35;
    arm.userData.personArm=x>0?'left':'right';g.add(arm);
  });
  g.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  return g;
}

const pitcher=person(0x1b5277);pitcher.position.set(0,1.18,-13.2);pitcher.scale.setScalar(.72);scene.add(pitcher);
// Build a compact, balanced batting stance rather than a standing/rigid pose.

const batter=person(0xe0ded5);batter.position.set(-2.25,0,20.75);batter.scale.setScalar(.99);batter.rotation.y=Math.PI/2;scene.add(batter);
// Replace the rigid one-piece batter arms with two connected, animated arm chains.
// The pitcher keeps the simpler arms used by the existing delivery animation.
batter.children.filter(child=>child.userData.personArm).forEach(child=>child.visible=false);
const batterArmMaterial=mat(0x95694f,.86);
const batterSleeveMaterial=mat(0xe0ded5,.72);
function makeArmBone(radius){
  const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radius*.88,radius,1,14),batterArmMaterial);
  batter.add(mesh);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
function makeArmJoint(radius,material=batterArmMaterial){
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(radius,14,12),material);
  batter.add(mesh);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;
}
const batterArmRig=[
  {side:-1,upper:makeArmBone(.145),lower:makeArmBone(.115),shoulder:makeArmJoint(.205,batterSleeveMaterial),elbow:makeArmJoint(.125),hand:makeArmJoint(.145)},
  {side:1,upper:makeArmBone(.145),lower:makeArmBone(.115),shoulder:makeArmJoint(.205,batterSleeveMaterial),elbow:makeArmJoint(.125),hand:makeArmJoint(.145)}
];
function placeArmBone(mesh,a,b){
  const direction=new THREE.Vector3().subVectors(b,a);
  mesh.position.copy(a).add(b).multiplyScalar(.5);
  mesh.scale.set(1,direction.length(),1);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
}
function updateBatterArmRig(progress=0){
  const drive=THREE.MathUtils.clamp(progress,0,1);
  // Both hands stay together on the handle; elbows bend and tuck as the torso turns.
  const grip=new THREE.Vector3(-.55,2.55,.12);
  batterArmRig.forEach((arm,index)=>{
    const side=arm.side;
    const shoulder=new THREE.Vector3(side*.57,2.82,-.015);
    const elbowRest=new THREE.Vector3(side*.40,2.36,.28);
    const elbowDrive=new THREE.Vector3(side*.18,2.48,.38);
    const elbow=elbowRest.lerp(elbowDrive,drive);
    const wrist=new THREE.Vector3(grip.x+(index===0?-.12:.12),grip.y+(index===0?-.035:.035),grip.z+.015);
    arm.shoulder.position.copy(shoulder);
    arm.elbow.position.copy(elbow);
    arm.hand.position.copy(wrist);
    placeArmBone(arm.upper,shoulder,elbow);
    placeArmBone(arm.lower,elbow,wrist);
  });
}

// A soft camera-side fill keeps the batter's uniform, face, and leg motion readable.
const batterFill=new THREE.PointLight(0xffe5c7,15,13,2);
batterFill.position.set(-5.2,5.2,25.5);scene.add(batterFill);
// A compact baseball stance: the batter is viewed from behind the plate and
// the body/legs settle slightly lower before the rotational swing.
batter.children.forEach(child=>{
  if(child.geometry?.type==='CylinderGeometry'){
    child.position.z=-.08;
  }
});
const helmet=new THREE.Mesh(new THREE.SphereGeometry(.43,16,10,0,Math.PI*2,0,Math.PI*.55),mat(0xc79a32));
helmet.position.set(0,3.48,0);batter.add(helmet);
const batLength=6.2;
const bat=new THREE.Mesh(new THREE.CylinderGeometry(.31,.12,batLength,16),mat(0xb88d59,.45));
bat.position.set(-.55,2.55,-.10);bat.rotation.z=-1.18;bat.rotation.x=.16;batter.add(bat);
const batHandPosition=new THREE.Vector3(-.55,2.55,.05);
bat.updateMatrix();
const batRestDirection=new THREE.Vector3(0,1,0).applyQuaternion(bat.quaternion).normalize();
bat.position.copy(batHandPosition).addScaledVector(batRestDirection,batLength*.5);
bat.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),batRestDirection);
bat.userData.basePosition=bat.position.clone();
bat.userData.baseQuaternion=bat.quaternion.clone();

// Plate-space guide.
const plateArcPoints=[
  new THREE.Vector3(-1.05,1.55,18.0),
  new THREE.Vector3(0.0,1.18,18.0),
  new THREE.Vector3(1.05,1.55,18.0)
];
const plateArc=new THREE.Line(
  new THREE.BufferGeometry().setFromPoints(plateArcPoints),
  new THREE.LineBasicMaterial({color:0xd7aa5c,transparent:true,opacity:.65})
);
scene.add(plateArc);

// Store stance values so pitch/windup and swing poses can animate cleanly.
batter.userData.basePosition=batter.position.clone();
batter.userData.pitchLoadStart=0;
batter.userData.baseRotation=batter.rotation.clone();
const batterLegs=batter.children.filter(child=>child.userData.personLeg);
const batterArms=batter.children.filter(child=>child.userData.personArm);
updateBatterArmRig(0);
batterArms.forEach(arm=>{
  arm.userData.baseRotation=arm.rotation.clone();
});

const pitcherWindup={
  baseRotation:pitcher.rotation.clone(),
  basePosition:pitcher.position.clone()
};
const catcher=person(0x26394b);catcher.position.set(.1,0,19.2);catcher.scale.setScalar(.72);catcher.visible=false;

const ball=new THREE.Mesh(new THREE.SphereGeometry(.11,16,12),mat(0xf7f5e8,.25));
ball.castShadow=true;scene.add(ball);

for(let i=-2;i<=2;i++){
  const seamCurve=new THREE.EllipseCurve(0,0,.105,.105,0,Math.PI*2,false,0);
  const seamPoints=seamCurve.getPoints(32).map(p=>new THREE.Vector3(p.x,p.y,i*.018));
  const seam=new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(seamPoints),
    new THREE.LineBasicMaterial({color:0xc62828})
  );
  seam.rotation.x=Math.PI*.5+i*.10;
  ball.add(seam);
}

const hitBall=new THREE.Mesh(new THREE.SphereGeometry(.13,16,12),mat(0xf8f6ed,.22));
hitBall.visible=false;scene.add(hitBall);

// Broadcast-style translucent marker showing the pitch's exact plate location.
const pitchLocationMarker=new THREE.Mesh(new THREE.SphereGeometry(.11,20,16),new THREE.MeshStandardMaterial({color:0xffffff,roughness:.28,metalness:0,transparent:true,opacity:.34,depthWrite:false}));
pitchLocationMarker.visible=false;
pitchLocationMarker.renderOrder=8;
scene.add(pitchLocationMarker);
let pitchMarkerStart=0;
let pitchMarkerUntil=0;

// Reusable contact flash and independently animated sparks.
const contactFlash=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),new THREE.MeshBasicMaterial({color:0xffe7a1,transparent:true,opacity:0}));
contactFlash.visible=false;scene.add(contactFlash);
const contactSparks=[];
for(let i=0;i<22;i++){
  const spark=new THREE.Mesh(new THREE.SphereGeometry(.035+(i%4)*.012,7,6),new THREE.MeshBasicMaterial({color:i%3===0?0xffe7a1:i%3===1?0xffffff:0xffa34d,transparent:true,opacity:0}));
  spark.visible=false;scene.add(spark);
  contactSparks.push({mesh:spark,velocity:new THREE.Vector3(),life:0});
}
let contactEffectUntil=0;
for(let i=-1;i<=1;i++){
  const seamCurve=new THREE.EllipseCurve(0,0,.132,.132,0,Math.PI*2,false,0);
  const seamPoints=seamCurve.getPoints(28).map(p=>new THREE.Vector3(p.x,p.y,i*.018));
  const seam=new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(seamPoints),
    new THREE.LineBasicMaterial({color:0xc62828})
  );
  seam.rotation.x=Math.PI*.5+i*.12;
  hitBall.add(seam);
}

const hitTrailGeometry=new THREE.BufferGeometry();
const hitTrailPositions=new Float32Array(12*3);
hitTrailGeometry.setAttribute('position',new THREE.BufferAttribute(hitTrailPositions,3));
const hitTrail=new THREE.Line(hitTrailGeometry,new THREE.LineBasicMaterial({
  color:0xffffff,
  transparent:true,
  opacity:.35
}));
hitTrail.visible=false;
scene.add(hitTrail);

const foulLines=[
  [new THREE.Vector3(-.15,.04,18),new THREE.Vector3(-35,.04,-30)],
  [new THREE.Vector3(.15,.04,18),new THREE.Vector3(35,.04,-30)]
];
foulLines.forEach(points=>{
  scene.add(new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({color:0xf3e8a6})
  ));
});

const zonePoints=[new THREE.Vector3(-.88,1.05,18.43),new THREE.Vector3(.88,1.05,18.43),new THREE.Vector3(.88,2.65,18.43),new THREE.Vector3(-.88,2.65,18.43)];
const strikeZoneFill=new THREE.Mesh(new THREE.PlaneGeometry(1.76,1.60),new THREE.MeshBasicMaterial({color:0x8de7e9,transparent:true,opacity:.12,depthWrite:false,side:THREE.DoubleSide}));
strikeZoneFill.position.set(0,1.85,18.42);scene.add(strikeZoneFill);
scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...zonePoints,zonePoints[0]]),new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:1})));

function batterBoxLine(from,to){
  const geometry=new THREE.BufferGeometry().setFromPoints([from,to]);
  scene.add(new THREE.Line(geometry,new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.95})));
}
// Original chalk batter-box outlines around the plate-side batter position.
batterBoxLine(new THREE.Vector3(-3.62,.04,16.9),new THREE.Vector3(-3.62,.04,21.15));
batterBoxLine(new THREE.Vector3(-.98,.04,16.9),new THREE.Vector3(-.98,.04,21.15));
batterBoxLine(new THREE.Vector3(-3.62,.04,16.9),new THREE.Vector3(-.98,.04,16.9));
batterBoxLine(new THREE.Vector3(-3.62,.04,21.15),new THREE.Vector3(-.98,.04,21.15));

const pitchers={
  // Representative pitch-specific game velocities (MPH), not one blanket velo for every pitch.
  randy:{name:'Randy Johnson',hand:'L',number:'51',velo:97,control:92,break:95,pitches:['4-SEAM FASTBALL','SLIDER','CHANGEUP'],pitchVelos:{'4-SEAM FASTBALL':96,SLIDER:86,CHANGEUP:84}},
  skenes:{name:'Paul Skenes',hand:'R',number:'30',velo:100,control:91,break:97,pitches:['4-SEAM FASTBALL','SPLINKER','SLIDER'],pitchVelos:{'4-SEAM FASTBALL':99,SPLINKER:94,SLIDER:87}},
  chapman:{name:'Aroldis Chapman',hand:'L',number:'54',velo:103,control:84,break:94,pitches:['4-SEAM FASTBALL','SLIDER','SPLITTER'],pitchVelos:{'4-SEAM FASTBALL':101,SLIDER:88,SPLITTER:91}},
  clemens:{name:'Roger Clemens',hand:'R',number:'21',velo:98,control:94,break:96,pitches:['4-SEAM FASTBALL','SLIDER','SPLITTER'],pitchVelos:{'4-SEAM FASTBALL':96,SLIDER:86,SPLITTER:87}}
};

function applyPitcherAppearance(){
  const p=pitchers[current];
  pitcher.children.filter(child=>child.userData.pitcherAppearance).forEach(child=>pitcher.remove(child));
  const body=pitcher.children.find(child=>child.geometry?.type==='CylinderGeometry'&&child.position.y===2.25);
  const hair=pitcher.children.find(child=>child.geometry?.type==='SphereGeometry'&&child.position.y>3.7);
  const head=pitcher.children.find(child=>child.geometry?.type==='SphereGeometry'&&child.position.y===3.65);
  const jerseyColors={randy:0x0b5d73,skenes:0xf0c330,chapman:0x1a2b50,clemens:0x17365d};
  const hairColors={randy:0x33251d,skenes:0xc9a36a,chapman:0x241a16,clemens:0x8a3d24};
  const skinColors={randy:0xe0ad84,skenes:0xe9bd99,chapman:0x75452f,clemens:0xdba77f};
  if(body)body.material.color.setHex(jerseyColors[current]);
  if(head)head.material.color.setHex(skinColors[current]);
  pitcher.children.filter(child=>child.userData.personArm).forEach(arm=>arm.material.color.setHex(skinColors[current]));
  if(hair){
    hair.material.color.setHex(hairColors[current]);
    hair.scale.set(1,1,1);
  }

  const scales={randy:.78,skenes:.76,chapman:.74,clemens:.72};
  pitcher.scale.set(scales[current],scales[current],scales[current]);
  const addAccent=(geometry,material,x,y,z)=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.userData.pitcherAppearance=true;
    pitcher.add(mesh);
    return mesh;
  };
  if(current==='randy'){
    [-.34,.34].forEach(x=>{
      const lock=addAccent(new THREE.CapsuleGeometry(.09,.55,4,8),mat(hairColors.randy),x,3.28,-.02);
      lock.rotation.z=x>0?-0.12:.12;
    });
  }else if(current==='skenes'){
    if(hair){hair.scale.set(1.02,.72,1.02);}
  }else if(current==='chapman'){
    addAccent(new THREE.SphereGeometry(.16,12,8),mat(hairColors.chapman),0,3.42,.34).scale.set(1.15,.28,.18);
  }else if(current==='clemens'){
    addAccent(new THREE.SphereGeometry(.16,12,8),mat(hairColors.clemens),0,3.42,.34).scale.set(1.15,.22,.18);
  }
}
let current='randy',active=false,startTime=0,duration=1450,pitchLocation={x:.05,y:1.1};
let swingUntil=0,pitchTimeout,pitchSfxTimeout,hitUntil=0,hitStart=0,activeUmpireStrikeSource=null;
let ballsCount=0,strikesCount=0,outsCount=0,hitsCount=0;
let hitPhysics=null;
let pitchResultLocked=false;
let nextPitchToken=0;
let nextPitchTimeout=null;
let pitchKind='4-SEAM FASTBALL';
let pitchReadoutVelocity=97;
let batterScore=0;
let pitcherScore=0;
let atBatNumber=1;
let pendingOutcomeCall=null;
let pendingScore=null;
let pendingHitResult=null;
let gameStarted=false;
let gameOver=false;
let lastBallSpinNow=0;
applyPitcherAppearance();

let audioContext=null;
let masterGain=null;
let crowdSource=null;
let soundMuted=false;
let hitSampleBuffer=null;
let catchSampleBuffer=null;
let sampleLoading=false;
const umpireCallBuffers=new Map();
let organStarted=false;
let organTimer=null;
let organGain=null;
let startMusicStarted=false;
let startMusicTimer=null;

function startScreenMusic(){
  const audio=ensureAudio();
  if(!audio || gameStarted || soundMuted || startMusicTimer)return;
  // Wait for a user gesture to unlock audio before marking music as started.
  if(audio.state!=='running'){
    audio.resume().then(()=>{
      if(audio.state==='running'&&!gameStarted&&!soundMuted)startScreenMusic();
    }).catch(()=>{});
    return;
  }
  startMusicStarted=true;
  const melody=[392,493.88,587.33,659.25,587.33,493.88,440,523.25,587.33,659.25,783.99,659.25,587.33,523.25,493.88,392];
  const bass=[98,123.47,146.83,110];
  let index=0;
  const playPhrase=()=>{
    if(soundMuted || gameStarted || audio.state!=='running')return;
    const now=audio.currentTime;
    const note=melody[index%melody.length];
    const beat=index%4;
    [[note,'triangle',.052,.19],[note*1.5,'sine',.018,.14],[bass[Math.floor(index/4)%bass.length],'triangle',.035,.28]].forEach(([frequency,type,volume,duration])=>{
      const oscillator=audio.createOscillator();
      const gain=audio.createGain();
      oscillator.type=type;
      oscillator.frequency.setValueAtTime(frequency,now);
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(volume,now+.025);
      gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
      oscillator.connect(gain).connect(masterGain);
      oscillator.start(now);
      oscillator.stop(now+duration+.02);
    });
    index++;
  };
  playPhrase();
  startMusicTimer=setInterval(playPhrase,210);
}

function startOrgan(){
  const audio=ensureAudio();
  if(!audio || organStarted || !gameStarted)return;
  organStarted=true;
  organGain=audio.createGain();
  organGain.gain.value=.18;
  organGain.connect(masterGain);
  const chords=[[196,233.08,293.66,392],[174.61,207.65,261.63,349.23],[146.83,185,246.94,329.63],[174.61,220,261.63,349.23]];
  let chordIndex=0;
  const playChord=()=>{
    if(soundMuted || gameOver || audio.state!=='running')return;
    const now=audio.currentTime;
    const closeCount=(ballsCount>=3||strikesCount>=2);
    organGain.gain.setTargetAtTime(closeCount?.75:.32,audio.currentTime,.04);
    chords[chordIndex%chords.length].forEach((frequency,i)=>{
      const oscillator=audio.createOscillator();
      const gain=audio.createGain();
      oscillator.type=i===3?'square':'sawtooth';
      oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(closeCount?.065/(i+1):.042/(i+1),now+.018);
      gain.gain.exponentialRampToValueAtTime(.0001,now+.38);
      oscillator.connect(gain).connect(organGain);
      oscillator.start(now);
      oscillator.stop(now+.42);
    });
    chordIndex++;
  };
  playChord();
  organTimer=setInterval(playChord,390);
}

async function loadAudioSample(url){
  const audio=audioContext;
  if(!audio)return null;
  const response=await fetch(url);
  if(!response.ok)throw new Error(`Unable to load ${url}: ${response.status}`);
  return audio.decodeAudioData(await response.arrayBuffer());
}

async function loadImpactSamples(){
  if(sampleLoading || (hitSampleBuffer && catchSampleBuffer))return;
  sampleLoading=true;
  try{
    [hitSampleBuffer,catchSampleBuffer]=await Promise.all([
      loadAudioSample('./assets/audio/baseball-hit-impact-oncontact.mp3'),
      loadAudioSample('./assets/audio/baseball-catch-oncontact.mp3')
    ]);
  }catch(error){
    console.error('Unable to load baseball impact samples',error);
  }finally{
    sampleLoading=false;
  }
}

function playImpactSample(buffer, duration=.9, volume=1.8){
  const audio=ensureAudio();
  if(!audio || !buffer)return;
  const source=audio.createBufferSource();
  source.buffer=buffer;
  const trimGain=audio.createGain();
  trimGain.gain.value=volume;
  source.connect(trimGain).connect(masterGain);
  source.start(0,0,Math.min(duration,buffer.duration));
}

function ensureAudio(){
  if(!audioContext){
    const AudioContextClass=window.AudioContext||window.webkitAudioContext;
    if(!AudioContextClass)return null;
    audioContext=new AudioContextClass();
    masterGain=audioContext.createGain();
    masterGain.gain.value=soundMuted?0:1.15;
    const impactLimiter=audioContext.createDynamicsCompressor();
    impactLimiter.threshold.value=-14;
    impactLimiter.knee.value=8;
    impactLimiter.ratio.value=12;
    impactLimiter.attack.value=.001;
    impactLimiter.release.value=.16;
    masterGain.connect(impactLimiter).connect(audioContext.destination);
    startCrowdAmbience();
    startOrgan();
    loadImpactSamples();
    loadUmpireCalls();
  }
  if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
  return audioContext;
}

function startCrowdAmbience(){
  if(!audioContext || crowdSource)return;
  const seconds=3;
  const length=audioContext.sampleRate*seconds;
  const buffer=audioContext.createBuffer(1,length,audioContext.sampleRate);
  const data=buffer.getChannelData(0);
  let smoothed=0;
  for(let i=0;i<length;i++){
    smoothed=(smoothed+(Math.random()*2-1)*.035)/1.035;
    data[i]=smoothed*3;
  }
  crowdSource=audioContext.createBufferSource();
  crowdSource.buffer=buffer;
  crowdSource.loop=true;
  const filter=audioContext.createBiquadFilter();
  filter.type='lowpass';
  filter.frequency.value=1400;
  const crowdGain=audioContext.createGain();
  crowdGain.gain.value=.018;
  crowdSource.connect(filter).connect(crowdGain).connect(masterGain);
  crowdSource.start();
}

function noise(duration=.1,volume=.08,frequency=1800){
  const audio=ensureAudio();
  if(!audio)return;
  const length=Math.ceil(audio.sampleRate*duration);
  const buffer=audio.createBuffer(1,length,audio.sampleRate);
  const data=buffer.getChannelData(0);
  for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*(1-i/length);
  const source=audio.createBufferSource();
  source.buffer=buffer;
  const filter=audio.createBiquadFilter();
  filter.type='bandpass';
  filter.frequency.value=frequency;
  const gain=audio.createGain();
  gain.gain.setValueAtTime(volume,audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);
  source.connect(filter).connect(gain).connect(masterGain);
  source.start();
}

function tone(frequency,duration=.12,volume=.07,type='sine',delay=0){
  const audio=ensureAudio();
  if(!audio)return;
  const oscillator=audio.createOscillator();
  const gain=audio.createGain();
  const start=audio.currentTime+delay;
  oscillator.type=type;
  oscillator.frequency.setValueAtTime(frequency,start);
  gain.gain.setValueAtTime(volume,start);
  gain.gain.exponentialRampToValueAtTime(.001,start+duration);
  oscillator.connect(gain).connect(masterGain);
  oscillator.start(start);
  oscillator.stop(start+duration);
}

const umpireCallFiles={
  strike:'./assets/audio/umpire-strike.mp3',
  ball:'./assets/audio/umpire-ball.mp3',
  strike3:'./assets/audio/umpire-strike-3.mp3',
  strikeout:'./assets/audio/umpire-strike-3.mp3',
  walk:'./assets/audio/umpire-walk.mp3'
};

let umpireCallsLoading=null;
function loadUmpireCalls(){
  if(umpireCallsLoading)return umpireCallsLoading;
  umpireCallsLoading=Promise.all(Object.entries(umpireCallFiles).map(async([name,url])=>{
    try{
      const buffer=await loadAudioSample(url);
      if(buffer)umpireCallBuffers.set(name,buffer);
    }catch(error){
      console.error('Unable to load recorded umpire call:',name,url,error);
    }
  }));
  return umpireCallsLoading;
}

async function loadLocalUmpireCalls(files){
  const audio=ensureAudio();
  if(!audio)return;
  for(const file of files){
    const name=file.name.toLowerCase();
    let call=null;
    if(name.includes('strikeout'))call='strikeout';
    else if(name.includes('strike')&&name.includes('3'))call='strike3';
    else if(name.includes('strike'))call='strike';
    else if(name.includes('walk'))call='walk';
    else if(name.includes('ball'))call='ball';
    if(!call)continue;
    const buffer=await audio.decodeAudioData(await file.arrayBuffer());
    umpireCallBuffers.set(call,buffer);
  }
}

function speakCall(text,rate=.9,pitch=.85){
  if(soundMuted||!('speechSynthesis' in window))return;
  window.speechSynthesis.cancel();
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.rate=rate;
  utterance.pitch=pitch;
  window.speechSynthesis.speak(utterance);
}

function umpireSay(call){
  const aliases={
    'Strike!':'strike','Strike':'strike','Strike 3!':'strike3','Strike 3':'strike3',
    'Strikeout!':'strikeout','Strikeout':'strikeout','Ball!':'ball','Ball':'ball','Walk':'walk'
  };
  const key=aliases[call]||call;
  // Never play an umpire strike call while a foul ball is being announced/resolved.
  if((key==='strike'||key==='strike3')&&(hitBall?.userData?.foul||pendingOutcomeCall==='Foul'))return;
  const fallbackCalls={strike:'Strike!',strike3:'Strike three!',strikeout:'Strikeout!',ball:'Ball!',walk:'Ball four!'};
  // Prefer the original recorded umpire calls. The strike-three recording
  // contains the classic strike/you're-out call and is also the strikeout cue.
  const recordedKey=key==='strikeout'?'strike3':key;
  const buffer=umpireCallBuffers.get(recordedKey);
  if(!buffer){
    // If the recorded clip is still decoding, wait for it instead of
    // substituting browser-generated speech for the human umpire voice.
    if((key==='strike'||key==='strike3'||key==='strikeout')&&umpireCallsLoading){
      umpireCallsLoading.then(()=>{
        if(umpireCallBuffers.has(recordedKey))umpireSay(call);
      });
      return;
    }
    // Strike calls must remain the original human recordings. Never replace
    // a missing recording with speech synthesis.
    if(key!=='strike'&&key!=='strike3'&&key!=='strikeout'&&fallbackCalls[key])speakCall(fallbackCalls[key]);
    return;
  }
  if(key==='strike'||key==='strike3'||key==='strikeout'){
    const audio=ensureAudio();
    if(!audio)return;
    if(activeUmpireStrikeSource){try{activeUmpireStrikeSource.stop();}catch(error){}}
    const source=audio.createBufferSource();
    const gain=audio.createGain();
    source.buffer=buffer;
    gain.gain.value=3;
    source.connect(gain).connect(masterGain);
    activeUmpireStrikeSource=source;
    source.onended=()=>{if(activeUmpireStrikeSource===source)activeUmpireStrikeSource=null;};
    source.start(0,0,Math.min(buffer.duration,3));
    return;
  }
  playImpactSample(buffer,Math.min(buffer.duration,3),3);
}

function transient(duration=.08,volume=.1,filterType='highpass',frequency=2500,delay=0){
  const audio=ensureAudio();
  if(!audio)return;
  const length=Math.ceil(audio.sampleRate*(duration+delay));
  const buffer=audio.createBuffer(1,length,audio.sampleRate);
  const data=buffer.getChannelData(0);
  let previous=0;
  for(let i=0;i<length;i++){
    const random=Math.random()*2-1;
    previous=previous*.70+random*.30;
    const t=i/audio.sampleRate;
    const attack=Math.min(1,t/(1/audio.sampleRate*2));
    const envelope=Math.exp(-t*55)*attack;
    data[i]=(random*.82+previous*.18)*envelope;
  }
  const source=audio.createBufferSource();
  source.buffer=buffer;
  const filter=audio.createBiquadFilter();
  filter.type=filterType;
  filter.frequency.value=frequency;
  if(filterType==='bandpass')filter.Q.value=.7;
  const gain=audio.createGain();
  const start=audio.currentTime+delay;
  gain.gain.setValueAtTime(.0001,start);
  gain.gain.exponentialRampToValueAtTime(volume,start+.001);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  source.connect(filter).connect(gain).connect(masterGain);
  source.start(start);
  source.stop(start+duration+.02);
}

function organicImpact(duration,volume,lowFrequency=900,delay=0){
  const audio=ensureAudio();
  if(!audio)return;
  const length=Math.ceil(audio.sampleRate*(duration+delay));
  const buffer=audio.createBuffer(1,length,audio.sampleRate);
  const data=buffer.getChannelData(0);
  let brown=0;
  for(let i=0;i<length;i++){
    const white=Math.random()*2-1;
    brown=(brown+(.018*white))/(1.018);
    const t=i/audio.sampleRate;
    const envelope=Math.exp(-t*32);
    data[i]=(white*.72+brown*.48)*envelope;
  }
  const source=audio.createBufferSource();
  source.buffer=buffer;
  const highpass=audio.createBiquadFilter();
  highpass.type='highpass';
  highpass.frequency.value=18;
  const lowpass=audio.createBiquadFilter();
  lowpass.type='lowpass';
  lowpass.frequency.value=lowFrequency;
  lowpass.Q.value=.55;
  const gain=audio.createGain();
  const start=audio.currentTime+delay;
  gain.gain.setValueAtTime(volume,start);
  gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
  source.connect(highpass).connect(lowpass).connect(gain).connect(masterGain);
  source.start(start);
  source.stop(start+duration+.02);
}

function playPitchSound(kind){
  const offspeed=kind==='CHANGEUP'||kind==='SPLINKER'||kind==='SPLITTER';
  noise(kind==='SLIDER'?.34:.28,.045,offspeed?950:2400);
  tone(offspeed?170:230,.18,.035,'triangle');
}

function playSwingSound(){
  noise(.09,.11,1500);
  tone(520,.08,.025,'triangle');
}

function playMissSound(){
  tone(220,.11,.055,'square');
  tone(150,.14,.04,'square',.09);
}

function playHitSound(contactQuality=.75){
  if(!hitSampleBuffer){
    loadImpactSamples();
    return;
  }
  playImpactSample(hitSampleBuffer,.80,3.5);
}

function playCatchSound(){
  playImpactSample(catchSampleBuffer,.55,2.15);
}

function playCrowdCheer(){
  noise(1.1,.085,850);
  tone(330,.65,.018,'sine');
  tone(440,.85,.014,'sine',.12);
}

function playCallSound(type){
  if(type==='strike'){
    organicImpact(.09,.16,95);
    organicImpact(.09,.11,95,.12);
    sayStrikeCall();
  }else{
    organicImpact(.16,.12,65);
    umpireSay('Ball!');
  }
}

function sayStrikeCall(){
  umpireSay(strikesCount>=3?'Strike 3!':'Strike!');
}

function launchHit(contactQuality,outcome,contactOffsetX=0,contactOffsetY=0,timingOffset=0,contactOrigin=null){
  // Give fair contact a livelier exit speed so routine contact produces more playable hits.
  const quality=THREE.MathUtils.clamp(contactQuality,0,1);
  const exitVelocityMps=29+quality*34;
  // Vertical PCI position and timing create grounders, liners, high flies and pop-ups.
  const timingQuality=1-THREE.MathUtils.clamp(Math.abs(timingOffset),0,1);
  // PCI location controls vertical launch: underside = lift, top = ground ball.
  // Timing adds another independent vertical component and strongly changes spray.
  const launchAngleDeg=THREE.MathUtils.clamp(
    18+THREE.MathUtils.clamp(contactOffsetY,-1.35,1.35)*52
      +THREE.MathUtils.clamp(timingOffset,-1,1)*17
      +(Math.random()*2-1)*2.5,
    -28,78
  );
  // Horizontal contact point and swing timing combine to cover the full field.
  // Early and late contact pull/oppo the ball; extreme PCI positions can redirect it further.
  const timingSpray=THREE.MathUtils.clamp(timingOffset,-1,1)*78;
  const contactSpray=THREE.MathUtils.clamp(contactOffsetX,-1.35,1.35)*82;
  const sprayDeg=(pitchLocation.x/0.48)*10+contactSpray+timingSpray+(Math.random()*2-1)*2.5;
  const angle=THREE.MathUtils.degToRad(sprayDeg);
  const launch=THREE.MathUtils.degToRad(launchAngleDeg);
  const speed=(exitVelocityMps*1.22)*.53*(.48+quality*.68)*(0.82+timingQuality*.18);
  const launchOrigin=contactOrigin ? contactOrigin.clone() : (ball.visible?ball.position.clone():new THREE.Vector3(-.15,1.35,17.9));
  const contactTime=performance.now();
  hitPhysics={
    origin:launchOrigin,
    velocity:new THREE.Vector3(Math.sin(angle)*speed*Math.cos(launch),speed*Math.sin(launch),-Math.cos(angle)*speed*Math.cos(launch)),
    start:contactTime,
    previous:contactTime,
    previousPosition:launchOrigin.clone(),
    launchAngleDeg,
    exitVelocityMps,
    contactQuality:quality
  };
  hitBall.position.copy(hitPhysics.origin);
  hitBall.scale.setScalar(3.2);
  hitBall.visible=true;
  hitTrail.visible=true;
  hitBall.userData.homeRunCalled=false;
  triggerBatBallAnimation(launchOrigin,contactOffsetX,contactOffsetY,timingOffset,quality,sprayDeg,launchAngleDeg,speed);
}

function triggerBatBallAnimation(origin,offsetX,offsetY,timingOffset,quality,sprayDeg,launchAngleDeg,speed){
  const now=performance.now();
  const timing=THREE.MathUtils.clamp(timingOffset,-1,1);
  const horizontal=THREE.MathUtils.clamp(offsetX,-1,1);
  const vertical=THREE.MathUtils.clamp(offsetY,-1,1);
  contactFlash.position.copy(origin);
  contactFlash.scale.setScalar(.8+quality*1.7);
  contactFlash.material.opacity=.95;
  contactFlash.visible=true;
  contactEffectUntil=now+520;
  const baseAngle=THREE.MathUtils.degToRad(sprayDeg);
  const upward=THREE.MathUtils.clamp(.25+vertical*.55+timing*.12,-.25,.9);
  contactSparks.forEach((spark,i)=>{
    const a=(i/22)*Math.PI*2+baseAngle;
    const lift=upward+(Math.random()-.5)*.9;
    const impulse=(2.5+quality*5.5)*(0.7+Math.random()*.65);
    spark.mesh.position.copy(origin);
    spark.mesh.visible=true;
    spark.mesh.material.opacity=.95;
    spark.life=.32+Math.random()*.30;
    spark.velocity.set(Math.cos(a)*impulse*(.55+Math.abs(horizontal)*.65),lift*impulse+(launchAngleDeg>42?1.5:0),Math.sin(a)*impulse*.65-speed*.035);
  });
}

function showPitchReadout(){
  const readout=document.getElementById('pitchReadout');
  if(!readout)return;
  const landing=getPitchLanding();
  const projected=landing.clone().project(camera);
  const left=(projected.x*.5+.5)*innerWidth;
  const top=(-projected.y*.5+.5)*innerHeight;
  readout.textContent=pitchReadoutVelocity+' MPH';
  readout.style.left=Math.min(innerWidth-70,left+14)+'px';
  readout.style.top=Math.max(8,top-18)+'px';
  readout.className='pitch-readout';
  void readout.offsetWidth;
  readout.classList.add('show');
  window.setTimeout(()=>readout.classList.remove('show'),1400);
}

function getPitchMotion(kind,progress){
  const isSlider=kind==='SLIDER';
  const isOffspeed=kind==='CHANGEUP'||kind==='SPLINKER'||kind==='SPLITTER';
  const handedDirection=pitchers[current].hand==='L'?-1:1;
  const movementOnset=isSlider||isOffspeed?THREE.MathUtils.smoothstep(progress,.28,1):progress;
  // Breaking pitches follow one consistent lateral direction throughout flight.
  const breakDirection=isSlider?-handedDirection:isOffspeed?handedDirection:0;
  const breakAmount=isSlider?1.18:isOffspeed?.48:.06;
  const breakCurve=Math.pow(movementOnset,2)*breakAmount*breakDirection;
  // Positive drop only: no pitch type receives an upward lift component.
  const drop=isOffspeed?.58:isSlider?.34:.12;
  return {breakCurve,drop,tail:0};
}

function getPitchLanding(){
  const motion=getPitchMotion(pitchKind,1);
  return new THREE.Vector3(
    pitchLocation.x+motion.breakCurve+motion.tail,
    pitchLocation.y-motion.drop,
    18.44
  );
}

function isPitchInZone(){
  const landing=getPitchLanding();
  return landing.x>=-.72&&landing.x<=.72&&landing.y>=1.12&&landing.y<=2.52;
}

const $=id=>document.getElementById(id);
const pci=$('pci');
let pciX=innerWidth*.5,pciY=innerHeight*.49;
const pciRaycaster=new THREE.Raycaster();
const pciPlane=new THREE.Plane(new THREE.Vector3(0,0,1),-18.44);

function getPCIWorldTarget(){
  const ndcX=(pciX/innerWidth)*2-1;
  const ndcY=-(pciY/innerHeight)*2+1;
  pciRaycaster.setFromCamera(new THREE.Vector2(ndcX,ndcY),camera);
  const target=new THREE.Vector3();
  return pciRaycaster.ray.intersectPlane(pciPlane,target) ? target : null;
}

function updatePCI(e){
  const rect=renderer.domElement.getBoundingClientRect();
  const zoneCenterX=rect.left+rect.width*.5;
  const zoneCenterY=rect.top+rect.height*.49;
  pciX=Math.max(zoneCenterX-rect.width*.16,Math.min(zoneCenterX+rect.width*.16,e.clientX));
  pciY=Math.max(zoneCenterY-rect.height*.18,Math.min(zoneCenterY+rect.height*.18,e.clientY));
  pci.style.left=pciX+'px';pci.style.top=pciY+'px';pci.style.transform='translate(-50%,-50%)';
}
window.addEventListener('pointermove',updatePCI,{passive:true});

function pitch(){
  if(!gameStarted || active || gameOver || pendingHitResult || pendingOutcomeCall)return;
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  nextPitchToken++;
  if(hitPhysics){
    hitBall.visible=false;
    hitTrail.visible=false;
    hitPhysics=null;
  }
  ensureAudio();
  // A foul flag belongs to the previous batted ball, not the next pitch.
  // Clear it before any new pitch can legitimately produce a strike call.
  hitBall.userData.foul=false;
  hitBall.userData.foulAnnounced=false;
  pitchResultLocked=false;
  pitchLocationMarker.visible=false;
  pitchMarkerUntil=0;
  active=true;
  const p=pitchers[current];
  // Each pitch uses its own realistic velocity; slightly lengthen flight time for a more readable game pace.
  duration=(900-(p.velo-92)*7+(100-p.control)*.28+Math.random()*45)*.54;
  let targetX=(Math.random()*2-1)*.48;
  let targetY=1.12+Math.random()*.92;
  const releaseHeight=getPitcherThrowingHandPosition().y;
  targetY=Math.min(targetY,releaseHeight-.08);
  const mustThrowStrike=ballsCount>=3||strikesCount>=2;
  if(mustThrowStrike&&Math.random()<.78){
    targetX=(Math.random()*2-1)*.58;
    targetY=1.22+Math.random()*1.18;
  }
  // Keep even forced-strike targets below the release point.
  targetY=Math.min(targetY,releaseHeight-.08);
  pitchLocation={x:targetX,y:targetY};
  pitchKind=p.pitches[Math.floor(Math.random()*p.pitches.length)];
  $('pitchType').textContent='';
  $('pitchVelocity').textContent='';
  const pitchBaseVelocity=p.pitchVelos?.[pitchKind]??p.velo;
  const displayedVelocity=pitchBaseVelocity+Math.round(Math.random()*2-1);
  pitchReadoutVelocity=displayedVelocity;
  // Fastballs retain their higher pace; offspeed pitches have their own slower flight.
  duration*=THREE.MathUtils.clamp(1+(97-displayedVelocity)*.006,.88,1.10);
  const windupDelay=570+Math.random()*180;
  if(pitchKind==='SLIDER'||pitchKind==='CHANGEUP'||pitchKind==='SPLINKER'||pitchKind==='SPLITTER'){
    duration*=pitchKind==='CHANGEUP'||pitchKind==='SPLINKER'||pitchKind==='SPLITTER'?1.10:1.05;
  }
  startTime=performance.now()+windupDelay;
  batter.userData.pitchLoadStart=startTime-520;
  ball.visible=false;
  clearTimeout(pitchTimeout);
  clearTimeout(pitchSfxTimeout);
  pitchSfxTimeout=setTimeout(()=>playPitchSound(pitchKind),windupDelay);
  pitchTimeout=setTimeout(()=>{
    if(!active || pitchResultLocked || gameOver)return;
    pitchResultLocked=true;
    try{
      const inZone=isPitchInZone();
      // The visual pitch reaches the plate at this exact timer boundary.
      // Show a small broadcast-style dot at the exact pitch location, then fade it quickly.
      pitchLocationMarker.position.copy(getPitchLanding());
      pitchLocationMarker.scale.setScalar(1);
      pitchLocationMarker.material.opacity=.9;
      pitchLocationMarker.visible=true;
      pitchMarkerStart=performance.now();
      pitchMarkerUntil=pitchMarkerStart+650;
      // Fire the physical glove/ball impact here instead of relying on any call or UI cue.
      playCatchSound();
      $('pitchType').textContent=pitchKind;
      $('pitchVelocity').textContent=pitchReadoutVelocity+' MPH';
      showPitchReadout();
      if(inZone){
        strikesCount++;
        playCallSound('strike');
        if(strikesCount>=3){
          outsCount++;
          finishAtBat({pitcherPoints:1,delay:3600});
          announceResult('Strikeout');
        }else{
          message('STRIKE!');
          updateCount();
          scheduleNextPitch(4400);
        }
      }else{
        ballsCount++;
        if(ballsCount>=4){
          finishAtBat({batterPoints:1,delay:3600});
          announceResult('Walk');
        }else{
          playCallSound('ball');
          message('BALL');
          updateCount();
          scheduleNextPitch(4400);
        }
      }
    }finally{
      active=false;ball.visible=false;
    }
  },windupDelay+duration*1.13);
}

function message(text){
  const el=$('contactMessage');el.textContent=text;el.className='';void el.offsetWidth;el.classList.add('show-message');
}

function swing(){
  if(!gameStarted || gameOver)return;
  ensureAudio();
  // Space/click is a swing input only; pitch timing stays with game flow.
  if(!active)return;
  const now=performance.now();if(now<startTime)return;
  if(pitchResultLocked)return;
  const p=(now-startTime)/duration;
  pitchResultLocked=true;
  clearTimeout(pitchTimeout);swingUntil=now+1050;
  batter.userData.swingStart=now;
  batter.userData.legPlantStart=now;
  batter.userData.swingRecoverStart=0;
  const pciTarget=getPCIWorldTarget();
  batter.userData.swingTarget=pciTarget ? pciTarget.clone() : ball.position.clone();
  if(pciTarget && pciTarget.distanceTo(ball.position)<1.15){
    batter.userData.swingTarget=ball.position.clone();
  }
  const timingError=Math.abs(p-.92);
  // A swing-and-miss does not stop the pitch mid-flight. Let the ball reach
  // the plate, then resolve the strike at the same point as a taken strike.
  const resolveSwingMiss=()=>{
    playMissSound();
    const arrivalTime=startTime+duration*1.13;
    const remainingFlight=Math.max(0,arrivalTime-performance.now());
    pitchTimeout=setTimeout(()=>{
      if(gameOver)return;
      ball.visible=false;
      active=false;
      pitchLocationMarker.position.copy(getPitchLanding());
      pitchLocationMarker.scale.setScalar(1);
      pitchLocationMarker.material.opacity=.9;
      pitchLocationMarker.visible=true;
      pitchMarkerStart=performance.now();
      pitchMarkerUntil=pitchMarkerStart+650;
      playCatchSound();
      strikesCount++;
      sayStrikeCall();
      message(strikesCount>=3?'STRIKEOUT':'STRIKE!');
      updateCount();
      if(strikesCount>=3){
        outsCount++;
        finishAtBat({pitcherPoints:1,delay:5000});
        announceResult('Strikeout');
      }else{
        scheduleNextPitch(4400);
      }
    },remainingFlight);
  };
  if(p<.72){resolveSwingMiss();return;}
  if(p>1.12){resolveSwingMiss();return;}

  const inZone=isPitchInZone();
  if(!inZone && timingError>.18){resolveSwingMiss();return;}

  // Measure the PCI-to-ball contact point in the same 3D plate plane as the pitch.
  // This keeps the visual PCI position and the resulting spray/launch direction aligned.
  const contactPCIWorld=getPCIWorldTarget();
  const contactDelta=contactPCIWorld ? contactPCIWorld.clone().sub(ball.position) : new THREE.Vector3();
  const pciOffsetX=THREE.MathUtils.clamp(contactDelta.x/.62,-1.35,1.35);
  // PCI above the ball means the bat meets its underside, producing upward lift.
  const pciOffsetY=THREE.MathUtils.clamp(contactDelta.y/.52,-1.35,1.35);
  const pciError=Math.hypot(pciOffsetX,pciOffsetY);
  // Edge contact in any direction has a stronger chance to go foul.
  const edgeContact=Math.max(Math.abs(pciOffsetX),Math.abs(pciOffsetY));
  if(timingError<=.075 && edgeContact>.28){
    const foulChance=THREE.MathUtils.clamp(.30+(edgeContact-.28)*1.05,.30,.90);
    if(Math.random()<foulChance){
      // Cut off any strike recording that may already have started as the swing reaches contact.
      if(activeUmpireStrikeSource){
        try{activeUmpireStrikeSource.stop();}catch(error){}
        activeUmpireStrikeSource=null;
      }
      // Stop the delayed pitch-at-plate callback from announcing a strike after foul contact.
      clearTimeout(pitchTimeout);
      clearTimeout(pitchSfxTimeout);
      pitchResultLocked=true;
      // A foul strike is charged once, after the ball is confirmed foul on landing.
      playMissSound();
      // Wait until the ball lands before announcing the foul.
      playHitSound(.55);
      active=false;
      hitBall.userData.foul=true;
      pendingOutcomeCall='Foul';
      pendingHitResult={outcome:'Foul',batterPoints:0,pitcherPoints:0};
      launchFoulBall(pciOffsetX,(p-.92)/.20);
      updateCount();
      return;
    }
  }
  // A wider contact window allows early/late and off-center contact to produce
  // weak or sharply redirected hits instead of turning every imperfect swing into a miss.
  if(timingError>.215 || pciError>.96){
    message('SWING AND MISS');
    resolveSwingMiss();
    return;
  }

  hitsCount++;
  // Save the actual pitch-ball position before hiding the incoming pitch.
  const contactOrigin=ball.position.clone();
  const contactQuality=THREE.MathUtils.clamp(1-pciError*1.45-timingError*9.0,.02,1);
  playHitSound(contactQuality);
  active=false;
  ball.visible=false;
  let outcome;
  let batterPoints;
  let pitcherPoints=0;
  // Keep the ball in play until its real flight and landing distance are known.
  // Lower-quality contact naturally produces a lower, weaker trajectory.
  outcome='In Play';
  batterPoints=0;
  pitcherPoints=0;
  hitBall.userData.foul=false;
  pendingOutcomeCall=outcome;
  pendingHitResult={outcome,batterPoints,pitcherPoints};
  hitStart=now;hitUntil=now+1700;
  launchHit(contactQuality,outcome,pciOffsetX,pciOffsetY,(p-.92)/.20,contactOrigin);
  // Keep every fair batted ball eligible for a home run; decide pop-up status after its landing distance is known.
  pendingHitResult.outcome='In Play';
  updateCount();
}

function launchFoulBall(contactOffsetX=0,timingOffset=0){
  hitBall.userData.foulAnnounced=false;
  const origin=ball.visible?ball.position.clone():new THREE.Vector3(-.15,1.35,17.9);
  ball.visible=false;
  const side=Math.sign(contactOffsetX*.65+timingOffset*.35)||(Math.random()<.5?-1:1);
  const contactTime=performance.now();
  hitPhysics={
    origin,
    velocity:new THREE.Vector3(side*(12+Math.random()*2),9.2+Math.random()*1.2,-5.2),
    start:contactTime,
    previous:contactTime,
    previousPosition:origin.clone()
  };
  hitBall.position.copy(origin);
  hitBall.scale.setScalar(3.2);
  hitBall.visible=true;
  hitTrail.visible=true;
  hitBall.userData.homeRunCalled=false;
  triggerBatBallAnimation(origin,contactOffsetX,0,timingOffset,.48,side*24,34,10);
}
function launchHitResultWillClearFence(contactQuality){
  return contactQuality>.93&&Math.random()<.24;
}

function scheduleNextPitch(delay){
  if(gameOver)return;
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  const token=++nextPitchToken;
  nextPitchTimeout=setTimeout(()=>{
    nextPitchTimeout=null;
    if(token===nextPitchToken && !gameOver)pitch();
  },delay);
}

function announceResult(text){
  const isFoulCall=text.toLowerCase().startsWith('foul');
  // A foul result can be reached by more than one landing/update path; call it once per ball.
  if(isFoulCall && hitBall.userData.foulAnnounced)return;
  if(isFoulCall)hitBall.userData.foulAnnounced=true;
  message(isFoulCall?'FOUL!':text.toUpperCase());
  if(isFoulCall)speakCall('Foul ball!');
  if(text==='Walk')umpireSay('Walk');
  if(pendingScore){
    batterScore+=pendingScore.batterPoints;
    pitcherScore+=pendingScore.pitcherPoints;
    pendingScore=null;
    updateDuelScore();
    checkGameOver();
  }
}

function updateDuelScore(){
  if(document.getElementById('batterScore'))$('batterScore').textContent=batterScore;
  if(document.getElementById('pitcherScore'))$('pitcherScore').textContent=pitcherScore;
  if(document.getElementById('atBatNumber'))$('atBatNumber').textContent=atBatNumber;
}

let endMusicTimer=null;

function playEndMusic(won){
  const audio=ensureAudio();
  if(!audio)return;
  const notes=won?[523.25,659.25,783.99,1046.5]:[196,185,174.61,130.81];
  notes.forEach((frequency,index)=>{
    const oscillator=audio.createOscillator();
    const gain=audio.createGain();
    const start=audio.currentTime+index*.32;
    oscillator.type=won?'triangle':'sawtooth';
    oscillator.frequency.value=frequency;
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(won?.12:.09,start+.025);
    gain.gain.exponentialRampToValueAtTime(.0001,start+.65);
    oscillator.connect(gain).connect(masterGain);
    oscillator.start(start);
    oscillator.stop(start+.68);
  });
}

function checkGameOver(){
  if(gameOver||(batterScore<10&&pitcherScore<10))return;
  gameOver=true;
  active=false;
  nextPitchToken++;
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
  if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
  if(organTimer){clearInterval(organTimer);organTimer=null;}
  const won=batterScore>=10&&batterScore>pitcherScore;
  $('gameOverTitle').textContent=won?'YOU WIN!':'YOU LOSE!';
  $('gameOverMessage').textContent=`Batter ${batterScore} · Pitcher ${pitcherScore}`;
  $('gameOverScreen').classList.remove('hidden');
  playEndMusic(won);
}

function finishAtBat({batterPoints=0,pitcherPoints=0,delay=2600}={}){
  atBatNumber++;
  ballsCount=0;
  strikesCount=0;
  updateCount();
  updateDuelScore();
  pendingScore={batterPoints,pitcherPoints};
  active=false;
  scheduleNextPitch(delay);
}

function updateCount(){
  if($('outs'))$('outs').textContent=outsCount;
  if($('countText'))$('countText').textContent=`${ballsCount}-${strikesCount}`;
  if(organGain&&audioContext){
    const closeCount=ballsCount>=3||strikesCount>=2||(ballsCount===2&&strikesCount===2);
    organGain.gain.setTargetAtTime(closeCount?.75:.32,audioContext.currentTime,.04);
  }
}

document.getElementById('swingButton').addEventListener('click',swing);
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat){e.preventDefault();swing();}});
const soundToggle=document.getElementById('soundToggle');
soundToggle.addEventListener('click',()=>{
  ensureAudio();
  soundMuted=!soundMuted;
  if(masterGain){
    masterGain.gain.setTargetAtTime(soundMuted?0:1.15,audioContext.currentTime,.025);
  }
  if(soundMuted&&'speechSynthesis' in window)window.speechSynthesis.cancel();
  soundToggle.setAttribute('aria-pressed',String(soundMuted));
  soundToggle.setAttribute('aria-label',soundMuted?'Unmute sound':'Mute sound');
  soundToggle.textContent=soundMuted?'SOUND OFF':'SOUND ON';
  if(!soundMuted&&!gameStarted)startScreenMusic();
});
// Default PCI to the center of the raised strike zone.
pciX=innerWidth*.5;
pciY=innerHeight*.49;
if(pci){pci.style.left=pciX+'px';pci.style.top=pciY+'px';pci.style.transform='translate(-50%,-50%)';}

function resize(){
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(innerWidth,innerHeight);

  // Keep the PCI centered in the strike zone after orientation or window changes.
  pciX=innerWidth*.5;
  pciY=innerHeight*.49;
  if(pci){
    pci.style.left=pciX+'px';
    pci.style.top=pciY+'px';
    pci.style.transform='translate(-50%,-50%)';
  }
}
window.addEventListener('resize',resize);

function getPitcherThrowingHandPosition(){
  const throwingSide=pitchers[current].hand==='L'?'left':'right';
  const throwingArm=pitcher.children.find(child=>child.userData.personArm===throwingSide);
  if(!throwingArm)return new THREE.Vector3(pitchers[current].hand==='L'?-.55:.55,pitcher.position.y+1.25,pitcher.position.z);
  pitcher.updateMatrixWorld(true);
  const hand=throwingArm.localToWorld(new THREE.Vector3(0,-.825,0));
  return hand;
}

function animate(now){
  requestAnimationFrame(animate);
  const windDuration=720;
  if(active&&now<startTime){
    const windProgress=THREE.MathUtils.clamp((now-(startTime-windDuration))/windDuration,0,1);
    // Knee lift, balance point, then a powerful forward drive and release.
    if(windProgress<.48){
      pitcher.rotation.x=-.95;
      pitcher.rotation.z=-.58*THREE.MathUtils.smoothstep(windProgress,0,.48);
      pitcher.position.y=pitcherWindup.basePosition.y+.95*THREE.MathUtils.smoothstep(windProgress,0,.48);
      const lift=THREE.MathUtils.smoothstep(windProgress,0,.48);
      pitcher.children.filter(child=>child.userData.personLeg).forEach((leg,index)=>{
        leg.rotation.x=index===0?1.57*lift:.12*lift;
        const calf=leg.children.filter(child=>child.geometry?.type==='CylinderGeometry')[1];
        if(calf)calf.rotation.x=-1.57*lift;
      });
    }else{
      const drive=THREE.MathUtils.smoothstep(windProgress,.48,1);
      pitcher.rotation.x=-.95*(1-drive);
      pitcher.rotation.z=-.58*(1-drive)+.18*drive;
      pitcher.position.y=pitcherWindup.basePosition.y+.95*(1-drive);
      pitcher.children.filter(child=>child.userData.personLeg).forEach((leg,index)=>{
        leg.rotation.x=THREE.MathUtils.lerp(index===0?1.57:0,0,drive);
        const calf=leg.children.find(child=>child.geometry?.type==='CylinderGeometry');
        if(calf)calf.rotation.x=THREE.MathUtils.lerp(-1.57,0,drive);
      });
    }
  }else{
    pitcher.rotation.z=0;
    pitcher.rotation.x=0;
    pitcher.position.copy(pitcherWindup.basePosition);
    pitcher.children.filter(child=>child.userData.personLeg).forEach(leg=>{
      leg.rotation.set(0,0,0);
      leg.children.forEach(child=>child.rotation.set(0,0,0));
    });
  }

  const pitcherArms=pitcher.children.filter(child=>child.userData.personArm);
  pitcherArms.forEach(arm=>{
    arm.rotation.z=arm.userData.personArm==='right'?-0.35:0.35;
  });
  if(pitcherArms.length){
    const delivery=active&&now>=startTime-windDuration&&now<startTime+duration*.18
      ? THREE.MathUtils.clamp((now-(startTime-windDuration))/(windDuration+duration*.18),0,1)
      : 0;
    const releasePhase=active&&now>=startTime
      ? THREE.MathUtils.clamp((now-startTime)/(duration*.18),0,1)
      : 0;
    const throwingSide=pitchers[current].hand==='L'?'left':'right';
    const throwingArm=pitcherArms.find(arm=>arm.userData.personArm===throwingSide);
    if(throwingArm){
      if(releasePhase>0){
        throwingArm.rotation.x=THREE.MathUtils.lerp(-1.95,.95,releasePhase);
        throwingArm.rotation.z=THREE.MathUtils.lerp(.15,-.15,releasePhase);
      }else if(delivery>0){
        throwingArm.rotation.x=-1.95*(1-THREE.MathUtils.smoothstep(delivery,0,.55));
      }
    }
    const gloveArm=pitcherArms.find(arm=>arm.userData.personArm!==throwingSide);
    if(gloveArm){
      gloveArm.rotation.x=releasePhase>0?.35:-.18;
    }
  }

  if(batter.userData.swingStart){
    const swingDuration=760;
    const elapsed=now-batter.userData.swingStart;
    const swingProgress=elapsed/swingDuration;
    if(swingProgress<=1){
      const load=THREE.MathUtils.smoothstep(swingProgress,0,.18);
      const stride=THREE.MathUtils.smoothstep(swingProgress,.12,.62);
      const finish=THREE.MathUtils.smoothstep(swingProgress,.52,1);
      // Transfer the gathered lead leg into the stride, planting early in the swing.
      const legPlant=THREE.MathUtils.smoothstep(swingProgress,.10,.39);
      const leadLeg=batterLegs.find(leg=>leg.userData.personLeg==='right');
      const trailLeg=batterLegs.find(leg=>leg.userData.personLeg==='left');
      if(leadLeg){
        leadLeg.rotation.z=THREE.MathUtils.lerp(-.38,0,legPlant);
        const leadCalf=leadLeg.children.filter(child=>child.geometry?.type==='CylinderGeometry')[1];
        if(leadCalf)leadCalf.rotation.z=THREE.MathUtils.lerp(.42,0,legPlant);
      }
      if(trailLeg)trailLeg.rotation.z=-.035*legPlant;
      batter.rotation.y=Math.PI/2+load*.10-Math.sin(stride*Math.PI)*.34+finish*.13;
      batter.rotation.z=-Math.sin(stride*Math.PI)*.075;
      batter.position.y=batter.userData.basePosition.y+(swingProgress<.3?Math.sin(swingProgress/.3*Math.PI)*-.09:0);
      batter.position.x=batter.userData.basePosition.x+Math.sin(stride*Math.PI)*.24;
      const armDrive=THREE.MathUtils.smoothstep(swingProgress,.16,.68);
      batter.userData.armDrive=armDrive;
      const armFinish=THREE.MathUtils.smoothstep(swingProgress,.68,1);
      batterArms.forEach(arm=>{
        const base=arm.userData.baseRotation;
        const side=arm.userData.personArm==='right'?-1:1;
        arm.rotation.x=base.x+armDrive*.78-armFinish*.12;
        arm.rotation.y=base.y+side*armDrive*.22;
        arm.rotation.z=base.z-side*armDrive*.48+side*armFinish*.12;
      });
      batter.updateMatrixWorld(true);
      const downDirection=new THREE.Vector3(-.18,-.97,.12).normalize();
      const levelDirection=new THREE.Vector3(.08,.98,.16).normalize();
      const contactDirection=new THREE.Vector3(.22,.96,.08).normalize();
      const followDirection=new THREE.Vector3(.82,.57,-.08).normalize();
      const fullFollowDirection=new THREE.Vector3(-.72,.69,.12).normalize();
      const downQuaternion=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),downDirection);
      const levelQuaternion=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),levelDirection);
      const contactQuaternion=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),contactDirection);
      const followQuaternion=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),followDirection);
      const fullFollowQuaternion=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),fullFollowDirection);

      if(swingProgress<.18){
        bat.quaternion.copy(bat.userData.baseQuaternion).slerp(downQuaternion,THREE.MathUtils.smoothstep(swingProgress,0,.18));
      }else if(swingProgress<.48){
        bat.quaternion.copy(downQuaternion).slerp(levelQuaternion,THREE.MathUtils.smoothstep(swingProgress,.18,.48));
      }else if(swingProgress<.58){
        bat.quaternion.copy(levelQuaternion).slerp(contactQuaternion,THREE.MathUtils.smoothstep(swingProgress,.48,.58));
      }else if(swingProgress<.78){
        bat.quaternion.copy(contactQuaternion).slerp(followQuaternion,THREE.MathUtils.smoothstep(swingProgress,.58,.78));
      }else{
        bat.quaternion.copy(followQuaternion).slerp(fullFollowQuaternion,THREE.MathUtils.smoothstep(swingProgress,.78,1));
      }
      const barrelDirection=new THREE.Vector3(0,1,0).applyQuaternion(bat.quaternion);
      bat.scale.y=1;
      bat.position.copy(batHandPosition).addScaledVector(barrelDirection,batLength*.5);
    }else if(elapsed<1120){
      if(!batter.userData.swingRecoverStart){
        batter.userData.swingRecoverStart=now;
        batter.userData.swingFinishQuaternion=bat.quaternion.clone();
        batter.userData.swingFinishPosition=batter.position.clone();
        batter.userData.swingFinishRotation=batter.rotation.clone();
        batter.userData.swingFinishArmRotations=batterArms.map(arm=>arm.rotation.clone());
      }
      const recover=THREE.MathUtils.smoothstep((now-batter.userData.swingRecoverStart)/260,0,1);
      batter.userData.armDrive=1-recover;
      batter.position.lerpVectors(batter.userData.swingFinishPosition,batter.userData.basePosition,recover);
      batter.rotation.y=THREE.MathUtils.lerp(batter.userData.swingFinishRotation.y,batter.userData.baseRotation.y,recover);
      batter.rotation.z=THREE.MathUtils.lerp(batter.userData.swingFinishRotation.z,batter.userData.baseRotation.z,recover);
      batterArms.forEach((arm,index)=>{
        const finish=batter.userData.swingFinishArmRotations[index];
        const base=arm.userData.baseRotation;
        arm.rotation.set(
          THREE.MathUtils.lerp(finish.x,base.x,recover),
          THREE.MathUtils.lerp(finish.y,base.y,recover),
          THREE.MathUtils.lerp(finish.z,base.z,recover)
        );
      });
      bat.quaternion.copy(batter.userData.swingFinishQuaternion).slerp(bat.userData.baseQuaternion,recover);
      const barrelDirection=new THREE.Vector3(0,1,0).applyQuaternion(bat.quaternion);
      bat.position.copy(batHandPosition).addScaledVector(barrelDirection,batLength*.5);
    }else{
      batter.userData.swingStart=0;
      batter.userData.swingRecoverStart=0;
      batter.rotation.copy(batter.userData.baseRotation);
      batter.position.copy(batter.userData.basePosition);
      batterArms.forEach(arm=>arm.rotation.copy(arm.userData.baseRotation));
      // Keep the bat connected to the hands while it gently rocks in the stance.
      // A more readable MLB-style pre-pitch bat waggle: the barrel rocks
      // side-to-side with a smaller lift/drop, continuing through the pitch flight.
      const idleSway=Math.sin(now*.0024)*.028+Math.sin(now*.0012+1.2)*.008;
      const idleTilt=Math.sin(now*.0018+1.1)*.012;
      const idleRotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(idleTilt,0,idleSway));
      bat.quaternion.copy(bat.userData.baseQuaternion).multiply(idleRotation);
      const idleBarrelDirection=new THREE.Vector3(0,1,0).applyQuaternion(bat.quaternion);
      bat.position.copy(batHandPosition).addScaledVector(idleBarrelDirection,batLength*.5);
      bat.scale.y=1;
    }
  }
  // Gather the lead leg during the pitcher's windup, then hold it raised
  // until swing input. The swing branch above plants it with the hitter's stride.
  if(!batter.userData.swingStart){
    batter.userData.armDrive=0;
    batter.rotation.copy(batter.userData.baseRotation);
    batter.position.copy(batter.userData.basePosition);
    batterArms.forEach(arm=>arm.rotation.copy(arm.userData.baseRotation));
    const loadProgress=active&&batter.userData.pitchLoadStart
      ?THREE.MathUtils.smoothstep((now-batter.userData.pitchLoadStart)/360,0,1):0;
    const leadLeg=batterLegs.find(leg=>leg.userData.personLeg==='right');
    const trailLeg=batterLegs.find(leg=>leg.userData.personLeg==='left');
    if(leadLeg){
      leadLeg.rotation.z=-.38*loadProgress;
      const leadCalf=leadLeg.children.filter(child=>child.geometry?.type==='CylinderGeometry')[1];
      if(leadCalf)leadCalf.rotation.z=.42*loadProgress;
    }
    if(trailLeg)trailLeg.rotation.z=0;
    const waggle=Math.sin(now*.0024)*.028+Math.sin(now*.0012+1.1)*.008;
    const lift=Math.sin(now*.0020+.7)*.012;
    const waggleRotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(lift,0,waggle));
    bat.quaternion.copy(bat.userData.baseQuaternion).multiply(waggleRotation);
    const barrelDirection=new THREE.Vector3(0,1,0).applyQuaternion(bat.quaternion);
    bat.position.copy(batHandPosition).addScaledVector(barrelDirection,batLength*.5);
    bat.scale.y=1;
  }
  updateBatterArmRig(batter.userData.armDrive||0);
  if(pitchLocationMarker.visible){
    const markerLife=THREE.MathUtils.clamp((pitchMarkerUntil-now)/(pitchMarkerUntil-pitchMarkerStart),0,1);
    pitchLocationMarker.material.opacity=.9*markerLife;
    if(now>=pitchMarkerUntil)pitchLocationMarker.visible=false;
  }
  if(contactFlash.visible){
    const effectProgress=THREE.MathUtils.clamp((contactEffectUntil-now)/520,0,1);
    contactFlash.scale.setScalar(1.1+(1-effectProgress)*3.2);
    contactFlash.material.opacity=effectProgress*.82;
    if(now>=contactEffectUntil)contactFlash.visible=false;
  }
  contactSparks.forEach(spark=>{
    if(!spark.mesh.visible)return;
    const dt=Math.min(.033,1/30);
    spark.life-=dt;
    if(spark.life<=0){spark.mesh.visible=false;return;}
    spark.velocity.y-=9.8*dt;
    spark.velocity.multiplyScalar(.985);
    spark.mesh.position.addScaledVector(spark.velocity,dt);
    spark.mesh.material.opacity=THREE.MathUtils.clamp(spark.life/.5,0,1);
    spark.mesh.scale.setScalar(.65+spark.life*1.2);
  });
  if(hitPhysics && now>=hitPhysics.start){
    const dt=Math.max(0,Math.min(.033,(now-hitPhysics.previous)/1000));
    const flightElapsed=now-hitPhysics.start;
    hitPhysics.previous=now;
    hitPhysics.velocity.y-=(hitBall.userData.foul?16.5:9.81)*dt;
    const drag=Math.pow(.995,dt*60);
    hitPhysics.velocity.multiplyScalar(drag);
    hitBall.position.addScaledVector(hitPhysics.velocity,dt);
    hitBall.rotation.x+=dt*18;
    hitBall.rotation.y+=dt*31;
    hitBall.rotation.z+=dt*22;
    const positions=hitTrail.geometry.attributes.position.array;
    for(let i=11;i>0;i--){
      positions[i*3]=positions[(i-1)*3];
      positions[i*3+1]=positions[(i-1)*3+1];
      positions[i*3+2]=positions[(i-1)*3+2];
    }
    positions[0]=hitBall.position.x;
    positions[1]=hitBall.position.y;
    positions[2]=hitBall.position.z;
    hitTrail.geometry.attributes.position.needsUpdate=true;
    hitTrail.position.set(0,0,0);
    // Interpolate the exact wall crossing so fast hits cannot skip the fence check.
    const wallZ=-30.2;
    if(!hitBall.userData.homeRunCalled&&pendingHitResult?.outcome==='In Play'&&hitPhysics.previousPosition&&hitPhysics.previousPosition.z>=wallZ&&hitBall.position.z<wallZ){
      const crossingT=(wallZ-hitPhysics.previousPosition.z)/(hitBall.position.z-hitPhysics.previousPosition.z);
      const crossingX=THREE.MathUtils.lerp(hitPhysics.previousPosition.x,hitBall.position.x,crossingT);
      const crossingY=THREE.MathUtils.lerp(hitPhysics.previousPosition.y,hitBall.position.y,crossingT);
      const fairBoundary=35*(18-wallZ)/48;
      if(crossingY>2.7&&Math.abs(crossingX)<=fairBoundary){
        hitBall.userData.homeRunCalled=true;
        finishAtBat({batterPoints:4,pitcherPoints:0,delay:5000});
        announceResult('Home Run');
        pendingOutcomeCall=null;
        pendingHitResult=null;
      }
    }
    hitPhysics.previousPosition.copy(hitBall.position);
    const resolveLandedBall=()=>{
      if(pendingOutcomeCall&&pendingHitResult){
        const foulBoundary=35*(18-hitBall.position.z)/48;
        const isFoul=hitBall.userData.foul||hitBall.position.z>=18||Math.abs(hitBall.position.x)>foulBoundary;
        if(isFoul){
          hitBall.userData.foul=true;
          if(activeUmpireStrikeSource){try{activeUmpireStrikeSource.stop();}catch(error){} activeUmpireStrikeSource=null;}
          announceResult('Foul');
          // A foul can add a strike to the count, but never play or display a separate strike call.
          if(strikesCount<2)strikesCount++;
          updateCount();
          scheduleNextPitch(4400);
        }else{
          const hitDistance=Math.hypot(hitBall.position.x,18.44-hitBall.position.z);
          const launchAngle=hitPhysics?.launchAngleDeg??0;
          let result='Ground Out';
          let points=0;
          let pitcherPoints=1;
          // Actual travel distance determines the hit; extra speed gates caused long hits to be called singles.
          if(hitDistance>=38){result='Triple';points=3;pitcherPoints=0;}
          else if(hitDistance>=18){result='Double';points=2;pitcherPoints=0;}
          else if(launchAngle>=44&&hitDistance<18){result='Pop Up';}
          else if(hitDistance>=8){result='Single';points=1;pitcherPoints=0;}
          finishAtBat({batterPoints:points,pitcherPoints,delay:5000});
          announceResult(result);
        }
        pendingOutcomeCall=null;
        pendingHitResult=null;
      }
      hitBall.visible=false;
      hitTrail.visible=false;
      hitPhysics=null;
    };
    if(hitBall.position.y<=.12){
      hitBall.position.y=.12;
      if(hitBall.userData.homeRunCalled){
        resolveLandedBall();
      }else if(!hitPhysics.landedAt){
        hitPhysics.landedAt=now;
        hitPhysics.velocity.y=0;
        if(hitBall.userData.foul){
          // Foul balls are called at first ground contact, not after their roll finishes.
          resolveLandedBall();
        }else{
        const landingDistance=Math.hypot(hitBall.position.x,18.44-hitBall.position.z);
        const isShortPopUp=hitPhysics.launchAngleDeg>=44&&landingDistance<18;
        if(isShortPopUp){
          // Classify a short, steep fly at first ground contact and stop it there.
          pendingHitResult.outcome='Pop Up';
          resolveLandedBall();
        }else{
          // Preserve most of the ball's forward and lateral momentum on contact.
          hitPhysics.velocity.x*=.96;
          hitPhysics.velocity.z*=.96;
        }
        }
      }else{
        hitPhysics.velocity.y=0;
        const rollElapsed=(now-hitPhysics.landedAt)/1000;
        const rollFriction=Math.pow(.988,dt*60);
        hitPhysics.velocity.x*=rollFriction;
        hitPhysics.velocity.z*=rollFriction;
        if(hitPhysics.velocity.length()<.055 || rollElapsed>18)resolveLandedBall();
      }
    }else if(flightElapsed>9000 || (hitBall.userData.homeRunCalled && flightElapsed>3500)){
      resolveLandedBall();
    }
  }
  if(active&&now>=startTime){
    // Let the ball travel just beyond the plate so late swings have a real timing window.
    const p=Math.min(1.13,(now-startTime)/duration);
    const motion=getPitchMotion(pitchKind,p);
    const handPosition=getPitcherThrowingHandPosition();
    ball.visible=true;
    const pitchProgress=THREE.MathUtils.smoothstep(p,0,1);
    const pitchEndY=Math.min(pitchLocation.y,handPosition.y-.08);
    const downwardArc=Math.sin(p*Math.PI)*.10+motion.drop*p*p;
    ball.position.set(
      THREE.MathUtils.lerp(handPosition.x,pitchLocation.x,p)+motion.breakCurve+motion.tail,
      Math.min(handPosition.y-.015,THREE.MathUtils.lerp(handPosition.y,pitchEndY,pitchProgress)-downwardArc),
      THREE.MathUtils.lerp(handPosition.z,18.44,p)
    );
    ball.scale.setScalar(.7+p*1.9);
  }else if(active&&now<startTime){
    ball.visible=true;
    ball.position.copy(getPitcherThrowingHandPosition());
    ball.scale.setScalar(.8);
  }else ball.visible=false;
  const spinSeconds=lastBallSpinNow ? Math.max(0,(now-lastBallSpinNow)/1000) : 0;
  lastBallSpinNow=now;
  if(ball.visible){
    const handedDirection=pitchers[current].hand==='L'?-1:1;
    const spin=pitchKind==='SLIDER'?{x:22,y:8,z:26}:pitchKind==='CHANGEUP'||pitchKind==='SPLINKER'||pitchKind==='SPLITTER'?{x:14,y:18,z:9}:{x:31,y:5,z:12};
    ball.rotation.x+=spin.x*spinSeconds*handedDirection;
    ball.rotation.y+=spin.y*spinSeconds;
    ball.rotation.z+=spin.z*spinSeconds*handedDirection;
  }
  renderer.render(scene,camera);
}

requestAnimationFrame(animate);

function applySelectedPitcher(){
  const p=pitchers[current];
  $('pitcherName').textContent=p.name;
  $('cardName').textContent=p.name;
  $('veloRating').textContent=p.velo;
  $('controlRating').textContent=p.control;
  $('breakRating').textContent=p.break;
  $('pitchRepertoire').textContent=p.pitches.join(' · ');
  $('pitcherNumber').textContent=p.number;
  applyPitcherAppearance();
}

document.querySelectorAll('#pitcherChoices button').forEach(button=>{
  button.addEventListener('click',()=>{
    document.querySelectorAll('#pitcherChoices button').forEach(choice=>choice.classList.remove('selected'));
    button.classList.add('selected');
    current=button.dataset.pitcher;
  });
});

const startButton=document.getElementById('startButton');
const startScreen=document.getElementById('startScreen');
startButton.addEventListener('click',()=>{
  if(gameStarted)return;
  ensureAudio();
  applySelectedPitcher();
  gameStarted=true;
  if(startMusicTimer){clearInterval(startMusicTimer);startMusicTimer=null;}
  startMusicStarted=false;
  startOrgan();
  startScreen.classList.add('hidden');
  updateDuelScore();
  message('PLAY BALL!');
  speakCall('Play ball!',.82,.75);
  scheduleNextPitch(2800);
});

$('playAgainButton').addEventListener('click',()=>location.reload());

// Try lobby music as soon as the page loads. Browsers that permit audible
// autoplay will start it immediately; browsers that block it are retried when
// the page becomes active or the visitor makes their first interaction.
startScreenMusic();
const retryLobbyMusic=()=>{
  if(!gameStarted&&!soundMuted&&!startMusicTimer)startScreenMusic();
};
const unlockStartMusic=()=>{
  const audio=ensureAudio();
  if(audio&&audio.state!=='running')audio.resume().then(retryLobbyMusic).catch(()=>{});
  retryLobbyMusic();
};
window.addEventListener('pointerdown',unlockStartMusic);
window.addEventListener('keydown',unlockStartMusic);
window.addEventListener('focus',retryLobbyMusic);
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)retryLobbyMusic();
});
if(audioContext){
  audioContext.addEventListener('statechange',retryLobbyMusic);
}
