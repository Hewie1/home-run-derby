// Register the launch bridge before expensive 3D scene construction.
// Button clicks are queued until the game initialization reaches its launch code.
window.__diamondPendingLaunch=window.__diamondPendingLaunch||null;
window.diamondLaunchGame=(mode)=>{
  if(mode!=='live'&&mode!=='derby')return;
  window.__diamondPendingLaunch=mode;
  if(typeof window.__diamondRunLaunch==='function')window.__diamondRunLaunch(mode);
};
const viewport=document.getElementById('viewport');

// Welcome screen transition is handled directly in index.html so it still works if game initialization fails.

// Pitcher selection is delegated by the independent start-screen controller.
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x08111b);
scene.fog=new THREE.FogExp2(0x08111b,.006);

const camera=new THREE.PerspectiveCamera(48,innerWidth/innerHeight,.1,500);
camera.position.set(0,2.15,23.5);
camera.lookAt(0,1.45,-13);

const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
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
sun.shadow.mapSize.set(1024,1024);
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
  const size=256, colorCanvas=document.createElement('canvas'), heightCanvas=document.createElement('canvas');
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
  color.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  bump.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  return {map:color,bumpMap:bump,bumpScale:kind==='grass'?.075:.11,roughness:kind==='grass'?.94:.88,metalness:0};
}
const grassPBR=makeSurfaceMaps('grass'), dirtPBR=makeSurfaceMaps('dirt');



const field=new THREE.Mesh(new THREE.PlaneGeometry(90,90),new THREE.MeshStandardMaterial({color:0xffffff,...grassPBR}));
field.rotation.x=-Math.PI/2;field.position.z=-18;field.receiveShadow=true;scene.add(field);

// The field uses a continuous PBR surface; removing oversized flat blade
// triangles keeps the turf from reading as scattered green confetti.


// A circular infield keeps the dirt footprint exactly symmetrical across
// the horizontal and vertical field axes.
const infield=new THREE.Mesh(new THREE.CircleGeometry(18,64),new THREE.MeshStandardMaterial({color:0xffffff,...dirtPBR}));
infield.rotation.x=-Math.PI/2;infield.position.set(0,.012,-4);scene.add(infield);

// Thick, bright chalk markings are built as narrow ground strips because
// WebGL line widths are effectively fixed at one pixel on most devices.
function createGroundChalkLine(from,to,width,color=0xf3e8a6,y=.055){
  const dx=to.x-from.x,dz=to.z-from.z;
  const length=Math.hypot(dx,dz);
  const strip=new THREE.Mesh(
    new THREE.BoxGeometry(length,.025,width),
    new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.16,roughness:.82})
  );
  strip.position.set((from.x+to.x)*.5,y,(from.z+to.z)*.5);
  strip.rotation.y=Math.atan2(-dz,dx);
  strip.receiveShadow=false;
  scene.add(strip);
  return strip;
}
// Both foul lines are clearly visible from home plate through the outfield.
const foulLines=[
  [new THREE.Vector3(-.15,.055,18),new THREE.Vector3(-35,.055,-30)],
  [new THREE.Vector3(.15,.055,18),new THREE.Vector3(35,.055,-30)]
];
foulLines.forEach(([from,to])=>createGroundChalkLine(from,to,.19,0xfff2bd,.055));

// First and third base sit directly on their matching foul-line paths.
// At z=0, each foul line crosses x=+/-13.21875.
[{x:13.21875,z:0},{x:0,z:-18},{x:-13.21875,z:0}].forEach(p=>{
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
// A slightly larger warm-white backing creates a clear outline against the dirt.
const plateBacking=new THREE.Mesh(
  plateGeometry.clone(),
  new THREE.MeshStandardMaterial({color:0x4a3326,emissive:0x100a06,emissiveIntensity:.08,roughness:.88})
);
plateBacking.scale.set(1.42,1,1.42);
plateBacking.position.set(0,.075,17.95);
scene.add(plateBacking);
// Brighten and subtly enlarge the plate itself so it reads clearly at game distance.
const plate=new THREE.Mesh(
  plateGeometry,
  new THREE.MeshStandardMaterial({color:0xffffff,emissive:0x777777,emissiveIntensity:.22,roughness:.48})
);
plate.scale.set(1.36,1,1.36);
plate.position.set(0,.12,17.95);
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

function person(uniform=0xdddeda,skin=0x916149,articulatedLegs=false){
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
    const side=x>0?'right':'left';
    if(articulatedLegs){
      // Independent hip and knee pivots for the pitcher's high-knee delivery.
      const leg=new THREE.Group();
      leg.position.set(x,1.7,0);leg.userData.personLeg=side;
      const thigh=new THREE.Mesh(new THREE.CylinderGeometry(.23,.19,.92,14),pantsMat);
      thigh.position.y=-.46;leg.add(thigh);
      const calfPivot=new THREE.Group();
      calfPivot.position.y=-.92;calfPivot.userData.personCalf=true;
      const calf=new THREE.Mesh(new THREE.CylinderGeometry(.19,.15,.82,14),pantsMat);
      calf.position.y=-.41;calfPivot.add(calf);
      leg.add(calfPivot);g.add(leg);
    }else{
      // Keep the existing simple leg construction for batters and other people.
      const leg=new THREE.Mesh(new THREE.CylinderGeometry(.23,.19,1.7,14),pantsMat);
      leg.position.set(x,.85,0);leg.userData.personLeg=side;
      const calf=new THREE.Mesh(new THREE.CylinderGeometry(.19,.15,1.45,14),pantsMat);
      calf.position.set(0,-1.55,0);leg.add(calf);g.add(leg);
    }
    const shoe=new THREE.Mesh(new THREE.BoxGeometry(.34,.18,.62),mat(0x25292d,.58));
    shoe.position.set(x,.12,.17);shoe.userData.personFoot=side;g.add(shoe);
  });
  [-.7,.7].forEach(x=>{
    const sleeve=new THREE.Mesh(new THREE.SphereGeometry(.27,14,12),jerseyMat);
    sleeve.scale.set(.92,.88,.9);sleeve.position.set(x,2.82,0);g.add(sleeve);
    // Shoulder, upper arm, elbow and forearm are separate pivots so
    // the glove can come to the face with a natural bent-arm motion.
    const arm=new THREE.Group();
    arm.position.set(x,2.82,0);arm.rotation.z=x>0?-.35:.35;
    arm.userData.personArm=x>0?'left':'right';
    const upperArm=new THREE.Mesh(new THREE.CylinderGeometry(.16,.14,.9,14),skinMat);
    upperArm.position.y=-.45;arm.add(upperArm);
    const forearm=new THREE.Group();
    forearm.position.y=-.9;forearm.userData.forearmPivot=true;
    const lowerArm=new THREE.Mesh(new THREE.CylinderGeometry(.14,.12,.9,14),skinMat);
    lowerArm.position.y=-.45;forearm.add(lowerArm);
    arm.userData.forearm=forearm;
    arm.add(forearm);g.add(arm);
  });
  g.traverse(object=>{if(object.isMesh){object.castShadow=true;object.receiveShadow=true;}});
  return g;
}

const pitcher=person(0x1b5277,0x916149,true);pitcher.position.set(0,1.18,-13.2);pitcher.scale.setScalar(.72);scene.add(pitcher);
pitcher.children.filter(child=>child.userData.personArm).forEach(arm=>{
  arm.userData.basePosition=arm.position.clone();
  arm.userData.baseRotation=arm.rotation.clone();
});
// Build a compact, balanced batting stance rather than a standing/rigid pose.
const batter=person(0xe0ded5,0xf0c9ad);batter.position.set(-3.15,0,20.35);batter.scale.setScalar(.92);batter.rotation.y=Math.PI/2;scene.add(batter);
// A compact baseball stance: the batter is viewed from behind the plate and
// the body/legs settle slightly lower before the rotational swing.
batter.children.forEach(child=>{
  if(child.geometry?.type==='CylinderGeometry'){
    child.position.z=-.08;
  }
});
const helmet=new THREE.Mesh(new THREE.SphereGeometry(.43,16,10,0,Math.PI*2,0,Math.PI*.55),mat(0xc79a32));
helmet.position.set(0,3.48,0);batter.add(helmet);
const batLength=8.2;
const bat=new THREE.Mesh(new THREE.CylinderGeometry(.31,.12,batLength,16),mat(0xb88d59,.45));
bat.position.set(-.55,2.55,.05);bat.rotation.z=-1.03;bat.rotation.x=.18;batter.add(bat);
const batHandPosition=new THREE.Vector3(-.55,2.55,.05);
bat.updateMatrix();
const batRestDirection=new THREE.Vector3(0,1,0).applyQuaternion(bat.quaternion).normalize();
bat.position.copy(batHandPosition).addScaledVector(batRestDirection,batLength*.5);
bat.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),batRestDirection);
bat.userData.basePosition=bat.position.clone();
bat.userData.baseQuaternion=bat.quaternion.clone();

// Plate-space guide.
// Removed the yellow V-shaped marker inside the strike zone.

// Store stance values so pitch/windup and swing poses can animate cleanly.
batter.userData.basePosition=batter.position.clone();
batter.userData.baseRotation=batter.rotation.clone();
const batterLegs=batter.children.filter(child=>child.userData.personLeg);
const batterFeet=batter.children.filter(child=>child.userData.personFoot);
batterLegs.forEach(leg=>{leg.userData.basePosition=leg.position.clone();leg.userData.baseRotation=leg.rotation.clone();});
batterFeet.forEach(foot=>{foot.userData.basePosition=foot.position.clone();foot.userData.baseRotation=foot.rotation.clone();});
const batterArms=batter.children.filter(child=>child.userData.personArm);
batterArms.forEach(arm=>{
  arm.userData.baseRotation=arm.rotation.clone();
});

const pitcherWindup={
  baseRotation:pitcher.rotation.clone(),
  basePosition:pitcher.position.clone()
};
// Capture both plant-leg pivots in the untouched starting stance. These
// world-space anchors never change, regardless of pitcher handedness or motion.
pitcher.updateMatrixWorld(true);
pitcher.children.filter(child=>child.userData.personLeg||child.userData.personFoot).forEach(part=>{
  const side=part.userData.personLeg||part.userData.personFoot;
  part.userData.plantedWorldPosition=part.getWorldPosition(new THREE.Vector3());
  part.userData.plantedWorldQuaternion=part.getWorldQuaternion(new THREE.Quaternion());
  part.userData.plantedSide=side;
});
const catcher=person(0x26394b);catcher.position.set(.1,0,19.2);catcher.scale.setScalar(.72);catcher.visible=false;
let catcherReturnStart=0;
let catcherReturnFrom=null;
let catcherReturnTo=null;

const ball=new THREE.Mesh(new THREE.SphereGeometry(.11,16,12),new THREE.MeshStandardMaterial({color:0xf7f5e8,roughness:.25,transparent:true,opacity:1,depthWrite:false}));
ball.castShadow=true;scene.add(ball);

for(let i=-2;i<=2;i++){
  const seamCurve=new THREE.EllipseCurve(0,0,.105,.105,0,Math.PI*2,false,0);
  const seamPoints=seamCurve.getPoints(32).map(p=>new THREE.Vector3(p.x,p.y,i*.018));
  const seam=new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(seamPoints),
    new THREE.LineBasicMaterial({color:0xc62828,transparent:true,opacity:1,depthWrite:false})
  );
  seam.rotation.x=Math.PI*.5+i*.10;
  ball.add(seam);
}

// A separate mesh keeps the catcher-to-pitcher throw visible even while the
// incoming pitch mesh is hidden/reset for the next pitch.
const catcherReturnBall=ball.clone(true);
// Keep its materials independent: swing-and-miss pitches ghost the incoming
// ball, but the catcher's return throw must remain fully opaque.
catcherReturnBall.material=ball.material.clone();
catcherReturnBall.material.transparent=false;
catcherReturnBall.material.opacity=1;
catcherReturnBall.material.depthWrite=true;
catcherReturnBall.children.forEach(seam=>{
  if(seam.material){
    seam.material=seam.material.clone();
    seam.material.transparent=false;
    seam.material.opacity=1;
    seam.material.needsUpdate=true;
  }
});
catcherReturnBall.visible=false;
scene.add(catcherReturnBall);

// Make the pitch itself ghosted only after a swing-and-miss, then restore it
// for the next pitch. The seams fade with the ball so they do not look opaque.
function setPitchBallGhost(enabled){
  ball.userData.ghosted=enabled;
  ball.material.transparent=true;
  ball.material.opacity=enabled?.38:1;
  ball.material.depthWrite=false;
  ball.material.needsUpdate=true;
  ball.children.forEach(seam=>{
    if(!seam.material)return;
    seam.material.transparent=true;
    seam.material.opacity=enabled?.42:1;
    seam.material.depthWrite=false;
    seam.material.needsUpdate=true;
  });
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
    new THREE.LineBasicMaterial({color:0xc62828,transparent:true,opacity:1,depthWrite:false})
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


const zonePoints=[new THREE.Vector3(-.72,1.12,18.43),new THREE.Vector3(.72,1.12,18.43),new THREE.Vector3(.72,2.52,18.43),new THREE.Vector3(-.72,2.52,18.43)];
scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...zonePoints,zonePoints[0]]),new THREE.LineBasicMaterial({color:0xf2fff5,transparent:true,opacity:.62})));

function batterBoxLine(from,to){
  createGroundChalkLine(from,to,.13,0xffffff,.065);
}
// Bright, thicker chalk batter-box outlines around the plate-side batter position.
batterBoxLine(new THREE.Vector3(-5.9,.03,15.7),new THREE.Vector3(-5.9,.03,21.8));
batterBoxLine(new THREE.Vector3(-2.7,.03,15.7),new THREE.Vector3(-2.7,.03,21.8));
batterBoxLine(new THREE.Vector3(-5.9,.03,15.7),new THREE.Vector3(-2.7,.03,15.7));
batterBoxLine(new THREE.Vector3(-5.9,.03,21.8),new THREE.Vector3(-2.7,.03,21.8));

const pitchers={
  rucker:{name:'Michael Ruckner',hand:'R',number:'59',velo:94,control:83,break:82,pitches:['4-SEAM FASTBALL','SLIDER','CURVEBALL','CHANGEUP'],pitchVelos:{'4-SEAM FASTBALL':94,SLIDER:85,CURVEBALL:79,CHANGEUP:86},pitchUsage:{'4-SEAM FASTBALL':42,SLIDER:29,CURVEBALL:17,CHANGEUP:12},zoneRate:.48,highRate:.25,windup:1550,uniform:0x0c2c56,team:'Seattle Marinerz',teamAccent:0x005c5c,skin:0xc58e6b,hair:0x241c18},
   kikuchi:{name:'Yusei Kikuchy',hand:'L',number:'16',velo:95,control:86,break:88,pitches:['4-SEAM FASTBALL','SLIDER','CURVEBALL','CHANGEUP'],pitchVelos:{'4-SEAM FASTBALL':95,SLIDER:85,CURVEBALL:78,CHANGEUP:86},pitchUsage:{'4-SEAM FASTBALL':48,SLIDER:29,CURVEBALL:13,CHANGEUP:10},zoneRate:.49,highRate:.27,windup:1650,uniform:0xba0021,team:'Los Angeles Angelz',teamAccent:0x003263,skin:0xe8c3a5,hair:0x171717},
  valdez:{name:'Frambert Valdez',hand:'L',number:'59',velo:95,control:88,break:94,pitches:['SINKER','CURVEBALL','CHANGEUP','CUTTER'],pitchVelos:{SINKER:95,CURVEBALL:80,CHANGEUP:86,CUTTER:89},pitchUsage:{SINKER:46,CURVEBALL:25,CHANGEUP:16,CUTTER:13},zoneRate:.53,highRate:.12,windup:1750,uniform:0x0c2340,team:'Detroit Tigrez',teamAccent:0xfa4616,skin:0x9b674d,hair:0x171313},
  gray:{name:'Sonny Grey',hand:'R',number:'54',velo:92,control:94,break:97,pitches:['SINKER','SWEEPER','CURVEBALL','4-SEAM FASTBALL','CUTTER','CHANGEUP'],pitchVelos:{SINKER:92,SWEEPER:85,CURVEBALL:80,'4-SEAM FASTBALL':92,CUTTER:88,CHANGEUP:86},pitchUsage:{SINKER:20,SWEEPER:21,CURVEBALL:18,'4-SEAM FASTBALL':21,CUTTER:12,CHANGEUP:8},zoneRate:.48,highRate:.20,windup:1550,uniform:0x0c2340,team:'Boston Red Soxx',teamAccent:0xbd3039,skin:0xd7a47e,hair:0x75452d},
  yamamoto:{name:'Yoshinobu Yamamota',hand:'R',number:'18',velo:96,control:94,break:96,pitches:['SPLITTER','4-SEAM FASTBALL','CUTTER','CURVEBALL','SINKER','SLIDER'],pitchVelos:{SPLITTER:92,'4-SEAM FASTBALL':96,CUTTER:92,CURVEBALL:77,SINKER:94,SLIDER:85},pitchUsage:{SPLITTER:26.6,'4-SEAM FASTBALL':26.2,CUTTER:14.9,CURVEBALL:13.2,SINKER:13.1,SLIDER:6.1},zoneRate:.49,highRate:.24,windup:1750,uniform:0x005a9c,team:'Los Angeles Dogers',teamAccent:0xffffff,skin:0xe5bd9e,hair:0x171717},
  skenes:{name:'Paul Skaines',hand:'R',number:'30',velo:100,control:91,break:97,pitches:['4-SEAM FASTBALL','SPLINKER','SLIDER'],pitchVelos:{'4-SEAM FASTBALL':99,SPLINKER:94,SLIDER:87},pitchUsage:{'4-SEAM FASTBALL':55,SPLINKER:30,SLIDER:15},zoneRate:.51,highRate:.34,windup:1900,uniform:0x27251f,team:'Pittsburgh Piratez',teamAccent:0xfdb827,skin:0xf3d0b2,hair:0xc9a36a},
  chapman:{name:'Aroldis Chapmen',hand:'L',number:'54',velo:101,control:84,break:94,pitches:['4-SEAM FASTBALL','SLIDER','SPLITTER'],pitchVelos:{'4-SEAM FASTBALL':101,SLIDER:88,SPLITTER:91},pitchUsage:{'4-SEAM FASTBALL':72,SLIDER:18,SPLITTER:10},zoneRate:.45,highRate:.42,windup:2600,uniform:0x0c2340,team:'Boston Red Soxx',teamAccent:0xbd3039,skin:0x75452f,hair:0x241a16},
  randy:{name:'Randy Jonson',hand:'L',number:'51',velo:97,control:92,break:95,pitches:['4-SEAM FASTBALL','SLIDER','CHANGEUP'],pitchVelos:{'4-SEAM FASTBALL':96,SLIDER:86,CHANGEUP:84},pitchUsage:{'4-SEAM FASTBALL':62,SLIDER:29,CHANGEUP:9},zoneRate:.47,highRate:.40,windup:2100,uniform:0xa71930,team:'Arizona Diamondbackz',teamAccent:0xe3d4ad,skin:0xf0c6a5,hair:0x33251d}
};

const derbyLegends=[
 {legend:true,name:'Hank A. Aron',hand:'R',rating:97,skin:0x855238,hair:0x171313,uniform:0x263b70},
 {legend:true,name:'Willie Maysen',hand:'R',rating:98,skin:0x956343,hair:0x171313,uniform:0x263b70},
 {legend:true,name:'Derrick Jeter',hand:'R',rating:91,skin:0xc99573,hair:0x241c18,uniform:0x172b50},
 {legend:true,name:'Jackie Robison',hand:'R',rating:96,skin:0x815038,hair:0x171313,uniform:0x172b50},
 {legend:true,name:'Albert Pujolz',hand:'R',rating:97,skin:0xa87556,hair:0x241c18,uniform:0x9b2437},
 {legend:true,name:'Roberto Clementee',hand:'R',rating:96,skin:0xb47b5a,hair:0x241c18,uniform:0x263b70},
 {legend:true,name:'Aaron Judson',hand:'R',rating:99,skin:0xe4c09f,hair:0x493326,uniform:0x172b50},
 {legend:true,name:'Michael Trouts',hand:'R',rating:96,skin:0xdcb18d,hair:0x75452d,uniform:0x9b2437},
 {legend:true,name:'Alex Rodriquez',hand:'R',rating:97,skin:0xc58f6c,hair:0x241c18,uniform:0x172b50},
 {legend:true,name:'Miguel Cabrerra',hand:'R',rating:97,skin:0xb77d5b,hair:0x171313,uniform:0x0c2340},
 {legend:true,name:'Adrian Beltree',hand:'R',rating:96,skin:0x855238,hair:0x171313,uniform:0x005a9c},
 {legend:true,name:'Frank Thomasz',hand:'R',rating:97,skin:0x805037,hair:0x171313,uniform:0x263b70},
 {legend:true,name:'Manny Ramirezz',hand:'R',rating:96,skin:0x956343,hair:0x171313,uniform:0x263b70},
 {legend:true,name:'Sammy Sosah',hand:'R',rating:96,skin:0xa16c4c,hair:0x171313,uniform:0x263b70},
 {legend:true,name:'Mark McGuire',hand:'R',rating:96,skin:0xe5c3a5,hair:0x75452d,uniform:0x9b2437},
 {legend:true,name:'Cal Ripkenx',hand:'R',rating:95,skin:0xe1bd9a,hair:0x75452d,uniform:0x172b50},
 {legend:true,name:'Pedro Martinezz',hand:'R',rating:98,skin:0x9b674d,hair:0x171313,uniform:0x263b70},
 {legend:true,name:'Roger Clements',hand:'R',rating:97,skin:0xe4c09f,hair:0x493326,uniform:0x172b50},
 {legend:true,name:'Hank Greenburg',hand:'R',rating:96,skin:0xe4c09f,hair:0x75452d,uniform:0x172b50},
 {legend:true,name:'Jimmy Foxxe',hand:'R',rating:98,skin:0xe4c09f,hair:0x75452d,uniform:0x172b50},
];
// Pitchers belong in Batter Quest. The Derby opponent pool must contain
// hitters only, including legends who are not also in the pitching roster.
const derbyPitcherNames=new Set(['Randy Jonson','Pedro Martinezz','Roger Clements']);
const derbyOpponentPool=derbyLegends.filter(player=>player.legend===true&&player.hand==='R'&&!derbyPitcherNames.has(player.name));
function applyDerbyBatterAppearance(asOpponent){
  const look=asOpponent&&derbyOpponent?derbyOpponent:{skin:0xf0c9ad,hair:0x241b16,uniform:0xe0ded5};
  batter.children.filter(child=>child.isMesh&&child.geometry?.type==='SphereGeometry'&&(child.position.y===2.35||child.position.y===2.82)).forEach(mesh=>mesh.material.color.setHex(look.uniform));
  const head=batter.children.find(child=>child.geometry?.type==='SphereGeometry'&&child.position.y===3.65);
  if(head)head.material.color.setHex(look.skin);
  batter.children.filter(child=>child.userData.personArm).forEach(arm=>arm.traverse(part=>{if(part.isMesh&&part.geometry?.type==='CylinderGeometry')part.material.color.setHex(look.skin);}));
  const hair=batter.children.find(child=>child.geometry?.type==='SphereGeometry'&&child.position.y===3.72);
  if(hair)hair.material.color.setHex(look.hair);
}
function applyPitcherAppearance(){
  const p=pitchers[current];
  pitcher.children.filter(child=>child.userData.pitcherAppearance).forEach(child=>pitcher.remove(child));
  const jerseyMeshes=pitcher.children.filter(child=>child.isMesh&&child.geometry?.type==='SphereGeometry'&&(child.position.y===2.35||child.position.y===2.82));
  const hair=pitcher.children.find(child=>child.geometry?.type==='SphereGeometry'&&child.position.y>3.7);
  const head=pitcher.children.find(child=>child.geometry?.type==='SphereGeometry'&&child.position.y===3.65);
  const jerseyColors=Object.fromEntries(Object.entries(pitchers).map(([k,v])=>[k,v.uniform]));
  const hairColors=Object.fromEntries(Object.entries(pitchers).map(([k,v])=>[k,v.hair]));
  const capColors=Object.fromEntries(Object.entries(pitchers).map(([k,v])=>[k,v.uniform]));
  const gloveColors=Object.fromEntries(Object.entries(pitchers).map(([k,v])=>[k,v.uniform]));
  const skinColors=Object.fromEntries(Object.entries(pitchers).map(([k,v])=>[k,v.skin]));
  jerseyMeshes.forEach(mesh=>mesh.material.color.setHex(jerseyColors[current]));
  if(head)head.material.color.setHex(skinColors[current]);
  pitcher.children.filter(child=>child.userData.personArm).forEach(arm=>arm.traverse(part=>{if(part.isMesh)part.material.color.setHex(skinColors[current]);}));
  if(hair){
    hair.material.color.setHex(hairColors[current]);
    hair.scale.set(1,1,1);
  }

  // Clear both arms before rebuilding one fielding glove. Switching pitcher
  // handedness must never leave a second glove attached to the old glove arm.
  const throwingSide=p.hand==='L'?'left':'right';
  const pitcherArmsForAppearance=pitcher.children.filter(child=>child.userData.personArm);
  pitcherArmsForAppearance.forEach(arm=>{
    const appearanceParts=[];
    arm.traverse(child=>{if(child.userData.pitcherAppearance)appearanceParts.push(child);});
    appearanceParts.forEach(child=>{
      child.parent?.remove(child);
      child.geometry?.dispose();
      if(Array.isArray(child.material))child.material.forEach(material=>material.dispose());
      else child.material?.dispose();
    });
  });
  const gloveArm=pitcherArmsForAppearance.find(arm=>arm.userData.personArm!==throwingSide);
  if(gloveArm){
    const glove=new THREE.Mesh(new THREE.SphereGeometry(.29,16,12),mat(gloveColors[current],.72));
    glove.name='single-fielding-glove';
    glove.scale.set(1.12,.82,.62);
    // Angle the glove slightly back across the face so its palm can cover the mouth.
    glove.rotation.z=-.28;
    // Parent the glove to the actual lower-arm mesh, not merely the
    // forearm pivot. This makes the wrist-to-glove connection explicit:
    // shoulder -> upper arm -> forearm pivot -> lower arm -> glove.
    const lowerArm=gloveArm.userData.forearm?.children.find(child=>child.isMesh);
    if(lowerArm){
      glove.position.set(0,-.41,.15);
      glove.userData.basePosition=glove.position.clone();
      glove.userData.pitcherAppearance=true;
      lowerArm.add(glove);
      const wrist=new THREE.Mesh(
        new THREE.SphereGeometry(.145,14,12),
        mat(skinColors[current],.88)
      );
      wrist.name='fielding-glove-wrist-connection';
      wrist.scale.set(.9,1.35,.9);
      wrist.position.set(0,-.27,.10);
      wrist.userData.pitcherAppearance=true;
      lowerArm.add(wrist);
      const cuff=new THREE.Mesh(new THREE.CylinderGeometry(.13,.17,.24,12),mat(gloveColors[current],.78));
      cuff.name='fielding-glove-cuff';
      cuff.position.set(0,-.16,.10);
      cuff.userData.pitcherAppearance=true;
      lowerArm.add(cuff);
    }
  }

  const addAccent=(geometry,material,x,y,z)=>{
    const mesh=new THREE.Mesh(geometry,material);
    mesh.position.set(x,y,z);
    mesh.userData.pitcherAppearance=true;
    pitcher.add(mesh);
    return mesh;
  };
  // Match each pitcher's cap to the same team color as the jersey and glove.
  const capColor=capColors[current];
  const capCrown=addAccent(
    new THREE.SphereGeometry(.405,24,14,0,Math.PI*2,0,Math.PI/2),
    mat(capColor,.68),0,3.98,0
  );
  capCrown.name='pitcher-baseball-cap-crown';
  const capBrim=addAccent(
    new THREE.SphereGeometry(.43,24,10),
    mat(capColor,.62),0,3.99,.28
  );
  capBrim.name='pitcher-baseball-cap-brim';
  capBrim.scale.set(1.08,.09,.72);
  const scales={randy:.78,skenes:.76,chapman:.74,clemens:.72,rucker:.75,kikuchi:.74,valdez:.77,gray:.73,yamamoto:.75};
  pitcher.scale.set(scales[current],scales[current],scales[current]);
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
  applyJourneyStadium();
}
let current='randy',active=false,startTime=0,pitchSetStartTime=0,pitchWindupStartTime=0,pitchWindupDuration=1600,duration=1450,pitchLocation={x:.05,y:1.1};
let pitcherFacingPlate=false;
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
let pendingHitResult=null;
let gameStarted=false;
let gameOver=false;
let gameMode='live';
let derbyPhase=null;
let derbyOrder=[];
let derbyPhaseEnd=0;
let derbyPitchReleaseAt=0;
let derbyPhaseTimeExpired=false;
let derbyClockInterval=null;
let derbyCpuInterval=null;
let derbyTransitionTimeout=null;
let derbyWatchdogInterval=null;
let derbyPitchStartedAt=0;
let derbyPitchWaitUntil=0;
let derbyPlayerScore=0;
let derbyCpuScore=0;
let derbyPitchSequence=[];
function addDerbyPitchBox(){
  const strip=document.getElementById('derbyPitchSequence');
  if(!strip)return;
  const box=document.createElement('span');
  box.className='derby-pitch-box';
  box.setAttribute('aria-label','Pitch, no home run');
  strip.appendChild(box);
  derbyPitchSequence.push(box);
  while(derbyPitchSequence.length>48){const removed=derbyPitchSequence.shift();removed?.remove();}
  strip.scrollLeft=strip.scrollWidth;
}
function markDerbyHomeRun(){
  const box=derbyPitchSequence[derbyPitchSequence.length-1];
  if(box){box.classList.add('home-run');box.textContent='HR';box.setAttribute('aria-label','Home run');}
}
function addSimulatedDerbySequence(homeRuns){
  const count=Math.max(12,homeRuns+Math.max(4,Math.round(homeRuns*.55)));
  for(let i=0;i<count;i++){
    addDerbyPitchBox();
    if(i<homeRuns)markDerbyHomeRun();
  }
}
let derbyCpuTargetScore=0;
let derbyCpuAwardedThisRound=0;
let derbyOpponent=null;
let lastDerbyPitcherKey=null;
let derbyPitcherName='';
const derbyMaleFirstNames=['Ethan','Mason','Logan','Noah','Caleb','Ryan','Owen','Luke','Jack','Eli','Aiden','Wyatt','Nolan','Gavin','Dylan','Cameron','Blake','Connor','Tyler','Jordan','Liam','Mason','Henry','Leo','Isaac','Julian','Nathan','Aaron','Adrian','Colton','Dominic','Evan','Finn','Grayson','Hunter','Jace','Kai','Landon','Miles','Parker','Quinn','Ryder','Samuel','Tristan','Vincent','Wesley','Xavier','Zachary','Brandon','Cole','Derek','Elliot','Felix','George','Ian','Jasper','Kevin','Max','Patrick','Sean'];
const derbyLastNames=['Brooks','Carter','Hayes','Bennett','Foster','Mitchell','Parker','Sullivan','Morgan','Turner','Cooper','Reed','Price','Ross','Ward','Ellis','Murphy','James','Grant','Wells','Anderson','Bailey','Campbell','Collins','Davis','Edwards','Fisher','Garcia','Harris','Jackson','Kelly','Lewis','Martin','Nelson','Owens','Perry','Quinn','Rivera','Stewart','Taylor','Walker','Young','Adams','Baker','Clark','Diaz','Evans','Gray','Hill','Jenkins','King','Lopez','Morris','Powell','Roberts','Scott','Thompson','White','Wood','Brooks'];
function makeRandomDerbyPitcherName(){
  const first=derbyMaleFirstNames[Math.floor(Math.random()*derbyMaleFirstNames.length)];
  const last=derbyLastNames[Math.floor(Math.random()*derbyLastNames.length)];
  return first+' '+last;
}
let lastDerbyCommentaryAt=0;
const commentaryQueue=[];
let commentaryActive=false;
let commentaryTimer=null;
let commentaryFallbackTimer=null;
function queueCommentary(call){
  if(!call||soundMuted||!('speechSynthesis' in window))return;
  commentaryQueue.push(call);
  drainCommentaryQueue();
}
function drainCommentaryQueue(){
  if(commentaryActive||commentaryQueue.length===0||soundMuted||!('speechSynthesis' in window))return;
  commentaryActive=true;
  const call=commentaryQueue.shift();
  call.onend=call.onerror=()=>{
    if(commentaryFallbackTimer){clearTimeout(commentaryFallbackTimer);commentaryFallbackTimer=null;}
    call.onend=null;
    call.onerror=null;
    commentaryTimer=setTimeout(()=>{
      commentaryActive=false;
      drainCommentaryQueue();
    },650);
  };
  const words=Math.max(1,String(call.text||'').split(/\s+/).length);
  const estimatedDuration=300+words*520/Math.max(.75,call.rate);
  commentaryFallbackTimer=setTimeout(()=>{if(call.onend)call.onend();},Math.ceil(estimatedDuration));
  window.speechSynthesis.speak(call);
}
function enqueueSpeech(text,rate,pitch,voice){
  const spokenText=String(text||'').replace(/\bJr\.?\b/gi,'Junior');
  const call=new SpeechSynthesisUtterance(spokenText);
  if(voice)call.voice=voice;
  call.rate=rate;
  call.pitch=pitch;
  call.volume=1;
  queueCommentary(call);
}
let journeyMode=true;
let journeyIndex=0;
let journeyUnlockedIndex=0;
let lastDerbyStadiumIndex=-1;
let derbyStadiumIndex=0;
const journeyPitchers=['rucker','kikuchi','valdez','gray','yamamoto','chapman','skenes','randy'];
const journeyNames=['MICHAEL RUCKNER','YUSEI KIKUCHY JR.','FRAMBERT VALDEZ JR.','SONNY GREY','YOSHINOBU YAMAMOTA','AROLDIS CHAPMEN','PAUL SKAINES','RANDY JONSON'];
const journeyStadiums=['WRIGLEY PARK GROUNDS · CHICAGO','ANGEL BALLPARK FIELD · ANAHEIM','MINUTE MAID PARK GROUNDS · HOUSTON','TARGET FIELD PARK · MINNEAPOLIS','KYOCERA BASEBALL DOME · OSAKA','GREAT AMERICAN FIELD PARK · CINCINNATI','PNC PARK GROUNDS · PITTSBURGH','CHASE FIELD PARK · ARIZONA'];
const journeyStadiumPalettes=[{sky:0x8bb9d7,fog:0x34536a,wall:0x1d6b45,stands:0x2f7b4e,roof:0x173e36,light:0xffe5b5},{sky:0xd89b70,fog:0x684c43,wall:0x9b2638,stands:0xb23b48,roof:0x642c35,light:0xffdfb0},{sky:0xd79a65,fog:0x6a4939,wall:0x26764d,stands:0x36935f,roof:0x254c3b,light:0xffd18a},{sky:0x9abbd0,fog:0x3e5669,wall:0x285d9a,stands:0x3978b4,roof:0x233d62,light:0xd8eaff},{sky:0x9b9bc8,fog:0x44466e,wall:0x9b3150,stands:0xb44b5e,roof:0x532a48,light:0xffd9d2},{sky:0xd18c72,fog:0x67443e,wall:0x9d342d,stands:0xc34c3d,roof:0x5e2a2b,light:0xffdfb0},{sky:0x91b9c9,fog:0x36536a,wall:0x183e68,stands:0x245a87,roof:0x17334b,light:0xd9efff},{sky:0xe0a16b,fog:0x76503c,wall:0x9a4b30,stands:0xb66b42,roof:0x593a2c,light:0xffd28a}];

// Start-screen flow: welcome -> choose a mode -> that mode's own setup screen.
const startButton=document.getElementById('startButton');
const startScreen=document.getElementById('startScreen');
const pitcherScreen=document.getElementById('pitcherScreen');
const derbySetupScreen=document.getElementById('derbySetupScreen');
const welcomeScreen=document.getElementById('welcomeScreen');
const gameElement=document.getElementById('game');
function hideAllStartScreens(){[welcomeScreen,startScreen,pitcherScreen,derbySetupScreen].forEach(screen=>screen.classList.add('hidden'));}
function showModeScreen(){hideAllStartScreens();startScreen.classList.remove('hidden');startPitcherMenuMusic();}
function showPitcherScreen(){hideAllStartScreens();pitcherScreen.classList.remove('hidden');startPitcherMenuMusic();}
function showDerbySetup(){hideAllStartScreens();derbySetupScreen.classList.remove('hidden');startPitcherMenuMusic();}
welcomeScreen.classList.remove('hidden');startScreen.classList.add('hidden');pitcherScreen.classList.add('hidden');derbySetupScreen.classList.add('hidden');
gameElement.classList.remove('game-active');
// Mode screens are transitioned by the early, 3D-independent menu controller in index.html.
window.addEventListener('diamond-mode-selected',event=>{
  if(event.detail?.mode==='live'||event.detail?.mode==='derby')gameMode=event.detail.mode;
  plateBacking.visible=true;
  // Switching modes must not reset journeyIndex or journeyUnlockedIndex.
  if(event.detail?.mode==='live'){
    updateJourneyMap();
    const currentName=document.getElementById('journeyCurrentName');
    if(currentName)currentName.textContent=journeyNames[journeyIndex];
  }
});
function launchSelectedGame(){
  if(gameStarted)return;
  // Audio and presentation effects are optional: none may prevent the game itself from opening.
  try{ensureAudio();}catch(error){console.warn('Audio setup failed; launching without audio:',error);}
  if(gameMode==='live'){
    if(journeyMode){current=journeyPitchers[journeyIndex]||journeyPitchers[0];updateJourneyMap();const stage=document.getElementById('journeyStage');if(stage)stage.textContent=`LEVEL ${journeyIndex+1} OF ${journeyPitchers.length}`;const currentName=document.getElementById('journeyCurrentName');if(currentName)currentName.textContent=journeyNames[journeyIndex];}
    try{applySelectedPitcher();}catch(error){console.warn('Pitcher appearance setup failed:',error);}
  }
  gameStarted=true;
  if(pci){pci.style.display='block';pci.style.visibility='visible';pci.style.opacity='1';}
  try{startCrowdAmbience();}catch(error){console.warn('Crowd ambience failed to start:',error);}
  gameElement.classList.add('game-active');
  try{stopLobbyMusic();}catch(error){console.warn('Lobby music could not stop:',error);}
  try{startOrgan();}catch(error){console.warn('Stadium organ setup failed:',error);}
  hideAllStartScreens();
  if(gameMode==='derby'){
    try{
      startHomeRunDerby();
    }catch(error){
      console.error('Derby setup failed; opening a playable player round:',error);
      // Keep the launch from snapping back to the menu if a nonessential Derby HUD step fails.
      gameMode='derby';derbyPlayerScore=0;derbyCpuScore=0;batterScore=0;pitcherScore=0;
      try{document.getElementById('derbyHud').classList.remove('hidden');}catch(_){}
      try{document.getElementById('game').classList.add('derby-active');}catch(_){}
      try{updateDuelScore();}catch(_){}
      try{beginDerbyPhase('player');}catch(roundError){console.error('Derby round could not initialize:',roundError);}
    }
    return;
  }
  // Keep the live game visible even if score, announcer, or audio UI code fails.
  try{updateDuelScore();}catch(error){console.warn('Score display setup failed:',error);}
  try{message('PLAY BALL!');}catch(error){console.warn('Play-ball message failed:',error);}
  try{
    if(!playPlayBallCue())speakCall('Play ball!',.82,.75);
  }catch(error){console.warn('Play-ball announcement failed:',error);}
  try{scheduleNextPitch(2800);}catch(error){console.error('Opening pitch could not be scheduled:',error);}
}
window.addEventListener('diamond-pitcher-selected',event=>{
  const name=event.detail?.pitcher;
  if(gameStarted||!pitchers[name])return;
  current=name;
  try{applySelectedPitcher();}catch(error){console.error('Could not update selected pitcher:',error);}
});
// Once the game state and launch functions exist, service any queued button click.
window.__diamondRunLaunch=(mode)=>{
  if(gameStarted)return;
  if(mode!=='live'&&mode!=='derby')return;
  gameMode=mode;
  plateBacking.visible=true;
  try{
    // Menu audio shutdown must never be allowed to cancel the game launch.
    try{window.dispatchEvent(new Event('diamond-game-starting'));}catch(audioError){console.warn('Menu audio shutdown failed; continuing game launch:',audioError);}
    launchSelectedGame();
    window.__diamondPendingLaunch=null;
  }catch(error){
    console.error('Game launch failed:',error);
    gameStarted=false;
    gameElement.classList.remove('game-active','derby-active');
    [welcomeScreen,startScreen,pitcherScreen,derbySetupScreen].forEach(screen=>screen.classList.add('hidden'));
    (mode==='derby'?derbySetupScreen:pitcherScreen).classList.remove('hidden');
  }
};
window.addEventListener('diamond-launch-game',event=>{
  window.diamondLaunchGame(event.detail?.mode);
});
let lastBallSpinNow=0;
try{
  applyPitcherAppearance();
}catch(error){
  console.error('Initial pitcher appearance failed; keeping the game available:',error);
}

let audioContext=null;
let masterGain=null;
let crowdSource=null;
let crowdGain=null;
let crowdIntensity=0;
let lastPressureCheer=0;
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
let playBallBuffer=null;
let ballCallBuffer=null;
let walkCallBuffer=null;
let realAudioLoading=null;
const playBallCue=new Audio('./assets/audio/play-ball.ogg');
playBallCue.preload='auto';
playBallCue.volume=.95;

function stopLobbyMusic(){
  if(startMusicTimer){clearInterval(startMusicTimer);startMusicTimer=null;}
  startMusicStarted=false;
}
function playLobbyNote(audio,frequency,type,volume,duration,when=audio.currentTime){
  const oscillator=audio.createOscillator(),gain=audio.createGain();
  oscillator.type=type;oscillator.frequency.setValueAtTime(frequency,when);
  gain.gain.setValueAtTime(.0001,when);
  gain.gain.exponentialRampToValueAtTime(volume,when+.025);
  gain.gain.exponentialRampToValueAtTime(.0001,when+duration);
  oscillator.connect(gain).connect(masterGain);oscillator.start(when);oscillator.stop(when+duration+.02);
}
function startScreenMusic(){
  const audio=ensureAudio();
  if(!audio||gameStarted||soundMuted||startMusicTimer)return;
  if(audio.state!=='running'){
    audio.resume().then(()=>{if(audio.state==='running'&&!gameStarted&&!soundMuted&&welcomeScreen&&!welcomeScreen.classList.contains('hidden'))startScreenMusic();}).catch(()=>{});
    return;
  }
  startMusicStarted=true;
  // Bright, bouncy welcome fanfare.
  const melody=[392,493.88,587.33,659.25,587.33,493.88,440,523.25,587.33,659.25,783.99,659.25,587.33,523.25,493.88,392];
  const bass=[98,123.47,146.83,110];let index=0;
  const playPhrase=()=>{
    if(soundMuted||gameStarted||audio.state!=='running'||!welcomeScreen||welcomeScreen.classList.contains('hidden'))return;
    const now=audio.currentTime,note=melody[index%melody.length];
    playLobbyNote(audio,note,'triangle',.11,.19,now);
    playLobbyNote(audio,note*1.5,'sine',.04,.14,now);
    playLobbyNote(audio,bass[Math.floor(index/4)%bass.length],'triangle',.075,.28,now);index++;
  };
  playPhrase();startMusicTimer=setInterval(playPhrase,210);
}
function isLobbyMenuVisible(){
  return [startScreen,pitcherScreen,derbySetupScreen].some(screen=>screen&&!screen.classList.contains('hidden'));
}
function startPitcherMenuMusic(){
  stopLobbyMusic();
  const audio=ensureAudio();
  if(!audio||gameStarted||soundMuted)return;
  if(audio.state!=='running'){
    audio.resume().then(()=>{if(audio.state==='running'&&!gameStarted&&!soundMuted&&isLobbyMenuVisible())startPitcherMenuMusic();}).catch(()=>{});
    return;
  }
  // Distinct upbeat stadium-rock riff for the pitcher-selection screen.
  const riff=[220,220,261.63,293.66,329.63,293.66,261.63,220,196,220,261.63,329.63,392,329.63,293.66,261.63];
  const bass=[55,55,65.41,73.42,82.41,73.42,65.41,55];let index=0;
  const playPhrase=()=>{
    if(soundMuted||gameStarted||audio.state!=='running'||!isLobbyMenuVisible())return;
    const now=audio.currentTime,note=riff[index%riff.length];
    playLobbyNote(audio,note,'sawtooth',.06,.17,now);
    playLobbyNote(audio,note*2,'square',.022,.10,now);
    if(index%2===0)playLobbyNote(audio,bass[Math.floor(index/2)%bass.length],'triangle',.11,.28,now);
    index++;
  };
  playPhrase();startMusicTimer=setInterval(playPhrase,175);
}

function getStadiumPressure(){
  const ballPressure=[0,.045,.12,.27][Math.min(3,ballsCount)]||0;
  const strikePressure=[0,.06,.18][Math.min(2,strikesCount)]||0;
  const fullCount=(ballsCount===3&&strikesCount===2)?0.20:0;
  const scoreGap=Math.abs(batterScore-pitcherScore);
  const lateGame=Math.max(batterScore,pitcherScore)>=7 ? 0.14 : Math.max(batterScore,pitcherScore)>=5 ? 0.07 : 0;
  const closeGame=scoreGap===0 ? 0.12 : scoreGap===1 ? 0.10 : scoreGap===2 ? 0.05 : 0;
  return Math.min(1,ballPressure+strikePressure+fullCount+lateGame+closeGame);
}

function updateStadiumAtmosphere(){
  if(!audioContext)return;
  const pressure=getStadiumPressure();
  crowdIntensity=pressure;
  if(crowdGain)crowdGain.gain.setTargetAtTime(.002+pressure*.18,audioContext.currentTime,.85);
  const now=performance.now();
  if(pressure>=.42&&now-lastPressureCheer>7500){
    playCrowdCheer(Math.min(1,.35+pressure*.65));
    lastPressureCheer=now;
  }
}
function startOrgan(){
  const audio=ensureAudio();
  if(!audio || organStarted || !gameStarted)return;
  organStarted=true;
  organGain=audio.createGain();
  // A louder, fuller original ballpark-organ sound. The progression and tune
  // are newly arranged, rather than copying a Dodgers broadcast recording.
  organGain.gain.value=.30;
  organGain.connect(masterGain);
  const chords=[
    [174.61,220,261.63,349.23,440],
    [196,246.94,293.66,392,493.88],
    [220,261.63,329.63,440,523.25],
    [196,246.94,293.66,392,493.88],
    [174.61,220,261.63,349.23,440],
    [146.83,185,220,293.66,369.99],
    [164.81,207.65,246.94,329.63,415.30],
    [174.61,220,261.63,349.23,440]
  ];
  let chordIndex=0;
  const playChord=()=>{
    if(soundMuted || gameOver || audio.state!=='running')return;
    const now=audio.currentTime;
    const closeCount=(ballsCount>=3||strikesCount>=2);
    organGain.gain.setTargetAtTime(closeCount?.92:.52,audio.currentTime,.04);
    chords[chordIndex%chords.length].forEach((frequency,i)=>{
      const oscillator=audio.createOscillator();
      const gain=audio.createGain();
      oscillator.type=i>=3?'square':'sawtooth';
      oscillator.frequency.value=frequency;
      gain.gain.setValueAtTime(.0001,now);
      gain.gain.exponentialRampToValueAtTime(closeCount?.082/(1+i*.48):.065/(1+i*.48),now+.018);
      gain.gain.exponentialRampToValueAtTime(.0001,now+.48);
      oscillator.connect(gain).connect(organGain);
      oscillator.start(now);
      oscillator.stop(now+.51);
    });
    chordIndex++;
  };
  playChord();
  organTimer=setInterval(playChord,520);
}

async function loadRealAudioAssets(){
  if(realAudioLoading)return realAudioLoading;
  realAudioLoading=Promise.all([
    ['playBallBuffer','./assets/audio/play-ball.ogg'],
    ['ballCallBuffer','./assets/audio/en-au-ball.ogg'],
    ['walkCallBuffer','./assets/audio/en-au-walk.ogg']
  ].map(async([name,url])=>{
    try{
      const buffer=await loadAudioSample(url);
      if(name==='playBallBuffer')playBallBuffer=buffer;
      else if(name==='ballCallBuffer')ballCallBuffer=buffer;
      else if(name==='walkCallBuffer')walkCallBuffer=buffer;
    }catch(error){
      console.warn('Unable to load baseball audio:',url,error);
    }
  }));
  return realAudioLoading;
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
    startOrgan();
    loadImpactSamples();
    loadUmpireCalls();
    loadRealAudioAssets();
  }
  if(audioContext.state==='suspended')audioContext.resume().catch(()=>{});
  return audioContext;
}

function startCrowdAmbience(){
  // Crowd ambience belongs to active gameplay, never the opening or setup screens.
  if(!gameStarted||!audioContext||crowdSource)return;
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
  crowdGain=audioContext.createGain();
  crowdGain.gain.value=.002;
  crowdSource.connect(filter).connect(crowdGain).connect(masterGain);
  crowdSource.start();
  updateStadiumAtmosphere();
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
  strike3:'./assets/audio/umpire-strike-3.mp3',
  strikeout:'./assets/audio/umpire-strike-3.mp3'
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

function speakCall(text,rate=1.02,pitch=1.15){
  if(gameMode==='derby'||soundMuted||!('speechSynthesis' in window))return;
  window.speechSynthesis.cancel();
  const spokenText=String(text||'').replace(/\bJr\.?\b/gi,'Junior');
  const utterance=new SpeechSynthesisUtterance(spokenText);
  const voices=window.speechSynthesis.getVoices();
  const englishVoices=voices.filter(voice=>/^en(-|_)/i.test(voice.lang));
  const projectedVoice=englishVoices.find(voice=>/david|mark|guy|daniel|alex|fred|james/i.test(voice.name));
  if(projectedVoice)utterance.voice=projectedVoice;
  utterance.rate=Math.max(1.0,rate);
  utterance.pitch=Math.max(1.12,pitch);
  utterance.volume=1;
  window.speechSynthesis.speak(utterance);
}

function umpireSay(call){
  if(gameMode==='derby')return;
  const aliases={
    'Strike!':'strike','Strike':'strike','Strike 3!':'strike3','Strike 3':'strike3',
    'Strikeout!':'strikeout','Strikeout':'strikeout','Ball!':'ball','Ball':'ball','Walk':'walk',
    'Foul':'foul','Foul ball!':'foul'
  };
  const key=aliases[call]||call;
  // Never play an umpire strike call while a foul ball is being announced/resolved.
  if((key==='strike'||key==='strike3')&&(hitBall?.userData?.foul||pendingOutcomeCall==='Foul'))return;
  if(key==='ball'&&playRecordedCommentary(ballCallBuffer,1.15))return;
  if(key==='walk'&&playRecordedCommentary(walkCallBuffer,1.15))return;
  const fallbackCalls={strike:'Strike!',strike3:'Strike three!',strikeout:'Strikeout!',ball:'Ball!',walk:'Ball four!',foul:'Foul ball!'};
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
    if(fallbackCalls[key]&&key!=='ball'&&key!=='walk')speakCall(fallbackCalls[key],.82,.62);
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

function playRecordedCommentary(buffer,volume=.95){
  const audio=ensureAudio();
  if(!audio||!buffer)return false;
  const source=audio.createBufferSource();
  source.buffer=buffer;
  const gain=audio.createGain();
  gain.gain.value=volume;
  source.connect(gain).connect(masterGain);
  source.start();
  return true;
}

function playPlayBallCue(){
  try{
    playBallCue.currentTime=0;
    const playAttempt=playBallCue.play();
    if(playAttempt?.catch)playAttempt.catch(()=>{});
    return true;
  }catch(error){
    return playRecordedCommentary(playBallBuffer,1.15);
  }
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
  if(crowdIntensity>=.42)playCrowdCheer(.35+crowdIntensity*.65);
  if(!hitSampleBuffer){
    loadImpactSamples();
    return;
  }
  playImpactSample(hitSampleBuffer,.80,3.5);
}

function playCatchSound(){
  playImpactSample(catchSampleBuffer,.55,2.15);
}

function playCrowdCheer(intensity=0.65){
  if(!gameStarted)return;
  const level=THREE.MathUtils.clamp(intensity,0,1);
  noise(1.35,.048+level*.10,850);
  noise(.85,.023+level*.065,1450);
  tone(330,.65,.012+level*.016,'sine');
  tone(440,.85,.009+level*.014,'sine',.12);
  for(let i=0;i<7;i++)noise(.045,.016+level*.022,1900+Math.random()*900);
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


// MLB-style outcome selection: the ball's actual landing location on the field
// determines whether it is an infield out, single, double, triple, or pop-up.
// The painted foul lines run from +/-0.15 at the plate (z=18) to +/-35 at the outfield wall (z=-30).
// Keep one shared geometric test for wall crossings and landing calls so the two game modes cannot disagree.
function fairTerritoryHalfWidthAtZ(z){
  const progress=(18-z)/48;
  return .15+(35-.15)*progress;
}
function isWithinFairTerritory(x,z,edgeAllowance=0){
  return Number.isFinite(x)&&Number.isFinite(z)
    &&Math.abs(x)<=fairTerritoryHalfWidthAtZ(z)+edgeAllowance;
}

function classifyHitByLocation(position,launchAngleDeg=0,exitVelocityMps=0){
  const depth=18.44-position.z;
  const lateral=Math.abs(position.x);
  const fairWidth=Math.max(1,35*depth/48);
  const lane=lateral/fairWidth;
  // High balls caught in the infield are pop-ups; other short/high flies are flyouts.
  if(launchAngleDeg>=49&&depth<31)return 'Pop Up';
  if(launchAngleDeg>=20&&depth<42)return 'Fly Out';
  // Balls that die in front of the infield or directly at a defender are groundouts.
  if(depth<18)return 'Ground Out';
  // Gaps and firm grounders create more base hits without awarding cheap doubles.
  if(depth<27)return lane>.48?'Single':'Ground Out';
  // Everything short of the warning-track / wall area is a single.
  if(depth<42)return 'Single';
  // Doubles require a genuinely hard-hit ball that reaches the wall area but stays in.
  if(depth<55)return exitVelocityMps>=40?'Double':'Single';
  // Triples remain rare and require a very deep ball into a narrow gap.
  if(depth>=58&&lane>.52&&lane<.78&&exitVelocityMps>=48)return 'Triple';
  return exitVelocityMps>=40?'Double':'Single';
}

function launchHit(contactQuality,outcome,contactOffsetX=0,contactOffsetY=0,timingOffset=0,contactOrigin=null){
  hideHomeRunDistanceCallout();
  // Favor hard, low-line-drive contact so well-timed swings produce more scorching balls in play.
  const quality=THREE.MathUtils.clamp(contactQuality,0,1);
  // MLB-like batted-ball speed: ordinary contact is softer, while elite
  // squared-up contact can still reach the low-110s mph.
  const exitVelocityMps=THREE.MathUtils.clamp(34+quality*13+(Math.random()-.5)*7,29,53);
  const timingQuality=1-THREE.MathUtils.clamp(Math.abs(timingOffset),0,1);
  // Heavily favor low, hard-hit contact across the full range of bat-to-ball outcomes.
  const launchAngleDeg=THREE.MathUtils.clamp(
    (gameMode==='derby'?10:-2)+THREE.MathUtils.clamp(contactOffsetY,-1.35,1.35)*(gameMode==='derby'?13:12)
      +THREE.MathUtils.clamp(timingOffset,-1,1)*(gameMode==='derby'?7:4)
      +(Math.random()*2-1)*(gameMode==='derby'?2.5:3),
    gameMode==='derby'?-8:-18,gameMode==='derby'?34:24
  );
  // Contact point and timing create pull-side, middle, and opposite-field spray.
  const timingSpray=THREE.MathUtils.clamp(timingOffset,-1,1)*(gameMode==='derby'?82:60);
  const contactSpray=THREE.MathUtils.clamp(contactOffsetX,-1.35,1.35)*64;
  const rawSpray=(pitchLocation.x/0.48)*10+contactSpray+timingSpray+(Math.random()*2-1)*4;
  // Keep ordinary fair contact inside the foul lines while still using the full field.
  const sprayLimit=gameMode==='derby'?36:43;
  const sprayDeg=THREE.MathUtils.clamp(rawSpray,-sprayLimit,sprayLimit);
  const angle=THREE.MathUtils.degToRad(sprayDeg);
  const launch=THREE.MathUtils.degToRad(launchAngleDeg);
  const speed=exitVelocityMps*(.96+quality*.07)*(.94+timingQuality*.06);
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

let pitchInfoFadeTimeout=null;
let pitchInfoHideTimeout=null;
function setPitchInfoVisible(visible){
  const panel=document.querySelector('.pitch-info');
  if(pitchInfoFadeTimeout){clearTimeout(pitchInfoFadeTimeout);pitchInfoFadeTimeout=null;}
  if(pitchInfoHideTimeout){clearTimeout(pitchInfoHideTimeout);pitchInfoHideTimeout=null;}
  if(!panel)return;
  panel.classList.remove('is-fading');
  panel.hidden=!visible;
  panel.classList.toggle('is-visible',visible);
  panel.style.removeProperty('display');
  panel.style.removeProperty('visibility');
  panel.style.removeProperty('opacity');
  if(visible){
    // Hold the readout, then fade it smoothly before removing its text.
    pitchInfoFadeTimeout=setTimeout(()=>{
      panel.classList.add('is-fading');
      pitchInfoHideTimeout=setTimeout(()=>setPitchInfoVisible(false),1100);
    },1200);
  }else{
    const type=document.getElementById('pitchType');
    const velocity=document.getElementById('pitchVelocity');
    if(type)type.textContent='';
    if(velocity)velocity.textContent='';
  }
}

function showPitchReadout(){
  const readout=document.getElementById('pitchReadout');
  if(!readout)return;
  const landing=getPitchLanding();
  const projected=landing.clone().project(camera);
  const left=(projected.x*.5+.5)*innerWidth;
  const top=(-projected.y*.5+.5)*innerHeight;
  readout.textContent=Math.round(pitchReadoutVelocity)+' MPH';
  readout.className='pitch-readout show';
  readout.style.left='8px';
  readout.style.top=Math.max(8,top-18)+'px';
  void readout.offsetWidth;
  const readoutWidth=readout.getBoundingClientRect().width||88;
  readout.style.left=Math.max(8,Math.min(innerWidth-readoutWidth-12,left+14))+'px';
  window.setTimeout(()=>readout.classList.remove('show'),1400);
}

function getPitchMotion(kind,progress){
  const isLeftHanded=pitchers[current].hand==='L';
  const isSlider=kind==='SLIDER'||kind==='SWEEPER';const isCurve=kind==='CURVEBALL';const isSinker=kind==='SINKER';const isCutter=kind==='CUTTER';
  const isChangeup=kind==='CHANGEUP';
  const isSplinker=kind==='SPLINKER';
  const isSplitter=kind==='SPLITTER';
  const isOffspeed=isChangeup||isSplinker||isSplitter;
  const movementOnset=isSlider||isOffspeed||isCurve?THREE.MathUtils.smoothstep(progress,.22,1):progress;
  // Negative X breaks toward the batter's box; positive X breaks away.
  // Sliders: lefties work in, righties work away. Changeups reverse that pattern.
  let breakDirection=0;
  if(isSlider)breakDirection=isLeftHanded?-1:1;else if(isCutter||isSinker)breakDirection=isLeftHanded?1:-1;
  else if(isChangeup)breakDirection=isLeftHanded?1:-1;
  else if(isSplinker)breakDirection=-1;
  else if(isSplitter)breakDirection=isLeftHanded?1:-1;
  const breakAmount=isSlider?1.05:isSplinker?.92:isChangeup?.58:isSplitter?.52:isCurve?.48:isSinker?.28:isCutter?.34:.06;
  const questMovementScale=gameMode==='live'&&journeyMode?(.72+journeyIndex*.115):1;
  const breakCurve=Math.pow(movementOnset,2)*breakAmount*breakDirection*questMovementScale;
  // Skenes' splinker has a pronounced downward finish as well as arm-side movement.
  const drop=(isSplinker?1.02:isChangeup?.58:isSplitter?.72:isSlider?.34:isCurve?.82:isSinker?.48:isCutter?.20:.12)*questMovementScale;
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

// The "heart" is the central portion of the strike zone, not merely any strike.
function isPitchHeartOfPlate(){
  const landing=getPitchLanding();
  return Math.abs(landing.x)<=.24&&landing.y>=1.58&&landing.y<=2.06;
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

function placePCI(x,y){
  if(!gameStarted||gameOver){
    pci.style.display='none';
    pci.style.visibility='hidden';
    pci.style.opacity='0';
    return;
  }
  const rect=renderer.domElement.getBoundingClientRect();
  const zoneCenterX=rect.left+rect.width*.5;
  const zoneCenterY=rect.top+rect.height*.49;
  pciX=THREE.MathUtils.clamp(x,zoneCenterX-rect.width*.16,zoneCenterX+rect.width*.16);
  let minY=zoneCenterY-rect.height*.18;
  // While watching the CPU round, let the PCI travel up to the Simulate button.
  // This is intentionally limited to the CPU Derby phase; normal batting keeps
  // the original strike-zone movement bounds.
  if(gameMode==='derby'&&derbyPhase==='cpu'){
    const simulateButton=document.getElementById('derbySkipCpu');
    if(simulateButton&&!simulateButton.classList.contains('hidden')){
      const buttonRect=simulateButton.getBoundingClientRect();
      minY=Math.min(minY,buttonRect.top+buttonRect.height*.5);
    }
  }
  pciY=THREE.MathUtils.clamp(y,minY,zoneCenterY+rect.height*.32);
  pci.style.display='block';
  pci.style.visibility='visible';
  pci.style.opacity='1';
  pci.style.left=pciX+'px';
  pci.style.top=pciY+'px';
  pci.style.transform='translate(-50%,-50%)';
}
function updatePCI(e){
  if(e.pointerType==='touch' && e.buttons===0)return;
  placePCI(e.clientX,e.clientY);
}
renderer.domElement.addEventListener('pointermove',updatePCI);
// During the CPU's Derby round, keep the PCI tracking as the pointer moves from
// the field up onto the Simulate button. Other modes retain canvas-only tracking.
document.addEventListener('pointermove',e=>{
  if(gameMode==='derby'&&derbyPhase==='cpu')updatePCI(e);
});
// Treat the visible PCI as the interaction hit area for SIMULATE. If any part
// of the PCI overlaps the button when the user clicks/taps, activate it even
// when the pointer itself is just outside the button's rectangular bounds.
document.addEventListener('pointerdown',event=>{
  if(gameMode!=='derby'||derbyPhase!=='cpu'||gameOver)return;
  const button=document.getElementById('derbySkipCpu');
  if(!button||button.classList.contains('hidden'))return;
  const pciRect=pci?.getBoundingClientRect();
  const buttonRect=button.getBoundingClientRect();
  if(!pciRect||!buttonRect.width||!buttonRect.height)return;
  // Treat the full visible PCI circle as a hit target, not just its center.
  const centerTouchesButton=pciX>=buttonRect.left&&pciX<=buttonRect.right&&pciY>=buttonRect.top&&pciY<=buttonRect.bottom;
  if(!centerTouchesButton)return;
  event.preventDefault();event.stopImmediatePropagation();
  button.click();
},true);
// Fine PCI adjustment is also available from the keyboard for precise control.
document.addEventListener('keydown',e=>{
  const key=e.key.toLowerCase();
  const directions={arrowleft:[-1,0],a:[-1,0],arrowright:[1,0],d:[1,0],arrowup:[0,-1],w:[0,-1],arrowdown:[0,1],s:[0,1]};
  if(!directions[key] || e.code==='Space')return;
  if(!gameStarted || gameOver)return;
  e.preventDefault();
  const step=e.shiftKey?18:9;
  placePCI(pciX+directions[key][0]*step,pciY+directions[key][1]*step);
});

function pitch(){
  if(!gameStarted || active || gameOver || pendingHitResult || pendingOutcomeCall)return;
  if(gameMode==='derby'&&derbyPhase!=='player'&&derbyPhase!=='cpu')return;
  // Hard stop at the exact deadline, even if the 100ms clock interval has not fired yet.
  if(gameMode==='derby'&&Date.now()>=derbyPhaseEnd){endDerbyPhase();return;}
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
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
  pci.dataset.contact='';
  setPitchInfoVisible(false);
  setPitchBallGhost(false);
  pitchLocationMarker.visible=false;
  pitchMarkerUntil=0;
  pitcherFacingPlate=false;
  active=true;
  if(gameMode==='derby'){derbyPitchStartedAt=Date.now();addDerbyPitchBox();}
  const p=pitchers[current];
  // Each pitch uses its own realistic velocity; slightly lengthen flight time for a more readable game pace.
  if(gameMode==='derby')pitchKind='4-SEAM FASTBALL';else{const entries=Object.entries(p.pitchUsage||{});const total=entries.reduce((sum,item)=>sum+item[1],0)||1;let roll=Math.random()*total;pitchKind=entries[0]?.[0]||p.pitches[0];for(const [kind,weight] of entries){roll-=weight;if(roll<=0){pitchKind=kind;break;}}}
  const questDifficulty=gameMode==='live'&&journeyMode?journeyIndex:0;
  // Each unlocked quest stage raises pitch speed, movement, and location difficulty.
  // The first matchup is deliberately forgiving; the final boss is the toughest.
  const questVelocityAdjustment=questDifficulty*1.3-4;
  const displayedVelocity=gameMode==='derby'?(p.pitchVelos?.['4-SEAM FASTBALL']??p.velo):(p.pitchVelos?.[pitchKind]??p.velo)+questVelocityAdjustment+Math.round(Math.random()*2-1);
  // Derby pitch speed and timing now follow the randomly selected pitcher's fastball.
  duration=gameMode==='derby'?Math.max(620,1120-(displayedVelocity-70)*10):(900-(displayedVelocity-92)*7+(100-p.control)*.28+Math.random()*45)*.59;
  const releaseHeight=getPitcherThrowingHandPosition().y;
  const preferredZoneChance=THREE.MathUtils.clamp(.78-questDifficulty*.045,.42,.78);
  const preferredZone=Math.random()<preferredZoneChance;
  const outsideEdge=.48+Math.random()*(.26+questDifficulty*.025);
  let targetX=gameMode==='derby'?(Math.random()<.90?(Math.random()*2-1)*.34:(Math.random()*2-1)*.62):(preferredZone?(Math.random()*2-1)*.40:(Math.random()<.5?-1:1)*outsideEdge);
  const highPitchChance=THREE.MathUtils.clamp((p.highRate??.22)+questDifficulty*.018,.08,.62);
  let targetY=gameMode==='derby'?1.52+Math.random()*.48:(Math.random()<highPitchChance?2.05+Math.random()*.48:1.12+Math.random()*1.05);
  if(gameMode!=='derby'&&ballsCount>=3){
    // At 3 balls, aim every pitch well inside the zone after its pitch-specific break/drop.
    // Compensate for movement so sliders, splitters, and changeups also finish in the zone.
    const movement=getPitchMotion(pitchKind,1);
    const desiredLandingX=(Math.random()*2-1)*.34;
    const desiredLandingY=1.48+Math.random()*.78;
    targetX=desiredLandingX-movement.breakCurve-movement.tail;
    targetY=Math.min(desiredLandingY+movement.drop,releaseHeight-.08);
  }else if(gameMode!=='derby'&&strikesCount>=2 && Math.random()<.78){
    targetX=(Math.random()*2-1)*.58;
    targetY=1.22+Math.random()*1.18;
  }
  // Keep targets below the release point.
  targetY=Math.min(targetY,releaseHeight-.08);
  pitchLocation={x:targetX,y:targetY};
  pitchReadoutVelocity=displayedVelocity;
  // Preserve the live-mode velocity adjustment; Derby timing follows its selected pitcher.
  if(gameMode!=='derby')duration*=THREE.MathUtils.clamp(1+(97-displayedVelocity)*.006,.88,1.10);
  // Chapman gets a deliberately slower, longer windup; schedule enough lead-in so the full motion is visible.
  // Derby pitchers use a slightly more deliberate casual toss, without a full leg-lift windup.
  // Live mode keeps each pitcher's full individual delivery.
  const setTurnDuration=gameMode==='derby'?0:420;
  const derbyWindupDuration=850;
  const windupDelay=gameMode==='derby'?derbyWindupDuration:(p.windup||1550)+setTurnDuration+Math.random()*160;
  pitchWindupDuration=gameMode==='derby'?derbyWindupDuration:(p.windup||1550);
  // Skenes first faces the plate for the glove-to-face routine, then turns
  // side-on into his set position before the actual windup begins.
  const skenesGlovePrep=gameMode!=='derby'&&current==='skenes'?320:0;
  const skenesGloveHold=gameMode!=='derby'&&current==='skenes'?180:0;
  const skenesGloveLower=gameMode!=='derby'&&current==='skenes'?300:0;
  const skenesTurnToSet=gameMode!=='derby'&&current==='skenes'?300:0;
  // The windup clock starts only after the glove has reached the face, held,
  // lowered, and Skenes has turned back to his side-on set position.
  const skenesPreWindupDelay=skenesGlovePrep+skenesGloveHold+skenesGloveLower+skenesTurnToSet;
  const windDuration=pitchWindupDuration;
  if(pitchKind==='SLIDER'||pitchKind==='CHANGEUP'||pitchKind==='SPLINKER'||pitchKind==='SPLITTER'){
    duration*=pitchKind==='CHANGEUP'||pitchKind==='SPLINKER'||pitchKind==='SPLITTER'?1.10:1.05;
  }
  const pitchScheduleStart=performance.now();
  pitchSetStartTime=pitchScheduleStart+(skenesGlovePrep?skenesPreWindupDelay:0);
  pitchWindupStartTime=pitchSetStartTime+setTurnDuration;
  startTime=pitchWindupStartTime+windDuration;
  ball.visible=false;
  clearTimeout(pitchTimeout);
  clearTimeout(pitchSfxTimeout);
  const releaseDelay=gameMode==='derby'?windupDelay:(skenesGlovePrep?skenesPreWindupDelay:0)+setTurnDuration+windDuration;
  if(gameMode==='derby')derbyPitchReleaseAt=Date.now()+releaseDelay;
  pitchSfxTimeout=setTimeout(()=>playPitchSound(pitchKind),releaseDelay);
  if(gameMode==='derby'&&derbyPhase==='cpu'){
    // Schedule the CPU swing against the actual pitch start timestamp. The old
    // releaseDelay-based timer could fire before startTime when pitcher windup
    // timings changed, making every CPU swing register as a timing miss.
    const cpuSwingAt=startTime+duration*.94;
    const cpuSwingDelay=Math.max(0,cpuSwingAt-performance.now());
    setTimeout(()=>{
      if(!active||pitchResultLocked||derbyPhase!=='cpu'||gameOver)return;
      const projected=ball.position.clone().project(camera);
      const aimX=(projected.x*.5+.5)*innerWidth+(Math.random()-.5)*10;
      const aimY=(-projected.y*.5+.5)*innerHeight+(Math.random()-.5)*18;
      pciX=aimX;pciY=aimY;
      if(pci){pci.style.left=pciX+'px';pci.style.top=pciY+'px';pci.style.visibility='visible';pci.style.opacity='1';}
      // Both handednesses use the exact same shared Derby swing routine.
      swingHomeRunDerby(performance.now());
    },cpuSwingDelay);
  }
  pitchTimeout=setTimeout(()=>{
    if(!active || pitchResultLocked || gameOver)return;
    pitchResultLocked=true;
    try{
      if(gameMode==='derby'){
        active=false;
        ball.visible=false;
        // A final pre-zero pitch must reach the plate before the round ends.
        if(derbyPhaseTimeExpired||Date.now()>=derbyPhaseEnd){endDerbyPhase();return;}
        scheduleNextPitch(1550);
        return;
      }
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
      catcher.visible=true;
      catcherReturnStart=performance.now()+900;
      catcherReturnFrom=getPitchLanding().clone();
      catcherReturnTo=getPitcherThrowingHandPosition().clone();
      $('pitchType').textContent=pitchKind;
      $('pitchVelocity').textContent=Math.round(pitchReadoutVelocity)+' MPH';
      setPitchInfoVisible(true);
      showPitchReadout();
      if(inZone){
        strikesCount++;
        playCallSound('strike');
        announcePlayByPlay('Strike',isPitchHeartOfPlate()?'heart':strikesCount);
        if(strikesCount>=3){
          outsCount++;
          finishAtBat({pitcherPoints:2,delay:3600});
          announceResult('Strikeout','looking');
        }else{
          message('STRIKE!');
          updateCount();
          scheduleNextPitch(4400);
        }
      }else{
        ballsCount++;
        playCallSound('ball');
        announcePlayByPlay('Ball',ballsCount);
        if(ballsCount>=4){
          finishAtBat({batterPoints:2,delay:3600});
          announceResult('Walk');
        }else{
          message('BALL');
          updateCount();
          scheduleNextPitch(4400);
        }
      }
    }finally{
      active=false;ball.visible=false;
    }
  },releaseDelay+duration*1.35);
}

function message(text,force=false,duration=null){
  if(gameMode==='derby'&&!force)return;
  const el=$('contactMessage');el.textContent=text;el.style.animationDuration=duration?`${duration}ms`:'';el.className='';void el.offsetWidth;el.classList.add('show-message');
}

function resolveSwingMiss(){
  // Keep the live pitch moving through the plate after the batter misses.
  // Resolve the strike at the same moment the pitch normally reaches the catcher.
  const now=performance.now();
  const pitchEndTime=startTime+duration*1.35;
  const remaining=Math.max(0,pitchEndTime-now);
  clearTimeout(pitchTimeout);
  pitchResultLocked=true;
  // Do not ghost the pitch on swing input; it should remain fully visible until it reaches the plate.
  setTimeout(()=>{
    if(gameOver)return;
    pitchLocationMarker.position.copy(getPitchLanding());
    pitchLocationMarker.scale.setScalar(1);
    pitchLocationMarker.material.opacity=.9;
    pitchLocationMarker.visible=true;
    pitchMarkerStart=performance.now();
    pitchMarkerUntil=pitchMarkerStart+650;
    // Resolve a swing-and-miss exactly like a taken pitch called for a strike.
    playCatchSound();
    catcher.visible=true;
    catcherReturnStart=performance.now()+260;
    catcherReturnFrom=getPitchLanding().clone();
    catcherReturnTo=getPitcherThrowingHandPosition().clone();
    $('pitchType').textContent=pitchKind;
    $('pitchVelocity').textContent=Math.round(pitchReadoutVelocity)+' MPH';
    setPitchInfoVisible(true);
    showPitchReadout();
    strikesCount++;
    playCallSound('strike');
    active=false;
    ball.visible=false;
    if(strikesCount>=3){
      outsCount++;
      // Let the batter complete the full 900ms swing and follow-through
      // before finishAtBat resets the pose for the between-at-bats walk.
      const swingRemaining=Math.max(0,900-(performance.now()-(batter.userData.swingStart||0)));
      setTimeout(()=>finishAtBat({pitcherPoints:2,delay:3600}),swingRemaining);
      announceResult('Strikeout','swinging');
    }else{
      message('STRIKE!');
      updateCount();
      scheduleNextPitch(4400);
    }
  },remaining);
}

function swing(){
  if(!gameStarted || gameOver)return;
  if(gameMode==='derby'&&derbyPhase==='player'&&Date.now()>=derbyPhaseEnd){
    if(!hitPhysics&&!pendingHitResult&&!pendingOutcomeCall&&!(active&&pitchResultLocked))endDerbyPhase();
    return;
  }
  ensureAudio();
  // Space/click is a swing input only; pitch timing stays with game flow.
  if(!active)return;
  const now=performance.now();if(now<startTime)return;
  if(pitchResultLocked)return;
  if(gameMode==='derby'&&derbyPhase==='cpu')return;
  if(gameMode==='derby'&&derbyPhase==='player'){
    swingHomeRunDerby(now);
    return;
  }
  const p=(now-startTime)/duration;
  pitchResultLocked=true;
  clearTimeout(pitchTimeout);swingUntil=now+1050;
  batter.userData.swingStart=now;
  batter.userData.swingRecoverStart=0;
  const pciTarget=getPCIWorldTarget();
  batter.userData.swingTarget=pciTarget ? pciTarget.clone() : ball.position.clone();
  if(pciTarget && pciTarget.distanceTo(ball.position)<1.15){
    batter.userData.swingTarget=ball.position.clone();
  }
  const timingError=Math.abs(p-.94);
  // Contact is deliberately unforgiving: the swing must arrive in a narrow
  // timing window around the plate, not merely somewhere during the pitch.
  if(p<.82 || p>1.06){resolveSwingMiss();return;}

  const inZone=isPitchInZone();
  if(!inZone){resolveSwingMiss();return;}

  // Measure the PCI-to-ball contact point in the same 3D plate plane as the pitch.
  // A small circular tolerance makes precise PCI placement essential for contact.
  const contactPCIWorld=getPCIWorldTarget();
  const contactDelta=contactPCIWorld ? contactPCIWorld.clone().sub(ball.position) : new THREE.Vector3(999,999,999);
  const pciOffsetX=THREE.MathUtils.clamp(contactDelta.x/.40,-2,2);
  // PCI above the ball means the bat meets its underside, producing upward lift.
  const pciOffsetY=THREE.MathUtils.clamp(contactDelta.y/.34,-2,2);
  const pciError=Math.hypot(pciOffsetX,pciOffsetY);
  // Give immediate visual feedback for how precisely the PCI center met the ball.
  const pciGrade=pciError<=.12?'perfect':pciError<=.28?'great':pciError<=.48?'good':'weak';
  pci.dataset.contact=pciGrade;
  if(pci.contactGradeTimer)clearTimeout(pci.contactGradeTimer);
  pci.contactGradeTimer=setTimeout(()=>{pci.dataset.contact='';},850);
  // Off-center contact is not automatically foul. The batted ball's actual
  // flight and landing position determine whether it is fair or foul.
  // A wider contact window allows early/late and off-center contact to produce
  // weak or sharply redirected hits instead of turning every imperfect swing into a miss.
  if(timingError>.12 || pciError>.90){
    resolveSwingMiss();
    return;
  }

  hitsCount++;
  // Keep the pitch type and speed visible after solid bat-to-ball contact too.
  $('pitchType').textContent=pitchKind;
  $('pitchVelocity').textContent=Math.round(pitchReadoutVelocity)+' MPH';
  setPitchInfoVisible(true);
  // Save the actual pitch-ball position before hiding the incoming pitch.
  const contactOrigin=ball.position.clone();
  const contactQuality=THREE.MathUtils.clamp(1-pciError*1.05-timingError*5.2,.22,1);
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
    previousPosition:origin.clone(),
    isFoulBall:true
  };
  hitBall.position.copy(origin);
  hitBall.scale.setScalar(3.2);
  hitBall.visible=true;
  hitTrail.visible=true;
  hitBall.userData.homeRunCalled=false;
  triggerBatBallAnimation(origin,contactOffsetX,0,timingOffset,.48,side*24,34,10);
  if(gameMode==='derby'){
    // In the timed Derby, a foul is a dead ball: call it immediately and
    // release the pitch state after a short visual beat instead of waiting
    // for the full foul-ball physics/landing path to finish.
    const foulFlight=hitPhysics;
    announceResult('Foul');
    setTimeout(()=>{
      if(gameMode!=='derby'||hitPhysics!==foulFlight)return;
      hitPhysics=null;
      hitBall.visible=false;
      hitTrail.visible=false;
      pendingHitResult=null;
      pendingOutcomeCall=null;
      hitBall.userData.foul=false;
      pitchResultLocked=false;
      if(!active&&!nextPitchTimeout&&!gameOver)scheduleNextPitch(gameMode==='derby'?1700:100);
    },420);
  }
}
function launchHitResultWillClearFence(contactQuality){
  return contactQuality>.93&&Math.random()<.24;
}

function scheduleNextPitch(delay){
  if(gameOver)return;
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  // Enforce the Derby post-miss pause across every caller, including the watchdog.
  const enforcedDelay=gameMode==='derby'?Math.max(delay,derbyPitchWaitUntil-Date.now()):delay;
  const token=++nextPitchToken;
  nextPitchTimeout=setTimeout(()=>{
    nextPitchTimeout=null;
    if(token!==nextPitchToken||gameOver)return;
    // If the clock expired during a swing, finish resolving that swing before
    // the phase changes. Never start another pitch after time has expired.
    if(gameMode==='derby'&&derbyPhaseTimeExpired){
      if(hitPhysics||pendingHitResult||pendingOutcomeCall||(active&&pitchResultLocked))return;
      endDerbyPhase();
      return;
    }
    pitch();
  },Math.max(0,enforcedDelay));
}

const playByPlayLines={
  'Home Run':[
    'IT IS OUTTA HERE!!! WHAT A SHOT!!! A NO-DOUBTER INTO THE NIGHT! THAT IS A HOME RUN!!!',
    'WAY BACK! WAY UP! GONE!!! HE ABSOLUTELY DESTROYED THAT BASEBALL!!!',
    'YOU CAN FORGET ABOUT IT!!! A MONSTER BLAST! THE CROWD IS ON ITS FEET!!!',
    'THAT BALL IS STILL CLIMBING! WAY BACK AT THE TRACK... AND IT IS GONE! A HUGE HOME RUN!',
    'HE GOT EVERY BIT OF THAT ONE! HIGH, DEEP, AND OUT OF HERE! WHAT A SWING!',
    'WELCOME TO THE SHOW! THAT BASEBALL JUST LEFT THE BUILDING! ABSOLUTE AUTHORITY!',
    'THE BAT FLIPS THE STORY! A TOWERING DRIVE TO CENTER... GOODBYE! THAT IS A ROCKET!',
    'OH, HE BARRELED THAT ONE! THE OUTFIELDER CAN ONLY WATCH! TWO THUMBS UP FOR THAT BLAST!',
    'THAT IS A STATEMENT SWING! LAUNCH ANGLE, DISTANCE, AND GONE! PUT IT ON THE BOARD!'
  ],
  'Triple':[
    'ABSOLUTELY RIPPED INTO THE GAP!!! HE IS FLYING AROUND SECOND!!! HE IS IN AT THIRD!!! WHAT AN UNBELIEVABLE TRIPLE!!!',
    'DOWN THE LINE!!! INTO THE CORNER!!! HE IS RACING FOR THIRD!!! SAFE!!! AN INCREDIBLE TRIPLE!!!'
  ],
  'Double':[
    'DRILLED INTO THE ALLEY!!! THAT BALL IS SCREAMING TO THE WALL!!! HE IS IN AT SECOND!!! A ROCKET OF A DOUBLE!!!',
    'A HUGE GAP SHOT!!! HE IS FLYING FOR TWO!!! STAND-UP DOUBLE!!! WHAT A SWING!!!'
  ],
  'Single':[
    'ROPE TO THE OUTFIELD!!! BASE HIT!!! THE BATTER IS ABOARD!!! THE CROWD LOVES IT!!!',
    'SMASHED THROUGH THE HOLE!!! THE DEFENSE HAS NO CHANCE!!! HE IS SAFE!!! BASE HIT!!!'
  ],
  'Ground Out':[
    'CHOPPED ON THE GROUND!!! FIELDING IT!!! THE THROW TO FIRST!!! GOT HIM!!! ONE AWAY!!!',
    'HAMMERED ON THE GROUND, BUT RIGHT AT THE DEFENSE! THEY TURN THE OUT!!!'
  ],
  'Pop Up':[
    'HIGH INTO THE SKY!!! EVERYBODY IS TRACKING IT!!! SETTLING UNDER IT!!! MAKES THE CATCH!!!',
    'POPPED STRAIGHT UP! THE INFIELDER CALLS FOR IT! AND HE MAKES THE PLAY!!!'
  ],
  'Fly Out':[
    'HAMMERED TO THE OUTFIELD!!! TRACKING BACK!!! LEAPS!!! MAKES THE CATCH!!! WHAT A PLAY!!!',
    'HIGH FLY BALL! THE OUTFIELDER HAS A BEAD ON IT! AND THAT IS OUT NUMBER ONE!!!'
  ],
  'Strikeout Swinging':[
    'HE UNLOADS!!! HE SWINGS!!! HE MISSES!!! STRIKE THREE!!! DOWN GOES THE HITTER!!! WHAT A PITCH!!!',
    'SWUNG RIGHT THROUGH IT!!! GOT HIM!!! THAT IS A HUGE STRIKEOUT!!!'
  ],
  'Strikeout Looking':[
    'PAINTS THE BLACK!!! HE IS FROZEN!!! STRIKE THREE!!! WHAT A HUGE PITCH!!!',
    'PAINTS THE CORNER! CALLED STRIKE THREE!!! WHAT A PITCH!!!'
  ],
  'Walk':[
    'BALL FOUR!!! HE WORKED THE COUNT!!! HE WINS THE BATTLE!!! TAKE YOUR BASE!!!',
    'TAKE YOUR BASE! A PATIENT AT-BAT AND A FREE PASS!!!'
  ],
  'Strike':['PAINTS THE CORNER!!! STRIKE!!! WHAT A PITCH!!!','THAT ONE CATCHES THE CORNER! CALLED STRIKE!!!'],
  'StrikeHeart':['RIGHT OVER THE HEART OF THE PLATE!!! WHAT A PITCH!!!','DEAD CENTER! RIGHT OVER THE HEART! WHAT A PITCH!!!'],
  'Ball':['JUST OFF THE PLATE!!! SO CLOSE!!!','MISSES THE CORNER! THAT ONE IS A BALL!!!'],
  'Foul':['FOUL BALL! JUST MISSED IT! THAT ONE HAD THE CROWD REACHING!!!','OFF THE BAT AND OUT OF PLAY! FOUL BALL!!!'],
  'Miss':['HE FIRES AWAY!!! SWING AND A MISS!!! THAT PITCH HAD SOME SERIOUS HEAT!!!','A BIG CUT, BUT NO CONTACT! THE NEXT ONE IS COMING!'],
  'DerbyStart':['LADIES AND GENTLEMEN, HERE WE GO!!! SIXTY SECONDS!!! LET THE BOMBS FLY!!! LET US SEE SOME ABSOLUTE MOONSHOTS!!!'],
  'CpuUp':['HERE COMES YOUR CHALLENGER!!! THE PRESSURE IS ON!!! EVERY SWING COUNTS!!! LET US SEE WHAT HE HAS!!!'],
  'CpuHomeRun':[
    'HE GOES DEEP!!! THAT ONE IS GONE! ANOTHER POINT ON THE BOARD!!!',
    'WAY BACK! AND IT IS GONE! HE ADDS ANOTHER HOME RUN!',
    'THAT BALL IS CARRYING... GONE! WHAT A BLAST!',
    'HE CRUSHES IT! A NO-DOUBTER! THAT IS ANOTHER HOME RUN!',
    'UP, UP, AND AWAY! HE SENDS IT OUT OF HERE!'
  ],
};
function hypeLine(line){
  const intros=['LISTEN TO THIS CROWD!!!','HERE IT COMES!!!','HE UNLEASHED THAT ONE!!!','WHAT A MOMENT!!!','THE BALLPARK IS ABSOLUTELY ELECTRIC!!!','YOU HAVE GOT TO BE KIDDING ME!!!','ABSOLUTELY UNREAL!!!','CAN YOU BELIEVE THIS!!!'];
  const outros=['LET’S GO!!!','PUT THAT ONE ON THE HIGHLIGHT REEL!!!','THAT IS PURE, ABSOLUTE POWER!!!','THE ROOF ALMOST CAME OFF!!!','WHAT A MONSTER BLAST!!!','HE IS PUTTING ON AN ALL-TIME SHOW!!!','THE CROWD IS GOING CRAZY!!!'];
  const words=String(line||'').toUpperCase();
  const intro=intros[Math.floor(Math.random()*intros.length)];
  const outro=outros[Math.floor(Math.random()*outros.length)];
  return `${intro} ${words} ${outro}`;
}
function announceDerbyCommentary(line,force=false){
  if(gameMode!=='derby'||soundMuted||!('speechSynthesis' in window)||!line)return;
  const now=Date.now();
  if(!force&&now-lastDerbyCommentaryAt<3200)return;
  lastDerbyCommentaryAt=now;
  const voices=window.speechSynthesis.getVoices();
  const voice=voices.find(v=>/^en(-|_)/i.test(v.lang)&&/david|mark|guy|daniel|alex|fred|james/i.test(v.name));
  enqueueSpeech(hypeLine(line),1.32,2,voice);
}
function derbyNeededToWin(phase){
  const opponentScore=phase==='player'?derbyCpuScore:derbyPlayerScore;
  return Math.max(0,opponentScore-(phase==='player'?derbyPlayerScore:derbyCpuScore)+1);
}
function announcePlayByPlay(result,detail){
  if(gameMode==='derby'){
    const lines=playByPlayLines[result==='Strike'&&detail==='heart'?'StrikeHeart':result];
    if(lines)announceDerbyCommentary(lines[Math.floor(Math.random()*lines.length)]);
    return;
  }
  const commentaryResult=result==='Strikeout'?(detail==='swinging'?'Strikeout Swinging':'Strikeout Looking'):(result==='Strike'&&detail==='heart'?'StrikeHeart':result);
  if(result==='Ball'&&Number.isInteger(detail)&&detail>=1&&detail<=4){
    const calls={1:['BALL ONE! JUST MISSES THE ZONE!','THAT IS BALL ONE!'],2:['BALL TWO! HE IS WORKING THE COUNT!','TWO BALLS NOW! THAT ONE MISSES!'],3:['BALL THREE! ONE MORE AND HE GETS A FREE PASS!','THREE BALLS! THE PRESSURE IS ON THE PITCHER!'],4:['BALL FOUR! HE DRAWS THE WALK!','THAT IS BALL FOUR! TAKE YOUR BASE!']};
    if(soundMuted||!('speechSynthesis' in window))return;
    const line=calls[detail][Math.floor(Math.random()*calls[detail].length)];
    const voice=window.speechSynthesis.getVoices().find(v=>/^en(-|_)/i.test(v.lang)&&/david|mark|guy|daniel|alex|fred|james/i.test(v.name));
    enqueueSpeech(hypeLine(line),1.12,1.42,voice);
    return;
  }
  const lines=playByPlayLines[commentaryResult];
  if(!lines||soundMuted||!('speechSynthesis' in window))return;
  const line=lines[Math.floor(Math.random()*lines.length)];
  const voices=window.speechSynthesis.getVoices();
  const englishVoices=voices.filter(voice=>/^en(-|_)/i.test(voice.lang));
  const broadcastVoice=englishVoices.find(voice=>/david|mark|guy|daniel|alex|fred|james/i.test(voice.name));
  // Push the browser announcer toward a high-energy, excited ballpark call.
  // The available system voice still determines how expressive the delivery can sound.
  enqueueSpeech(hypeLine(line),result==='Home Run'||result==='CpuHomeRun'?1.2:1.16,result==='Home Run'||result==='CpuHomeRun'?1.85:1.68,broadcastVoice);
}

function announceResult(text,commentaryDetail){
  if(text==='Strikeout'||text==='Walk'||text==='Home Run'||text==='Triple'||text==='Double')playCrowdCheer(.9);
  const isFoulCall=text.toLowerCase().startsWith('foul');
  // A foul result can be reached by more than one landing/update path; call it once per ball.
  if(isFoulCall && hitBall.userData.foulAnnounced)return;
  if(isFoulCall)hitBall.userData.foulAnnounced=true;
  // Derby fouls get only a brief on-screen indicator: no umpire audio or play-by-play.
  if(isFoulCall&&gameMode==='derby'){
    message('FOUL!',true,420);
    return;
  }
  message(isFoulCall?'FOUL!':text.toUpperCase());
  if(isFoulCall){umpireSay('Foul');announcePlayByPlay('Foul');}
  if(text==='Walk')umpireSay('Walk');
  if(!isFoulCall&&gameMode!=='derby')announcePlayByPlay(text,commentaryDetail);
  // Points are awarded when the at-bat is actually finalized, not when the
  // announcement runs. Swinging strikeouts can finish after their call is spoken.
}

function updateDerbyClock(){
  const remaining=Math.max(0,Math.ceil((derbyPhaseEnd-Date.now())/1000));
  const clock=document.getElementById('derbyClock');
  if(clock){clock.textContent='0:'+String(remaining).padStart(2,'0');clock.classList.toggle('time-warning',remaining<=10);}
}
function startHomeRunDerby(){
  gameMode='derby';
  const pitcherKeys=Object.keys(pitchers).filter(key=>key!==lastDerbyPitcherKey);
  current=pitcherKeys[Math.floor(Math.random()*pitcherKeys.length)]||Object.keys(pitchers)[0];
  lastDerbyPitcherKey=current;
  derbyPitcherName=makeRandomDerbyPitcherName();
  derbyOpponent=derbyOpponentPool[Math.floor(Math.random()*derbyOpponentPool.length)];
  applySelectedPitcher();
  applyDerbyBatterAppearance(false);
  applyDerbyStadium();
  derbyPlayerScore=0;derbyCpuScore=0;derbyCpuTargetScore=0;derbyCpuAwardedThisRound=0;lastDerbyCommentaryAt=0;
  derbyPitchSequence=[];const sequenceStrip=document.getElementById('derbyPitchSequence');if(sequenceStrip)sequenceStrip.innerHTML='';
  batterScore=0;pitcherScore=0;
  ballsCount=0;strikesCount=0;atBatNumber=1;
  document.getElementById('derbyHud').classList.remove('hidden');
  document.getElementById('game').classList.add('derby-active');
  document.getElementById('batterScoreLabel').textContent='YOU';
  document.getElementById('pitcherScoreLabel').textContent=derbyOpponent.name.toUpperCase();
  document.getElementById('batterScoreLabel').textContent='YOU';
  document.getElementById('pitcherName').textContent=derbyOpponent.name;
  document.getElementById('cardName').textContent=derbyPitcherName;
  document.getElementById('pitchRepertoire').textContent=pitchers[current].pitches.join(' · ');
  $('veloRating').textContent=pitchers[current].velo;
  $('controlRating').textContent=pitchers[current].control;
  $('breakRating').textContent=pitchers[current].break;
  updateDuelScore();
  derbyOrder=Math.random()<.5?['player','cpu']:['cpu','player'];
  beginDerbyPhase(derbyOrder[0]);
}
function simulateCpuHomeRunAttempt(){
  // Most CPU swings are misses or non-home-run contact; only a minority
  // produce a batted ball that is eligible for the fence test.
  if(Math.random()>.34)return false;
  // Generate a plausible batted-ball trajectory and award a point only if it
  // physically crosses the modeled outfield wall above its top and in fair territory.
  const exitMph=88+Math.random()*24;
  const launchDeg=18+Math.random()*25;
  const sprayDeg=-32+Math.random()*64;
  const speed=(exitMph*.44704)*1.05;
  const launch=THREE.MathUtils.degToRad(launchDeg);
  const spray=THREE.MathUtils.degToRad(sprayDeg);
  const vx=Math.sin(spray)*speed*Math.cos(launch);
  const vy=speed*Math.sin(launch);
  const vz=-Math.cos(spray)*speed*Math.cos(launch);
  const originY=1.35;
  const wallZ=-30.2;
  const t=(wallZ-18)/vz;
  if(!Number.isFinite(t)||t<=0)return false;
  const x=vx*t;
  const y=originY+vy*t-.5*9.81*t*t;
  const fairBoundary=35*(18-wallZ)/48;
  return y>2.7&&Math.abs(x)<=fairBoundary;
}
function hideHomeRunDistanceCallout(){
  const label=document.getElementById('homeRunDistanceCallout');
  if(!label)return;
  label.style.opacity='0';
  label.style.transform='translate(-50%,-75%) scale(1.08)';
  label.dataset.worldX='';
}
function showHomeRunDistance(landingPosition){
  const viewportEl=document.getElementById('viewport');
  if(!viewportEl)return;
  let label=document.getElementById('homeRunDistanceCallout');
  if(!label){
    label=document.createElement('div');
    label.id='homeRunDistanceCallout';
    Object.assign(label.style,{position:'absolute',zIndex:'30',pointerEvents:'none',padding:'9px 15px',borderRadius:'999px',background:'linear-gradient(135deg,rgba(7,19,34,.94),rgba(25,48,75,.88))',border:'1px solid rgba(255,226,155,.85)',color:'#fff4d2',font:'900 20px/1.1 system-ui,sans-serif',letterSpacing:'1.1px',textShadow:'0 2px 8px rgba(0,0,0,.7)',boxShadow:'0 8px 28px rgba(0,0,0,.32)',whiteSpace:'nowrap',opacity:'0',transform:'translate(-50%,-50%) scale(.82)',transition:'opacity 240ms ease, transform 300ms cubic-bezier(.2,.8,.2,1)'});
    viewportEl.appendChild(label);
  }
  // Measure the actual horizontal distance from home plate to the ball's
  // final landing/resting point. Calibrate the modeled outfield wall (z=-30.2)
  // to 350 ft, then scale farther landing points proportionally.
  const dx=landingPosition.x;
  const dz=18.44-landingPosition.z;
  const modeledWallDepth=18.44-(-30.2);
  const feetPerWorldUnit=350/modeledWallDepth;
  const measuredFeet=Math.round(Math.hypot(dx,dz)*feetPerWorldUnit);
  // Use a gently saturating distance curve so extreme modeled flights
  // do not pile up at the 490 ft display cap. Keep 490 possible but rare.
  const excessFeet=Math.max(0,measuredFeet-350);
  const variedFeet=350+140*(1-Math.exp(-excessFeet/180));
  const feet=THREE.MathUtils.clamp(Math.round(variedFeet),350,490);
  label.textContent=feet+' FT';
  label.dataset.expires=String(performance.now()+1900);
  label.dataset.worldX=String(landingPosition.x);
  label.dataset.worldY=String(landingPosition.y+.9);
  label.dataset.worldZ=String(landingPosition.z);
  label.style.opacity='1';
  label.style.transform='translate(-50%,-50%) scale(1)';
}
function updateHomeRunDistanceCallout(){
  const label=document.getElementById('homeRunDistanceCallout');
  const viewportEl=document.getElementById('viewport');
  if(!label||!viewportEl||!label.dataset.worldX)return;
  const now=performance.now();
  if(now>=Number(label.dataset.expires)){
    hideHomeRunDistanceCallout();
    return;
  }
  const point=new THREE.Vector3(Number(label.dataset.worldX),Number(label.dataset.worldY),Number(label.dataset.worldZ)).project(camera);
  const rect=viewportEl.getBoundingClientRect();
  label.style.left=((point.x+1)*.5*rect.width)+'px';
  label.style.top=((1-point.y)*.5*rect.height)+'px';
}
function beginDerbyPhase(phase){
  if(derbyTransitionTimeout){clearTimeout(derbyTransitionTimeout);derbyTransitionTimeout=null;}
  if(derbyClockInterval){clearInterval(derbyClockInterval);derbyClockInterval=null;}
  if(derbyCpuInterval){clearInterval(derbyCpuInterval);derbyCpuInterval=null;}
  if(derbyWatchdogInterval){clearInterval(derbyWatchdogInterval);derbyWatchdogInterval=null;}
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
  if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
  nextPitchToken++;
  active=false;ball.visible=false;pitchResultLocked=false;
  if(hitPhysics){hitPhysics=null;hitBall.visible=false;hitTrail.visible=false;}
  pendingHitResult=null;pendingOutcomeCall=null;
  derbyPhase=phase;
  // Each batter gets a fresh pitch-by-pitch sequence.
  derbyPitchSequence=[];
  const sequenceStrip=document.getElementById('derbyPitchSequence');
  if(sequenceStrip){sequenceStrip.innerHTML='';sequenceStrip.scrollLeft=0;}
  derbyPitchWaitUntil=0;
  if(phase==='player'){
    // Return the player's PCI to the center after the CPU has used its own aim point.
    pciX=innerWidth*.5;pciY=innerHeight*.49;
    if(pci){pci.style.left=pciX+'px';pci.style.top=pciY+'px';}
  }
  derbyPhaseEnd=Date.now()+60000;
  derbyPitchReleaseAt=0;
  derbyPhaseTimeExpired=false;
  const round=document.getElementById('derbyRound');
  const note=document.getElementById('derbyHudNote');
  applyDerbyBatterAppearance(phase==='cpu');
  // Both Derby sides use the same batter model and swing animation.
  // The CPU takes its handedness from its selected legend; the player avatar
  // defaults to right-handed. Mirroring the complete model makes lefties bat left-handed.
  const battingHand='R';
  batter.userData.battingHand=battingHand;
  batter.scale.set(battingHand==='L' ? -.92 : .92,.92,.92);
  if(round)round.textContent=phase==='player'?'YOUR 60-SECOND DERBY':`${derbyOpponent.name} · 60-SECOND DERBY`;
  const stadiumLabel=document.getElementById('derbyStadiumName');
  if(stadiumLabel)stadiumLabel.textContent=journeyStadiums[derbyStadiumIndex]||journeyStadiums[0];
  if(note)note.textContent=phase==='player'?'SWING FOR THE FENCES':`${derbyOpponent.name.toUpperCase()} BATTING · WATCH THE SWINGS`;
  updateDerbyClock();
  derbyClockInterval=setInterval(()=>{
    updateDerbyClock();
    if(Date.now()>=derbyPhaseEnd){
      clearInterval(derbyClockInterval);derbyClockInterval=null;
      // A pitch released before zero gets one final swing opportunity.
      // Its swing/miss and any batted-ball flight must fully resolve first.
      const finalPitchStillLive=active&&derbyPitchReleaseAt>0&&derbyPitchReleaseAt<=derbyPhaseEnd;
      if(finalPitchStillLive||hitPhysics||pendingHitResult||pendingOutcomeCall||(active&&pitchResultLocked)){
        derbyPhaseTimeExpired=true;
        return;
      }
      endDerbyPhase();
    }
  },100);
  // CPU points now come only from a visible pitch, swing, and ball crossing the fence.
  derbyCpuTargetScore=0;
  derbyCpuAwardedThisRound=0;
  const simulateButton=document.getElementById('derbySkipCpu');
  if(simulateButton){simulateButton.textContent=`⚡ SIMULATE ${derbyOpponent.name.toUpperCase()} ROUND`;simulateButton.classList.toggle('hidden',phase!=='cpu');}
  // Watchdog keeps the Derby pitch loop alive if a collision, animation, or
  // delayed callback fails to schedule the next pitch.
  if(derbyWatchdogInterval)clearInterval(derbyWatchdogInterval);
  derbyWatchdogInterval=setInterval(()=>{
    if(gameOver||gameMode!=='derby'||derbyPhase!==phase){
      clearInterval(derbyWatchdogInterval);derbyWatchdogInterval=null;return;
    }
    if(Date.now()>=derbyPhaseEnd)return;
    const pitchAge=Date.now()-derbyPitchStartedAt;
    if(active&&pitchAge>8000){
      // Recover a genuinely stalled incoming pitch before the round appears frozen.
      // A completed swing's batted-ball flight is handled by the separate recovery below.
      active=false;ball.visible=false;pitchResultLocked=false;
      if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
      if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
      if(hitPhysics){hitPhysics=null;hitBall.visible=false;hitTrail.visible=false;}
      pendingOutcomeCall=null;pendingHitResult=null;
      derbyPitchStartedAt=Date.now()-20000;
    }
    // A fair or foul batted ball owns the game until its landing callback
    // resolves it and schedules the next pitch. Never erase it just because
    // the pitcher is temporarily inactive.
    if(!active&&(hitPhysics||pendingHitResult||pendingOutcomeCall)&&pitchAge>20000){
      hitPhysics=null;hitBall.visible=false;hitTrail.visible=false;
      pendingHitResult=null;pendingOutcomeCall=null;pitchResultLocked=false;
    }
    if(!active&&!hitPhysics&&!pendingHitResult&&!pendingOutcomeCall&&!nextPitchTimeout){
      scheduleNextPitch(1550);
    }
  },1000);
  // CPU points and commentary are awarded only by the single live ball's fence-crossing event.
  // Both rounds use the same real pitcher animation and live pitch flight.
  scheduleNextPitch(1550);
}
function simulateCpuDerbyRound(){
  if(gameOver||gameMode!=='derby'||derbyPhase!=='cpu')return;
  if(derbyCpuInterval){clearInterval(derbyCpuInterval);derbyCpuInterval=null;}
  if(derbyClockInterval){clearInterval(derbyClockInterval);derbyClockInterval=null;}
  if(derbyWatchdogInterval){clearInterval(derbyWatchdogInterval);derbyWatchdogInterval=null;}
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
  if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
  nextPitchToken++;
  active=false;ball.visible=false;pitchResultLocked=false;
  if(hitPhysics){hitPhysics=null;hitBall.visible=false;hitTrail.visible=false;}
  pendingHitResult=null;pendingOutcomeCall=null;

  // Continue from the score and pitch pace already recorded in this round.
  // Estimate remaining pitches from the CPU's observed pace, with a normal
  // baseline when simulating very early in the inning.
  const elapsedSeconds=Math.max(0,(60000-(derbyPhaseEnd-Date.now()))/1000);
  const remainingSeconds=Math.max(0,(derbyPhaseEnd-Date.now())/1000);
  const pitchesAlreadyThrown=derbyPitchSequence.length;
  const observedPitchRate=elapsedSeconds>=6?pitchesAlreadyThrown/elapsedSeconds:1/3.8;
  const remainingPitches=Math.max(0,Math.min(30,Math.round(remainingSeconds*Math.max(1/5.2,Math.min(1/2.8,observedPitchRate)))));
  const currentHomeRuns=Math.max(0,pitcherScore);
  // A smoothed rate uses the CPU's actual results without overreacting to a
  // tiny sample: roughly one-third of pitches become home runs on average.
  const smoothedHomeRunRate=(currentHomeRuns+4)/(pitchesAlreadyThrown+12);
  let homeRunChance=Math.max(.18,Math.min(.48,smoothedHomeRunRate));
  // Rarely create a genuinely unusual round, but keep normal outcomes common.
  const anomalyRoll=Math.random();
  if(anomalyRoll<.012)homeRunChance=Math.min(.72,homeRunChance+.28);
  else if(anomalyRoll<.024)homeRunChance=Math.max(.04,homeRunChance-.25);

  let simulatedAdditionalHomeRuns=0;
  for(let i=0;i<remainingPitches;i++){
    addDerbyPitchBox();
    if(Math.random()<homeRunChance){
      simulatedAdditionalHomeRuns++;
      markDerbyHomeRun();
    }
  }
  const simulatedFinalScore=currentHomeRuns+simulatedAdditionalHomeRuns;
  derbyCpuTargetScore=simulatedFinalScore;
  derbyCpuAwardedThisRound=simulatedFinalScore;
  pitcherScore=simulatedFinalScore;
  derbyCpuScore=simulatedFinalScore;
  updateDuelScore();
  const note=document.getElementById('derbyHudNote');
  if(note)note.textContent=`${derbyOpponent.name.toUpperCase()} FINISHES WITH ${simulatedFinalScore} HOME RUNS`;
  announceDerbyCommentary(`${derbyOpponent.name} finishes with ${simulatedFinalScore} home runs!`,true);
  if(derbyOrder[0]==='player'){
    finishHomeRunDerby();
  }else{
    beginDerbyPhase('player');
  }
}
// Browsers throttle animation frames and timers in background tabs. The CPU's
// live pitch-and-swing loop depends on those frames, so resolve its round as a
// complete simulation when the player leaves the tab instead of letting the
// opponent silently time out without scoring.
document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&gameMode==='derby'&&!gameOver&&derbyPhase==='cpu'){
    simulateCpuDerbyRound();
  }
});

function endDerbyPhase(){
  if(gameMode!=='derby'||gameOver)return;
  // The player's round is strictly time-based: never end it before 60 seconds.
  // If a swing is still resolving at zero, scheduleNextPitch() calls this again
  // after the ball result has been awarded.
  if(derbyPhase==='player'&&Date.now()<derbyPhaseEnd)return;
  if(derbyPhase==='player'&&!derbyPhaseTimeExpired&&Date.now()<derbyPhaseEnd+100)return;
  if(derbyCpuInterval){clearInterval(derbyCpuInterval);derbyCpuInterval=null;}
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
  if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
  nextPitchToken++;
  active=false;ball.visible=false;pitchResultLocked=false;
  if(derbyPhase==='player'){
    derbyPlayerScore=batterScore;
  }else{
    // Ensure the CPU receives its complete simulated score even if the
    // final scoring tick and round timer happen on the same frame.
    const remaining=Math.max(0,derbyCpuTargetScore-derbyCpuAwardedThisRound);
    derbyCpuAwardedThisRound+=remaining;
    pitcherScore+=remaining;
    derbyCpuScore=pitcherScore;
    updateDuelScore();
  }
  const next=derbyOrder[0]==='player'?'cpu':'player';
  if(derbyPhase!==next){
    // Brief intermission between the two timed rounds so the score and turn
    // change are clear before the next batter starts.
    if(derbyClockInterval){clearInterval(derbyClockInterval);derbyClockInterval=null;}
    if(derbyWatchdogInterval){clearInterval(derbyWatchdogInterval);derbyWatchdogInterval=null;}
    active=false;ball.visible=false;
    const round=document.getElementById('derbyRound');
    const note=document.getElementById('derbyHudNote');
    const clock=document.getElementById('derbyClock');
    if(round)round.textContent='ROUND BREAK';
    if(note)note.textContent=next==='cpu'?`${derbyOpponent.name.toUpperCase()} IS UP NEXT`:'YOU ARE UP NEXT';
    announceDerbyCommentary(next==='cpu'?`That is the end of your round! ${derbyOpponent.name} is stepping up next.`:`${derbyOpponent.name} is done! Now it is your turn to swing for the fences.`,true);
    // The round-break clock is paused; do not display the transition timeout as game time.
    if(clock)clock.textContent='—';
    derbyTransitionTimeout=setTimeout(()=>{
      derbyTransitionTimeout=null;
      if(gameOver||gameMode!=='derby')return;
      beginDerbyPhase(next);
    },550);
    return;
  }
  finishHomeRunDerby();
}

// A short, full-screen fireworks celebration for a Batter Quest clear or Derby win.
let fireworksCleanupTimer=null;
function playFireworksSound(){
  const audio=ensureAudio();
  if(!audio||!masterGain||soundMuted)return;
  const now=audio.currentTime;
  // Rising celebratory chimes over several low, soft firework bursts.
  [0,0.48,1.02].forEach((offset,index)=>{
    const boom=audio.createOscillator(),boomGain=audio.createGain(),filter=audio.createBiquadFilter();
    boom.type='sine';
    boom.frequency.setValueAtTime(105-index*9,now+offset);
    boom.frequency.exponentialRampToValueAtTime(42,now+offset+.42);
    filter.type='lowpass';filter.frequency.value=520;
    boomGain.gain.setValueAtTime(.0001,now+offset);
    boomGain.gain.exponentialRampToValueAtTime(.19,now+offset+.025);
    boomGain.gain.exponentialRampToValueAtTime(.0001,now+offset+.5);
    boom.connect(filter).connect(boomGain).connect(masterGain);
    boom.start(now+offset);boom.stop(now+offset+.52);
    const sparkle=audio.createOscillator(),sparkleGain=audio.createGain();
    sparkle.type='triangle';
    sparkle.frequency.setValueAtTime(620+index*170,now+offset+.08);
    sparkle.frequency.exponentialRampToValueAtTime(1500+index*180,now+offset+.34);
    sparkleGain.gain.setValueAtTime(.0001,now+offset+.08);
    sparkleGain.gain.exponentialRampToValueAtTime(.075,now+offset+.13);
    sparkleGain.gain.exponentialRampToValueAtTime(.0001,now+offset+.48);
    sparkle.connect(sparkleGain).connect(masterGain);
    sparkle.start(now+offset+.08);sparkle.stop(now+offset+.5);
  });
}
function launchFireworksCelebration(screen){
  if(!screen)return;
  screen.querySelector('.fireworks-celebration')?.remove();
  const overlay=document.createElement('div');
  overlay.className='fireworks-celebration';
  overlay.setAttribute('aria-hidden','true');
  const centers=[[18,24],[50,17],[82,27],[31,52],[70,55],[50,75]];
  centers.forEach(([x,y],burstIndex)=>{
    const burst=document.createElement('div');
    burst.className='firework-burst';
    burst.style.left=x+'%';burst.style.top=y+'%';
    burst.style.setProperty('--burst-delay',(burstIndex*.16)+'s');
    for(let i=0;i<24;i++){
      const spark=document.createElement('i');
      spark.style.setProperty('--spark-angle',(i*15)+'deg');
      spark.style.setProperty('--spark-distance',(48+(i%4)*13)+'px');
      spark.style.setProperty('--spark-delay',(burstIndex*.16)+'s');
      burst.appendChild(spark);
    }
    overlay.appendChild(burst);
  });
  screen.prepend(overlay);
  if(fireworksCleanupTimer)clearTimeout(fireworksCleanupTimer);
  fireworksCleanupTimer=setTimeout(()=>{
    overlay.remove();
    fireworksCleanupTimer=null;
  },3600);
  playFireworksSound();
}
function finishHomeRunDerby(){
  gameOver=true;active=false;
  if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
  if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
  if(derbyClockInterval){clearInterval(derbyClockInterval);derbyClockInterval=null;}
  if(derbyCpuInterval){clearInterval(derbyCpuInterval);derbyCpuInterval=null;}
  if(derbyWatchdogInterval){clearInterval(derbyWatchdogInterval);derbyWatchdogInterval=null;}
  const won=derbyPlayerScore>derbyCpuScore;
  announceDerbyCommentary(won?'You have won the Home Run Derby! What a performance!':derbyPlayerScore===derbyCpuScore?'It is a tie in the Home Run Derby! What a showdown!':`${derbyOpponent.name} wins the Home Run Derby and takes the crown!`,true);
  $('gameOverTitle').textContent=won?'YOU WIN!':derbyPlayerScore===derbyCpuScore?'IT’S A TIE!':`${derbyOpponent.name.toUpperCase()} WINS!`;
  $('gameOverMessage').textContent=`HOME RUN DERBY · YOU ${derbyPlayerScore} - ${derbyOpponent.name.toUpperCase()} ${derbyCpuScore}`;
  $('gameOverScreen').classList.remove('hidden');
  $('game').classList.remove('game-active','derby-active');
  if(won)launchFireworksCelebration($('gameOverScreen'));
  playEndMusic(won);
}
function swingHomeRunDerby(now){
  if(pitchResultLocked||!active)return;
  // A pitch released before zero is entitled to its final swing.
  if(Date.now()>=derbyPhaseEnd&&!(derbyPitchReleaseAt>0&&derbyPitchReleaseAt<=derbyPhaseEnd)){endDerbyPhase();return;}
  pitchResultLocked=true;
  clearTimeout(pitchTimeout);clearTimeout(pitchSfxTimeout);
  swingUntil=now+1050;
  batter.userData.swingStart=now;
  batter.userData.swingRecoverStart=0;
  const origin=ball.position.clone();
  const pciTarget=getPCIWorldTarget();
  batter.userData.swingTarget=pciTarget?pciTarget.clone():origin.clone();
  const pitchProgress=(now-startTime)/duration;
  const timingOffset=THREE.MathUtils.clamp((pitchProgress-.94)/.13,-1,1);
  const timingError=Math.abs(pitchProgress-.94);
  const pciDelta=pciTarget?pciTarget.clone().sub(origin):new THREE.Vector3(999,999,999);
  const pciOffsetX=THREE.MathUtils.clamp(pciDelta.x/.40,-1.5,1.5);
  const pciOffsetY=THREE.MathUtils.clamp(pciDelta.y/.34,-1.5,1.5);
  const pciError=Math.hypot(pciOffsetX,pciOffsetY);
  // Derby uses a forgiving contact window. Timing controls pull/opposite-field spray.
  if(timingError>.13||pciError>1.05){
    playMissSound();
    // Keep the pitch live after a miss so the ball visibly completes its trip
    // to home plate. The swing is already locked, so no second swing can register.
    const timeToPlate=Math.max(0,duration-(now-startTime));
    pitchTimeout=setTimeout(()=>{
      if(gameMode!=='derby'||gameOver)return;
      active=false;
      ball.visible=false;
      // Start the full post-miss pause only after the ball reaches the plate.
      derbyPitchWaitUntil=Date.now()+5000;
      scheduleNextPitch(5000);
    },timeToPlate+140);
    return;
  }
  // Even imperfect edge contact remains a live batted ball when contact is made.
  // Fair/foul is decided from its trajectory, not a random PCI-edge penalty.
  const timingQuality=1-THREE.MathUtils.clamp(timingError/.13,0,1);
  const pciQuality=1-THREE.MathUtils.clamp(pciError/1.05,0,1);
  const contactQuality=THREE.MathUtils.clamp(.62+timingQuality*.22+pciQuality*.16,.58,1);
  playHitSound(contactQuality);
  active=false;ball.visible=false;
  hitBall.userData.foul=false;
  hitBall.userData.foulAnnounced=false;
  pendingOutcomeCall='In Play';
  pendingHitResult={outcome:'In Play',batterPoints:0,pitcherPoints:0};
  launchHit(contactQuality,'In Play',pciOffsetX,pciOffsetY,timingOffset,origin);
  if(derbyPhase==='cpu'){
    // CPU scores are awarded only when its batted ball actually clears the fence.
  }
}


function applyStadiumPalette(index){
  const palette=journeyStadiumPalettes[index]||journeyStadiumPalettes[0];
  scene.background.setHex(palette.sky);scene.fog.color.setHex(palette.fog);
  scene.traverse(object=>{
    if(!object.isMesh||object.position.y<1.5||(object.position.z>-25&&Math.abs(object.position.x)<40))return;
    const material=object.material;if(!material||!material.color||!material.isMeshStandardMaterial)return;
    const y=object.position.y;
    if(y<4.5)material.color.setHex(palette.wall);
    else if(y<15.2)material.color.setHex(palette.stands);
    else material.color.setHex(palette.roof);
  });
  stadiumFill.color.setHex(palette.light);
  warmRim.color.setHex(palette.light);
}
function applyJourneyStadium(){applyStadiumPalette(journeyIndex);}
function applyDerbyStadium(){
  // A new Derby session gets a new ballpark, but both timed rounds share it.
  let next= Math.floor(Math.random()*journeyStadiumPalettes.length);
  if(journeyStadiumPalettes.length>1&&next===lastDerbyStadiumIndex)next=(next+1+Math.floor(Math.random()*(journeyStadiumPalettes.length-1)))%journeyStadiumPalettes.length;
  derbyStadiumIndex=next;lastDerbyStadiumIndex=next;
  applyStadiumPalette(derbyStadiumIndex);
  const label=document.getElementById('derbyStadiumName');
  if(label)label.textContent=journeyStadiums[derbyStadiumIndex];
}

function updateJourneyMap(){
  const progress=document.getElementById('journeyProgress');
  if(!progress)return;
  Array.from(progress.querySelectorAll('button.journey-stop')).forEach((stop,index)=>{
    const unlocked=index<=journeyUnlockedIndex;
    stop.classList.toggle('done',index<journeyUnlockedIndex);
    stop.classList.toggle('current',index===journeyIndex);
    stop.classList.toggle('locked',!unlocked);
    stop.classList.toggle('final-boss',index===journeyPitchers.length-1);
    stop.classList.toggle('final-boss-unlocked',index===journeyPitchers.length-1&&unlocked);
    stop.setAttribute('aria-label',unlocked?('Level '+(index+1)+': '+journeyNames[index]+(index<journeyUnlockedIndex?' completed, click to replay':' current pitcher, click to play')):('Level '+(index+1)+': locked'));
    stop.setAttribute('aria-disabled',String(!unlocked));
    stop.textContent=unlocked?String(index+1):'🔒';
    stop.dataset.name=unlocked?(index===journeyPitchers.length-1?'FINAL BOSS · RANDY JONSON':journeyNames[index]):'';
    stop.disabled=!unlocked;
    stop.removeAttribute('title');
  });
  const stage=document.getElementById('journeyStage');if(stage)stage.textContent=`LEVEL ${journeyIndex+1} OF ${journeyPitchers.length}`;
  const name=document.getElementById('journeyCurrentName');if(name)name.textContent=journeyNames[journeyIndex];
  const stadium=document.getElementById('journeyStadiumName');if(stadium)stadium.textContent=journeyStadiums[journeyIndex];
  const hint=document.getElementById('journeySelectHint');if(hint)hint.textContent='CLICK THE PITCHER TO PLAY';
  if(!progress.dataset.journeyClickBound){progress.dataset.journeyClickBound='1';progress.addEventListener('click',event=>{
    const stop=event.target.closest('button.journey-stop');if(!stop||stop.disabled)return;
    const index=Array.from(progress.querySelectorAll('button.journey-stop')).indexOf(stop);
    if(index<0||index>journeyUnlockedIndex)return;
    journeyIndex=index;current=journeyPitchers[index];gameStarted=false;gameOver=false;
    applySelectedPitcher();updateJourneyMap();window.__diamondRunLaunch?.('live');
  });}
}

function updateDuelScore(){
  if(document.getElementById('batterScore'))$('batterScore').textContent=batterScore;
  if(document.getElementById('pitcherScore'))$('pitcherScore').textContent=pitcherScore;
  if(document.getElementById('atBatNumber'))$('atBatNumber').textContent=atBatNumber;
  updateStadiumAtmosphere();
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
  if(gameMode==='derby'||gameOver||(batterScore<10&&pitcherScore<10))return;
  const won=batterScore>=10&&batterScore>pitcherScore;
  if(journeyMode&&won&&journeyIndex<journeyPitchers.length-1){
    // Celebrate the win before showing the unlocked next stop on the journey map.
    const clearedIndex=journeyIndex;
    const nextIndex=clearedIndex+1;
    if(clearedIndex>=journeyUnlockedIndex)journeyUnlockedIndex=Math.min(journeyPitchers.length-1,nextIndex);
    active=false;nextPitchToken++;
    if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
    if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
    if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
    gameStarted=false;gameOver=false;gameElement.classList.remove('game-active');
    hideAllStartScreens();
    const victoryScreen=document.getElementById('questVictoryScreen');
    const victoryTitle=document.getElementById('questVictoryTitle');
    const victoryMessage=document.getElementById('questVictoryMessage');
    const victoryScore=document.getElementById('questVictoryScore');
    const continueButton=document.getElementById('questContinueButton');
    if(victoryTitle)victoryTitle.textContent='LEVEL '+(clearedIndex+1)+' CLEARED!';
    if(victoryMessage)victoryMessage.textContent='YOU DEFEATED '+journeyNames[clearedIndex]+'!';
    if(victoryScore)victoryScore.textContent='FINAL SCORE  '+batterScore+' - '+pitcherScore;
    if(continueButton)continueButton.textContent='CONTINUE TO LEVEL '+(journeyUnlockedIndex+1)+'  ➜';
    if(victoryScreen){
      victoryScreen.classList.remove('hidden');
      launchFireworksCelebration(victoryScreen);
    }
    try{stopOrgan();}catch(error){console.warn('Organ could not stop after level win:',error);}
    return;
  }
  gameOver=true;
  if(pci){pci.style.display='none';pci.style.visibility='hidden';pci.style.opacity='0';}
  active=false;
  nextPitchToken++;
  if(nextPitchTimeout){clearTimeout(nextPitchTimeout);nextPitchTimeout=null;}
  if(pitchTimeout){clearTimeout(pitchTimeout);pitchTimeout=null;}
  if(pitchSfxTimeout){clearTimeout(pitchSfxTimeout);pitchSfxTimeout=null;}
  if(organTimer){clearInterval(organTimer);organTimer=null;}
  // A failed Batter Quest level is a retry, not the end of the journey.
  // Keep the player on the same pitcher and reset only this level's match.
  if(journeyMode&&!won){
    // End the failed attempt and return directly to the journey map.
    // Keep the unlocked progress and selected level so it can be chosen again.
    gameOver=false;
    gameStarted=false;
    batterScore=0;pitcherScore=0;ballsCount=0;strikesCount=0;outsCount=0;atBatNumber=1;
    pendingHitResult=null;pendingOutcomeCall=null;hitPhysics=null;
    updateDuelScore();updateCount();updateJourneyMap();
    gameElement.classList.remove('game-active');
    hideAllStartScreens();
    const journeyTitle=document.getElementById('journeyTitle');
    const journeyHint=document.getElementById('journeySelectHint');
    if(journeyTitle)journeyTitle.textContent=journeyIndex===journeyPitchers.length-1?'CHAMPIONSHIP ROUND':'BATTER QUEST';
    if(journeyHint)journeyHint.textContent='YOU LOSE · SELECT THE LEVEL TO TRY AGAIN';
    pitcherScreen.classList.remove('hidden');
    try{startOrgan();}catch(error){console.warn('Quest map organ could not start after loss:',error);}
    return;
  }
  const bossVictory=Boolean(won&&journeyMode&&journeyIndex===journeyPitchers.length-1);
  $('gameOverScreen').classList.toggle('boss-victory',bossVictory);
  $('gameOverTitle').textContent=bossVictory?'YOU ARE THE CHAMPION!':won?(journeyMode?'QUEST COMPLETE!':'YOU WIN!'):'YOU LOSE!';
  $('gameOverMessage').textContent=bossVictory?'YOU CONQUERED THE FINAL BOSS · RANDY JONSON!':journeyMode?(won?'YOU DEFEATED THE FINAL BOSS!':`QUEST ENDED AT ${journeyNames[journeyIndex]}`):`Batter ${batterScore} · Pitcher ${pitcherScore}`;
  $('gameOverScreen').classList.remove('hidden');
  $('game').classList.remove('game-active');
  if(won)launchFireworksCelebration($('gameOverScreen'));
  playEndMusic(won);
}

function awardDuelPoints({batterPoints=0,pitcherPoints=0}={}){
  // Update the score state first, then paint both scoreboard values from that state.
  // Keeping this in one path prevents delayed pitcher awards from being lost.
  batterScore+=Math.max(0,Number(batterPoints)||0);
  pitcherScore+=Math.max(0,Number(pitcherPoints)||0);
  $('batterScore').textContent=String(batterScore);
  $('pitcherScore').textContent=String(pitcherScore);
  updateDuelScore();
  checkGameOver();
}

function finishAtBat({batterPoints=0,pitcherPoints=0,delay=2600}={}){
  atBatNumber++;
  ballsCount=0;
  strikesCount=0;
  updateCount();
  awardDuelPoints({batterPoints,pitcherPoints});
  active=false;
  // A third-strike swing can still be in its recovery phase when the at-bat
  // ends. Reset every swing-controlled part before starting the walk animation.
  batter.userData.swingStart=0;
  batter.userData.swingRecoverStart=0;
  batter.position.copy(batter.userData.basePosition);
  batter.rotation.copy(batter.userData.baseRotation);
  batterArms.forEach(arm=>arm.rotation.copy(arm.userData.baseRotation));
  batterLegs.forEach(leg=>{
    leg.position.copy(leg.userData.basePosition);
    leg.rotation.copy(leg.userData.baseRotation);
  });
  batterFeet.forEach(foot=>{
    foot.position.copy(foot.userData.basePosition);
    foot.rotation.copy(foot.userData.baseRotation);
  });
  bat.position.copy(bat.userData.basePosition);
  bat.quaternion.copy(bat.userData.baseQuaternion);
  bat.scale.y=1;
  // Let the batter step out of the box between at-bats, then return before the next pitch.
  batter.userData.atBatWalkStart=performance.now();
  scheduleNextPitch(delay);
}

function updateCount(){
  if($('outs'))$('outs').textContent=outsCount;
  if($('countText'))$('countText').textContent=`${ballsCount}-${strikesCount}`;
  updateStadiumAtmosphere();
}

document.getElementById('swingButton').addEventListener('click',swing);
document.addEventListener('keydown',e=>{if(e.code==='Space'&&!e.repeat){e.preventDefault();swing();}});
// Default PCI to the center of the raised strike zone.
pciX=innerWidth*.5;
pciY=innerHeight*.49;
if(pci){pci.style.display='none';pci.style.visibility='hidden';pci.style.opacity='0';pci.style.left=pciX+'px';pci.style.top=pciY+'px';pci.style.transform='translate(-50%,-50%)';}

function resize(){
  camera.aspect=innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.setSize(innerWidth,innerHeight);

  // Keep the PCI centered in the strike zone after orientation or window changes.
  pciX=innerWidth*.5;
  pciY=innerHeight*.49;
  if(pci){
    pci.style.display=gameStarted&&!gameOver?'block':'none';
    pci.style.visibility=gameStarted&&!gameOver?'visible':'hidden';
    pci.style.opacity=gameStarted&&!gameOver?'1':'0';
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

function keepPitcherSupportFootPlanted(plantedSide,footYaw){
  const leg=pitcher.children.find(child=>child.userData.personLeg===plantedSide);
  const foot=pitcher.children.find(child=>child.userData.personFoot===plantedSide);
  if(!leg||!foot)return;
  // Keep the plant-foot position fixed in world space while allowing its toe
  // direction to rotate smoothly toward the plate during the delivery.
  if(!leg.userData.plantedWorldPosition||!foot.userData.plantedWorldPosition)return;
  pitcher.updateMatrixWorld(true);
  const rootWorldQ=pitcher.getWorldQuaternion(new THREE.Quaternion());
  const inverseRoot=rootWorldQ.clone().invert();
  leg.position.copy(pitcher.worldToLocal(leg.userData.plantedWorldPosition.clone()));
  leg.quaternion.copy(inverseRoot.clone().multiply(leg.userData.plantedWorldQuaternion));
  foot.position.copy(pitcher.worldToLocal(foot.userData.plantedWorldPosition.clone()));
  const targetWorldQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),footYaw);
  foot.quaternion.copy(inverseRoot.multiply(targetWorldQ));
  // Keep the knee joint straight while the hip pivot stays world-anchored.
  const calfPivot=leg.children.find(child=>child.userData.personCalf);
  if(calfPivot)calfPivot.rotation.set(0,0,0);
}

let previousAnimationFrame=0;
function animate(now){
  requestAnimationFrame(animate);
  updateHomeRunDistanceCallout();
  const frameDelta=previousAnimationFrame?Math.min(.05,Math.max(0,(now-previousAnimationFrame)/1000)):0;
  previousAnimationFrame=now;
  const windDuration=pitchWindupDuration;
  // Keep Skenes' preparation timing in animate() scope because the glove
  // animation below runs after the body-windup branch has completed.
  const skenesPrepDuration=1100;
  const skenesPrepActive=active&&current==='skenes'&&now<pitchWindupStartTime;
  const skenesPrepElapsed=skenesPrepActive?now-(pitchWindupStartTime-skenesPrepDuration):0;
  if(active&&now<startTime){
    const preWindup=now<pitchWindupStartTime;
    const windProgress=THREE.MathUtils.clamp((now-pitchWindupStartTime)/windDuration,0,1);
    // Before Skenes starts his windup, square his chest to home plate for
    // the complete glove routine, then rotate him back to his side-on set.
    // Skenes' prep pose is applied after the generic windup body rotation
    // below, ensuring his chest stays square until the glove routine is done.
    // Mirror the full body lean for left-handed pitchers, not just the lifted leg.
    const windupDirection=pitchers[current].hand==='L'?1:-1;
    // Lefties lift the leg opposite their left throwing arm; righties lift the leg opposite their right throwing arm.
    // Raise the knee toward the chest, hold it, then stride down and forward.
    const liftedPitcherSide=pitchers[current].hand==='L'?'right':'left';
    const plantedPitcherSide=liftedPitcherSide==='left'?'right':'left';
    const liftEnd=gameMode==='derby'?0:current==='skenes'?.16:current==='chapman'?.22:.40, holdEnd=gameMode==='derby'?0:current==='skenes'?.28:current==='chapman'?.38:.57;
    const lift=THREE.MathUtils.smoothstep(windProgress,0,liftEnd);
    const drive=THREE.MathUtils.smoothstep(windProgress,holdEnd,1);
    const sideFootYaw=pitchers[current].hand==='L'?Math.PI/2:-Math.PI/2;
    const footYaw=sideFootYaw*(1-drive);
    // Flex the pitcher's torso forward toward home plate as the stride leg lowers.\n    // This synchronized trunk hinge adds forward momentum to every pitcher's delivery.\n    pitcher.rotation.x=THREE.MathUtils.lerp(-.01,.12,drive);
    // Start side-on, then rotate the torso and hips toward the plate as the pitcher drives forward.
    pitcher.rotation.y=preWindup
      ?THREE.MathUtils.lerp(current==='skenes'?sideFootYaw:(pitcherFacingPlate?0:sideFootYaw),sideFootYaw,THREE.MathUtils.smoothstep(now,pitchSetStartTime,pitchWindupStartTime))
      :sideFootYaw*(1-drive);
    pitcher.rotation.z=windupDirection*.20*lift-windupDirection*.10*drive;
    pitcher.position.y=pitcherWindup.basePosition.y+.12*lift-.12*drive;
    // Carry the pitcher's center of mass toward the plate as the stride foot drives down.
    pitcher.position.z=pitcherWindup.basePosition.z+.9*drive;
    if(skenesPrepActive){
      const turnProgress=THREE.MathUtils.smoothstep(skenesPrepElapsed-800,0,300);
      pitcher.rotation.y=THREE.MathUtils.lerp(0,-Math.PI/2,turnProgress);
      pitcher.rotation.x=0;
      pitcher.rotation.z=0;
      pitcher.position.copy(pitcherWindup.basePosition);
    }
    pitcher.children.filter(child=>child.userData.personLeg).forEach(leg=>{
      const isLifted=leg.userData.personLeg===liftedPitcherSide;
      // The thigh raises the knee; the bent calf folds back toward the body.
      leg.rotation.x=isLifted?THREE.MathUtils.lerp(0,current==='skenes'?-1.72:current==='chapman'?-1.92:-2.08,lift)*(1-drive):0;
      const calfPivot=leg.children.find(child=>child.userData.personCalf);
      if(calfPivot)calfPivot.rotation.x=isLifted?THREE.MathUtils.lerp(0,current==='skenes'?-0.92:current==='chapman'?-1.12:-1.18,lift)*(1-drive):0;
    });
    // Move the lifted shoe with the articulated lower leg, rather than leaving it on the ground.
    pitcher.updateMatrixWorld(true);
    const liftedLeg=pitcher.children.find(child=>child.userData.personLeg===liftedPitcherSide);
    const liftedCalf=liftedLeg?.children.find(child=>child.userData.personCalf);
    const liftedFoot=pitcher.children.find(child=>child.userData.personFoot===liftedPitcherSide);
    if(liftedCalf&&liftedFoot){
      const footWorld=liftedCalf.localToWorld(new THREE.Vector3(0,-.84,.17));
      pitcher.worldToLocal(footWorld);
      liftedFoot.position.copy(footWorld);
      const rootWorldQ=pitcher.getWorldQuaternion(new THREE.Quaternion());
      const calfWorldQ=liftedCalf.getWorldQuaternion(new THREE.Quaternion());
      liftedFoot.quaternion.copy(rootWorldQ.invert().multiply(calfWorldQ));
    }
    // Both toes begin turned to the side, then rotate toward home plate.
    const rootWorldQ=pitcher.getWorldQuaternion(new THREE.Quaternion());
    const inverseRootQ=rootWorldQ.clone().invert();
    const deliveryFootQ=inverseRootQ.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),footYaw));
    pitcher.children.filter(child=>child.userData.personFoot&&child.userData.personFoot!==plantedPitcherSide).forEach(foot=>{
      foot.quaternion.copy(deliveryFootQ);
    });
    keepPitcherSupportFootPlanted(plantedPitcherSide,footYaw);
  }else{
    pitcher.rotation.z=0;
    pitcher.rotation.x=0;
    const sideFootYaw=pitchers[current].hand==='L'?Math.PI/2:-Math.PI/2;
    // Once the pitch is released, hold the pitcher facing home plate.
    // Between pitches, return to the mirrored side-on starting stance.
    const isPitchReleased=active&&now>=startTime;
    if(isPitchReleased)pitcherFacingPlate=true;
    pitcher.rotation.y=(isPitchReleased||pitcherFacingPlate)?0:sideFootYaw;
    // Finish the stride and body recovery before the pitch timer ends, so
    // deactivating the pitch cannot snap the pitcher back to the mound.
    const followThroughTime=isPitchReleased?(now-startTime)/1000:0;
    const followThroughDuration=Math.max(.01,duration*1.13/1000);
    const forwardMomentum=isPitchReleased?1-THREE.MathUtils.smoothstep(followThroughTime,0,followThroughDuration):0;
    pitcher.position.copy(pitcherWindup.basePosition);
    pitcher.position.y-=.12*forwardMomentum;
    pitcher.position.z+=.9*forwardMomentum;
    const leanIn=THREE.MathUtils.smoothstep(followThroughTime,0,Math.min(.16,followThroughDuration*.35));
    const leanOut=1-THREE.MathUtils.smoothstep(followThroughTime,followThroughDuration*.45,followThroughDuration);
    pitcher.rotation.x=.06*leanIn*leanOut;
    pitcher.children.filter(child=>child.userData.personLeg).forEach(leg=>{
      if(leg.userData.basePosition)leg.position.copy(leg.userData.basePosition);
      leg.rotation.set(0,0,0);
      leg.children.forEach(child=>child.rotation.set(0,0,0));
    });
    pitcher.children.filter(child=>child.userData.personFoot).forEach(foot=>{
      if(foot.userData.basePosition)foot.position.copy(foot.userData.basePosition);
      foot.rotation.set(0,isPitchReleased?0:sideFootYaw,0);
    });
    // Release the support-foot world anchor once the ball leaves the hand.
    // Keeping it pinned while the pitcher's body drives forward can pull the
    // leg away from the pelvis and make a detached, third-leg shape.
  }

  const pitcherArms=pitcher.children.filter(child=>child.userData.personArm);
  pitcherArms.forEach(arm=>{
    // Rebuild the exact neutral pose every frame before applying the delivery.
    arm.position.copy(arm.userData.basePosition);
    arm.rotation.set(0,0,arm.userData.personArm==='right'?.35:-.35);
    if(arm.userData.forearm)arm.userData.forearm.rotation.set(0,0,0);
    if(arm.userData.glove)arm.userData.glove.visible=false;
  });
  if(pitcherArms.length){
    const isReleased=active&&now>=startTime;
    const delivery=active&&now>=startTime-windDuration&&now<startTime
      ? THREE.MathUtils.clamp((now-(startTime-windDuration))/windDuration,0,1)
      : 0;
    const releaseElapsed=isReleased?(now-startTime)/1000:0;
    const releasePhase=isReleased?THREE.MathUtils.clamp(releaseElapsed/.24,0,1):0;
    const throwingSide=pitchers[current].hand==='L'?'left':'right';
    const throwingArm=pitcherArms.find(arm=>arm.userData.personArm===throwingSide);
    if(throwingArm){
      if(isReleased){
        const recovery=THREE.MathUtils.smoothstep(releaseElapsed,.24,.78);
        const neutralZ=throwingSide==='right'?.35:-.35;
        throwingArm.rotation.x=releaseElapsed<.24
          ? THREE.MathUtils.lerp(-1.95,.95,releasePhase)
          : THREE.MathUtils.lerp(.95,0,recovery);
        throwingArm.rotation.z=releaseElapsed<.24
          ? THREE.MathUtils.lerp(.15,-.15,releasePhase)
          : THREE.MathUtils.lerp(-.15,neutralZ,recovery);
      }else if(delivery>0){
        const windupProgress=THREE.MathUtils.smoothstep(delivery,0,1);
        const neutralZ=throwingSide==='right'?.35:-.35;
        throwingArm.rotation.x=-(current==='skenes'?2.25:1.95)*windupProgress;
        throwingArm.rotation.z=THREE.MathUtils.lerp(neutralZ,.15,windupProgress);
      }
    }
    const gloveArm=pitcherArms.find(arm=>arm.userData.personArm!==throwingSide);
    if(gloveArm){
      const baseZ=gloveArm.userData.baseRotation?.z??(gloveArm.userData.personArm==='right'?.35:-.35);
      if(current==='skenes'&&skenesPrepActive){
        // Chest square to the plate: raise glove to face, hold, lower, then
        // turn side-on before the first frame of the actual windup.
        const armBaseRotation=gloveArm.userData.baseRotation;
        const forearm=gloveArm.userData.forearm;
        // Lift from the shoulder, then flex the elbow so the glove reaches
        // the lower face instead of keeping the whole arm rigid and straight.
        const raiseEnd=320,holdEnd=500,lowerEnd=800;
        const raise=THREE.MathUtils.smoothstep(skenesPrepElapsed,0,raiseEnd);
        const lower=THREE.MathUtils.smoothstep(skenesPrepElapsed-holdEnd,0,lowerEnd-holdEnd);
        const armLift=raise*(1-lower);
        gloveArm.rotation.x=armBaseRotation?.x??0;
        if(forearm){
          // Two-link inverse kinematics moves the shoulder and elbow together
          // so the glove reaches the mouth while remaining at the wrist.
          const glove=pitcher.getObjectByName('single-fielding-glove');
          if(glove){
            const shoulderX=gloveArm.position.x;
            const targetX=-shoulderX;
            const targetY=3.48-gloveArm.position.y;
            const upperLength=.9,lowerLength=.9;
            const distance=Math.min(Math.hypot(targetX,targetY),upperLength+lowerLength-.001);
            const targetAngle=Math.atan2(targetY,targetX);
            const elbowAngle=Math.acos(THREE.MathUtils.clamp(
              (distance*distance-upperLength*upperLength-lowerLength*lowerLength)/
              (2*upperLength*lowerLength),-1,1));
            // Use the opposite inverse-kinematics bend branch for Skenes so
            // his glove-side elbow folds toward the left instead of the right.
            const shoulderAngle=targetAngle+Math.atan2(
              lowerLength*Math.sin(elbowAngle),
              upperLength+lowerLength*Math.cos(elbowAngle)
            );
            const reachShoulder=shoulderAngle+Math.PI/2;
            gloveArm.rotation.z=THREE.MathUtils.lerp(baseZ,reachShoulder,armLift);
            forearm.rotation.z=-elbowAngle*armLift;
            forearm.rotation.x=-.10*armLift;
            // The glove stays fixed at the end of the forearm, like a hand
            // attached to the wrist. Only the connected arm joints move.
            glove.position.copy(glove.userData.basePosition);
            glove.rotation.set(0,0,-.28);
          }
        }
      }else if(!isReleased&&delivery>0){
        // All pitchers point the glove toward home plate during the slow leg
        // drop, hold it briefly, then return it smoothly as the stride lands.
        const pointOut=THREE.MathUtils.smoothstep(delivery,.57,.73);
        const hold=1-THREE.MathUtils.smoothstep(delivery,.82,.88);
        const returnIn=1-THREE.MathUtils.smoothstep(delivery,.88,1);
        const pointAmount=Math.min(pointOut,hold)*returnIn;
        gloveArm.rotation.z=baseZ;
        gloveArm.rotation.x=-1.12*pointAmount;
      }else{
        gloveArm.rotation.z=baseZ;
        const gloveRecovery=1-THREE.MathUtils.smoothstep(releaseElapsed,.24,.78);
        gloveArm.rotation.x=.35*releasePhase*gloveRecovery;
      }
    }
  }

  if(batter.userData.swingStart){
    const swingDuration=900;
    const elapsed=now-batter.userData.swingStart;
    const swingProgress=elapsed/swingDuration;
    if(swingProgress<=1){
      const load=THREE.MathUtils.smoothstep(swingProgress,0,.18);
      const stride=THREE.MathUtils.smoothstep(swingProgress,.12,.62);
      const finish=THREE.MathUtils.smoothstep(swingProgress,.52,1);
      // Make the lead-leg kick a clear, visible lift, hold, and plant.
      // The foot is a separate mesh, so animate it alongside the leg.
      const kickRise=THREE.MathUtils.smoothstep(swingProgress,.015,.22);
      const kickFall=THREE.MathUtils.smoothstep(swingProgress,.34,.55);
      const leadLegKick=kickRise*(1-kickFall);
      const leadLegStride=THREE.MathUtils.smoothstep(swingProgress,.48,.72);
      batterLegs.forEach(leg=>{
        const lead=leg.userData.personLeg==='right';
        const basePosition=leg.userData.basePosition;
        const baseRotation=leg.userData.baseRotation;
        leg.position.copy(basePosition);
        leg.rotation.copy(baseRotation);
        if(lead){
          leg.position.y+=leadLegKick*.62;
          leg.position.z+=leadLegKick*.22;
          leg.rotation.z+=leadLegKick*.48-leadLegStride*.10;
          leg.rotation.x+=leadLegKick*.22;
        }else{
          leg.rotation.x+=leadLegStride*.06;
        }
      });
      batterFeet.forEach(foot=>{
        const lead=foot.userData.personFoot==='right';
        foot.position.copy(foot.userData.basePosition);
        foot.rotation.copy(foot.userData.baseRotation);
        if(lead){
          foot.position.y+=leadLegKick*.78;
          foot.position.z+=leadLegKick*.30;
          foot.rotation.z+=leadLegKick*.48;
        }
      });
      batter.rotation.x=-.12*THREE.MathUtils.smoothstep(swingProgress,.12,.72);
      batter.rotation.y=batter.userData.baseRotation.y+load*.12-Math.sin(stride*Math.PI)*.24+finish*.08;
      batter.rotation.z=-Math.sin(stride*Math.PI)*.05;
      batter.position.y=batter.userData.basePosition.y+(swingProgress<.3?Math.sin(swingProgress/.3*Math.PI)*-.09:0);
      batter.position.x=batter.userData.basePosition.x+Math.sin(stride*Math.PI)*.18;
      const armDrive=THREE.MathUtils.smoothstep(swingProgress,.16,.68);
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
      // Use the restored full-height swing path for every actual swing.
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
        batter.userData.swingFinishLegPositions=batterLegs.map(leg=>leg.position.clone());
        batter.userData.swingFinishLegRotations=batterLegs.map(leg=>leg.rotation.clone());
        batter.userData.swingFinishFootPositions=batterFeet.map(foot=>foot.position.clone());
        batter.userData.swingFinishFootRotations=batterFeet.map(foot=>foot.rotation.clone());
      }
      const recover=THREE.MathUtils.smoothstep((now-batter.userData.swingRecoverStart)/260,0,1);
      batter.position.lerpVectors(batter.userData.swingFinishPosition,batter.userData.basePosition,recover);
      batter.rotation.x=THREE.MathUtils.lerp(batter.userData.swingFinishRotation.x,batter.userData.baseRotation.x,recover);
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
      batterLegs.forEach((leg,index)=>{
        const finishPosition=batter.userData.swingFinishLegPositions[index];
        const finishRotation=batter.userData.swingFinishLegRotations[index];
        leg.position.lerpVectors(finishPosition,leg.userData.basePosition,recover);
        leg.rotation.set(
          THREE.MathUtils.lerp(finishRotation.x,leg.userData.baseRotation.x,recover),
          THREE.MathUtils.lerp(finishRotation.y,leg.userData.baseRotation.y,recover),
          THREE.MathUtils.lerp(finishRotation.z,leg.userData.baseRotation.z,recover)
        );
      });
      batterFeet.forEach((foot,index)=>{
        const finishPosition=batter.userData.swingFinishFootPositions[index];
        const finishRotation=batter.userData.swingFinishFootRotations[index];
        foot.position.lerpVectors(finishPosition,foot.userData.basePosition,recover);
        foot.rotation.set(
          THREE.MathUtils.lerp(finishRotation.x,foot.userData.baseRotation.x,recover),
          THREE.MathUtils.lerp(finishRotation.y,foot.userData.baseRotation.y,recover),
          THREE.MathUtils.lerp(finishRotation.z,foot.userData.baseRotation.z,recover)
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
      batterLegs.forEach(leg=>{
        leg.position.copy(leg.userData.basePosition);
        leg.rotation.copy(leg.userData.baseRotation);
      });
      batterFeet.forEach(foot=>{
        foot.position.copy(foot.userData.basePosition);
        foot.rotation.copy(foot.userData.baseRotation);
      });
      bat.position.copy(bat.userData.basePosition);
      bat.quaternion.copy(bat.userData.baseQuaternion);
      bat.scale.y=1;
    }
  }
  // Restore the original, pronounced batter leg kick from the first kick iterations.
  if(active && startTime && !batter.userData.swingStart && !batter.userData.atBatWalkStart){
    const kickStart=startTime-220;
    const kickProgress=THREE.MathUtils.clamp((now-kickStart)/Math.max(1,duration+220),0,1);
    const rise=THREE.MathUtils.smoothstep(kickProgress,.02,.34);
    const plant=THREE.MathUtils.smoothstep(kickProgress,.58,.88);
    const visibleLegLift=rise*(1-plant);
    const leadSide='right';
    batterLegs.forEach(leg=>{
      const lead=leg.userData.personLeg===leadSide;
      leg.position.copy(leg.userData.basePosition);
      leg.rotation.copy(leg.userData.baseRotation);
      if(lead){
        leg.position.y+=visibleLegLift*.72;
        leg.position.z+=visibleLegLift*.32;
        leg.rotation.z+=visibleLegLift*.40;
        leg.rotation.x+=visibleLegLift*.23;
      }
    });
    batterFeet.forEach(foot=>{
      const lead=foot.userData.personFoot===leadSide;
      foot.position.copy(foot.userData.basePosition);
      foot.rotation.copy(foot.userData.baseRotation);
      if(lead){
        foot.position.y+=visibleLegLift*.82;
        foot.position.z+=visibleLegLift*.37;
        foot.rotation.z+=visibleLegLift*.40;
      }
    });
  }else if(!batter.userData.swingStart && !batter.userData.atBatWalkStart){
    batterLegs.forEach(leg=>{
      leg.position.copy(leg.userData.basePosition);
      leg.rotation.copy(leg.userData.baseRotation);
    });
    batterFeet.forEach(foot=>{
      foot.position.copy(foot.userData.basePosition);
      foot.rotation.copy(foot.userData.baseRotation);
    });
  }

  // Restore the subtle original idle bat waggle between swings.
  if(!batter.userData.swingStart&&!batter.userData.atBatWalkStart){
    const waggleAngle=Math.sin(now*.0045)*.016;
    const waggle=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),waggleAngle);
    bat.quaternion.copy(bat.userData.baseQuaternion).multiply(waggle);
    const idleBarrelDirection=new THREE.Vector3(0,1,0).applyQuaternion(bat.quaternion);
    bat.position.copy(batHandPosition).addScaledVector(idleBarrelDirection,batLength*.5);
    bat.scale.y=1;
  }

  if(batter.userData.atBatWalkStart){
    const walkElapsed=(now-batter.userData.atBatWalkStart)/1000;
    const walkOut=THREE.MathUtils.smoothstep(walkElapsed,0,.78);
    const walkBack=THREE.MathUtils.smoothstep(walkElapsed,1.55,2.38);
    const walkOffset=1.65*(walkOut-walkBack);
    const walking=walkElapsed<.78||(walkElapsed>=1.55&&walkElapsed<2.38);
    const gait=walking?Math.sin(walkElapsed*Math.PI*3.2):0;
    batter.position.x=batter.userData.basePosition.x-walkOffset;
    batter.position.y=batter.userData.basePosition.y+(walking?Math.abs(gait)*.045:0);
    batter.rotation.y=batter.userData.baseRotation.y+(walking?Math.sin(walkElapsed*Math.PI*1.6)*.045:0);
    batterLegs.forEach(leg=>{
      const side=leg.userData.personLeg==='left'?1:-1;
      leg.position.copy(leg.userData.basePosition);
      leg.rotation.copy(leg.userData.baseRotation);
      leg.rotation.x=walking?gait*.32*side:0;
    });
    batterFeet.forEach(foot=>{
      const side=foot.userData.personFoot==='left'?1:-1;
      foot.position.copy(foot.userData.basePosition);
      foot.rotation.copy(foot.userData.baseRotation);
      foot.rotation.x=walking?-gait*.24*side:0;
      foot.position.y+=walking?Math.max(0,gait)*.035:0;
    });
    batterArms.forEach(arm=>{
      const side=arm.userData.personArm==='right'?1:-1;
      const base=arm.userData.baseRotation;
      arm.rotation.x=base.x+(walking?-gait*.12*side:0);
      arm.rotation.z=base.z+(walking?gait*.08*side:0);
    });
    if(walkElapsed>=2.42){
      batter.userData.atBatWalkStart=0;
      batter.position.copy(batter.userData.basePosition);
      batter.rotation.copy(batter.userData.baseRotation);
      batterLegs.forEach(leg=>{
        leg.position.copy(leg.userData.basePosition);
        leg.rotation.copy(leg.userData.baseRotation);
      });
      batterFeet.forEach(foot=>{
        foot.position.copy(foot.userData.basePosition);
        foot.rotation.copy(foot.userData.baseRotation);
      });
      batterArms.forEach(arm=>arm.rotation.copy(arm.userData.baseRotation));
    }
  }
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
    const dt=frameDelta;
    spark.life-=dt;
    if(spark.life<=0){spark.mesh.visible=false;return;}
    spark.velocity.y-=9.8*dt;
    spark.velocity.multiplyScalar(Math.pow(.985,dt*60));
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
      // Judge the interpolated crossing against the same foul-line geometry used
      // for ground calls. A small swept-ball allowance prevents near-line fair
      // home runs from being rejected by sub-frame/mesh-center precision.
      const clearsWall=crossingY>2.7;
      const isFairAtWall=isWithinFairTerritory(crossingX,wallZ,1.5);
      if(clearsWall&&isFairAtWall){
        hitBall.userData.homeRunCalled=true;
        if(gameMode==='derby'){
          // Award the Derby point as soon as the ball clears the fence.
          // No play-by-play or result banner for fair contact in Derby.
          if(derbyPhase==='player'){
            batterScore++;derbyPlayerScore=batterScore;
          }else if(derbyPhase==='cpu'){
            // Count only this physically simulated ball crossing the fence.
            pitcherScore++;
            derbyCpuScore=pitcherScore;
          }
          updateDuelScore();
          markDerbyHomeRun();
          const cpuHomeRunCalls=[
            'He goes deep! That one is outta here!',
            'Way back! Gone! Another one for the board!',
            'He crushes it! A no-doubt home run!',
            'That ball is carrying... and it is gone!',
            'Up, up, and away! He sends it into the seats!',
            'A towering blast! He has done it again!'
          ];
          announceDerbyCommentary(derbyPhase==='cpu'
            ?cpuHomeRunCalls[Math.floor(Math.random()*cpuHomeRunCalls.length)]
            :(derbyPlayerScore===1?'That ball is gone! Your first home run of the round!':'That ball is gone! You add another home run!'),false);
          playCrowdCheer(1);
          // Show the home-run distance only after the ball lands, so one hit
          // produces one stable distance reading.
          pendingOutcomeCall=null;
          pendingHitResult=null;
        }else{
          finishAtBat({batterPoints:4,pitcherPoints:0,delay:5000});
          announceResult('Home Run');
          pendingOutcomeCall=null;
          pendingHitResult=null;
        }
      }
    }
    hitPhysics.previousPosition.copy(hitBall.position);
    const resolveLandedBall=()=>{
      if(pendingOutcomeCall&&pendingHitResult){
        // Explicit foul-ball state is authoritative: never let a foul trajectory
        // fall through to the fair-hit classifier, even if another flag changes.
        // Judge ordinary contact at first ground touch, before any rolling.
        const callPosition=hitPhysics?.landingPosition||hitBall.position;
        const isFoul=hitPhysics?.isFoulBall===true
          ||hitBall.userData.foul===true
          ||pendingOutcomeCall==='Foul'
          ||pendingHitResult.outcome==='Foul'
          ||callPosition.z>=18
          ||!isWithinFairTerritory(callPosition.x,callPosition.z,.45);
        if(isFoul){
          hitBall.userData.foul=true;
          if(activeUmpireStrikeSource){try{activeUmpireStrikeSource.stop();}catch(error){} activeUmpireStrikeSource=null;}
          announceResult('Foul');
          // A foul can add a strike to the count, but never play or display a separate strike call.
          if(gameMode!=='derby'){
            if(strikesCount<2)strikesCount++;
            updateCount();
          }
          scheduleNextPitch(gameMode==='derby'?1600:4400);
        }else{
          const hitLocation=classifyHitByLocation(hitBall.position,hitPhysics?.launchAngleDeg??0,hitPhysics?.exitVelocityMps??0);
          const result=hitLocation;
          const points=result==='Home Run'?8:result==='Triple'?6:result==='Double'?4:result==='Single'?2:0;
          const pitcherPoints=points>0?0:1;
          if(result==='Ground Out'||result==='Pop Up'||result==='Fly Out')outsCount++;
          if(gameMode==='derby'){
            // Derby fair-ball outcomes are shown by the ball flight only; no text or calls.
            scheduleNextPitch(gameMode==='derby'?1600:420);
          }else{
            finishAtBat({batterPoints:points,pitcherPoints,delay:5000});
            announceResult(result);
          }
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
        // Record the distance only once the ball reaches the field, using its
        // actual landing coordinates rather than a launch-speed prediction.
        showHomeRunDistance(hitBall.position.clone());
        if(gameMode==='derby')scheduleNextPitch(gameMode==='derby'?1600:500);
        resolveLandedBall();
      }else if(!hitPhysics.landedAt){
        hitPhysics.landedAt=now;
        hitPhysics.landingPosition=hitBall.position.clone();
        hitPhysics.velocity.y=0;
        if(hitBall.userData.foul){
          // Foul balls are called at first ground contact, not after their roll finishes.
          resolveLandedBall();
        }else{
        const landingDistance=Math.hypot(hitBall.position.x,18.44-hitBall.position.z);
        const landingDepth=18.44-hitBall.position.z;
        const isShortPopUp=hitPhysics.launchAngleDeg>=49&&landingDepth<31;
        if(isShortPopUp){
          // Classify a short, steep fly at first ground contact and stop it there.
          pendingHitResult.outcome='Pop Up';
          resolveLandedBall();
        }else{
          // Ground contact absorbs energy; never amplify the ball's speed on landing.
          hitPhysics.velocity.x*=.72;
          hitPhysics.velocity.z*=.72;
        }
        }
      }else{
        hitPhysics.velocity.y=0;
        const rollElapsed=(now-hitPhysics.landedAt)/1000;
        const rollFriction=Math.pow(.985,dt*60);
        hitPhysics.velocity.x*=rollFriction;
        hitPhysics.velocity.z*=rollFriction;
        if(Math.hypot(hitPhysics.velocity.x,hitPhysics.velocity.z)<.35 || rollElapsed>1.2)resolveLandedBall();
      }
    }else if(flightElapsed>9000){
      resolveLandedBall();
    }
  }
  if(active&&now>=startTime){
    // Let the ball travel just beyond the plate so late swings have a real timing window.
    const p=Math.min(1.35,(now-startTime)/duration);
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
    // Fade the incoming pitch as it crosses the plate, while preserving the
    // slightly translucent swing-and-miss state when that state is active.
    // The ball and seams stay fully visible through the swing and fade only at the plate.
    // Fade the pitch as it arrives at home plate, not after it has already passed.
    // This same animation runs for taken pitches and swing-and-miss pitches.
    const plateFade=1-THREE.MathUtils.smoothstep(p,.88,1.12);
    const ghostOpacity=ball.userData.ghosted?.38:1;
    ball.material.transparent=true;
    ball.material.opacity=ghostOpacity*plateFade;
    ball.children.forEach(seam=>{
      if(seam.material){
        seam.material.transparent=true;
        seam.material.opacity=(ball.userData.ghosted?.42:1)*plateFade;
      }
    });
  }else if(active&&now<startTime){
    ball.visible=true;
    ball.position.copy(getPitcherThrowingHandPosition());
    ball.scale.setScalar(.8);
  }else ball.visible=false;
  const spinSeconds=ball.visible&&lastBallSpinNow
    ? Math.min(.05,Math.max(0,(now-lastBallSpinNow)/1000))
    : 0;
  lastBallSpinNow=ball.visible?now:0;
  if(ball.visible){
    const handedDirection=pitchers[current].hand==='L'?-1:1;
    const spin=pitchKind==='SLIDER'?{x:22,y:8,z:26}:pitchKind==='CHANGEUP'||pitchKind==='SPLINKER'||pitchKind==='SPLITTER'?{x:14,y:18,z:9}:{x:31,y:5,z:12};
    ball.rotation.x+=spin.x*spinSeconds*handedDirection;
    ball.rotation.y+=spin.y*spinSeconds;
    ball.rotation.z+=spin.z*spinSeconds*handedDirection;
  }
  // After receiving a pitch, the catcher sends the ball back to the mound.
  if(catcherReturnStart){
    const returnProgress=THREE.MathUtils.clamp((now-catcherReturnStart)/1050,0,1);
    const eased=THREE.MathUtils.smoothstep(returnProgress,0,1);
    const arc=Math.sin(returnProgress*Math.PI)*2.0;
    catcherReturnBall.position.lerpVectors(catcherReturnFrom,catcherReturnTo,eased);
    catcherReturnBall.position.y+=arc;
    catcherReturnBall.visible=true;
    catcherReturnBall.scale.setScalar(.78);
    if(returnProgress>=1){
      catcherReturnStart=0;
      catcherReturnBall.visible=false;
      catcher.visible=false;
    }
  }

  renderer.render(scene,camera);
}

requestAnimationFrame(animate);

function applySelectedPitcher(){
  const p=pitchers[current];
  const batterLabel=document.getElementById('batterScoreLabel');
  const pitcherLabel=document.getElementById('pitcherScoreLabel');
  if(batterLabel)batterLabel.textContent='YOU';
  if(pitcherLabel)pitcherLabel.textContent=p.name.toUpperCase();
  $('pitcherName').textContent=p.name;
  $('cardName').textContent=p.name;
  $('veloRating').textContent=p.velo;
  $('controlRating').textContent=p.control;
  $('breakRating').textContent=p.break;
  $('pitchRepertoire').textContent=p.pitches.join(' · ');
  $('pitcherNumber').textContent=p.number;
  applyPitcherAppearance();
  // Scale changes by pitcher and handedness must be reflected in the
  // world-space support anchors used by the articulated windup. Re-capturing
  // them prevents left-handed pitchers from inheriting the previous model's
  // leg/foot transform and producing broken or detached strides.
  pitcher.updateMatrixWorld(true);
  pitcher.children.filter(child=>child.userData.personLeg||child.userData.personFoot).forEach(part=>{
    part.userData.plantedWorldPosition=part.getWorldPosition(new THREE.Vector3());
    part.userData.plantedWorldQuaternion=part.getWorldQuaternion(new THREE.Quaternion());
  });
  pitcherFacingPlate=false;
  pitcher.position.copy(pitcherWindup.basePosition);
  pitcher.rotation.set(0,0,0);
}





$('playAgainButton').addEventListener('click',()=>location.reload());
const questContinueButton=document.getElementById('questContinueButton');
if(questContinueButton)questContinueButton.addEventListener('click',()=>{
  const victoryScreen=document.getElementById('questVictoryScreen');
  victoryScreen?.classList.add('hidden');
  journeyIndex=journeyUnlockedIndex;
  current=journeyPitchers[journeyIndex];
  batterScore=0;pitcherScore=0;ballsCount=0;strikesCount=0;outsCount=0;atBatNumber=1;
  applySelectedPitcher();updateDuelScore();updateCount();updateJourneyMap();
  const title=document.getElementById('journeyTitle');
  if(title)title.textContent=journeyIndex===journeyPitchers.length-1?'CHAMPIONSHIP ROUND':'BATTER QUEST';
  pitcherScreen.classList.remove('hidden');
  try{startOrgan();}catch(error){console.warn('Quest map organ could not start:',error);}
});

// Start-screen music and navigation are owned by the independent controller in index.html.

// Service any click queued during startup only after every game/audio variable is initialized.
window.__diamondGameReady=true;
window.dispatchEvent(new Event('diamond-game-ready'));
if(window.__diamondPendingLaunch)window.__diamondRunLaunch(window.__diamondPendingLaunch);
