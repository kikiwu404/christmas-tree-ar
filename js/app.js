/* ================================================================
   js/app.js — 主場景、UI、互動
   3D 聖誕樹場景、掛裝飾流程、祝福卡、全部裝飾頁、視角控制、
   動畫迴圈、拍照 / 錄影 / Download Photo。
   AR 模式在 js/ar.js（本檔之後載入）；裝飾物生成在
   js/ornaments.js；文案在 js/translations.js；儲存與 Supabase
   設定在 js/supabase.js。
   ================================================================ */
"use strict";
window.addEventListener("error",function(e){
  var b=document.getElementById("errBox");
  if(b){b.style.display="block";b.textContent=TF("pageError",e.message||T("loadFailed"));}
});

/* ================================================================
   Scene
   ================================================================ */
var reducedMotion=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
var stage=document.getElementById("stage");
/* preserveDrawingBuffer: keep the last rendered frame in the canvas so the
   tree never presents as blank between slow frames (mobile GPUs, software
   WebGL, screenshots) and photo capture always has a frame to read. */
/* device tiers for the shader-style polish: shadow resolution, pixel
   ratio and glow density scale with the GPU; software renderers and
   phones get the light path, AR never pays for extras */
var softGL=false;
try{
  var tc=document.createElement("canvas").getContext("webgl2");
  var dbg=tc&&tc.getExtension("WEBGL_debug_renderer_info");
  var rn=dbg?String(tc.getParameter(dbg.UNMASKED_RENDERER_WEBGL)):"";
  softGL=/swiftshader|software|llvmpipe/i.test(rn);
}catch(e){}
var gfxHigh=window.innerWidth>=1100&&!softGL, gfxPhone=window.innerWidth<700;
var renderer=new THREE.WebGLRenderer({antialias:window.innerWidth>=900&&!softGL,alpha:true,preserveDrawingBuffer:true,powerPreference:"high-performance"});
renderer.setPixelRatio(softGL?(window.innerWidth>=900?0.6:1):Math.min(window.devicePixelRatio||1,window.innerWidth<900?1.25:2));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
renderer.xr.enabled=true;
stage.appendChild(renderer.domElement);

var scene=new THREE.Scene();
var camera=new THREE.PerspectiveCamera(42,1,0.1,600);
/* cold sky ambient vs low warm sun: the Minecraft-shader contrast */
var hemi=new THREE.HemisphereLight(0xd8e6ff,0x8fd0b4,0.8); scene.add(hemi);
var key=new THREE.DirectionalLight(0xffe3b3,2.2); key.position.set(54,46,40); scene.add(key); scene.add(key.target);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
key.castShadow=true;
key.shadow.mapSize.set(gfxHigh?2048:(softGL?512:1024),gfxHigh?2048:(softGL?512:1024));
key.shadow.bias=-0.0004; key.shadow.normalBias=0.5; key.shadow.radius=5;
function setShadowBounds(r,near,far){
  var c=key.shadow.camera;
  c.left=-r;c.right=r;c.top=r;c.bottom=-r;c.near=near;c.far=far;c.updateProjectionMatrix();
}
setShadowBounds(42,10,220);
var fill=new THREE.DirectionalLight(0xc0deff,0.5); fill.position.set(-50,30,-36); scene.add(fill);
var warm=new THREE.PointLight(0xffd9a0,1.0,140); warm.position.set(0,30,34); scene.add(warm);
/* gradient sky dome: lavender-blue up top melting into a cream
   horizon, with a soft warm glow around the sun — the fixed
   daytime sky, dreamy violet tint included. Normal mode only
   (applyWorld hides it in AR, where the real room is the backdrop). */
var skyUniforms={
  sunDir:{value:new THREE.Vector3(0.229,0.867,0.443).normalize()},
  topColor:{value:new THREE.Vector3(0.42,0.64,0.93)},
  midColor:{value:new THREE.Vector3(0.75,0.85,0.96)},
  horizonColor:{value:new THREE.Vector3(0.97,0.93,0.85)},
  sunColor:{value:new THREE.Vector3(1.0,0.89,0.70)},
  sunGlow:{value:0.32}
};
var skyDome=new THREE.Mesh(new THREE.SphereGeometry(340,32,18),new THREE.ShaderMaterial({
  side:THREE.BackSide,depthWrite:false,uniforms:skyUniforms,
  vertexShader:"varying vec3 vDir; void main(){ vDir=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
  fragmentShader:[
    "varying vec3 vDir; uniform vec3 sunDir;",
    "uniform vec3 topColor; uniform vec3 midColor; uniform vec3 horizonColor;",
    "uniform vec3 sunColor; uniform float sunGlow;",
    "void main(){",
    " float h=clamp(vDir.y,-0.08,1.0);",
    " vec3 col=mix(horizonColor,midColor,smoothstep(0.0,0.22,h));",
    " col=mix(col,topColor,smoothstep(0.18,0.75,h));",
    " float s=max(dot(normalize(vDir),sunDir),0.0);",
    " col+=sunColor*smoothstep(0.90,1.0,s)*sunGlow;",
    " col+=sunColor*smoothstep(0.997,1.0,s)*sunGlow*1.4;",
    " gl_FragColor=vec4(col,1.0);",
    "}"].join("\n")
}));
skyDome.renderOrder=-1; scene.add(skyDome);

var world=new THREE.Group(); scene.add(world);          /* scaled/placed per mode */
var treeGroup=new THREE.Group(); world.add(treeGroup);  /* sway pivot at base */
var ornamentLayer=new THREE.Group(); treeGroup.add(ornamentLayer);

var cubeGeo=new THREE.BoxGeometry(0.94,0.94,0.94);
var voxelMat=new THREE.MeshLambertMaterial({color:0xffffff});
var _m=new THREE.Matrix4(), _c=new THREE.Color();
function instancedVoxels(list,parent){ /* list: [x,y,z,colorHex,scale?] */
  var mesh=new THREE.InstancedMesh(cubeGeo,voxelMat,list.length);
  for(var i=0;i<list.length;i++){
    var s=list[i][4]||1;
    _m.makeScale(s,s,s); _m.setPosition(list[i][0],list[i][1],list[i][2]);
    mesh.setMatrixAt(i,_m); mesh.setColorAt(i,_c.set(list[i][3]));
  }
  mesh.instanceMatrix.needsUpdate=true; mesh.frustumCulled=false;
  mesh.castShadow=true; mesh.receiveShadow=true;
  if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  (parent||treeGroup).add(mesh);
  return mesh;
}
function shade(hex,f){ _c.set(hex); _c.multiplyScalar(f); return "#"+_c.getHexString(); }
/* soft radial sprite used for every light halo (cheap bloom stand-in) */
var glowTex=(function(){
  var c=document.createElement("canvas"); c.width=c.height=64;
  var x=c.getContext("2d"), g=x.createRadialGradient(32,32,2,32,32,30);
  g.addColorStop(0,"rgba(255,255,255,1)");g.addColorStop(0.35,"rgba(255,255,255,.85)");g.addColorStop(1,"rgba(255,255,255,0)");
  x.fillStyle=g;x.fillRect(0,0,64,64);
  return new THREE.CanvasTexture(c);
})();

/* ---- voxel pine: 5 scalloped tiers, varied greens, snowy edges ---- */
/* canopy raised on a longer trunk: foliage starts at y=15 so a clear
   trunk segment shows above the gift pile (gifts top out near y=8) */
var TREE={baseY:15,topY:52,baseR:16.5};
function radiusAt(y){
  var t=(y-TREE.baseY)/(TREE.topY-TREE.baseY);           /* 0 bottom → 1 top */
  var r=TREE.baseR*(1-t*0.94)+0.6;
  var tier=Math.sin(t*Math.PI*5);                        /* scalloped tiers */
  return r+Math.max(0,tier)*1.5*(1-t*0.6);
}
(function buildTree(){
  var vox=[], r=rng(20261225), greens=["#0a9e68","#0dc681","#089a63","#12b578","#07784e","#35d194"];
  var y,x,z;
  for(y=0;y<=TREE.baseY+1;y++){
    var hw=y<2?3:2;                       /* root flare, then straight trunk */
    for(x=-hw;x<=hw;x++)for(z=-hw;z<=hw;z++){
      if(Math.abs(x)===hw&&Math.abs(z)===hw) continue;
      vox.push([x,y,z,shade("#8a5a33",(0.85+r()*0.3)*(0.72+0.28*Math.min(1,y/9)))]);
    }
  }
  for(y=TREE.baseY;y<=TREE.topY;y++){
    var rad=radiusAt(y), R=Math.ceil(rad);
    for(x=-R;x<=R;x++)for(z=-R;z<=R;z++){
      var d=Math.sqrt(x*x+z*z);
      var edge=rad+(r()-0.5)*1.7;
      if(d>edge) continue;
      if(d<rad-2.2&&y<TREE.topY-1) continue;             /* hollow core: shell only */
      var col=greens[(r()*greens.length)|0];
      if(d>rad-1.4&&r()<0.30) col="#c4dd68";             /* lime tips */
      if(d>rad-1.2&&r()<0.10) col="#fff0f7";             /* snow dusting */
      if(y%8===0&&d>rad-1.6&&r()<0.30) col="#ffffff";    /* snowy tier rims */
      /* baked AO: scallop troughs and the inner shell sit in shade,
         tier crests catch the light — canopy depth without post FX */
      var sc=Math.sin(((y-TREE.baseY)/(TREE.topY-TREE.baseY))*Math.PI*5);
      var ao=(0.80+0.20*(sc*0.5+0.5))*(d<rad-1.1?0.86:1);
      vox.push([x,y,z,shade(col,(0.82+r()*0.36)*ao)]);
    }
  }
  vox.push([0,TREE.topY+1,0,"#0dc681"],[0,TREE.topY+2,0,"#c4dd68"]);
  instancedVoxels(vox,treeGroup);
})();

/* ---- star topper ---- */
function voxelFromRows(rows,pal,depth){
  var vox=[],H=rows.length,W=0,i;
  for(i=0;i<H;i++)W=Math.max(W,rows[i].length);
  /* real depth: full middle layer, eroded front/back layers = rounded form */
  function filled(x,y){return y>=0&&y<H&&x>=0&&x<rows[y].length&&rows[y][x]!=="."&&rows[y][x]!==" ";}
  for(var y=0;y<H;y++){
    var off=Math.floor((W-rows[y].length)/2);
    for(var x=0;x<rows[y].length;x++){
      var ch=rows[y][x]; if(ch==="."||ch===" ")continue;
      var col=pal[ch]||"#ffffff";
      var edge=!(filled(x-1,y)&&filled(x+1,y)&&filled(x,y-1)&&filled(x,y+1));
      for(var d=0;d<depth;d++){
        if(d!==1&&edge&&depth>1)continue;   /* bevel silhouette edges */
        var f=d===depth-1?1.12:(d===0?0.68:0.94);
        if(edge)f*=1.06;
        vox.push([x+off-(W-1)/2,(H-1-y)-(H-1)/2,d-(depth-1)/2,shade(col,f),1,ch]);
      }
    }
  }
  return vox;
}
(function starTopper(){
  var pal=Object.assign({},BASE_PAL);
  var vox=voxelFromRows(MODELS.star.rows,pal,3);
  var g=new THREE.Group();
  var mesh=instancedVoxels(vox,g);
  mesh.material=new THREE.MeshLambertMaterial({color:0xffffff,emissive:0x664400});
  g.scale.setScalar(0.52); g.position.y=TREE.topY+6.0;
  g.name="topper"; treeGroup.add(g);
})();
var starGlowMat=new THREE.SpriteMaterial({map:glowTex,color:0xffd98a,transparent:true,
  opacity:0.34,depthWrite:false,blending:THREE.AdditiveBlending});
var starGlow=new THREE.Sprite(starGlowMat);
starGlow.scale.setScalar(10); starGlow.position.y=TREE.topY+6.0; starGlow.renderOrder=5;
treeGroup.add(starGlow);

/* ---- twinkling string lights (3 phase groups) ---- */
var lightGroups=[];
(function stringLights(){
  var cols=["#ff3f31","#f98cc7","#c4dd68","#0dc681","#ffd60a","#ffffff"];
  var tex=glowTex;
  for(var gI=0;gI<3;gI++){
    var pos=[],col=[],r=rng(700+gI);
    for(var i=0;i<64;i++){
      var t=(i+gI/3)/64, y=TREE.baseY+2+t*(TREE.topY-TREE.baseY-3);
      var ang=t*Math.PI*2*5.2+gI*0.7, rad=radiusAt(y)+0.9;
      pos.push(Math.cos(ang)*rad,y,Math.sin(ang)*rad);
      _c.set(cols[(r()*cols.length)|0]); col.push(_c.r,_c.g,_c.b);
    }
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
    var mat=new THREE.PointsMaterial({size:2.5,map:tex,vertexColors:true,transparent:true,
      depthWrite:false,blending:THREE.AdditiveBlending,sizeAttenuation:true});
    var pts=new THREE.Points(geo,mat); pts.renderOrder=5;
    treeGroup.add(pts); lightGroups.push(mat);
  }
})();

/* ---- snowy ground, gifts, base baubles ---- */
var groundGroup=new THREE.Group(); world.add(groundGroup);
(function ground(){
  var disc=new THREE.Mesh(new THREE.CylinderGeometry(24,26,2.2,40),
    new THREE.MeshLambertMaterial({color:0xeaf6ff}));
  disc.position.y=-1.1; disc.name="snowDisc"; disc.receiveShadow=true; groundGroup.add(disc);
  var rim=new THREE.Mesh(new THREE.CylinderGeometry(26,27.5,1.4,40),
    new THREE.MeshLambertMaterial({color:0xcfe8fa}));
  rim.position.y=-2.4; rim.name="snowDisc"; groundGroup.add(rim);
  var shadow=new THREE.Mesh(new THREE.CircleGeometry(19,36),
    new THREE.MeshBasicMaterial({color:0x5f9fc4,transparent:true,opacity:0.30,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2; shadow.position.y=0.06; shadow.name="snowDisc"; groundGroup.add(shadow);
  var vox=[],r=rng(42);
  for(var i=0;i<130;i++){
    var a=r()*Math.PI*2, d=15+r()*11;
    vox.push([Math.cos(a)*d,0.4,Math.sin(a)*d,shade("#ffffff",0.9+r()*0.1),0.7+r()*0.9]);
  }
  instancedVoxels(vox,groundGroup);
})();


/* ---- web-only snowy terrain: full voxel snowfield around the tree.
   Wide stepped drifts, little flowers, grass tufts, mini pines and
   stones. Hidden in AR (applyWorld), where the tree keeps only its
   compact disc + gifts so floor placement stays clean. ---- */
var webTerrain=new THREE.Group(); world.add(webTerrain);
(function buildTerrain(){
  var vox=[], r=rng(20261216);
  function layers(x,z){
    var d=Math.sqrt(x*x+z*z);
    if(d<30) return 0;
    var drift=Math.sin(x*0.09+1.7)*0.5+Math.cos(z*0.11)*0.5+Math.sin((x-z)*0.06)*0.5;
    var edge=Math.min(1,(d-30)/26), v=drift*edge;
    return v>0.72?2:(v>0.24?1:0);
  }
  function surfaceY(x,z){ return layers(x,z)*1.3; }
  /* snow tiles out to r=78, bluer with distance for depth */
  var near=["#ffffff","#f4fbff","#eaf6ff","#ffffff"], far=["#e3f2fc","#d3ecfa","#c7e6f7","#eaf6ff"];
  for(var x=-78;x<=78;x+=2.2)for(var z=-78;z<=78;z+=2.2){
    var d=Math.sqrt(x*x+z*z);
    if(d>78||d<24) continue;
    var jx=x+(r()-0.5)*0.5, jz=z+(r()-0.5)*0.5, L=layers(jx,jz);
    var cols=d>58?far:near, col=cols[(r()*cols.length)|0];
    vox.push([jx,-0.95+L*1.3,jz,shade(col,0.96+r()*0.06),1.98]);
    if(L===2) vox.push([jx,-0.95+1.3,jz,shade("#d3ecfa",0.95+r()*0.05),1.98]); /* support step */
  }
  function scatter(minD,maxD){
    var a=r()*Math.PI*2, d=minD+r()*(maxD-minD);
    return [Math.cos(a)*d,Math.sin(a)*d];
  }
  /* little flowers: stem, leaf, petal cross around a yellow centre */
  var petalCols=["#f98cc7","#ff3f31","#c4dd68","#ffffff","#f98cc7","#ffb703"];
  for(var i=0;i<110;i++){
    var fp=scatter(29,66), fx=fp[0], fz=fp[1], fy=surfaceY(fx,fz);
    var pc=petalCols[(r()*petalCols.length)|0], fs=0.85+r()*0.5;
    vox.push([fx,fy+0.35,fz,"#0a9e68",0.42*fs]);
    vox.push([fx,fy+0.85,fz,"#0dc681",0.42*fs]);
    vox.push([fx+0.45*fs,fy+0.55,fz,"#c4dd68",0.5*fs]);
    var hy=fy+1.35*fs;
    vox.push([fx,hy,fz,"#ffd60a",0.58*fs]);
    [[0.62,0],[-0.62,0],[0,0.62],[0,-0.62]].forEach(function(o){
      vox.push([fx+o[0]*fs,hy,fz+o[1]*fs,pc,0.62*fs]);
    });
    vox.push([fx,hy+0.5*fs,fz,shade(pc,1.15),0.45*fs]);
  }
  /* grass tufts poking through the snow */
  var grassCols=["#0dc681","#0a9e68","#c4dd68","#35d194"];
  for(var g=0;g<170;g++){
    var gp=scatter(28,72), gx=gp[0], gz=gp[1], gy=surfaceY(gx,gz);
    var blades=3+((r()*3)|0);
    for(var b=0;b<blades;b++){
      var bx=gx+(r()-0.5)*1.1, bz=gz+(r()-0.5)*1.1, bh=0.7+r()*0.9;
      vox.push([bx,gy+bh*0.5,bz,grassCols[(r()*grassCols.length)|0],0.4]);
      vox.push([bx+(r()-0.5)*0.4,gy+bh+0.3,bz+(r()-0.5)*0.4,grassCols[(r()*grassCols.length)|0],0.34]);
    }
  }
  /* mini voxel pines around the back and sides for depth */
  var pineGreens=["#07784e","#0a9e68","#089a63","#0dc681"];
  for(var tI=0;tI<14;tI++){
    var tp=scatter(56,76), tx=tp[0], tz=tp[1], ty=surfaceY(tx,tz);
    var ts=0.9+r()*0.7;
    vox.push([tx,ty+0.8*ts,tz,"#8a5a33",1.1*ts]);
    vox.push([tx,ty+1.9*ts,tz,"#6b4226",0.95*ts]);
    var tiers=[[3.4,3.2],[2.6,5.2],[1.8,7.2],[1.0,9.0]];
    tiers.forEach(function(tier){
      var rad=tier[0]*ts, yy=ty+tier[1]*ts, step=1.55*ts;
      for(var px=-rad;px<=rad;px+=step)for(var pz=-rad;pz<=rad;pz+=step){
        var pd=Math.sqrt(px*px+pz*pz);
        if(pd>rad) continue;
        var col=pineGreens[(r()*pineGreens.length)|0];
        if(pd>rad-1.2*ts&&r()<0.35) col="#ffffff";       /* snowy rim */
        vox.push([tx+px,yy,tz+pz,shade(col,0.85+r()*0.3),1.5*ts]);
      }
    });
    vox.push([tx,ty+10.4*ts,tz,"#ffffff",0.8*ts]);
  }
  /* stones */
  for(var st=0;st<42;st++){
    var sp=scatter(30,74), sx=sp[0], sz=sp[1], sy=surfaceY(sx,sz);
    var ss=0.8+r()*1.1;
    vox.push([sx,sy+ss*0.4,sz,shade("#9db8c9",0.85+r()*0.3),ss]);
    if(r()<0.6) vox.push([sx+ss*0.8,sy+ss*0.25,sz+(r()-0.5)*ss,shade("#b7cddd",0.85+r()*0.3),ss*0.65]);
  }
  var mesh=instancedVoxels(vox,webTerrain);
  mesh.castShadow=false;   /* terrain receives the tree's shadow, casts none */
})();

/* ---- far backdrop: snowfield stretching to a Nordic town ring.
   Colourful facades (palette hues, desaturated for distance), steep
   snow-capped roofs, warm windows, one church spire, streets with
   lamps, pine forest and low snow mountains, all softened by fog.
   The town rings the tree so it stays behind it from every orbit
   angle, low enough never to steal focus. Everything lives in
   webTerrain, so AR keeps only the tree; fog is normal-mode only
   (applyWorld). Two instanced meshes total: matte boxes + warm
   window/lamp glows. ---- */
var backdropFog=new THREE.Fog(0xe7eaf2,152,367);   /* cream-blue haze, matches sky horizon */
var townTwinkleMats=[], townSparkleMats=[];
scene.fog=backdropFog;
var finlandGroup=new THREE.Group(); webTerrain.add(finlandGroup);
(function buildBackdrop(){
  var r=rng(20261218);
  var boxes=[], glows=[];
  function box(list,x,y,z,w,h,d,rot,color){list.push([x,y,z,w,h,d,rot||0,color]);}
  function localBox(list,cx,cz,rot,lx,ly,lz,w,h,d,color){
    var c=Math.cos(rot),s=Math.sin(rot);
    box(list,cx+lx*c+lz*s,ly,cz-lx*s+lz*c,w,h,d,rot,color);
  }
  function angDiff(a,b){return Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));}
  var avenues=[0.15,1.05,1.95,2.85,3.75,4.65,5.55];
  function nearAvenue(th,pad){
    for(var i=0;i<avenues.length;i++)if(angDiff(th,avenues[i])<pad)return true;
    return false;
  }

  /* snowfield disc to the horizon + coarse voxel tiles bridging
     the detailed terrain (r=78) out under the town */
  var disc=new THREE.Mesh(new THREE.CircleGeometry(360,64),
    new THREE.MeshLambertMaterial({color:0xe6f2fa}));
  disc.rotation.x=-Math.PI/2; disc.position.y=-0.55;
  webTerrain.add(disc);
  var tileCols=["#eef7fd","#e3f2fc","#d9edf9","#eaf6ff"], tiles=[];
  for(var tx=-152;tx<=152;tx+=6.8)for(var tz=-152;tz<=152;tz+=6.8){
    var td=Math.sqrt(tx*tx+tz*tz);
    if(td>152||td<79)continue;
    var jx=tx+(r()-0.5)*1.4, jz=tz+(r()-0.5)*1.4;
    var lift=r()<0.16?0.85:0;
    tiles.push([jx,-2.45+lift,jz,shade(tileCols[(r()*tileCols.length)|0],0.96+r()*0.05),6.4]);
  }
  var tileMesh=instancedVoxels(tiles,webTerrain);
  tileMesh.castShadow=false; tileMesh.receiveShadow=false;

  /* ring road + radial avenues of packed snow */
  var ring=new THREE.Mesh(new THREE.RingGeometry(96,104,80),
    new THREE.MeshLambertMaterial({color:0xb7cfdf}));
  ring.rotation.x=-Math.PI/2; ring.position.y=0.03;
  finlandGroup.add(ring);
  avenues.forEach(function(th){
    box(boxes,Math.cos(th)*112,0.02,Math.sin(th)*112,8.5,0.22,86,
      Math.PI/2-th,"#aecadd");
  });

  /* ---- Finnish Christmas town. Facades extend the reference
     palette (pink #F98CC7 / red #FF3F31 / lime #C4DD68 / emerald
     #0DC681 / cream #F4F0E4) into coral, berry, mint, deep pine,
     cream-yellow and a sky echo — no foreign hues. Houses stagger
     hard: 1-3 floors, narrow-tall next to wide-low, steep gable or
     hip roofs facing both ways, dormers, chimneys with smoke,
     corner turrets. Every facade is dressed: sagging string lights
     along the eave, garlands, a wreath on the door, window candles
     and star lamps, a mini tree or gifts by the step. ---- */
  var bodies=["#f28bbd","#f49ac6","#e85a4f","#d94f43","#f4f0e4","#eecf7e",
              "#bcd96a","#6fc9a5","#1fae7f","#86c4e6","#f2ab7d","#e9e4d2"];
  var roofs=["#a63a3a","#175c43","#8e4a63","#5b7d94","#9a5a44","#c2452f"];
  var doorCols=["#175c43","#a63a3a","#8e4a63","#0b6e4f"];
  var trim="#f7f2e2", berry="#c22f24", pineMid="#0a8a5f";
  var bulbCols=["#ffd98a","#f98cc7","#ff3f31","#c4dd68","#0dc681","#fff3c4"];
  var twA=[],twB=[],twFlip=0, glowWin=[], glowLamp=[];
  function wpos(cx,cz,rot,lx,ly,lz){
    var c=Math.cos(rot),s=Math.sin(rot);
    return [cx+lx*c+lz*s,ly,cz-lx*s+lz*c];
  }
  function bulb(cx,cz,rot,lx,ly,lz,s){
    twFlip^=1;
    localBox(twFlip?twA:twB,cx,cz,rot,lx,ly,lz,s,s,s,bulbCols[(r()*bulbCols.length)|0]);
  }
  /* sagging string of bulbs across a facade span */
  function stringFront(cx,cz,rot,x0,x1,y,z,swags,s){
    var n=Math.max(6,Math.round((x1-x0)/1.15));
    for(var i=0;i<=n;i++){
      var t=i/n, fr=(t*swags)%1;
      bulb(cx,cz,rot,x0+(x1-x0)*t,y-Math.sin(fr*Math.PI)*0.6,z,s||0.42);
    }
  }
  /* green garland swag with berries */
  function garlandFront(cx,cz,rot,x0,x1,y,z,swags){
    var n=Math.max(6,Math.round((x1-x0)/0.85));
    for(var i=0;i<=n;i++){
      var t=i/n, fr=(t*swags)%1, gy=y-Math.sin(fr*Math.PI)*0.7;
      localBox(boxes,cx,cz,rot,x0+(x1-x0)*t,gy,z,0.55,0.55,0.4,shade(pineMid,0.85+r()*0.35));
      if(i%3===1) localBox(boxes,cx,cz,rot,x0+(x1-x0)*t,gy-0.35,z+0.1,0.32,0.32,0.32,berry);
    }
  }
  function wreath(cx,cz,rot,lx,ly,lz,R){
    for(var k=0;k<10;k++){
      var a=k/10*Math.PI*2;
      localBox(boxes,cx,cz,rot,lx+Math.cos(a)*R,ly+Math.sin(a)*R,lz,0.55,0.55,0.42,
        shade(pineMid,0.85+r()*0.35));
      if(k%3===0) localBox(boxes,cx,cz,rot,lx+Math.cos(a)*(R+0.15),ly+Math.sin(a)*(R+0.15),lz+0.25,
        0.3,0.3,0.3,berry);
    }
    localBox(boxes,cx,cz,rot,lx-0.35,ly-R-0.25,lz+0.2,0.55,0.4,0.35,"#f98cc7");
    localBox(boxes,cx,cz,rot,lx+0.35,ly-R-0.25,lz+0.2,0.55,0.4,0.35,"#f98cc7");
  }
  function windowUnit(cx,cz,rot,lx,ly,d){
    var z=d/2;
    localBox(boxes,cx,cz,rot,lx,ly,z+0.14,1.8,2.35,0.3,trim);             /* frame */
    var lit=r()<0.82;
    var glass=lit?["#ffd98a","#fff3c4","#ffd98a","#ffe3ee"][(r()*4)|0]:"#47617a";
    localBox(lit?glows:boxes,cx,cz,rot,lx,ly,z+0.3,1.45,2.0,0.22,glass);
    localBox(boxes,cx,cz,rot,lx,ly,z+0.42,0.16,1.78,0.1,"#5b4636");       /* mullions */
    localBox(boxes,cx,cz,rot,lx,ly,z+0.42,1.28,0.16,0.1,"#5b4636");
    localBox(boxes,cx,cz,rot,lx,ly-1.18,z+0.3,1.85,0.3,0.6,"#ffffff");   /* snowy sill */
    if(lit&&r()<0.4){                                                      /* halo sample */
      var wp=wpos(cx,cz,rot,lx,ly,z+0.8); wp.push("#ffcf8a"); glowWin.push(wp);
    }
    var kind=r();
    if(lit&&kind<0.28){                                                    /* candle in window */
      localBox(glows,cx,cz,rot,lx,ly-0.55,z+0.48,0.3,0.62,0.18,"#fff3c4");
      localBox(glows,cx,cz,rot,lx,ly-0.12,z+0.48,0.22,0.34,0.18,"#ffb703");
    }else if(lit&&kind<0.46){                                              /* star lamp */
      localBox(glows,cx,cz,rot,lx,ly+0.25,z+0.48,0.85,0.3,0.18,"#ffe9a8");
      localBox(glows,cx,cz,rot,lx,ly+0.25,z+0.48,0.3,0.95,0.18,"#ffe9a8");
    }else if(kind<0.72){                                                   /* lights round frame */
      for(var i=0;i<4;i++){
        bulb(cx,cz,rot,lx-0.95+i*0.63,ly+1.22,z+0.35,0.34);
        bulb(cx,cz,rot,lx-0.95+i*0.63,ly-1.35,z+0.35,0.34);
      }
      bulb(cx,cz,rot,lx-0.98,ly,z+0.35,0.34);
      bulb(cx,cz,rot,lx+0.98,ly,z+0.35,0.34);
    }
  }
  function miniTree(cx,cz,rot,lx,lz,s){
    localBox(boxes,cx,cz,rot,lx,0.5*s,lz,0.7*s,1*s,0.7*s,"#6b4226");
    var tiers=[[3.2,1.9],[2.4,3.3],[1.6,4.6]];
    tiers.forEach(function(tier){
      localBox(boxes,cx,cz,rot,lx,tier[1]*s,lz,tier[0]*s,1.7*s,tier[0]*s,
        shade(pineMid,0.85+r()*0.35));
    });
    localBox(glows,cx,cz,rot,lx,5.7*s,lz,0.55*s,0.55*s,0.55*s,"#ffd60a");
    for(var i=0;i<7;i++){
      var a=r()*Math.PI*2, ty=(1.6+r()*3.2)*s, tr=(2.6-ty/s*0.32)*s;
      bulb(cx,cz,rot,lx+Math.cos(a)*tr,ty,lz+Math.sin(a)*tr,0.34);
    }
  }
  function doorGifts(cx,cz,rot,lx,lz){
    var cols=["#ff3f31","#0dc681","#f98cc7","#c4dd68"];
    for(var i=0;i<3;i++){
      var gw=1.1+r()*0.9, gh=0.9+r()*0.8, gx=lx+(r()-0.5)*1.6, gz=lz+(r()-0.5)*0.8;
      var c=cols[(r()*cols.length)|0];
      localBox(boxes,cx,cz,rot,gx,gh/2,gz,gw,gh,gw,c);
      localBox(boxes,cx,cz,rot,gx,gh+0.12,gz,gw+0.18,0.24,gw+0.18,shade(c,1.15));
      localBox(boxes,cx,cz,rot,gx,gh/2,gz,0.34,gh+0.3,gw+0.2,trim);
    }
  }
  function house(cx,cz,rot,body,roof,floors){
    var w=floors===1?11+r()*6.5:(floors===2?9.5+r()*6:8.5+r()*4.2);
    if(r()<0.12)w=7.4+r()*1.6;                                   /* narrow tower house */
    var d=8.8+r()*5.2, floorH=4.1+r()*0.7, h=floors*floorH+(r()<0.3?1.6:0);
    var baseY=h+0.4;
    box(boxes,cx,0.45,cz,w+0.9,0.9,d+0.9,rot,shade(body,0.62));  /* plinth AO */
    box(boxes,cx,h/2+0.4,cz,w,h,d,rot,body);
    /* corner boards + floor bands read as timber framing */
    [-1,1].forEach(function(sx){[-1,1].forEach(function(sz){
      localBox(boxes,cx,cz,rot,sx*(w/2-0.05),h/2+0.4,sz*(d/2-0.05),0.55,h,0.55,trim);
    });});
    for(var f=1;f<floors;f++)
      box(boxes,cx,0.4+f*floorH,cz,w+0.26,0.34,d+0.26,rot,shade(trim,0.94));
    localBox(boxes,cx,cz,rot,0,baseY-0.35,0,w+0.3,0.7,d+0.3,shade(body,0.7)); /* eave AO */
    /* steep stepped roof: gable either way, sometimes hipped */
    var ridgeX=r()<0.6, hip=r()<0.16;
    var span=ridgeX?d:w, along=ridgeX?w:d;
    var layers=4+((r()*4)|0), roofH=span*(0.5+r()*0.22), rh=roofH/layers;
    box(boxes,cx,baseY+0.22,cz,w+2.1,0.45,d+2.1,rot,"#ffffff");  /* snow-loaded eave */
    for(var i=0;i<layers;i++){
      var t=layers===1?1:i/(layers-1);
      var cross=(span+1.9)*(1-t*0.86), lng=(along+1.9)*(hip?(1-t*0.72):(1-t*0.1));
      var ly=baseY+0.4+rh*(i+0.5);
      var col=i>=layers-1?"#ffffff":(i===layers-2&&r()<0.6?"#f4fbff":shade(roof,0.86+0.22*t));
      box(boxes,cx,ly,cz,ridgeX?lng:cross,rh+0.16,ridgeX?cross:lng,rot,col);
      if(!hip){                                                   /* gable infill */
        [-1,1].forEach(function(e){
          if(ridgeX) localBox(boxes,cx,cz,rot,e*(w/2-0.1),ly,0,0.5,rh+0.1,cross*0.9,shade(body,0.92));
          else localBox(boxes,cx,cz,rot,0,ly,e*(d/2-0.1),cross*0.9,rh+0.1,0.5,shade(body,0.92));
        });
      }
      if(i>0&&i<layers-1&&r()<0.4){                               /* snow patch on slope */
        var px=(r()-0.5)*(ridgeX?w*0.6:cross*0.5);
        localBox(boxes,cx,cz,rot,ridgeX?px:cross*0.28,ly+rh*0.3,
          ridgeX?cross*0.3:d*0.28,2.2+r()*2,0.3,1.1,"#ffffff");
      }
    }
    var ridgeY=baseY+0.4+roofH;
    if(!ridgeX&&!hip){                                            /* attic window in gable */
      localBox(boxes,cx,cz,rot,0,baseY+roofH*0.42,d/2+0.18,1.15,1.15,0.3,trim);
      localBox(glows,cx,cz,rot,0,baseY+roofH*0.42,d/2+0.34,0.85,0.85,0.2,"#ffd98a");
      for(var gi=0;gi<=6;gi++){                                   /* bulbs up the gable */
        var gt=gi/6;
        bulb(cx,cz,rot,-(w/2+0.7)*(1-gt),baseY+0.3+roofH*gt,d/2+0.75,0.4);
        bulb(cx,cz,rot,(w/2+0.7)*(1-gt),baseY+0.3+roofH*gt,d/2+0.75,0.4);
      }
    }
    /* dormers on the front slope */
    if(ridgeX&&floors>=2&&r()<0.6){
      var dn=r()<0.4?2:1;
      for(var di=0;di<dn;di++){
        var dx=dn===1?(r()-0.5)*w*0.3:(di===0?-w*0.26:w*0.26);
        var dy=baseY+roofH*0.34, dz=d/2-0.4;
        localBox(boxes,cx,cz,rot,dx,dy,dz,2.1,2.6,2.2,shade(body,1.04));
        localBox(boxes,cx,cz,rot,dx,dy+1.55,dz,2.7,0.55,2.7,shade(roof,0.95));
        localBox(boxes,cx,cz,rot,dx,dy+1.95,dz,1.9,0.4,1.9,"#ffffff");
        localBox(glows,cx,cz,rot,dx,dy+0.15,dz+1.16,1.15,1.6,0.22,"#ffd98a");
        localBox(boxes,cx,cz,rot,dx,dy+0.15,dz+1.3,0.14,1.6,0.1,"#5b4636");
      }
    }
    /* chimneys, some smoking */
    var chn=r()<0.25?2:1;
    for(var ci=0;ci<chn;ci++){
      var chx=(r()-0.5)*w*0.55, chz=(r()-0.5)*d*0.3, chTop=ridgeY+1+r()*1.6;
      localBox(boxes,cx,cz,rot,chx,(baseY+chTop)/2,chz,1.35,chTop-baseY,1.35,"#9a5a44");
      localBox(boxes,cx,cz,rot,chx,chTop+0.22,chz,1.75,0.45,1.75,"#ffffff");
      if(r()<0.55)for(var si=0;si<3;si++)
        localBox(boxes,cx,cz,rot,chx+si*0.85,chTop+1.1+si*1.15,chz-si*0.3,
          1+si*0.55,0.85+si*0.4,1+si*0.55,"#eef6fb");
    }
    /* corner turret with spire */
    if(r()<0.15){
      var tx=(r()<0.5?-1:1)*(w/2-0.6), tz=d/2-0.6, th=h+3.5+r()*3;
      localBox(boxes,cx,cz,rot,tx,th/2,tz,3.4,th,3.4,shade(body,1.05));
      localBox(boxes,cx,cz,rot,tx,th+0.25,tz,4.1,0.5,4.1,"#ffffff");
      for(var spi=0;spi<4;spi++){
        var st=spi/3, sw2=3.9*(1-st*0.78);
        localBox(boxes,cx,cz,rot,tx,th+0.5+1.05*(spi+0.5),tz,sw2,1.15,sw2,
          spi===3?"#ffffff":shade(roof,0.9+0.18*st));
      }
      localBox(glows,cx,cz,rot,tx,th+5.1,tz,0.5,0.9,0.5,"#ffd60a");
      localBox(glows,cx,cz,rot,tx,th-2.2,tz+1.78,0.95,1.5,0.22,"#ffd98a");
      stringFront(cx,cz,rot,tx-1.9,tx+1.9,th-0.4,tz+1.95,1,0.36);
    }
    /* door, wreath, lantern, step */
    var doorX=(r()<0.5?-1:1)*w*0.26, doorC=doorCols[(r()*doorCols.length)|0];
    localBox(boxes,cx,cz,rot,doorX,2.35,d/2+0.14,2.5,4.7,0.3,trim);
    localBox(boxes,cx,cz,rot,doorX,2.25,d/2+0.3,2.05,4.5,0.26,doorC);
    localBox(glows,cx,cz,rot,doorX,3.9,d/2+0.46,0.9,0.9,0.16,"#fff3c4");
    wreath(cx,cz,rot,doorX,2.7,d/2+0.55,0.78);
    localBox(boxes,cx,cz,rot,doorX,0.28,d/2+1.1,3.2,0.55,2.1,shade(body,0.66));
    localBox(boxes,cx,cz,rot,doorX,0.62,d/2+1.1,3.3,0.22,2.2,"#ffffff");
    var lanX=doorX+(doorX<0?-1.9:1.9);
    localBox(boxes,cx,cz,rot,lanX,3.6,d/2+0.35,0.62,0.85,0.5,"#3d4a55");
    localBox(glows,cx,cz,rot,lanX,3.6,d/2+0.55,0.42,0.6,0.3,"#ffd98a");
    var lp=wpos(cx,cz,rot,lanX,3.6,d/2+1); lp.push("#ffcf8a"); glowWin.push(lp);
    garlandFront(cx,cz,rot,doorX-1.9,doorX+1.9,5.15,d/2+0.45,1);
    /* windows per floor, skipping the door bay on the ground floor */
    var colsN=w>11.5?4:(w>8.5?3:2);
    for(var fl=0;fl<floors;fl++){
      var wy=0.4+fl*floorH+floorH*0.56;
      for(var cn=0;cn<colsN;cn++){
        var wx=colsN===1?0:-w*0.36+cn*(w*0.72/(colsN-1));
        if(fl===0&&Math.abs(wx-doorX)<2.1)continue;
        windowUnit(cx,cz,rot,wx,wy,d);
      }
    }
    /* side windows (simple lit panes) */
    [-1,1].forEach(function(side){
      for(var fl2=0;fl2<floors;fl2++){
        if(r()<0.3)continue;
        var sz2=(r()-0.5)*d*0.4;
        localBox(boxes,cx,cz,rot,side*(w/2+0.14),0.4+fl2*floorH+floorH*0.56,sz2,
          0.3,1.9,1.45,trim);
        localBox(glows,cx,cz,rot,side*(w/2+0.3),0.4+fl2*floorH+floorH*0.56,sz2,
          0.22,1.6,1.15,"#ffd98a");
      }
    });
    /* the dressing: eave string lights + garland, tree or gifts */
    stringFront(cx,cz,rot,-w/2-0.6,w/2+0.6,baseY-0.15,d/2+0.85,Math.max(2,Math.round(w/4.5)),0.52);
    if(r()<0.65)garlandFront(cx,cz,rot,-w/2+0.4,w/2-0.4,baseY-1.5,d/2+0.4,Math.max(2,Math.round(w/5)));
    if(floors>1&&r()<0.5)stringFront(cx,cz,rot,-w/2+0.3,w/2-0.3,0.4+floorH-0.2,d/2+0.5,Math.max(2,Math.round(w/5)),0.38);
    var treeX=doorX<0?w/2-1.6:-w/2+1.6;
    if(r()<0.58)miniTree(cx,cz,rot,treeX,d/2+2.1,0.85+r()*0.4);
    else doorGifts(cx,cz,rot,treeX,d/2+1.9);
    if(r()<0.4)doorGifts(cx,cz,rot,-treeX*0.8,d/2+1.8);
  }
  function townRow(rad,step,offset,skipP){
    var prevFloors=0;
    for(var th=offset;th<Math.PI*2+offset;th+=step){
      if(nearAvenue(th,0.055)||r()<skipP)continue;
      if(angDiff(th,3.55)<0.15&&rad>130)continue;   /* church plot */
      var rr=rad+(r()-0.5)*10;
      var cx=Math.cos(th)*rr, cz=Math.sin(th)*rr;
      var rot=-th-Math.PI/2+(r()-0.5)*0.08;          /* face the tree */
      var pick=r(), floors=pick<0.18?1:(pick<0.62?2:3);
      if(floors===prevFloors&&r()<0.7)floors=floors===3?1:floors+1;  /* stagger neighbours */
      prevFloors=floors;
      house(cx,cz,rot,bodies[(r()*bodies.length)|0],roofs[(r()*roofs.length)|0],floors);
    }
  }
  townRow(112,0.155,0.03,0.08);
  townRow(138,0.14,0.10,0.14);

  /* church with spire, back-left of the opening view, dressed too */
  (function church(){
    var th=3.55, rad=144, cx=Math.cos(th)*rad, cz=Math.sin(th)*rad;
    var rot=-th-Math.PI/2, cream="#f4f0e4", roof="#175c43";
    box(boxes,cx,0.6,cz,16,1.2,25,rot,shade(cream,0.66));
    box(boxes,cx,6.4,cz,14,12,23,rot,cream);                       /* nave */
    box(boxes,cx,12.15,cz,15.9,0.5,24.9,rot,"#ffffff");            /* snowy eave */
    for(var i=0;i<5;i++){
      var t=i/4;
      box(boxes,cx,12.4+1.9*(i+0.5),cz,15.6*(1-t*0.8),2.05,
        24.6*(1-t*0.12),rot,i===4?"#ffffff":shade(roof,0.86+0.22*t));
    }
    [-7,0,7].forEach(function(lz){
      [-1,1].forEach(function(side){
        localBox(boxes,cx,cz,rot,side*7.1,6.8,lz,0.3,5.9,2.2,trim);
        localBox(glows,cx,cz,rot,side*7.28,6.8,lz,0.24,5.4,1.7,"#ffd98a");
        localBox(glows,cx,cz,rot,side*7.3,9.9,lz,0.2,0.8,0.8,"#fff3c4");
      });
    });
    /* string lights along both nave eaves (local z span) */
    [-1,1].forEach(function(side){
      for(var i2=0;i2<=16;i2++){
        var t2=i2/16, fr=(t2*4)%1;
        bulb(cx,cz,rot,side*7.6,11.7-Math.sin(fr*Math.PI)*0.6,-11+22*t2,0.44);
      }
    });
    var tx2=cx+Math.sin(rot)*13.5, tz2=cz+Math.cos(rot)*13.5;
    box(boxes,tx2,15,tz2,7.5,30,7.5,rot,cream);
    box(boxes,tx2,0.6,tz2,8.4,1.2,8.4,rot,shade(cream,0.66));
    localBox(boxes,cx,cz,rot,0,21,17.2,2.4,5.7,0.3,trim);
    localBox(glows,cx,cz,rot,0,21,17.4,1.9,5.2,0.32,"#fff3c4");
    localBox(boxes,cx,cz,rot,0,12,17.2,2.2,4.7,0.3,trim);
    localBox(glows,cx,cz,rot,0,12,17.4,1.7,4.2,0.32,"#ffd98a");
    localBox(boxes,cx,cz,rot,0,2.8,17.3,3.1,5.9,0.3,trim);
    localBox(boxes,cx,cz,rot,0,2.8,17.45,2.6,5.6,0.3,"#175c43");
    wreath(cx,cz,rot,0,3.4,17.75,0.95);
    stringFront(cx,cz,rot,-3.6,3.6,8.6,17.6,2,0.42);
    miniTree(cx,cz,rot,-5.6,16.5,1.15);
    miniTree(cx,cz,rot,5.6,16.5,1.0);
    for(var s=0;s<5;s++){
      var st=s/4, sw=9.2*(1-st*0.82);
      box(boxes,tx2,30+2.1*(s+0.5),tz2,sw,2.25,sw,rot,
        s===4?"#ffffff":shade(roof,0.85+0.25*st));
    }
    box(glows,tx2,41.6,tz2,0.55,3.4,0.55,rot,"#ffd60a");           /* cross */
    box(glows,tx2,42.2,tz2,2.1,0.55,0.55,rot,"#ffd60a");
    glowLamp.push([tx2,42,tz2,"#ffd98a"]);
  })();

  /* street lamps round the ring road, each wearing a wreath */
  for(var li=0;li<28;li++){
    var lth=li/28*Math.PI*2+0.06;
    var lx=Math.cos(lth)*106, lz=Math.sin(lth)*106;
    var lrot=-lth-Math.PI/2;
    box(boxes,lx,2.6,lz,0.42,5.2,0.42,0,"#23403a");
    box(glows,lx,5.6,lz,1.05,1.05,1.05,0,"#ffd98a");
    box(boxes,lx,6.35,lz,1.5,0.4,1.5,0,"#23403a");
    box(boxes,lx,6.62,lz,1.6,0.22,1.6,0,"#ffffff");
    wreath(lx,lz,lrot,0,3.9,0.45,0.85);
    glowLamp.push([lx,5.6,lz,"#ffcf8a"]);
  }

  /* pine forest between and behind the houses; some are dressed */
  function pine(cx,cz,s){
    var rot=r()*Math.PI;
    box(boxes,cx,1.1*s,cz,0.9*s,2.2*s,0.9*s,rot,"#6b4226");
    var greens=["#0a7a55","#0dc681","#07784e","#12b578"];
    var tiers=[[5.4,3.4],[4.1,5.6],[2.7,7.7]];
    tiers.forEach(function(tier,ti){
      box(boxes,cx,tier[1]*s,cz,tier[0]*s,2.9*s,tier[0]*s,rot,
        shade(greens[(r()*greens.length)|0],(0.78+ti*0.14)*(0.9+r()*0.2)));
    });
    box(boxes,cx,9.5*s,cz,1.5*s,1.1*s,1.5*s,rot,"#ffffff");
    if(r()<0.32){
      localBox(glows,cx,cz,rot,0,10.5*s,0,0.6*s,0.6*s,0.6*s,"#ffd60a");
      for(var i=0;i<8;i++){
        var a=r()*Math.PI*2, ty=(2.6+r()*5.6)*s, tr=(3.4-ty/s*0.3)*s;
        bulb(cx,cz,rot,Math.cos(a)*tr,ty,Math.sin(a)*tr,0.4);
      }
    }
  }
  for(var pi=0;pi<105;pi++){
    var pth=r()*Math.PI*2, prad=128+r()*68;
    if(prad<162&&nearAvenue(pth,0.045))continue;
    pine(Math.cos(pth)*prad,Math.sin(pth)*prad,1.05+r()*0.9);
  }

  /* low snow mountains on the horizon, pink alpenglow band */
  for(var mi=0;mi<10;mi++){
    var mth=mi/10*Math.PI*2+(r()-0.5)*0.3, mrad=228+r()*48;
    var mx=Math.cos(mth)*mrad, mz=Math.sin(mth)*mrad;
    var mw=85+r()*50, mh=26+r()*19, md=58+r()*30, mrot=r()*Math.PI;
    for(var ml=0;ml<5;ml++){
      var mt=ml/4;
      box(boxes,mx,(mh/5)*(ml+0.5)-1,mz,mw*(1-mt*0.7),mh/5+0.4,
        md*(1-mt*0.7),mrot,ml===4?"#ffffff":(ml===2?"#f2d3e2":shade("#c3dcee",0.94+0.1*mt)));
    }
  }

  function instancedBoxes(list,mat){
    var mesh=new THREE.InstancedMesh(cubeGeo,mat,list.length);
    var q=new THREE.Quaternion(),e=new THREE.Euler(),
        v=new THREE.Vector3(),sv=new THREE.Vector3();
    list.forEach(function(b,i){
      e.set(0,b[6],0); q.setFromEuler(e);
      v.set(b[0],b[1],b[2]); sv.set(b[3]/0.94,b[4]/0.94,b[5]/0.94);
      _m.compose(v,q,sv);
      mesh.setMatrixAt(i,_m); mesh.setColorAt(i,_c.set(b[7]));
    });
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.castShadow=false; mesh.receiveShadow=false; mesh.frustumCulled=false;
    finlandGroup.add(mesh);
    return mesh;
  }
  instancedBoxes(boxes,new THREE.MeshLambertMaterial({color:0xffffff}));
  instancedBoxes(glows,new THREE.MeshBasicMaterial({color:0xffffff}));
  /* string-light bulbs in two phase groups, gently twinkling */
  var twMatA=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.95});
  var twMatB=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:0.8});
  instancedBoxes(twA,twMatA);
  instancedBoxes(twB,twMatB);
  townTwinkleMats=[twMatA,twMatB];
  /* halo sprites = cheap bloom for lamps, windows, church cross */
  function glowPoints(list,size,opacity){
    if(!list.length)return;
    var pos=[],col=[];
    list.forEach(function(pt){
      pos.push(pt[0],pt[1],pt[2]); _c.set(pt[3]); col.push(_c.r,_c.g,_c.b);
    });
    var geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute("color",new THREE.Float32BufferAttribute(col,3));
    var mat=new THREE.PointsMaterial({size:size,map:glowTex,vertexColors:true,
      transparent:true,opacity:opacity*0.55,depthWrite:false,
      blending:THREE.AdditiveBlending,sizeAttenuation:true});
    var pts=new THREE.Points(geo,mat);
    pts.renderOrder=4; pts.frustumCulled=false; finlandGroup.add(pts);
  }
  glowPoints(glowLamp,gfxPhone?7:9,0.38);
  if(!gfxPhone)glowPoints(glowWin,5.5,0.22);
  /* snow sparkle: tiny glints across the field, two twinkle phases */
  for(var sg=0;sg<2;sg++){
    var sp2=[],sc2=[],sn=gfxPhone?110:230;
    for(var si2=0;si2<sn;si2++){
      var sa=r()*Math.PI*2, sd=27+Math.pow(r(),0.7)*128;
      sp2.push(Math.cos(sa)*sd,0.3+r()*0.7,Math.sin(sa)*sd);
      _c.set(r()<0.25?"#ffe3ee":"#ffffff"); sc2.push(_c.r,_c.g,_c.b);
    }
    var sgeo=new THREE.BufferGeometry();
    sgeo.setAttribute("position",new THREE.Float32BufferAttribute(sp2,3));
    sgeo.setAttribute("color",new THREE.Float32BufferAttribute(sc2,3));
    var smat=new THREE.PointsMaterial({size:1.5,map:glowTex,vertexColors:true,
      transparent:true,opacity:0.45,depthWrite:false,
      blending:THREE.AdditiveBlending,sizeAttenuation:true});
    var spts=new THREE.Points(sgeo,smat);
    spts.renderOrder=3; spts.frustumCulled=false; webTerrain.add(spts);
    townSparkleMats.push(smat);
  }
})();

/* ---- Fixed daytime sky ----
   Sun disc + a soft rainbow arc (smooth shader light, deliberately
   NOT pixel), high in the sky. Both live in skyGroup, so AR never
   shows them; depth-tested, so the town and mountains occlude
   their lower edges like real sky light. The rainbow's crest sits
   near the top of the default framing and every geometry edge
   (feet, inner/outer rims) fades smoothly to fully transparent
   in the shader, so tilting, zooming or orbiting never reveals
   a hard cut or seam line where the bow ends. The gallery page
   mirrors this sky in CSS; skyCss feeds the story-photo backdrop. */
var skyGroup=new THREE.Group(); scene.add(skyGroup);
var skyCss={top:"#6ba3ec",mid:"#c0d9f6",horizon:"#f8eed8"};
var SKY_BACK=Math.PI+0.55;   /* backdrop direction at default azimuth */
/* sun: flat disc with a soft halo, late-morning high */
(function sunDisc(){
  var g=new THREE.Group();
  var disc=new THREE.Mesh(new THREE.CircleGeometry(13,28),
    new THREE.MeshBasicMaterial({color:0xfff3c4,transparent:true,opacity:1,
      depthWrite:false,fog:false}));
  var halo=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xfff3c4,
    transparent:true,opacity:0.5,depthWrite:false,fog:false}));
  halo.scale.setScalar(95);
  disc.renderOrder=2; halo.renderOrder=2;   /* sun over the rainbow */
  g.add(halo); g.add(disc);
  g.position.set(0.229,0.867,0.443).normalize().multiplyScalar(300);
  g.lookAt(0,30,0);
  skyGroup.add(g);
})();

function rainbowBow(inner,outer,base,flip){
  var geo=new THREE.RingGeometry(inner,outer,96,1,
    Math.PI*0.06,Math.PI*0.88);
  var mat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,
    uniforms:{uStrength:{value:base},uInner:{value:inner},
      uOuter:{value:outer},uFlip:{value:flip}},
    vertexShader:"varying vec2 vP; void main(){ vP=position.xy;"+
      " gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader:[
      "varying vec2 vP;",
      "uniform float uStrength; uniform float uInner;",
      "uniform float uOuter; uniform float uFlip;",
      "void main(){",
      " float t=clamp((length(vP)-uInner)/(uOuter-uInner),0.0,1.0);",
      " float tt=mix(t,1.0-t,uFlip);",
      " vec3 col=vec3(0.62,0.42,0.95);",
      " col=mix(col,vec3(0.30,0.55,1.0),smoothstep(0.08,0.30,tt));",
      " col=mix(col,vec3(0.25,0.85,0.55),smoothstep(0.30,0.50,tt));",
      " col=mix(col,vec3(1.0,0.90,0.35),smoothstep(0.50,0.68,tt));",
      " col=mix(col,vec3(1.0,0.58,0.25),smoothstep(0.68,0.84,tt));",
      " col=mix(col,vec3(1.0,0.32,0.30),smoothstep(0.84,0.98,tt));",
      /* inner/outer rims ease to exactly 0 at the ring boundary */
      " float band=smoothstep(0.0,0.22,t)*smoothstep(1.0,0.78,t);",
      " float ang=atan(vP.y,vP.x);",
      /* feet melt into the horizon haze and reach exactly 0 at
         the ring's angular ends (0.19 / 2.95 rad), so no cut
         edge ever shows against sky, town or mountains */
      " float ends=smoothstep(0.1885,0.90,ang)",
      "   *smoothstep(2.9531,2.24,ang);",
      " gl_FragColor=vec4(col,band*ends*uStrength);",
      "}"].join("\n")});
  var mesh=new THREE.Mesh(geo,mat);
  var th=SKY_BACK+0.10;   /* crest just left of the tree star, raised high */
  mesh.position.set(Math.sin(th)*272,-34,Math.cos(th)*272);
  mesh.lookAt(0,-34,0);
  mesh.renderOrder=1; mesh.frustumCulled=false;
  skyGroup.add(mesh);
  return mesh;
}
rainbowBow(92,112,0.58,0);        /* primary bow */
rainbowBow(118,128,0.16,1);       /* faint secondary, colours reversed */

/* ---- AR grounding: soft pixel-stepped contact shadow + real shadow catcher.
   The blob grounds the tree on the real floor in both AR paths; in WebXR a
   ShadowMaterial plane also catches the directional light's real shadow. ---- */
var arContactShadow=(function(){
  var c=document.createElement("canvas");c.width=c.height=128;
  var x=c.getContext("2d");
  /* stepped rings (pixel-art appropriate) instead of a smooth blur */
  var rings=[[62,0.10],[54,0.14],[45,0.18],[36,0.24],[27,0.30],[18,0.34]];
  rings.forEach(function(rg){
    x.fillStyle="rgba(6,24,16,"+rg[1]+")";
    x.beginPath();x.arc(64,64,rg[0],0,Math.PI*2);x.fill();
  });
  var tex=new THREE.CanvasTexture(c);
  var m=new THREE.Mesh(new THREE.PlaneGeometry(52,52),
    new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.y=0.05;m.renderOrder=1;m.visible=false;
  groundGroup.add(m);
  return m;
})();
var xrShadowCatcher=new THREE.Mesh(new THREE.PlaneGeometry(90,90),
  new THREE.ShadowMaterial({opacity:0.34}));
xrShadowCatcher.rotation.x=-Math.PI/2;xrShadowCatcher.position.y=0.09;
xrShadowCatcher.receiveShadow=true;xrShadowCatcher.visible=false;
groundGroup.add(xrShadowCatcher);
function giftBox(w,h,d,body,ribbon){
  var g=new THREE.Group();
  var mat=function(c){return new THREE.MeshLambertMaterial({color:c});};
  var skirt=new THREE.Mesh(new THREE.BoxGeometry(w+0.9,0.22,d+0.9),mat(shade(body,0.52)));
  skirt.position.y=0.11; g.add(skirt);              /* contact AO where gift meets snow */
  var box=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat(body)); box.position.y=h/2; g.add(box);
  var lidShade=new THREE.Mesh(new THREE.BoxGeometry(w+0.25,0.35,d+0.25),mat(shade(body,0.74)));
  lidShade.position.y=h-0.1; g.add(lidShade);       /* AO line under the lid */
  var lid=new THREE.Mesh(new THREE.BoxGeometry(w+0.7,1.1,d+0.7),mat(shade(body,1.14))); lid.position.y=h+0.4; g.add(lid);
  var r1=new THREE.Mesh(new THREE.BoxGeometry(1.5,h+1.2,d+0.85),mat(ribbon)); r1.position.y=h/2+0.3; g.add(r1);
  var r2=new THREE.Mesh(new THREE.BoxGeometry(w+0.85,h+1.2,1.5),mat(ribbon)); r2.position.y=h/2+0.3; g.add(r2);
  var bow=new THREE.InstancedMesh(cubeGeo,voxelMat,5);
  [[-1.1,0,0],[1.1,0,0],[0,0.9,0],[-0.6,0.7,0.6],[0.6,0.7,-0.6]].forEach(function(p,i){
    _m.makeScale(1.15,1.15,1.15);_m.setPosition(p[0],h+1.6+p[1],p[2]);
    bow.setMatrixAt(i,_m);bow.setColorAt(i,_c.set(ribbon));
  });
  bow.castShadow=true;
  g.traverse(function(m){if(m.isMesh){m.castShadow=true;m.receiveShadow=true;}});
  g.add(bow);
  return g;
}
(function gifts(){
  var specs=[
    [13,7,10,"#ff3f31","#c4dd68",-15,10,0.5],[11,9,9,"#0dc681","#f98cc7",15,9,-0.4],
    [9,6,9,"#f98cc7","#f4f0e4",-11,15,0.9],[8,8,8,"#c4dd68","#ff3f31",12,14,0.3],
    [12,6,9,"#f4f0e4","#ff3f31",2,18,-0.2],[7,7,7,"#ff3f31","#f98cc7",-18,3,0.7],
    [8,5,8,"#0dc681","#c4dd68",18,2,-0.8],[6,6,6,"#f98cc7","#ffffff",-6,18,0.2],
    [7,5,7,"#c4dd68","#0dc681",8,17,1.1],[6,9,6,"#ff3f31","#f4f0e4",-17,-6,0.4],
    [9,6,7,"#f98cc7","#0dc681",17,-7,-0.5],[6,5,6,"#0dc681","#ff3f31",0,-19,0.6]
  ];
  specs.forEach(function(s){
    var g=giftBox(s[0]*0.62,s[1]*0.62,s[2]*0.62,s[3],s[4]);
    g.position.set(s[5],0,s[6]); g.rotation.y=s[7];
    groundGroup.add(g);
  });
})();

/* ---- falling 3D pixel-art snowflakes: voxel plus/star clusters ---- */
var FLAKES=reducedMotion?36:64, flakeData=[], snowMesh=null;
var FLAKE_OFFSETS=[[0,0,0,1],[1,0,0,.72],[-1,0,0,.72],[0,1,0,.72],[0,-1,0,.72],[0,0,1,.6],[0,0,-1,.6],
  [0.72,0.72,0,.48],[-0.72,0.72,0,.48],[0.72,-0.72,0,.48],[-0.72,-0.72,0,.48]];
(function snow(){
  var r=rng(99), cols=["#ffffff","#ffffff","#eaf6ff","#d3ecfa","#ffffff"];
  snowMesh=new THREE.InstancedMesh(cubeGeo,new THREE.MeshBasicMaterial({color:0xffffff}),
    FLAKES*FLAKE_OFFSETS.length);
  snowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  snowMesh.castShadow=false; snowMesh.receiveShadow=false;
  for(var i=0;i<FLAKES;i++){
    flakeData.push({x:(r()-0.5)*95,y:r()*70,z:(r()-0.5)*95,vel:2.0+r()*3.2,
      phase:r()*Math.PI*2,spin:(r()-0.5)*1.7,size:0.24+r()*0.22});
    for(var j=0;j<FLAKE_OFFSETS.length;j++)
      snowMesh.setColorAt(i*FLAKE_OFFSETS.length+j,_c.set(cols[(r()*cols.length)|0]));
  }
  if(snowMesh.instanceColor)snowMesh.instanceColor.needsUpdate=true;
  snowMesh.frustumCulled=false;
  world.add(snowMesh);
})();
var _q=new THREE.Quaternion(),_e=new THREE.Euler(),_v=new THREE.Vector3(),_sv=new THREE.Vector3();
function updateSnow(dt,t){
  var fall=reducedMotion?0.35:1, idx=0;
  for(var i=0;i<flakeData.length;i++){
    var f=flakeData[i];
    f.y-=f.vel*dt*fall;
    f.x+=Math.sin(t*0.8+f.phase)*dt*1.3*fall;
    if(f.y<-1){f.y=70;f.x=(Math.random()-0.5)*95;f.z=(Math.random()-0.5)*95;}
    _e.set(t*f.spin+f.phase,t*f.spin*0.7+f.phase,Math.sin(t*0.6+f.phase)*0.5);
    _q.setFromEuler(_e);
    for(var j=0;j<FLAKE_OFFSETS.length;j++){
      var o=FLAKE_OFFSETS[j];
      _v.set(o[0],o[1],o[2]).multiplyScalar(f.size*1.7).applyQuaternion(_q);
      _v.x+=f.x;_v.y+=f.y;_v.z+=f.z;
      _sv.setScalar(f.size*o[3]*1.15);
      _m.compose(_v,_q,_sv);
      snowMesh.setMatrixAt(idx++,_m);
    }
  }
  snowMesh.instanceMatrix.needsUpdate=true;
}

/* ---- falling pixel-art candies in the sky: wrapped candy + lollipop
   (never candy canes), voxel-built like the ornaments and coloured
   from the interface palette. Sparse and slow so the tree stays the
   focus; normal sky only — hidden in AR (applyWorld) so the real
   room stays uncluttered. One shared geometry + material, one voxel
   list per colourway, each candy a small InstancedMesh in a group
   that falls, sways and gently turns. ---- */
var CANDY_WRAPPED=[
"BB...AABAA...BB",
"BBB.AAABAAA.BBB",
".BBAAAABAAAABB.",
"..BAAWABAAAAB..",
".BBAAAABAAAABB.",
"BBB.AAABAAA.BBB",
"BB...AABAA...BB"];
var CANDY_LOLLIPOP=[
"...AAAAA...",
".AAAAAAAAA.",
"AAWBBBBBAAA",
"AABBBBBBBAA",
"AABBAAABBAA",
"AABAAAAABAA",
"AABAAAAABAA",
"AABBAAABBAA",
"AABBBBBBBAA",
"AAABBBBBAAA",
".AAAAAAAAA.",
"...AAAAA...",
".....W.....",
".....W.....",
".....W....."];
var CANDY_VARIANTS=[
  {rows:CANDY_WRAPPED, pal:{A:"#f98cc7",B:"#f4f0e4",W:"#ffffff"},scale:0.24},
  {rows:CANDY_WRAPPED, pal:{A:"#ff3f31",B:"#f98cc7",W:"#ffffff"},scale:0.24},
  {rows:CANDY_WRAPPED, pal:{A:"#0dc681",B:"#c4dd68",W:"#ffffff"},scale:0.24},
  {rows:CANDY_LOLLIPOP,pal:{A:"#ff3f31",B:"#f4f0e4",W:"#ffffff"},scale:0.23},
  {rows:CANDY_LOLLIPOP,pal:{A:"#f98cc7",B:"#c4dd68",W:"#ffffff"},scale:0.23},
  {rows:CANDY_LOLLIPOP,pal:{A:"#c4dd68",B:"#0dc681",W:"#ffffff"},scale:0.23}
];
var candyGroup=new THREE.Group(); world.add(candyGroup);
var candyData=[];
(function candies(){
  var r=rng(20261217);
  var mat=new THREE.MeshLambertMaterial({color:0xffffff});
  var variantVox=CANDY_VARIANTS.map(function(v){return voxelFromRows(v.rows,v.pal,3);});
  var count=reducedMotion?8:13;
  for(var i=0;i<count;i++){
    var vi=i%CANDY_VARIANTS.length, v=CANDY_VARIANTS[vi], vox=variantVox[vi];
    var mesh=new THREE.InstancedMesh(cubeGeo,mat,vox.length);
    for(var j=0;j<vox.length;j++){
      _m.makeScale(1,1,1); _m.setPosition(vox[j][0],vox[j][1],vox[j][2]);
      mesh.setMatrixAt(j,_m); mesh.setColorAt(j,_c.set(vox[j][3]));
    }
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.castShadow=false; mesh.receiveShadow=false; mesh.frustumCulled=false;
    var g=new THREE.Group(); g.add(mesh);
    g.scale.setScalar(v.scale*(0.9+r()*0.24));
    candyGroup.add(g);
    /* ring around the tree, clear of the branches and gifts */
    var ang=r()*Math.PI*2, rad=25+r()*27;
    candyData.push({g:g,x:Math.cos(ang)*rad,z:Math.sin(ang)*rad,
      y:2+r()*66,vel:0.85+r()*0.75,phase:r()*Math.PI*2,
      tilt:(r()-0.5)*0.55,spin:0.38+r()*0.3});
  }
})();
function updateCandies(dt,t){
  var fall=reducedMotion?0.35:1, sway=reducedMotion?0.3:1;
  for(var i=0;i<candyData.length;i++){
    var c=candyData[i];
    c.y-=c.vel*dt*fall;
    if(c.y<2){            /* recycle just above the snowfield, never sink in */
      c.y=70;
      var ang=Math.random()*Math.PI*2, rad=25+Math.random()*27;
      c.x=Math.cos(ang)*rad; c.z=Math.sin(ang)*rad;
    }
    c.g.position.set(c.x+Math.sin(t*0.45+c.phase)*1.6*sway,c.y,c.z);
    c.g.rotation.set(Math.sin(t*0.5+c.phase*1.3)*0.22*sway,
      Math.sin(t*c.spin+c.phase)*0.6*sway,
      c.tilt+Math.sin(t*0.65+c.phase)*0.16*sway);
  }
}

/* ================================================================
   Ornaments: slots spiralling over the cone, fly-in animation
   ================================================================ */
var SLOTS=[];
(function makeSlots(){
  var N=150, raw=[];
  for(var i=0;i<N;i++){
    var t=i/(N-1);
    var y=TREE.baseY+3.5+t*(TREE.topY-TREE.baseY-6);
    var ang=i*2.39996; /* golden angle */
    var rad=radiusAt(y)+2.3;
    raw.push({pos:new THREE.Vector3(Math.cos(ang)*rad,y,Math.sin(ang)*rad),ang:ang,y:y});
  }
  /* interleave so early ornaments spread over the whole tree */
  for(var j=0;j<N;j++) SLOTS.push(raw[(j*53)%N]);
})();
/* Every ornament instance gets its own look: the seed mixes the answer,
   the nickname and a per-instance uid saved with the entry, so the same
   word hung twice still differs — accent pair, hue shift, front pattern,
   accessory, size and tilt — yet reloads looking exactly like itself. */
function buildOrnament(entry){
  var type=entry.type;
  var seed=(typeof entry.seed==="number"&&isFinite(entry.seed))
    ?entry.seed>>>0
    :hashStr([entry.answer,entry.name,entry.uid||entry.ts||"",type].join("|"));
  var r=rng(seed);
  var acc=ACCENTS[(r()*ACCENTS.length)|0].slice();
  if(r()<0.5) acc.reverse();
  var gen=generateOrnamentVoxel(entry,seed,acc);
  var pal=gen.palette, rows=gen.rows;
  var vox=voxelFromRows(rows,pal,3);
  var H=rows.length,W=0,i;
  for(i=0;i<H;i++)W=Math.max(W,rows[i].length);
  var topY=(H-1)/2, sideX=(W-1)/2;

  /* gentle per-instance hue / lightness shift (eyes & whites stay put) */
  var hueShift=(r()-0.5)*0.09, lightShift=(r()-0.5)*0.10;
  vox.forEach(function(v){
    if(v[5]==="K"||v[5]==="E"||v[5]==="W")return;
    _c.set(v[3]); _c.offsetHSL(hueShift,0,lightShift);
    v[3]="#"+_c.getHexString();
  });

  /* front-face pattern: dots / stripes / confetti */
  var pattern=(gen.source==="glyph"||gen.source==="emoji")?-1:(r()*4)|0, phase=(r()*3)|0;
  var confetti=[acc[0],acc[1],"#f98cc7","#c4dd68","#ff3f31","#ffffff"];
  vox.forEach(function(v){
    if(v[2]!==1||v[5]==="K"||v[5]==="E")return;      /* front layer, keep eyes */
    if(pattern===0){ if(r()<0.06) v[3]=acc[1]; }
    else if(pattern===1){
      if(((Math.round(v[1])+phase)%3+3)%3===0){ _c.set(v[3]).lerp(new THREE.Color(acc[1]),0.32); v[3]="#"+_c.getHexString(); }
    }else if(pattern===2){
      if(((Math.round(v[0])+phase)%3+3)%3===0){ _c.set(v[3]).lerp(new THREE.Color(acc[0]),0.32); v[3]="#"+_c.getHexString(); }
    }else if(r()<0.04){ v[3]=confetti[(r()*confetti.length)|0]; }
  });

  /* one accessory, chosen per instance */
  var accKind=6, flip=r()<0.5?-1:1; /* accessories only from parsed answer, never random */
  function add(x,y,z,col,s){vox.push([x,y,z,col,s||0.8]);}
  if(accKind===0){                                    /* bow, top corner */
    var bx=flip*(sideX-0.6),by=topY+0.4;
    add(bx-0.9,by,1.2,acc[0]);add(bx+0.9,by,1.2,acc[0]);
    add(bx-0.55,by+0.65,1.2,acc[1],0.7);add(bx+0.55,by+0.65,1.2,acc[1],0.7);
    add(bx,by+0.15,1.45,"#ffd60a",0.65);
  }else if(accKind===1){                              /* mini hat */
    var hx=flip*sideX*0.45;
    add(hx-1,topY+0.7,0.6,acc[0]);add(hx,topY+0.7,0.6,acc[0]);add(hx+1,topY+0.7,0.6,acc[0]);
    add(hx-0.5,topY+1.5,0.6,acc[0]);add(hx+0.5,topY+1.5,0.6,acc[0]);
    add(hx,topY+1.5,1.25,acc[1],0.6);add(hx,topY+2.3,0.6,"#ffffff",0.7);
  }else if(accKind===2){                              /* star pin */
    var px=flip*sideX*0.55,py=-topY*0.45;
    add(px,py,1.7,"#ffd60a",0.85);add(px,py+0.8,1.7,"#ffd60a",0.6);
    add(px,py-0.8,1.7,"#ffd60a",0.6);add(px-0.8,py,1.7,"#ffd60a",0.6);
    add(px+0.8,py,1.7,"#ffd60a",0.6);
  }else if(accKind===3){                              /* scarf with a tail */
    var sy=-topY*0.15,half=Math.max(2,Math.round(sideX*0.75));
    for(i=-half;i<=half;i++) add(i,sy,1.55,((i+half)%2)?acc[0]:acc[1],0.85);
    add(flip*half,sy-0.9,1.55,acc[0],0.85);add(flip*half,sy-1.8,1.55,acc[1],0.85);
  }else if(accKind===4){                              /* side puffs / earmuffs */
    var ey=topY*0.45;
    [-1,1].forEach(function(sgn){
      add(sgn*(sideX+0.5),ey,0.8,acc[0],0.95);
      add(sgn*(sideX+0.5),ey+0.85,0.8,acc[1],0.7);
      add(sgn*(sideX+0.5),ey-0.85,0.8,acc[1],0.7);
    });
  }else if(accKind===5){                              /* crown spikes */
    for(i=-2;i<=2;i++) add(i*1.15,topY+0.75+((i%2===0)?0.45:0),0.6,
      i===0?"#ffd60a":acc[0],0.75);
  }

  /* ---- size normalization: every source (compositional, emoji-voxel,
     glyph, saved entries) lands at the same apparent size. Scale from
     the FILLED bounding box, not the row grid: geometric-mean target
     keeps dense square emoji silhouettes from outweighing sparser
     hand-drawn models, and a max-dimension cap keeps very tall/wide
     silhouettes (icicle, sleigh, gloves) from sprawling. Only a small
     per-instance variation and explicit 巨大/迷你 words move it. ---- */
  var minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9;
  for(var ry=0;ry<H;ry++){
    var roff=Math.floor((W-rows[ry].length)/2);
    for(var rx=0;rx<rows[ry].length;rx++){
      var rch=rows[ry][rx]; if(rch==="."||rch===" ")continue;
      var vx=rx+roff-(W-1)/2, vy=(H-1-ry)-(H-1)/2;
      if(vx<minX)minX=vx; if(vx>maxX)maxX=vx;
      if(vy<minY)minY=vy; if(vy>maxY)maxY=vy;
    }
  }
  if(maxX<minX){minX=maxX=minY=maxY=0;}
  var fillW=maxX-minX+1, fillH=maxY-minY+1;
  var cx=(minX+maxX)/2, cy=(minY+maxY)/2;             /* filled centre */
  var s=Math.min(5.9/Math.sqrt(fillW*fillH),6.8/Math.max(fillW,fillH))*
        (0.96+r()*0.08)*(gen.scaleMul||1);

  /* hanger loop + string, tinted per instance, sized in WORLD units
     (divided by s) so the string is the same length and thickness on
     a fine-grid emoji ornament as on a chunky compositional one, and
     always starts just above the model's filled top, centred on it */
  var hang=r()<0.5?"#ffb703":acc[0], hangScale=0.52/s;
  vox.push([cx,maxY+0.55/s,0,hang,hangScale],
           [cx,maxY+1.15/s,0,shade(hang,0.8),hangScale],
           [cx,maxY+1.75/s,0,hang,hangScale]);
  var pivot=fillH/2*s+1.9;                            /* world: centre -> string top */
  var g=new THREE.Group();                            /* pivot at the hanger */
  var inner=new THREE.Group();
  inner.position.set(-cx,-cy-pivot/s,0);              /* filled centre hangs at the slot */
  g.add(inner);
  instancedVoxels(vox,inner);
  var hit=new THREE.Mesh(new THREE.SphereGeometry(4.3/s,10,8),
    new THREE.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,colorWrite:false}));
  hit.name="ornHit"; hit.position.set(cx,cy,0); inner.add(hit);
  g.scale.setScalar(s);
  g.userData.baseScale=s;
  g.userData.center=[cx,cy];
  g.userData.hit=hit; g.userData.inner=inner;
  g.userData.pivot=pivot;
  g.userData.tilt=(r()-0.5)*0.17;                     /* slight hanging tilt */
  return g;
}
var ornaments=[];   /* {group, slot, phase, fly:{...}|null} */
var sparkles=[];
function burst(pos,colorHex){
  var n=26,posArr=new Float32Array(n*3),vel=[];
  for(var i=0;i<n;i++){
    posArr[i*3]=pos.x;posArr[i*3+1]=pos.y;posArr[i*3+2]=pos.z;
    var a=Math.random()*Math.PI*2,e=(Math.random()-0.3)*1.6,sp=7+Math.random()*9;
    vel.push([Math.cos(a)*Math.cos(e)*sp,Math.sin(e)*sp+4,Math.sin(a)*Math.cos(e)*sp]);
  }
  var geo=new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.BufferAttribute(posArr,3));
  var mat=new THREE.PointsMaterial({color:colorHex,size:1.5,transparent:true,opacity:1,depthWrite:false});
  var pts=new THREE.Points(geo,mat); pts.renderOrder=8;
  treeGroup.add(pts);
  sparkles.push({pts:pts,vel:vel,life:0});
}
function placeOrnament(entry,animate){
  var idx=ornaments.length;
  /* slot_index 存進資料庫後，每台裝置都掛在同一個位置；
     本機舊裝飾沒有 slotIndex，就照掛上的順序排 */
  var slotIdx=(typeof entry.slotIndex==="number"&&isFinite(entry.slotIndex)
      &&entry.slotIndex>=0)?Math.floor(entry.slotIndex):idx;
  entry.slotIndex=slotIdx;
  var slot=SLOTS[slotIdx%SLOTS.length];
  /* 兩個人同時掛到同一個 slot（或超過 150 個繞第二圈）時，
     依 seed 錯開一點，不要完全重疊 */
  var dup=0;
  ornaments.forEach(function(o){if(o.entry.slotIndex===slotIdx)dup++;});
  if(dup>0||slotIdx>=SLOTS.length){
    var angOff=dup*0.38+Math.floor(slotIdx/SLOTS.length)*0.21;
    var base=slot.pos.clone();
    var cos=Math.cos(angOff),sin=Math.sin(angOff);
    var px=base.x*cos+base.z*sin, pz=-base.x*sin+base.z*cos;
    slot={pos:new THREE.Vector3(px,base.y,pz),ang:slot.ang+angOff,y:slot.y};
  }
  var g=buildOrnament(entry);
  var jitter=(slotIdx>=SLOTS.length)?(Math.sin(slotIdx*12.9)*1.6):0;
  if(dup>0)jitter+=(dup%3-1)*1.5;
  var target=slot.pos.clone(); target.y+=jitter;
  g.position.copy(target); g.position.y+=g.userData.pivot;
  g.rotation.y=-slot.ang+Math.PI/2;
  g.rotation.x=0.10;
  g.rotation.z=g.userData.tilt||0;
  ornamentLayer.add(g);
  var rec={group:g,slot:slot,target:target,phase:Math.random()*Math.PI*2,
           amp:0.15+Math.random()*0.09,               /* ~9-14 degrees */
           speed:1.35+Math.random()*0.65,
           baseRotY:g.rotation.y,tilt:g.userData.tilt||0,fly:null,entry:entry};
  g.userData.hit.userData.rec=rec;
  /* soft warm glow marking the ornament being viewed (clicked or
     just hung): a small halo hugging the ornament, faded in/out by
     the animation loop, never a big ring around it */
  var glowMat=new THREE.SpriteMaterial({map:glowTex,color:0xffe3a3,
    transparent:true,opacity:0,depthWrite:false,
    blending:THREE.AdditiveBlending});
  var glow=new THREE.Sprite(glowMat);
  glow.scale.setScalar(8.6/g.userData.baseScale);
  glow.position.set(g.userData.center[0],g.userData.center[1],2.1);
  glow.renderOrder=6; glow.visible=false;
  g.userData.inner.add(glow);
  rec.glow=glow; rec.glowMat=glowMat;
  ornaments.push(rec);
  if(animate&&!reducedMotion){
    /* start big, in front of the camera, arc onto the tree */
    var start=new THREE.Vector3(0,34,58);
    treeGroup.worldToLocal(start);
    rec.fly={t:0,from:start,to:g.position.clone()};
    g.position.copy(start);
  }else if(animate){
    burst(target,0xf98cc7);
    focusOnOrnament(rec);   /* reduced motion: snap to face it */
  }
  return rec;
}

/* base baubles so the tree is never bare */
(function baubles(){
  var cols=["#ff3f31","#f98cc7","#c4dd68","#0dc681","#f4f0e4","#ffd60a","#ff3f31","#f98cc7"];
  var vox=[],r=rng(1234);
  for(var i=0;i<34;i++){
    var t=r(),y=TREE.baseY+2.5+t*(TREE.topY-TREE.baseY-4);
    var ang=r()*Math.PI*2,rad=radiusAt(y)+0.8;
    var cx=Math.cos(ang)*rad,cz=Math.sin(ang)*rad,col=cols[(r()*cols.length)|0];
    var s=0.48+r()*0.3;
    [[0,0,0],[s,0,0],[-s,0,0],[0,s,0],[0,-s,0],[0,0,s],[0,0,-s]].forEach(function(o,k){
      vox.push([cx+o[0],y+o[1],cz+o[2],shade(col,k===3?1.35:1),s*1.7]);
    });
  }
  instancedVoxels(vox,treeGroup);
})();

var DEFAULT_BLESSING=T("defaultBlessing");
/* 種子裝飾和建表 SQL 裡的 3 筆一致（同 id / seed / slot），
   共享模式載入資料庫版本時靠 id 去重，不會掛兩次 */
var SEEDS=[
  {name:"Kiki",answer:"flower",type:"flower",starter:true,starterKey:"flower",
   uid:"00000000-0000-4000-8000-000000000001",seed:1676522857,slotIndex:0,locale:"en",
   blessing:"May something beautiful bloom for you this Christmas."},
  {name:"Kiki",answer:"mulled wine",type:"mulledwine",starter:true,starterKey:"mulledwine",
   uid:"00000000-0000-4000-8000-000000000002",seed:3195217810,slotIndex:1,locale:"en",
   blessing:"Stay warm, stay cozy, and cheers to you!"},
  {name:"Kiki",answer:"snowman",type:"snowman",starter:true,starterKey:"snowman",
   uid:"00000000-0000-4000-8000-000000000003",seed:4175575151,slotIndex:2,locale:"en",
   blessing:"Wishing you a soft, snowy, happy Christmas!"}
];
var state=OrnamentStore.loadLocal();
OrnamentStore.attach(state);
/* older saves have no uid: give each a stable one so its look survives reload */
var migrated=false;
state.mine.forEach(function(en,i){
  if(!en.uid){en.uid="legacy-"+(en.ts||i)+"-"+hashStr(en.name+"|"+en.answer+"|"+i);migrated=true;}
  if(!en.clientId){en.clientId=OrnamentStore.deviceId;migrated=true;}
  /* re-resolve every saved ornament against today's pipeline, stored
     for good: glyph fallbacks upgrade to emoji-voxel (a 章魚 hung as
     a fish becomes an octopus), and answers that have since gained a
     compositional model (聖誕帽, 彩球, 蝴蝶結, 棒棒糖, Christmas
     tree…) upgrade from glyph/emoji to that model. Whichever layer
     names the subject most specifically (longest keyword) wins, with
     compositional winning ties — the same rule as a fresh hang. */
  var em2=matchEmoji(en.answer||"");
  var comp2=matchModelLen(en.answer||"");
  if(comp2&&(!em2||comp2.len>=em2.len)){
    if(en.type!==comp2.type||en.emoji){
      en.type=comp2.type;delete en.emoji;delete en.emojiLabel;migrated=true;
    }
  }else if(em2&&en.type!=="emoji"){
    en.type="emoji";en.emoji=em2.emoji;en.emojiLabel=em2.label;migrated=true;
  }
  /* seed 固定下來，之後上傳 Supabase、在別台裝置重建都長一樣 */
  if(typeof en.seed!=="number"||!isFinite(en.seed)){
    en.seed=hashStr([en.answer,en.name,en.uid||en.ts||"",en.type].join("|"));
    migrated=true;
  }
});
if(migrated)OrnamentStore.saveLocal();
function newUid(){return newUuid();} /* 同時是 Supabase 那一列的 id */
var allEntries=SEEDS.concat(state.mine);
allEntries.forEach(function(en){placeOrnament(en,false);});

var $=function(id){return document.getElementById(id);};
var tickerEl=$("ticker");
var MODEL_ZH={snowman:"雪人",gingerbread:"薑餅人",reindeer:"麋鹿",santa:"聖誕老人",
star:"星星",gift:"禮物",cat:"貓",dog:"狗",coffee:"咖啡",cake:"蛋糕",bell:"鈴鐺",
heart:"愛心",snowflake:"雪花",stocking:"聖誕襪",candycane:"拐杖糖",candy:"糖果",
lollipop:"棒棒糖",santahat:"聖誕帽",bauble:"彩球",bow:"蝴蝶結",wreath:"聖誕花圈",
icicle:"冰柱",holly:"冬青",mistletoe:"槲寄生",nutcracker:"胡桃鉗",sleigh:"雪橇",
minitree:"聖誕樹",angel:"小天使",penguin:"企鵝",cocoa:"熱可可",poinsettia:"聖誕紅",
flower:"花",mulledwine:"熱紅酒",gingerhouse:"薑餅屋",candle:"蠟燭",sweater:"毛衣",
scarf:"圍巾",gloves:"手套",turkey:"火雞",cookie:"餅乾",strawberry:"草莓",
apple:"蘋果",orange:"橘子",milktea:"奶茶",beer:"啤酒",champagne:"香檳",
guitar:"吉他",piano:"鋼琴",camera:"相機",book:"書",rabbit:"兔子",bear:"熊",
polarbear:"北極熊",moon:"月亮",rainbow:"彩虹",cloud:"雲",diamond:"鑽石",
crown:"皇冠",popcorn:"爆米花",airplane:"飛機",sprout:"嫩芽",paw:"爪印",
mountain:"山",cupcake:"杯子蛋糕",torii:"鳥居",unicorn:"獨角獸",rocket:"火箭",
dove:"白鴿",homeheart:"家與愛心",church:"教堂",house:"小屋",car:"汽車",
train:"火車",sun:"太陽",musicnote:"音符",person:"小人",fish:"魚",bird:"小鳥",
butterfly:"蝴蝶",frog:"青蛙",pig:"豬",icecream:"冰淇淋",donut:"甜甜圈",
pizza:"披薩",teacup:"熱茶",mushroom:"蘑菇",cactus:"仙人掌",umbrella:"雨傘",
clock:"時鐘"};
var EMOJI_ZH=null;
function emojiZhLabel(entry){
  if(!EMOJI_ZH){EMOJI_ZH={};
    EMOJI_MAP.forEach(function(m){
      if(EMOJI_ZH[m[1]])return;
      for(var i=0;i<m[0].length;i++)
        if(/[\u4e00-\u9fff]/.test(m[0][i])){EMOJI_ZH[m[1]]=m[0][i];break;}
    });
    EMOJI_ZH["🎄"]="聖誕樹";EMOJI_ZH["🌳"]="大樹";EMOJI_ZH["☀️"]="太陽";
  }
  return (entry.emoji&&EMOJI_ZH[entry.emoji])||entry.emojiLabel;
}
/* Kiki's starter ornaments get Chinese display copy in zh mode;
   visitors' own answers/wishes always show exactly as written */
var SEED_ZH={
  "flower":{answer:"花",blessing:"願這個聖誕，有美好的事為你綻放。"},
  "mulledwine":{answer:"熱紅酒",blessing:"暖暖的、舒舒服服的，乾杯！"},
  "snowman":{answer:"雪人",blessing:"祝你有個下雪的、軟綿綿的快樂聖誕！"}
};
function dispAnswer(en){
  return (LANG==="zh"&&en.starter&&SEED_ZH[en.starterKey])?SEED_ZH[en.starterKey].answer:en.answer;
}
function dispBlessing(en){
  var b=en.blessing||"";
  if(!b||b===STR.en.defaultBlessing||b===STR.zh.defaultBlessing)
    return T("defaultBlessing");
  if(LANG==="zh"&&en.starter&&SEED_ZH[en.starterKey])return SEED_ZH[en.starterKey].blessing;
  return b;
}
function typeLabel(type,entry){
  if(entry&&entry.emojiLabel)
    return LANG==="zh"?emojiZhLabel(entry):entry.emojiLabel;
  if(type==="glyph")return T("letterOrn");
  if(!MODELS[type])return T("pixelOrn");
  return LANG==="zh"?(MODEL_ZH[type]||MODELS[type].label):MODELS[type].label;
}
function aLabel(l){ /* "a snowman" / "an angel" / "a pair of gloves" */
  if(l==="gloves")return "a pair of gloves";
  return (/^[aeiou]/i.test(l)&&!/^unicorn/i.test(l)?"an ":"a ")+l;
}
function refreshMeta(){
  var n=allEntries.length;
  $("seeAllCount").textContent=n;
  $("seeAllBtn").setAttribute("aria-label",LANG==="zh"
    ?"看全部 "+n+" 個裝飾"
    :"See all "+n+(n===1?" decoration":" decorations"));
}
var tickerIdx=0;
function showTicker(){ /* hung-ornament notification, top-left below title */
  var en=allEntries[allEntries.length-1]; if(!en)return;
  toast(TF("hungToast",esc(en.name),
    LANG==="zh"?typeLabel(en.type,en):aLabel(typeLabel(en.type,en)),
    esc(dispAnswer(en)),esc(dispBlessing(en))));
}
refreshMeta();

var toastTimer=null;
function placeOrnCard(){
  var panel=$("sheet");
  if(window.innerWidth<900){
    document.documentElement.style.setProperty(
      "--sheet-height",Math.ceil(panel.getBoundingClientRect().height)+"px");
    return;
  }
  var top=Math.ceil(panel.getBoundingClientRect().bottom+14);
  document.documentElement.style.setProperty("--orn-card-top",top+"px");
  document.documentElement.style.setProperty(
    "--orn-card-max-height",Math.max(120,window.innerHeight-top-22)+"px");
}
window.addEventListener("resize",function(){requestAnimationFrame(placeOrnCard);});
function toast(html){
  var t=$("toast"); t.innerHTML=html; t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(function(){
    t.classList.remove("show");
  },3600);
}
function esc(s){var d=document.createElement("div");d.textContent=s;return d.innerHTML;}

/* 共享模式：把大家的裝飾彙總到同一棵樹。本機版 mode 不是
   supabase，這段直接跳過，畫面和行為完全不變。新裝飾靜默掛上、
   不跳通知。Realtime 即時推播為主，60 秒定時同步和切回分頁
   當備援（推播斷線、CDN 載入失敗時靠它補齊）。接上 Supabase
   前在本機掛的、或上傳失敗的裝飾，會在同步時補上傳。 */
var syncingShared=false, loadFailShown=false;
function knownEntryIds(){
  var known={};
  allEntries.forEach(function(en){
    if(en.uid)known[en.uid]=true;
    if(en.remoteId)known[en.remoteId]=true;
  });
  return known;
}
function addSharedEntry(en){
  if(!en||knownEntryIds()[en.uid])return false;      /* id 去重 */
  if(state.hiddenIds.indexOf(en.uid)>=0)return false;
  if(en.type!=="emoji"&&en.type!=="glyph"&&!MODELS[en.type])
    en.type="glyph";
  if(en.type==="emoji"&&!en.emoji)en.type="glyph";
  allEntries.push(en);
  placeOrnament(en,false);
  refreshMeta();
  if(galleryOpen)renderGallery();
  return true;
}
function syncSharedOrnaments(){
  if(OrnamentStore.mode!=="supabase"||syncingShared)return;
  syncingShared=true;
  OrnamentStore.fetchShared().then(function(remote){
    syncingShared=false;
    if(!remote){
      if(!loadFailShown){loadFailShown=true;toast(T("loadFail"));}
      return;
    }
    loadFailShown=false;
    var remoteIds={};
    remote.forEach(function(en){remoteIds[en.uid]=true;});
    /* 補傳本機還沒上雲的（接上 Supabase 前掛的、上傳失敗的） */
    OrnamentStore.uploadMissing(state.mine,remoteIds);
    remote.forEach(addSharedEntry);
    OrnamentStore.saveLocal();
  });
}
syncSharedOrnaments();
if(OrnamentStore.mode==="supabase"){
  OrnamentStore.subscribeShared(addSharedEntry); /* Realtime 即時上樹 */
  setInterval(syncSharedOrnaments,60000);
  document.addEventListener("visibilitychange",function(){
    if(!document.hidden)syncSharedOrnaments();
  });
  window.addEventListener("online",syncSharedOrnaments);
}

/* ---- sleigh bells: real recording (assets/sleigh-bells.mp3, ~1s).
   Played through WebAudio, not a bare <audio> element: the old
   pause()+seek+play() sequence on one shared element gets silently
   rejected/interrupted by mobile Safari, so ornament taps made no
   sound. Now the clip is fetched + decoded into a buffer up front,
   the context is created/resumed inside the tap gesture itself, and
   a synthesized bell covers any click that arrives before the buffer
   is ready (or if the clip ever fails to load) — never silent. ---- */
/* Default muted: no BGM, no bells until the visitor turns sound on
   with the ♪ toggle. Nothing else (first tap, keypress, hanging an
   ornament) may make a sound before that. */
var soundOn=false, lastBellAt=0;
var bellNodes=[];   /* live bell sources/gains, so muting stops a jingle mid-ring */
function stopBells(){
  bellNodes.forEach(function(n){
    try{if(n.stop)n.stop();}catch(e){}
    try{n.disconnect();}catch(e){}
  });
  bellNodes.length=0;
  try{bellAudio.pause();}catch(e){}
}
var bellCtx=null, bellBuffer=null, bellLoadStarted=false, bellFailed=false;
var bellAudio=new Audio("assets/sleigh-bells.mp3");  /* last-resort fallback */
bellAudio.preload="auto";
function ensureBellBuffer(){
  if(bellLoadStarted||bellFailed)return;
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC){bellFailed=true;return;}
  bellLoadStarted=true;
  try{
    if(!bellCtx)bellCtx=new AC();
    fetch("assets/sleigh-bells.mp3").then(function(res){
      if(!res.ok)throw new Error("bell clip "+res.status);
      return res.arrayBuffer();
    }).then(function(buf){
      return new Promise(function(resolve,reject){
        var pr=bellCtx.decodeAudioData(buf,resolve,reject);
        if(pr&&pr.then)pr.then(resolve,reject);
      });
    }).then(function(decoded){ bellBuffer=decoded; })
      .catch(function(){ bellFailed=true; });
  }catch(e){ bellFailed=true; }
}
function unlockAudio(){
  ensureBellBuffer();
  if(bellCtx&&bellCtx.state==="suspended"){
    var pr=bellCtx.resume();
    if(pr&&pr.catch)pr.catch(function(){});
  }
}
function synthBell(kind){
  /* bright sleigh-bell partials, three quick strikes, ~0.9s */
  var t0=bellCtx.currentTime, gain=bellCtx.createGain();
  gain.gain.value=kind==="hang"?0.5:0.42;
  gain.connect(bellCtx.destination);
  bellNodes.push(gain);
  setTimeout(function(){
    var i=bellNodes.indexOf(gain); if(i>=0)bellNodes.splice(i,1);
    try{gain.disconnect();}catch(e){}
  },1200);
  [0,0.16,0.34].forEach(function(off,si){
    [2093,2637,3520,4699].forEach(function(freq,fi){
      var osc=bellCtx.createOscillator(), g=bellCtx.createGain();
      osc.type="sine"; osc.frequency.value=freq*(1+si*0.06);
      var t=t0+off;
      g.gain.setValueAtTime(0.22/(fi+1),t);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.55);
      osc.connect(g); g.connect(gain);
      osc.start(t); osc.stop(t+0.6);
    });
  });
}
function playJingle(kind){
  if(!soundOn)return;
  var now=Date.now();
  if(now-lastBellAt<120)return;   /* rapid taps restart, never stack */
  lastBellAt=now;
  unlockAudio();                  /* resume inside the tap gesture */
  duckBgm();
  try{
    if(bellCtx&&bellBuffer){
      var src=bellCtx.createBufferSource(), gain=bellCtx.createGain();
      src.buffer=bellBuffer;
      gain.gain.value=kind==="hang"?1:0.9;
      src.connect(gain); gain.connect(bellCtx.destination);
      bellNodes.push(src);
      src.onended=function(){
        var i=bellNodes.indexOf(src); if(i>=0)bellNodes.splice(i,1);
      };
      src.start(0);
      return;
    }
    if(bellCtx){ synthBell(kind); return; }  /* clip still loading / failed */
  }catch(e){}
  try{                            /* no WebAudio at all: plain element */
    bellAudio.pause(); bellAudio.currentTime=0;
    bellAudio.volume=kind==="hang"?1:0.9;
    var pr=bellAudio.play();
    if(pr&&pr.catch)pr.catch(function(){});
  }catch(e){}
}
ensureBellBuffer();               /* fetch + decode before the first tap */

/* ---- background music: Kiki's uploaded 63s track
   (assets/o-christmas-tree-bgm.mp3, re-encoded to 160kbps). It is
   mastered louder than the previous loop (-13.5 vs -18.3 LUFS), so
   the background volume sits lower to keep it quiet underneath.
   Muted by default: it only starts when the visitor turns the ♪
   toggle on (startBgm is gated on soundOn, so taps elsewhere never
   start it), and turning the toggle off pauses it and stops any
   bell jingle. It ducks under bell jingles. One element, never
   restarted on mode changes, so once on it keeps playing into AR
   and across the decorations grid page. ---- */
var BGM_VOLUME=0.18;
var bgm=new Audio("assets/o-christmas-tree-bgm.mp3");
bgm.loop=true; bgm.preload="auto"; bgm.volume=BGM_VOLUME;
var bgmDuckTimer=null;
function startBgm(){
  if(!soundOn||!bgm.paused)return;
  var pr=bgm.play();
  if(pr&&pr.catch)pr.catch(function(){});
}
function duckBgm(){               /* let the bell jingle cut through */
  if(bgm.paused)return;
  bgm.volume=0.07;
  clearTimeout(bgmDuckTimer);
  bgmDuckTimer=setTimeout(function(){bgm.volume=BGM_VOLUME;},1150);
}
/* These only warm up / resume audio once sound is already on
   (startBgm and playJingle both return early while muted), so a
   first tap anywhere else on the page never makes a sound. */
document.addEventListener("pointerdown",function(){if(soundOn){unlockAudio();startBgm();}},{passive:true});
document.addEventListener("keydown",function(){if(soundOn){unlockAudio();startBgm();}});
$("soundBtn").addEventListener("click",function(){
  soundOn=!soundOn;
  this.textContent=soundOn?T("soundOn"):T("soundOff");
  this.setAttribute("aria-pressed",String(soundOn));
  if(soundOn){unlockAudio();startBgm();playJingle("click");}
  else{bgm.pause();stopBells();clearTimeout(bgmDuckTimer);bgm.volume=BGM_VOLUME;}
});


/* ================================================================
   Answer flow
   ================================================================ */
var nicknameInput=$("nickname"),answerInput=$("answer"),blessingInput=$("blessing");
if(state.nickname) nicknameInput.value=state.nickname;
if(state.blessing) blessingInput.value=state.blessing;
function submitAnswer(raw){
  var name=nicknameInput.value.trim();
  if(!name){ toast(T("needName")); nicknameInput.focus(); return; }
  var answer=(raw||"").trim();
  if(!answer){ toast(T("needOrn")); answerInput.focus(); return; }
  var blessing=blessingInput.value.trim()||DEFAULT_BLESSING;
  state.nickname=name; state.blessing=blessingInput.value.trim(); nicknameInput.value=name;
  playJingle("hang");
  /* pipeline: compositional model first; emoji-voxel for concrete
     answers it doesn't cover (or names less specifically — 章魚
     beats the fish model's 魚); key-character glyph only if neither */
  var comp=matchModelLen(answer);
  var em=matchEmoji(answer);
  if(em&&comp&&em.len<=comp.len)em=null;
  var entry={name:name,answer:answer,blessing:blessing,
    type:em?"emoji":(comp?comp.type:"glyph"),ts:Date.now(),uid:newUid(),
    locale:LANG,pendingSync:OrnamentStore.mode==="supabase"};
  /* seed 固定外觀，上傳後別人的裝置用 model_key + seed 重建同一隻 */
  entry.seed=hashStr([answer,name,entry.uid,entry.type].join("|"));
  if(em){entry.emoji=em.emoji;entry.emojiLabel=em.label;}
  var hangBtn=document.getElementById("hangBtn");
  hangBtn.disabled=true; hangBtn.textContent=T("carving");
  toast(TF("carvingToast",esc(answer)));
  setTimeout(function(){
    hangBtn.disabled=false; hangBtn.textContent=T("hang");
    entry.slotIndex=allEntries.length;   /* 掛的位置，同步到大家的樹 */
    state.mine.push(entry);
    OrnamentStore.add(entry).then(function(ok){
      if(!ok)toast(T("syncFail"));
    });
    allEntries.push(entry);
    var placed=placeOrnament(entry,true);
    refreshMeta();
    if(window.innerWidth<900){
      setPanelCollapsed(true);
      if(reducedMotion)focusOnOrnament(placed);
    }
    /* Hanging is a quiet action: focus and highlight the ornament instead
       of showing an extra "who hung this" toast. */
  },620);
  answerInput.value="";
}
$("answerForm").addEventListener("submit",function(e){
  e.preventDefault(); submitAnswer(answerInput.value);
});
T("chips").forEach(function(word,i){
  var b=document.createElement("button");
  b.type="button"; b.className="chip c"+(i%3); b.textContent=word;
  b.addEventListener("click",function(){answerInput.value=word;submitAnswer(word);});
  $("chips").appendChild(b);
});

/* clear-all / replay: back to the starter tree, nickname kept */
function clearAllOrnaments(){
  cancelFocus();
  deselect();
  /* 共享模式只清自己掛的，別人的裝飾留在樹上；遠端沒有
     delete 權限，自己的也只是從這台裝置隱藏（hiddenIds），
     大家的樹上還在——要下架請到 Dashboard 改 is_hidden */
  var ownUids={};
  state.mine.forEach(function(en){
    ownUids[en.uid]=true;
    if(OrnamentStore.mode==="supabase"){
      var rid=en.remoteId||en.uid;
      if(rid&&state.hiddenIds.indexOf(rid)<0)state.hiddenIds.push(rid);
    }
  });
  for(var i=ornaments.length-1;i>=0;i--){
    if(ornaments[i].entry.starter) continue;
    if(OrnamentStore.mode==="supabase"&&!ownUids[ornaments[i].entry.uid])
      continue;
    ornamentLayer.remove(ornaments[i].group);
    ornaments.splice(i,1);
  }
  sparkles.forEach(function(sp){
    treeGroup.remove(sp.pts); sp.pts.geometry.dispose(); sp.pts.material.dispose();
  });
  sparkles.length=0;
  state.mine=[];                         /* nickname kept */
  OrnamentStore.clearMine();
  allEntries=OrnamentStore.mode==="supabase"
    ?allEntries.filter(function(en){return en.starter||!ownUids[en.uid];})
    :SEEDS.slice();
  refreshMeta(); tickerIdx=0; showTicker();
  toast(T("clearedToast"));
}
/* Clear-all button is hidden from the panel for now; the flow stays
   wired up so it can be brought back by restoring the button. */
if($("clearBtn"))$("clearBtn").addEventListener("click",function(){
  if(!state.mine.length){
    toast(T("noneHung"));
    return;
  }
  $("clearBody").textContent=LANG==="zh"
    ?"這會移除你掛的 "+state.mine.length+" 個裝飾，聖誕樹回到一開始的樣子。你的名字會保留。要重新開始嗎？"
    :"This removes the "+state.mine.length+(state.mine.length===1?" ornament":" ornaments")+" you hung and resets the tree. Your name is kept. Start over?";
  $("clearModal").classList.add("open");
});
$("cancelClear").addEventListener("click",function(){
  $("clearModal").classList.remove("open");
});
$("confirmClear").addEventListener("click",function(){
  $("clearModal").classList.remove("open");
  clearAllOrnaments();
});

/* ---- click an ornament: who/blessing card ---- */
var selected=null, raycaster=new THREE.Raycaster();
function deselect(){
  if(!selected)return;
  selected.highlightUntil=0;   /* glow + scale ease out in the loop */
  selected=null;
  document.getElementById("ornCard").classList.remove("open");
  document.body.classList.remove("ornament-selected");
  $("panelTitle").textContent=T("decorate");
  if(window.innerWidth<900){
    $("sheet").classList.add("collapsed");
    $("collapseBtn").textContent=T("showPanel");
    $("collapseBtn").setAttribute("aria-expanded","false");
  }
  layout(); updateCamera(); placeOrnCard();
}
function selectOrnament(rec){
  playJingle("click");
  deselect(); selected=rec;
  document.body.classList.add("ornament-selected");
  if(window.innerWidth<900){
    $("sheet").classList.add("collapsed");
    $("collapseBtn").textContent=T("showPanel");
    $("collapseBtn").setAttribute("aria-expanded","false");
  }
  document.getElementById("ornWho").textContent=TF("hungBy",rec.entry.name);
  /* same as gallery cards: the typed name only, nothing appended */
  document.getElementById("ornTitle").textContent=dispAnswer(rec.entry);
  document.getElementById("ornBless").textContent=dispBlessing(rec.entry);
  var card=document.getElementById("ornCard");
  void card.offsetWidth;   /* restart the letter-opening animation */
  card.classList.add("open");
  layout(); updateCamera(); placeOrnCard();
}
document.getElementById("ornClose").addEventListener("click",deselect);
function ornamentAt(clientX,clientY){
  var rect=renderer.domElement.getBoundingClientRect();
  var ndc=new THREE.Vector2(((clientX-rect.left)/rect.width)*2-1,
    -((clientY-rect.top)/rect.height)*2+1);
  raycaster.setFromCamera(ndc,camera);
  var hits=raycaster.intersectObjects(ornaments.map(function(o){return o.group.userData.hit;}),false);
  for(var i=0;i<hits.length;i++){
    var rec=hits[i].object.userData.rec;
    if(!rec)continue;
    /* only ornaments on the camera-facing side count, so hovering or
       clicking the foliage never hits one hidden round the back */
    var facing=Math.sin(view.az+rec.slot.ang);
    if(facing>0.15)return rec;
  }
  return null;
}
function pickOrnament(clientX,clientY){
  /* hit-test first, at the camera as it is now; only then open the
     card and start the eye-level turn toward the ornament */
  var rec=ornamentAt(clientX,clientY);
  if(rec){ selectOrnament(rec); focusOnOrnament(rec); }
  else{ cancelFocus(); deselect(); }
}

/* ================================================================
   Gallery page ("See all decorations"): same blue sky + falling
   snow, every ornament on the tree in a grid with its wish.
   Thumbnails are offscreen renders of each ornament's actual voxel
   model — buildOrnament is seed-deterministic, so the thumbnail is
   the very ornament hanging on the tree, pattern and all. Cached
   per uid, so reopening the gallery is instant. Switching views
   touches nothing else: tree, camera, ornaments and music keep
   their state underneath.
   ================================================================ */
var galleryOpen=false, thumbCache={}, thumbRenderer=null;
function ornamentThumbnail(entry){
  var key=entry.uid||(entry.name+"|"+entry.answer+"|"+(entry.ts||""));
  if(thumbCache[key])return thumbCache[key];
  if(!thumbRenderer){
    thumbRenderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
    thumbRenderer.setSize(360,360);
    thumbRenderer.setPixelRatio(1);
    thumbRenderer.setClearColor(0x000000,0);
    thumbRenderer.outputColorSpace=THREE.SRGBColorSpace;
    thumbRenderer.toneMapping=THREE.ACESFilmicToneMapping;
    thumbRenderer.toneMappingExposure=1.12;
  }
  var g=buildOrnament(entry);
  var hit=g.userData.hit;
  if(hit){g.userData.inner.remove(hit);hit.geometry.dispose();hit.material.dispose();}
  var box=new THREE.Box3().setFromObject(g);
  var center=box.getCenter(new THREE.Vector3());
  var size=box.getSize(new THREE.Vector3());
  g.position.sub(center);
  var holder=new THREE.Group();
  holder.add(g);
  holder.rotation.y=-0.34;                 /* slight angle: voxel depth shows */
  holder.rotation.x=0.06;
  var scene2=new THREE.Scene();
  scene2.add(new THREE.HemisphereLight(0xcfeaff,0x8fd0b4,0.8));
  var key2=new THREE.DirectionalLight(0xffe3b3,2.2);
  key2.position.set(18,26,30); scene2.add(key2);
  var fill2=new THREE.DirectionalLight(0xa9d6ff,0.5);
  fill2.position.set(-20,10,14); scene2.add(fill2);
  scene2.add(holder);
  var fov=30, halfTan=Math.tan(THREE.MathUtils.degToRad(fov/2));
  var dist=Math.max(size.y/2,size.x/2)/halfTan*1.14+size.z;
  var cam2=new THREE.PerspectiveCamera(fov,1,0.1,300);
  cam2.position.set(0,0,dist);
  cam2.lookAt(0,0,0);
  thumbRenderer.render(scene2,cam2);
  var url=thumbRenderer.domElement.toDataURL("image/png");
  g.traverse(function(obj){
    if(obj.isInstancedMesh&&obj.dispose)obj.dispose();  /* instance buffers only */
    if(obj.material&&obj.material!==voxelMat)obj.material.dispose();
  });
  thumbCache[key]=url;
  return url;
}
/* ---- live 3D grid: ONE shared renderer, scissor per visible card.
   Each card's actual voxel ornament floats (bob) and slowly rotates
   with its own phase. Only cards inside the viewport are drawn,
   holders build lazily on first sight and cache per uid, pixel
   ratio is capped, and the loop pauses when the gallery closes or
   the tab hides. The main tree render also pauses underneath. ---- */
var galleryCards=[], thumbHolderCache={};
var galleryLive={ok:false,renderer:null,scene:null,camera:null,
  raf:0,last:0,t:0,current:null};
function initGalleryLive(){
  if(galleryLive.renderer)return;
  try{
    var desktop=isDesktop();
    var r=new THREE.WebGLRenderer({canvas:$("galleryLive"),
      antialias:desktop,alpha:true,powerPreference:"high-performance"});
    r.setPixelRatio(Math.min(window.devicePixelRatio||1,desktop?1.25:1));
    r.setClearColor(0x000000,0);
    r.autoClear=false;
    r.outputColorSpace=THREE.SRGBColorSpace;
    r.toneMapping=THREE.ACESFilmicToneMapping;
    r.toneMappingExposure=1.12;
    var scene=new THREE.Scene();
    scene.add(new THREE.HemisphereLight(0xcfeaff,0x8fd0b4,0.8));
    var key=new THREE.DirectionalLight(0xffe3b3,2.2);
    key.position.set(18,26,30); scene.add(key);
    var fill=new THREE.DirectionalLight(0xa9d6ff,0.5);
    fill.position.set(-20,10,14); scene.add(fill);
    galleryLive.renderer=r;
    galleryLive.scene=scene;
    galleryLive.camera=new THREE.PerspectiveCamera(30,1,0.1,300);
    galleryLive.ok=true;
    sizeGalleryLive();
  }catch(e){galleryLive.ok=false;}
}
function sizeGalleryLive(){
  if(!galleryLive.renderer)return;
  galleryLive.renderer.setSize(window.innerWidth,window.innerHeight,false);
}
function thumbHolder(entry){
  var key=entry.uid||(entry.name+"|"+entry.answer+"|"+(entry.ts||""));
  if(thumbHolderCache[key])return thumbHolderCache[key];
  var g=buildOrnament(entry);              /* seed-identical to the tree */
  var hit=g.userData.hit;
  if(hit){g.userData.inner.remove(hit);hit.geometry.dispose();hit.material.dispose();}
  var box=new THREE.Box3().setFromObject(g);
  var center=box.getCenter(new THREE.Vector3());
  var size=box.getSize(new THREE.Vector3());
  g.position.sub(center);
  var holder=new THREE.Group();
  holder.add(g);
  var halfTan=Math.tan(THREE.MathUtils.degToRad(15));
  var dist=Math.max(size.y/2,size.x/2)/halfTan*1.14+size.z;
  var rec={holder:holder,dist:dist};
  thumbHolderCache[key]=rec;
  return rec;
}
function drawGalleryLive(now){
  if(!galleryOpen||!galleryLive.ok)return;
  var dt=Math.min((now-galleryLive.last)/1000||0.016,0.05);
  galleryLive.last=now;
  galleryLive.t+=dt;
  var t=galleryLive.t, r=galleryLive.renderer;
  var scene=galleryLive.scene, cam=galleryLive.camera;
  r.setScissorTest(false);
  r.clear(true,true);
  r.setScissorTest(true);
  for(var i=0;i<galleryCards.length;i++){
    var card=galleryCards[i];
    var rect=card.el.getBoundingClientRect();
    if(rect.bottom<0||rect.top>window.innerHeight||
       rect.right<0||rect.left>window.innerWidth||rect.width<4)continue;
    if(!card.holder){
      var built=thumbHolder(card.entry);
      card.holder=built.holder; card.dist=built.dist;
    }
    var holder=card.holder;
    if(galleryLive.current!==holder){
      if(galleryLive.current)scene.remove(galleryLive.current);
      scene.add(holder);
      galleryLive.current=holder;
    }
    var pulse=1;
    if(card.pulseAt){
      var pk=(now-card.pulseAt)/450;
      if(pk>=1)card.pulseAt=0;
      else pulse=1+0.13*Math.sin(pk*Math.PI);
    }
    holder.scale.setScalar(pulse);
    holder.position.y=reducedMotion?0:Math.sin(t*1.6+card.phase)*0.22;
    holder.rotation.y=t*0.55+card.phase;
    holder.rotation.x=0.06+(reducedMotion?0:Math.sin(t*0.9+card.phase)*0.05);
    cam.aspect=rect.width/rect.height;
    cam.position.set(0,0,card.dist);
    cam.lookAt(0,0,0);
    cam.updateProjectionMatrix();
    var y=window.innerHeight-rect.bottom;
    r.setViewport(rect.left,y,rect.width,rect.height);
    r.setScissor(rect.left,y,rect.width,rect.height);
    r.clearDepth();
    r.render(scene,cam);
  }
  r.setScissorTest(false);
  galleryLive.raf=requestAnimationFrame(drawGalleryLive);
}
function startGalleryLive(){
  if(!galleryLive.ok)return;
  sizeGalleryLive();
  galleryLive.last=performance.now();
  cancelAnimationFrame(galleryLive.raf);
  galleryLive.raf=requestAnimationFrame(drawGalleryLive);
}
function renderGallery(){
  var grid=$("galleryGrid");
  grid.innerHTML="";
  var items=allEntries.slice().reverse();   /* newest wish first */
  var n=items.length;
  $("galleryEmpty").hidden=n>0;
  galleryCards=[];
  /* prune cached live holders for ornaments no longer on the tree */
  var liveUids={};
  allEntries.forEach(function(en){liveUids[en.uid||""]=true;});
  Object.keys(thumbHolderCache).forEach(function(k){
    if(!liveUids[k])delete thumbHolderCache[k];
  });
  items.forEach(function(en,i){
    var card=document.createElement("article");
    card.className="g-card";
    card.tabIndex=0;
    card.setAttribute("role","button");
    card.setAttribute("aria-label",TF("cardAria",dispAnswer(en),en.name));
    var thumb=document.createElement("div");
    thumb.className="g-thumb t"+(i%4);
    var inner=document.createElement("div");
    inner.className="g-thumb-inner";
    inner.setAttribute("role","img");
    inner.setAttribute("aria-label",TF("thumbAria",dispAnswer(en),en.name));
    thumb.appendChild(inner);
    var rec={el:inner,entry:en,phase:i*1.37,holder:null,dist:0,pulseAt:0};
    galleryCards.push(rec);
    if(!galleryLive.ok){
      /* no WebGL for the live grid: static render of the same model */
      var img=document.createElement("img");
      img.src=ornamentThumbnail(en);
      img.alt=TF("thumbAria",dispAnswer(en),en.name);
      inner.appendChild(img);
    }
    var who=document.createElement("div");
    who.className="g-who";
    who.textContent=TF("hungBy",en.name);
    var title=document.createElement("h3");
    title.className="g-title";
    /* title is exactly what the visitor typed — no system label,
       translation, quotes, or punctuation appended */
    title.textContent=dispAnswer(en);
    var wish=document.createElement("p");
    wish.className="g-wish";
    wish.textContent="💌 "+dispBlessing(en);
    card.appendChild(thumb);
    card.appendChild(who);
    card.appendChild(title);
    card.appendChild(wish);
    function tap(){
      playJingle("click");
      rec.pulseAt=performance.now();       /* live ornament pulses */
    }
    card.addEventListener("click",tap);
    card.addEventListener("keydown",function(e){
      if(e.key==="Enter"||e.key===" "){e.preventDefault();tap();}
    });
    grid.appendChild(card);
  });
}
/* falling pixel snow + candies for the gallery sky, matching the
   tree scene. Candies are pre-rendered once from the same pixel maps
   and colourways as the voxel sky candies, then drawn rotated. */
var gallerySnow={raf:0,flakes:[],candies:[],last:0};
var galleryCandySprites=null;
function candySprite(v){
  var unit=4,W=0;
  v.rows.forEach(function(row){W=Math.max(W,row.length);});
  var cv=document.createElement("canvas");
  cv.width=W*unit; cv.height=v.rows.length*unit;
  var ctx=cv.getContext("2d");
  v.rows.forEach(function(row,y){
    for(var x=0;x<row.length;x++){
      var col=v.pal[row[x]]; if(!col)continue;
      ctx.fillStyle=col; ctx.fillRect(x*unit,y*unit,unit,unit);
    }
  });
  return cv;
}
function sizeGallerySnow(){
  var cv=$("gallerySnow");
  var dpr=Math.min(window.devicePixelRatio||1,1.5);
  cv.width=Math.round(window.innerWidth*dpr);
  cv.height=Math.round(window.innerHeight*dpr);
  cv.style.width=window.innerWidth+"px";
  cv.style.height=window.innerHeight+"px";
  var count=reducedMotion?36:90;
  gallerySnow.flakes=[];
  for(var i=0;i<count;i++){
    gallerySnow.flakes.push({
      x:Math.random()*cv.width, y:Math.random()*cv.height,
      s:(2+Math.random()*3.4)*dpr, v:(26+Math.random()*46)*dpr,
      phase:Math.random()*Math.PI*2, a:0.5+Math.random()*0.5
    });
  }
  if(!galleryCandySprites)galleryCandySprites=CANDY_VARIANTS.map(candySprite);
  var candyCount=reducedMotion?4:Math.max(5,Math.min(10,Math.round(window.innerWidth/150)));
  gallerySnow.candies=[];
  for(var ci=0;ci<candyCount;ci++){
    gallerySnow.candies.push({
      x:Math.random()*cv.width, y:Math.random()*cv.height,
      vi:ci%CANDY_VARIANTS.length,
      s:(0.49+Math.random()*0.23)*dpr, v:(11+Math.random()*12)*dpr,
      phase:Math.random()*Math.PI*2, tilt:(Math.random()-0.5)*0.6
    });
  }
}
function drawGallerySnow(now){
  if(!galleryOpen)return;
  var cv=$("gallerySnow"), ctx=cv.getContext("2d");
  var dt=Math.min((now-gallerySnow.last)/1000||0.016,0.05);
  gallerySnow.last=now;
  var fall=reducedMotion?0.3:1;
  ctx.clearRect(0,0,cv.width,cv.height);
  gallerySnow.flakes.forEach(function(f){
    f.y+=f.v*dt*fall;
    f.x+=Math.sin(now/900+f.phase)*14*dt*fall;
    if(f.y>cv.height+f.s*3){f.y=-f.s*3;f.x=Math.random()*cv.width;}
    if(f.x>cv.width+f.s*3)f.x=-f.s*3;
    if(f.x<-f.s*3)f.x=cv.width+f.s*3;
    ctx.fillStyle="rgba(255,255,255,"+f.a+")";
    var s=f.s, arm=s*0.62;
    ctx.fillRect(f.x-s/2,f.y-s/2,s,s);                 /* pixel plus flake */
    ctx.fillRect(f.x-arm/2,f.y-s/2-arm*1.4,arm,arm*1.4);
    ctx.fillRect(f.x-arm/2,f.y+s/2,arm,arm*1.4);
    ctx.fillRect(f.x-s/2-arm*1.4,f.y-arm/2,arm*1.4,arm);
    ctx.fillRect(f.x+s/2,f.y-arm/2,arm,arm);
  });
  /* sparse candies drifting behind the cards, gently rocking */
  ctx.imageSmoothingEnabled=false;
  gallerySnow.candies.forEach(function(c){
    c.y+=c.v*dt*fall;
    c.x+=Math.sin(now/1400+c.phase)*10*dt*fall;
    var sp=galleryCandySprites[c.vi], w=sp.width*c.s, h=sp.height*c.s;
    if(c.y>cv.height+h){c.y=-h;c.x=Math.random()*cv.width;}
    if(c.x>cv.width+w)c.x=-w;
    if(c.x<-w)c.x=cv.width+w;
    ctx.save();
    ctx.translate(c.x,c.y);
    ctx.rotate(c.tilt+Math.sin(now/1100+c.phase)*(reducedMotion?0.05:0.16));
    ctx.drawImage(sp,-w/2,-h/2,w,h);
    ctx.restore();
  });
  gallerySnow.raf=requestAnimationFrame(drawGallerySnow);
}
function openGallery(){
  initGalleryLive();
  renderGallery();
  galleryOpen=true;
  document.body.classList.add("gallery-on");
  var view=$("galleryView");
  view.setAttribute("aria-hidden","false");
  view.scrollTop=0;
  sizeGallerySnow();
  gallerySnow.last=performance.now();
  cancelAnimationFrame(gallerySnow.raf);
  gallerySnow.raf=requestAnimationFrame(drawGallerySnow);
  startGalleryLive();
  $("galleryBack").focus({preventScroll:true});
}
function closeGallery(){
  galleryOpen=false;
  document.body.classList.remove("gallery-on");
  $("galleryView").setAttribute("aria-hidden","true");
  cancelAnimationFrame(gallerySnow.raf);
  cancelAnimationFrame(galleryLive.raf);
  layout();                                /* canvas framing untouched, re-assert it */
  $("seeAllBtn").focus({preventScroll:true});
}
document.addEventListener("visibilitychange",function(){
  if(!galleryOpen)return;
  if(document.hidden){
    cancelAnimationFrame(gallerySnow.raf);
    cancelAnimationFrame(galleryLive.raf);
  }else{
    gallerySnow.last=performance.now();
    gallerySnow.raf=requestAnimationFrame(drawGallerySnow);
    startGalleryLive();
  }
});
$("seeAllBtn").addEventListener("click",function(){
  playJingle("click");
  openGallery();
});
$("galleryBack").addEventListener("click",closeGallery);
document.addEventListener("keydown",function(e){
  if(galleryOpen&&e.key==="Escape")closeGallery();
});
window.addEventListener("resize",function(){
  if(galleryOpen){sizeGallerySnow();sizeGalleryLive();}
});

/* ================================================================
   View control + layout
   mode: "normal" | "camera" (getUserMedia overlay) | "xr" (WebXR)
   ================================================================ */
var mode="normal";
var view={az:0.55,pol:1.18,radius:96,frameScale:0.72,frameYOff:30,deskScale:1,deskXOff:-21,panX:0,panY:0,focusTarget:null};
/* Middle / right / Shift-drag pan: panX/panY offset the camera target
   along screen-right / world-up (normal mode only). Limits scale with
   zoom so the tree can shift across the frame but never get lost. */
function clampPan(){
  var mx=Math.min(36,view.radius*0.34), my=Math.min(26,view.radius*0.3);
  view.panX=THREE.MathUtils.clamp(view.panX||0,-mx,mx);
  view.panY=THREE.MathUtils.clamp(view.panY||0,-my,my);
}
var cam={x:0,y:2,scale:1,yaw:0,userScale:1,floorScale:1,stage:"idle"};
var autoRot=0, autoRotOn=true;

/* ---- Auto-turn to an ornament, eye-level ----
   Used both when one is hung and when one is clicked. Slot angle ang
   places the ornament at (cos ang, y, sin ang); the camera azimuth
   that faces it head-on is az = PI/2 - ang (camera sits at
   sin az / cos az). Rotate the shortest way round, bring the polar
   angle to PI/2 so the camera looks horizontally — level with the
   ornament, no looking down at it — and pan the target so the
   ornament lands centred, slightly above middle, in the area the
   panel and title leave visible (desktop: left of the panel;
   mobile: the band above the panel, below the title). Calling it
   again mid-turn re-aims from wherever the camera currently is, so
   clicking ornament after ornament chains smoothly. Any drag
   cancels it instantly. Normal mode only: in AR the tree is
   anchored in the room and already slowly rotates. ---- */
var focusAnim=null;
function highlightOrnament(rec){
  rec.highlightUntil=elapsed+1.8;
}
function focusOnOrnament(rec){
  if(mode!=="normal")return;
  var targetAz=Math.PI/2-rec.slot.ang;
  var delta=Math.atan2(Math.sin(targetAz-view.az),Math.cos(targetAz-view.az));
  var home=view.homeRadius||view.radius;
  /* Base the zoom on the home radius so repeated selections don't
     keep moving the camera closer. Preserve any closer manual zoom. */
  var targetRadius=Math.min(view.radius,isDesktop()
    ?home*0.5
    :Math.max(70,home*0.94));
  var targetPol=Math.PI/2;   /* horizontal, eye-level with the ornament */
  var toFocusTarget=ornamentCameraTarget(rec,targetAz,targetRadius);
  if(reducedMotion){
    view.az+=delta; view.radius=targetRadius; view.pol=targetPol;
    view.panX=0; view.panY=0;
    view.focusTarget=toFocusTarget;
    highlightOrnament(rec);
    return;
  }
  focusAnim={t:0,
    dur:THREE.MathUtils.clamp(0.85+Math.abs(delta)*0.28,0.9,1.65),
    fromAz:view.az,delta:delta,
    fromRadius:view.radius,toRadius:targetRadius,
    fromPol:view.pol,toPol:targetPol,
    fromFocusTarget:normalCameraTarget(),toFocusTarget:toFocusTarget,rec:rec};
}
function cancelFocus(){ focusAnim=null; }
function ornamentWorldTarget(rec){
  return world.localToWorld(rec.target.clone());
}
function ornamentCameraTarget(rec,az,radius){
  var target=ornamentWorldTarget(rec);
  var width=Math.max(stage.clientWidth,1),height=Math.max(stage.clientHeight,1);
  var desiredX=width/2,desiredY=height/2;
  if(isDesktop()&&!$("sheet").classList.contains("collapsed")){
    desiredX=Math.max(width*0.2,($("sheet").getBoundingClientRect().left-8)/2);
  }
  var pxPerWorld=height/(2*radius*
    Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  var right=new THREE.Vector3(Math.cos(az),0,-Math.sin(az));
  target.addScaledVector(right,(width/2-desiredX)/pxPerWorld);
  target.y-=(height/2-desiredY)/pxPerWorld;
  return target;
}
function normalCameraTarget(){
  if(view.focusTarget)return view.focusTarget.clone();
  var target=new THREE.Vector3(0,30,0);
  if(view.panX||view.panY){
    target.x+=Math.cos(view.az)*view.panX;
    target.z+=-Math.sin(view.az)*view.panX;
    target.y+=view.panY;
  }
  return target;
}
function updateFocus(dt){
  if(!focusAnim)return;
  focusAnim.t+=dt/focusAnim.dur;
  var k=Math.min(focusAnim.t,1);
  var e=k<0.5?4*k*k*k:1-Math.pow(-2*k+2,3)/2;   /* ease-in-out cubic */
  view.az=focusAnim.fromAz+focusAnim.delta*e;
  view.radius=focusAnim.fromRadius+(focusAnim.toRadius-focusAnim.fromRadius)*e;
  view.pol=focusAnim.fromPol+(focusAnim.toPol-focusAnim.fromPol)*e;
  view.focusTarget=focusAnim.fromFocusTarget.clone().lerp(focusAnim.toFocusTarget,e);
  if(k>=1){
    var rec=focusAnim.rec;
    focusAnim=null;
    view.focusTarget=ornamentCameraTarget(rec,view.az,view.radius);
    highlightOrnament(rec);
  }
}
var xr={session:null,hitSource:null,lightProbe:null,refSpace:null,placed:false,found:false,dragging:false,anchor:null,hitPose:null,scale:1,yaw:0,
        pos:new THREE.Vector3(0,0,-1.7)};
var reticle=new THREE.Group();
(function(){
  var ring=new THREE.Mesh(new THREE.RingGeometry(0.14,0.19,32),
    new THREE.MeshBasicMaterial({color:0xf98cc7,side:THREE.DoubleSide,transparent:true,opacity:0.95}));
  ring.rotation.x=-Math.PI/2; reticle.add(ring);
  var grid=new THREE.PolarGridHelper(0.55,8,4,32,0xc4dd68,0xf98cc7);
  grid.material.transparent=true; grid.material.opacity=0.55; reticle.add(grid);
  var dot=new THREE.Mesh(new THREE.CircleGeometry(0.035,16),
    new THREE.MeshBasicMaterial({color:0xffffff,side:THREE.DoubleSide}));
  dot.rotation.x=-Math.PI/2; dot.position.y=0.002; reticle.add(dot);
})();
reticle.visible=false; scene.add(reticle);

function isDesktop(){return window.innerWidth>=900;}
function setSnowDiscVisible(v){
  groundGroup.children.forEach(function(c){if(c.name==="snowDisc")c.visible=v;});
}
function applyWorld(){
  webTerrain.visible=(mode==="normal");
  candyGroup.visible=(mode==="normal");   /* sky candies stay out of AR */
  /* backdrop haze only in the normal sky; AR stays clear and town-free.
     Fog starts beyond the tree so ornaments never wash out. */
  scene.fog=(mode==="normal")?backdropFog:null;
  skyDome.visible=(mode==="normal");
  skyGroup.visible=(mode==="normal");   /* sun/rainbow stay out of AR */
  if(mode==="normal"){
    backdropFog.near=view.radius+80;
    backdropFog.far=view.radius+310;
  }
  if(mode==="normal"){
    /* mobile scale/offset come from layout()'s visible-band framing, so
       pinch zoom (radius) still zooms instead of being cancelled out */
    world.scale.setScalar(isDesktop()?view.deskScale:view.frameScale);
    world.position.set(isDesktop()?view.deskXOff:0, isDesktop()?0:view.frameYOff, 0);
    world.rotation.y=0;
    groundGroup.visible=true; treeGroup.visible=true; setSnowDiscVisible(true);
    arContactShadow.visible=false; xrShadowCatcher.visible=false;
  }else if(mode==="camera"){
    world.scale.setScalar(cam.scale);
    world.position.set(cam.x,cam.y,0);
    world.rotation.y=cam.yaw+autoRot;
    groundGroup.visible=cam.stage==="placed";
    treeGroup.visible=cam.stage==="placed";
    setSnowDiscVisible(false);      /* real floor shows through; gifts stay */
    arContactShadow.visible=cam.stage==="placed"; xrShadowCatcher.visible=false;
  }else if(mode==="xr"||mode==="xr8"){
    world.scale.setScalar(0.030*xr.scale);   /* taller tree, same AR height */
    world.position.copy(xr.pos);
    world.rotation.y=xr.yaw+autoRot;
    groundGroup.visible=xr.placed;
    treeGroup.visible=xr.placed;
    setSnowDiscVisible(false);
    arContactShadow.visible=xr.placed; xrShadowCatcher.visible=xr.placed;
    /* keep the shadow-casting light rig centred on the anchored tree */
    key.position.set(xr.pos.x+1.1,xr.pos.y+2.1,xr.pos.z+1.3);
    key.target.position.copy(xr.pos);
  }
  if(applyWorld._m!==mode){
    applyWorld._m=mode;
    if(mode==="xr"||mode==="xr8"){setShadowBounds(1.6,0.2,8);key.shadow.normalBias=0.02;}
    else{setShadowBounds(42,10,220);key.shadow.normalBias=0.6;
      key.position.set(54,46,40);key.target.position.set(0,0,0);}
  }
}
function layout(){
  var w=window.innerWidth,h=window.innerHeight;
  var sheetEl=document.getElementById("sheet");
  /* On mobile the canvas ends where the form panel begins instead of
     running full-screen underneath it: the tree is framed in the visible
     band above the panel, the panel never overlaps the canvas, and the
     renderer only paints the pixels that can actually be seen. AR and
     desktop keep the full-screen canvas. */
  var mobileBand=(mode==="normal"&&!isDesktop());
  var canvasH=mobileBand?Math.max(h-sheetEl.offsetHeight,160):h;
  stage.style.height=mobileBand?canvasH+"px":"";
  stage.style.bottom=mobileBand?"auto":"";
  renderer.setSize(w,canvasH);
  if(mode==="xr8"){
    var feed=$("xr8Feed");
    if(feed.width!==renderer.domElement.width)feed.width=renderer.domElement.width;
    if(feed.height!==renderer.domElement.height)feed.height=renderer.domElement.height;
  }
  camera.aspect=w/canvasH;
  /* fit tree height; pull back on narrow phones */
  var fitH=73/(2*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
  view.radius=THREE.MathUtils.clamp(view.radius,isDesktop()?50:58,210);
  if(!layout.done){ view.radius=Math.max(fitH, w<h?150:105); view.homeRadius=view.radius; layout.done=true; }
  camera.updateProjectionMatrix();
  if(mobileBand){
    /* Frame the whole tree (star to gift disc, local y -3.5..62, disc
       diameter 55) inside the visible band between the header and the
       top of the form panel, whatever height the panel currently is. */
    var headerEl=document.querySelector("header");
    var bandTop=(headerEl?headerEl.getBoundingClientRect().bottom:90)+6;
    var bandBottom=canvasH-8;
    var bandH=Math.max(bandBottom-bandTop,120);
    var pxPerWorld=canvasH/(2*view.radius*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
    var sByHeight=bandH/(65.5*1.17*pxPerWorld);   /* 1.17: disc rim perspective */
    var sByWidth=(w*0.94)/(55*pxPerWorld);
    view.frameScale=THREE.MathUtils.clamp(Math.min(sByHeight,sByWidth),0.34,1.4);
    var bandCenterY=(bandTop+bandBottom)/2;
    /* camera target is y=30; tree local centre y=29.25; world +Y moves the
       tree up-screen at ~1.11*pxPerWorld px per unit at this tilt */
    view.frameYOff=30-view.frameScale*29.25+(canvasH/2-bandCenterY)/(1.11*pxPerWorld);
  }
  if(mode==="normal"&&isDesktop()){
    /* centre the tree in the space left of the 480px panel (full width
       again when the panel is collapsed) and scale it to fit that space */
    var occupied=sheetEl.classList.contains("collapsed")?0:sheetEl.offsetWidth+22;
    var pxPerWorldD=h/(2*view.radius*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)));
    view.deskScale=THREE.MathUtils.clamp(((w-occupied)*0.96)/(55*pxPerWorldD),0.5,1);
    view.deskXOff=-(occupied/2)/pxPerWorldD;
  }
  applyWorld();
}
function setPanelCollapsed(collapsed){
  var sheet=$("sheet"),button=$("collapseBtn");
  sheet.classList.toggle("collapsed",collapsed);
  button.textContent=collapsed?T("showPanel"):T("hidePanel");
  button.setAttribute("aria-expanded",String(!collapsed));
  layout(); updateCamera();
}
window.addEventListener("resize",layout);
window.addEventListener("orientationchange",function(){setTimeout(layout,250);});
if(window.innerWidth<900)setPanelCollapsed(true);
else layout();

/* pointer controls
   Left-drag rotates; middle-drag pans left/right (right-drag and
   Shift+left-drag pan too, for trackpads without a middle button).
   Touch is unchanged: one finger rotates, two pinch/twist. */
var pointers=new Map(), pinchDist=0, pinchAng=0, tapStart=null;
/* keep the browser's middle-click autoscroll and the right-click menu
   off the scene (stage only — the rest of the page keeps both) */
stage.addEventListener("mousedown",function(e){
  if(e.button===1||e.button===2)e.preventDefault();
});
stage.addEventListener("auxclick",function(e){
  if(e.button===1)e.preventDefault();
});
stage.addEventListener("contextmenu",function(e){e.preventDefault();});
stage.addEventListener("pointerdown",function(e){
  var panDrag=e.pointerType==="mouse"&&mode==="normal"&&
    (e.button===1||e.button===2||(e.button===0&&e.shiftKey));
  if(e.pointerType==="mouse"&&(e.button===1||e.button===2))e.preventDefault();
  cancelFocus();                    /* user takes over: stop auto-rotate */
  stage.style.cursor="";
  stage.classList.add("dragging");
  if(panDrag)stage.classList.add("panning");
  stage.setPointerCapture(e.pointerId);
  tapStart=panDrag?null:{x:e.clientX,y:e.clientY,t:Date.now()};
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:panDrag});
  if(pointers.size>1)tapStart=null;
  if(pointers.size===2){
    var p=Array.from(pointers.values());
    pinchDist=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);
    pinchAng=Math.atan2(p[1].y-p[0].y,p[1].x-p[0].x);
  }
});
var lastHoverCheck=0;
stage.addEventListener("pointermove",function(e){
  if(!pointers.has(e.pointerId)){
    /* hover affordance (mouse only, throttled): pointer over an
       ornament so it reads as clickable, grab elsewhere */
    if(e.pointerType==="mouse"&&mode==="normal"){
      var now=performance.now();
      if(now-lastHoverCheck>50){
        lastHoverCheck=now;
        stage.style.cursor=ornamentAt(e.clientX,e.clientY)?"pointer":"";
      }
    }
    return;
  }
  var prev=pointers.get(e.pointerId);
  var dx=e.clientX-prev.x, dy=e.clientY-prev.y;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:prev.pan});
  if(pointers.size===2){
    var p=Array.from(pointers.values());
    var d=Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);
    var a=Math.atan2(p[1].y-p[0].y,p[1].x-p[0].x);
    if(pinchDist>0&&d>0){
      if(mode==="normal") view.radius=THREE.MathUtils.clamp(view.radius*pinchDist/d,isDesktop()?50:58,210);
      else if(mode==="xr8"&&xr.placed){
        setARScale(xr.scale*d/pinchDist);
        pinchDist=d;
        return;
      }else if(mode==="camera"){
        setARScale(cam.userScale*d/pinchDist);
      }
    }
    if(mode==="camera"){cam.yaw+=(a-pinchAng);syncSliders();}
    pinchDist=d;pinchAng=a;
    applyWorld();
    return;
  }
  if(prev.pan&&mode==="normal"){
    /* grab-pan: the scene follows the cursor. World-per-pixel from the
       current zoom, so it tracks 1:1; clampPan keeps the tree in reach. */
    var k=(2*view.radius*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)))/
      Math.max(stage.clientHeight,1);
    view.panX-=dx*k;
    view.panY+=dy*k;
    clampPan();
  }else if(mode==="normal"){
    view.az-=dx*0.0055;
    view.pol=THREE.MathUtils.clamp(view.pol-dy*0.004,0.55,1.62);
  }else if(mode==="camera"&&cam.stage==="placed"){
    /* drag along the estimated floor: lower = closer = larger, stays grounded */
    var k=0.11/Math.max(cam.scale,0.4);
    cam.x=THREE.MathUtils.clamp(cam.x+dx*k,-34,34);
    cam.y=THREE.MathUtils.clamp(cam.y-dy*k,-20,24);
    cam.floorScale=THREE.MathUtils.clamp(0.99-cam.y*0.018,0.44,1.28);
    cam.scale=cam.floorScale*cam.userScale;
    applyWorld();
  }
});
function endPointer(e){
  pointers.delete(e.pointerId);pinchDist=0;
  if(pointers.size===0)stage.classList.remove("dragging");
  var stillPanning=false;
  pointers.forEach(function(p){if(p.pan)stillPanning=true;});
  if(!stillPanning)stage.classList.remove("panning");
  if(e.type==="pointerup"&&tapStart&&pointers.size===0){
    var moved=Math.hypot(e.clientX-tapStart.x,e.clientY-tapStart.y);
    if(moved<9&&Date.now()-tapStart.t<450){
      if(mode==="normal")pickOrnament(e.clientX,e.clientY);
      else if(mode==="camera")cameraTap(e.clientX,e.clientY);
      else if(mode==="xr8")placeXR8Tree(e.clientX,e.clientY);
    }
  }
  tapStart=null;
}
stage.addEventListener("pointerup",endPointer);
stage.addEventListener("pointercancel",endPointer);
stage.addEventListener("pointerleave",function(){stage.style.cursor="";});
stage.addEventListener("wheel",function(e){
  e.preventDefault();
  cancelFocus();
  if(mode==="normal") view.radius=THREE.MathUtils.clamp(view.radius*(1+Math.sign(e.deltaY)*0.07),isDesktop()?50:58,210);
  else if(mode==="camera"){cam.userScale=THREE.MathUtils.clamp(cam.userScale*(1-Math.sign(e.deltaY)*0.07),Number(scaleSlider.min)/100,Number(scaleSlider.max)/100);cam.scale=cam.floorScale*cam.userScale;syncSliders();applyWorld();}
},{passive:false});


/* ---- Environment light: match the room ----
   Camera mode: sample the live frame (16x12, ~2x/sec) for average
   brightness + warm/cool tint, then lerp the scene lights toward it.
   WebXR: use light estimation when the session grants it. ---- */
var envLight={cur:0.55,tgt:0.55,r:1,g:0.95,b:0.84,tr:1,tg:0.95,tb:0.84,last:0};
var envCanvas=document.createElement("canvas");envCanvas.width=16;envCanvas.height=12;
var envCtx=envCanvas.getContext("2d",{willReadFrequently:true});
function sampleRoomLight(){
  var v=$("camVideo");
  if(!v||!v.videoWidth||v.readyState<2)return;
  try{
    envCtx.drawImage(v,0,0,16,12);
    var d=envCtx.getImageData(0,0,16,12).data,r=0,g=0,b=0,n=d.length/4;
    for(var i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];}
    r/=n;g/=n;b/=n;
    var lum=(0.2126*r+0.7152*g+0.0722*b)/255;
    envLight.tgt=THREE.MathUtils.clamp(lum,0.06,0.95);
    var mx=Math.max(r,g,b,1);
    envLight.tr=r/mx;envLight.tg=g/mx;envLight.tb=b/mx;
  }catch(e){/* tainted/unavailable frame: keep last estimate */}
}
function resetRoomLight(){
  envLight.tgt=0.55;envLight.tr=1;envLight.tg=0.95;envLight.tb=0.84;
}
var _envCol=new THREE.Color(),_baseCol=new THREE.Color();
function updateRoomLight(dt,frame){
  if(mode==="camera"&&elapsed-envLight.last>0.45){
    envLight.last=elapsed;sampleRoomLight();
  }
  if(mode==="xr"&&frame&&xr.lightProbe){
    try{
      var est=frame.getLightEstimate(xr.lightProbe);
      if(est&&est.primaryLightIntensity){
        var li=est.primaryLightIntensity;
        var mag=Math.sqrt(li.x*li.x+li.y*li.y+li.z*li.z);
        envLight.tgt=THREE.MathUtils.clamp(mag/2.2,0.08,0.95);
        var mx=Math.max(li.x,li.y,li.z,0.001);
        envLight.tr=li.x/mx;envLight.tg=li.y/mx;envLight.tb=li.z/mx;
      }
    }catch(e){}
  }
  var k=1-Math.exp(-dt*2.2);               /* smooth, no flicker */
  envLight.cur+=(envLight.tgt-envLight.cur)*k;
  envLight.r+=(envLight.tr-envLight.r)*k;
  envLight.g+=(envLight.tg-envLight.g)*k;
  envLight.b+=(envLight.tb-envLight.b)*k;
  var inAR=(mode==="camera"||mode==="xr"||mode==="xr8");
  var t=inAR?THREE.MathUtils.clamp((envLight.cur-0.08)/0.75,0,1):0.62;
  var B={hemi:0.8,key:2.2,fill:0.5,warm:1.0,exp:1.1};   /* fixed daytime base */
  hemi.intensity=B.hemi*(0.38+0.85*t);
  key.intensity=B.key*(0.42+0.85*t);
  fill.intensity=B.fill*(0.5+0.7*t);
  warm.intensity=B.warm*(1.15-0.45*t);     /* tree lights glow more in a dark room */
  renderer.toneMappingExposure=B.exp*(0.88+0.26*t);
  if(inAR){
    _envCol.setRGB(envLight.r,envLight.g,envLight.b);
    key.color.copy(_baseCol.set(0xffe3b3)).lerp(_envCol,0.45);
    hemi.color.copy(_baseCol.set(0xcfeaff)).lerp(_envCol,0.35);
    hemi.groundColor.set(0x8fd0b4); fill.color.set(0xc0deff);
  }else{
    key.color.set(0xffe3b3); hemi.color.set(0xd8e6ff);
    hemi.groundColor.set(0x8fd0b4); fill.color.set(0xc0deff);
  }
}

/* ================================================================
   Animation loop (setAnimationLoop drives WebXR too)
   ================================================================ */
var clock=new THREE.Clock(), elapsed=0;
function updateCamera(){
  if(mode==="xr8")return;
  clampPan();
  var target=mode==="normal"?normalCameraTarget():new THREE.Vector3(0,30,0);
  camera.position.set(
    target.x+view.radius*Math.sin(view.pol)*Math.sin(view.az),
    target.y+view.radius*Math.cos(view.pol),
    target.z+view.radius*Math.sin(view.pol)*Math.cos(view.az));
  camera.lookAt(target);
}
function animate(time,frame){
  var dt=Math.min(clock.getDelta(),0.05);
  /* gallery page covers the tree: pause its render (music and all
     state carry on; dt is clamped so resuming never jumps) */
  if(galleryOpen&&mode==="normal")return;
  elapsed+=dt;
  if(mode==="xr8"&&!xr.placed){
    // Only the placement reticle is needed while XR8 builds its map.
    renderer.render(scene,camera);
    return;
  }
  var t=elapsed;
  var sway=reducedMotion?0.25:1;
  if(autoRotOn&&((mode==="camera"&&cam.stage==="placed")||((mode==="xr"||mode==="xr8")&&xr.placed))){
    autoRot+=dt*0.14; applyWorld();
  }
  updateFocus(dt);
  treeGroup.rotation.z=Math.sin(t*0.75)*0.021*sway;
  treeGroup.rotation.x=Math.sin(t*0.53+1.2)*0.013*sway;
  var topper=treeGroup.getObjectByName("topper");
  if(topper) topper.rotation.y=Math.sin(t*0.9)*0.16*sway;

  for(var i=0;i<ornaments.length;i++){
    var o=ornaments[i],g=o.group;
    if(o.highlightUntil&&elapsed>=o.highlightUntil)o.highlightUntil=0;
    var glowOn=(selected===o)||!!o.highlightUntil;
    var glowTarget=glowOn?(reducedMotion?0.32:0.30+0.05*Math.sin(t*2.2)):0;
    o.glowMat.opacity+=(glowTarget-o.glowMat.opacity)*(1-Math.exp(-dt*7));
    o.glow.visible=o.glowMat.opacity>0.01;
    if(o.fly){
      o.fly.t+=dt/1.25;
      var k=Math.min(o.fly.t,1), e=1-Math.pow(1-k,3);
      g.position.lerpVectors(o.fly.from,o.fly.to,e);
      g.position.y+=Math.sin(e*Math.PI)*9;
      g.rotation.y=o.baseRotY+(1-e)*Math.PI*4;
      var s=g.userData.baseScale*(1.9-0.9*e);
      g.scale.setScalar(s);
      /* start turning to face it during the final approach, so the
         ornament lands already in view even on the back side */
      if(k>=0.55&&!o.fly.focusStarted){o.fly.focusStarted=true;focusOnOrnament(o);}
      if(k>=1){g.position.copy(o.fly.to);g.scale.setScalar(g.userData.baseScale);
        g.rotation.y=o.baseRotY;o.fly=null;burst(o.target,0xf98cc7);}
    }else{
      /* lively pendulum swing from the hanger, layered on tree sway */
      g.rotation.x=0.10+Math.sin(t*o.speed*0.82+o.phase*1.7)*o.amp*0.55*sway;
      g.rotation.z=o.tilt+Math.sin(t*o.speed+o.phase)*o.amp*sway;
      var highlighted=glowOn;
      var targetScale=g.userData.baseScale*(highlighted?
        1.08+(reducedMotion?0:0.03*Math.sin(t*2.2)):1);
      g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x,targetScale,
        1-Math.exp(-dt*8)));
    }
  }
  for(var sI=sparkles.length-1;sI>=0;sI--){
    var sp=sparkles[sI]; sp.life+=dt;
    var arr=sp.pts.geometry.attributes.position.array;
    for(var j=0;j<sp.vel.length;j++){
      arr[j*3]+=sp.vel[j][0]*dt; arr[j*3+1]+=sp.vel[j][1]*dt; arr[j*3+2]+=sp.vel[j][2]*dt;
      sp.vel[j][1]-=16*dt;
    }
    sp.pts.geometry.attributes.position.needsUpdate=true;
    sp.pts.material.opacity=Math.max(0,1-sp.life/0.85);
    if(sp.life>0.85){treeGroup.remove(sp.pts);sp.pts.geometry.dispose();sp.pts.material.dispose();sparkles.splice(sI,1);}
  }
  var floorAR=mode==="xr"||mode==="xr8";
  lightGroups.forEach(function(m,gi){
    var phase=Math.sin(t*2.6+gi*2.1);
    // PointsMaterial.size ignores the tree's object scale. In meter-scale
    // AR, size the points in the same units as the tree to avoid white halos.
    m.size=(2.7+0.6*phase)*(floorAR?world.scale.x:1);
    m.opacity=(0.6+0.4*phase)*(floorAR?0.45:0.75);
  });
  starGlowMat.opacity=(reducedMotion?0.34:(0.3+0.1*Math.sin(t*2.2)))*(floorAR?0.55:1);
  if(!reducedMotion&&mode==="normal"){
    townTwinkleMats.forEach(function(m,i){m.opacity=Math.min(1,(0.74+0.26*Math.sin(t*2.4+i*Math.PI))*0.72);});
    townSparkleMats.forEach(function(m,i){m.opacity=0.22+0.38*(0.5+0.5*Math.sin(t*3.1+i*2.4));});
  }
  updateSnow(dt,t);
  updateCandies(dt,t);
  updateRoomLight(dt,frame);

  if(mode==="xr"&&frame&&xr.refSpace&&xr.anchor&&xr.placed&&!xr.dragging){
    /* anchor pose every frame, even with no hit-test result: this is what
       keeps the tree fixed to the floor while the phone moves */
    var ap2=frame.getPose(xr.anchor.anchorSpace,xr.refSpace);
    if(ap2){xr.pos.set(ap2.transform.position.x,ap2.transform.position.y,ap2.transform.position.z);applyWorld();}
  }
  if(mode==="xr"&&frame&&xr.hitSource&&xr.refSpace){
    var hits=frame.getHitTestResults(xr.hitSource);
    if(hits.length){
      var pose=hits[0].getPose(xr.refSpace);
      reticle.visible=true; xr.hitPose=hits[0];
      reticle.position.set(pose.transform.position.x,pose.transform.position.y,pose.transform.position.z);
      if(!xr.placed){
        setArStatus("arPlace");
        document.body.classList.remove("floor-scanning");
        document.body.classList.add("floor-ready");
      }
      if(xr.placed&&xr.dragging){xr.pos.copy(reticle.position);applyWorld();}
    }else{
      reticle.visible=false;
      if(!xr.placed){
        setArStatus("arScanning");
        document.body.classList.remove("floor-ready");
        document.body.classList.add("floor-scanning");
      }
    }
  }
  if(mode!=="xr") updateCamera();
  renderer.render(scene,camera);
}
renderer.setAnimationLoop(animate);

/* decorative pixel stars + stickers (PICO-8 / TOKYO PiXEL flavour) */
(function decor(){
  var stars=$("stars"),r=rng(7);
  for(var i=0;i<70;i++){
    var s=document.createElement("i"),sz=r()<0.18?5:3;
    s.style.cssText="left:"+(r()*100)+"%;top:"+(r()*62)+"%;width:"+sz+"px;height:"+sz+
      "px;animation-delay:"+(r()*2.6)+"s;background:"+["#f98cc7","#ff3f31","#c4dd68","#0dc681"][(r()*4)|0]+";";
    stars.appendChild(s);
  }
  var sprites=[
    {rows:[".R.R.","RRRRR","RRRRR",".RRR.","..R.."],pal:{R:"#ff3f31"},x:"4%",y:"21%",px:5,rot:"-8deg"},
    {rows:["..G..",".GGG.","GGGGG",".GGG.","..G.."],pal:{G:"#0dc681"},x:"88%",y:"17%",px:5,rot:"10deg"},
    {rows:[".WW.","WRRW",".WW.",".RR.",".WW.",".RR."],pal:{W:"#ffffff",R:"#ff3f31"},x:"90%",y:"38%",px:5,rot:"14deg"},
    {rows:["..L..",".LLL.","LLLLL",".LLL.","..L.."],pal:{L:"#a9c94e"},x:"3%",y:"44%",px:4,rot:"-12deg"},
    {rows:[".PP.PP.","PPPPPPP","PPPPPPP",".PPPPP.","..PPP..","...P..."],pal:{P:"#f98cc7"},x:"86%",y:"58%",px:4,rot:"8deg"}
  ];
  sprites.forEach(function(sp,idx){
    var el=document.createElement("div");
    el.className="sticker";
    el.style.left=sp.x;el.style.top=sp.y;el.style.setProperty("--r",sp.rot);
    el.style.animationDelay=(idx*0.55)+"s";
    var shadows=[];
    sp.rows.forEach(function(row,y){
      for(var x=0;x<row.length;x++){
        var ch=row[x]; if(ch==="."||ch===" ")continue;
        shadows.push((x*sp.px)+"px "+(y*sp.px)+"px 0 0 "+sp.pal[ch]);
      }
    });
    var dot=document.createElement("div");
    dot.style.cssText="width:"+sp.px+"px;height:"+sp.px+"px;";
    dot.style.boxShadow=shadows.join(","); /* the pixel sprite itself */
    el.appendChild(dot); document.body.appendChild(el);
  });
})();

/* ================================================================
   Photo capture: composite camera frame + 3D tree (+ snow)
   ================================================================ */
function capturePhoto(){
  if(mode==="xr"){
    showMsg(T("photoTipTitle"),T("photoTipBody"));
    return;
  }
  var W=1080, H=Math.round(1080*window.innerHeight/window.innerWidth);
  H=Math.max(1080,Math.min(H,1920));
  var out=document.createElement("canvas"); out.width=W; out.height=H;
  var ctx=out.getContext("2d");
  if(mode==="xr8"){
    ctx.drawImage($("xr8Feed"),0,0,W,H);
  }else if(mode==="camera"){
    var video=$("camVideo");
    if(video.videoWidth){
      var scale=Math.max(W/video.videoWidth,H/video.videoHeight);
      var dw=video.videoWidth*scale,dh=video.videoHeight*scale;
      ctx.drawImage(video,(W-dw)/2,(H-dh)/2,dw,dh);
    }else{ ctx.fillStyle="#f4f0e4";ctx.fillRect(0,0,W,H); }
  }else{
    var grad=ctx.createLinearGradient(0,0,0,H);
    grad.addColorStop(0,"#93d3f2");grad.addColorStop(0.58,"#bfe7f5");grad.addColorStop(1,"#eef9fd");
    ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
  }
  var savedRadius=view.radius,savedPanX=view.panX,savedPanY=view.panY;
  if(mode==="normal"){ /* reframe: centre the tree, ignore sheet offset;
                          render at photo aspect, not the mobile band size */
    view.radius=window.innerWidth<window.innerHeight?128:112;
    view.panX=0;view.panY=0;
    renderer.setSize(720,1280,false);
    camera.aspect=720/1280;camera.updateProjectionMatrix();
    world.position.set(0,-3,0);world.scale.setScalar(1);
    updateCamera();
  }
  renderer.render(scene,camera);           /* fresh frame, same task */
  ctx.drawImage(renderer.domElement,0,0,W,H);
  if(mode==="normal"){ view.radius=savedRadius;
    view.panX=savedPanX;view.panY=savedPanY; layout(); updateCamera(); }
  /* caption strip */
  ctx.fillStyle="rgba(6,57,42,0.88)";
  ctx.fillRect(0,H-92,W,92);
  ctx.fillStyle="#c4dd68";
  ctx.font="900 40px 'Host Grotesk','PingFang TC','Microsoft JhengHei',sans-serif";
  ctx.textAlign="center";
  ctx.fillText(LANG==="zh"
    ?"聖誕樹 · "+ornaments.length+" 個裝飾"
    :"The Christmas Tree · "+ornaments.length+(ornaments.length===1?" ornament":" ornaments"),W/2,H-36);
  var url=out.toDataURL("image/png");
  document.querySelector("#photoModal h2").textContent=T("gotIt");
  $("photoImg").src=url;
  var save=$("savePhoto");
  save.href=url;
  save.setAttribute("download","pixel-xmas-tree.png");
  $("photoModal").classList.add("open");
}
/* ---- save/share: Web Share with files (iOS Photos) -> download ---- */
var isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||
  (navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function saveBlob(blob,filename,title){
  var file=null;
  try{file=new File([blob],filename,{type:blob.type});}catch(e){}
  if(file&&navigator.canShare&&navigator.canShare({files:[file]})&&navigator.share){
    navigator.share({files:[file],title:title}).catch(function(){});
    return "share";
  }
  var a=document.createElement("a");
  a.href=URL.createObjectURL(blob);a.download=filename;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},4000);
  return "download";
}

/* ---- AR video recording: composite camera + tree + snow ---- */
var recorder=null,recChunks=[],recCanvas=null,recCtx=null,recRAF=0,lastVideoBlob=null,lastVideoName="";
function drawComposite(ctx,W,H){
  var video=$("camVideo");
  if(mode==="xr8"){
    ctx.drawImage($("xr8Feed"),0,0,W,H);
  }else if(mode==="camera"&&video.videoWidth){
    var scale=Math.max(W/video.videoWidth,H/video.videoHeight);
    ctx.drawImage(video,(W-video.videoWidth*scale)/2,(H-video.videoHeight*scale)/2,
      video.videoWidth*scale,video.videoHeight*scale);
  }else{ctx.fillStyle="#f4f0e4";ctx.fillRect(0,0,W,H);}
  ctx.drawImage(renderer.domElement,0,0,W,H);
}
function stopRecording(){
  if(recorder&&recorder.state!=="inactive")recorder.stop();
  cancelAnimationFrame(recRAF);
  var btn=document.getElementById("recordBtn");
  btn.classList.remove("recording");btn.textContent=T("record");
}
document.getElementById("recordBtn").addEventListener("click",function(){
  if(recorder&&recorder.state==="recording"){stopRecording();return;}
  if(mode==="xr"){
    showMsg(T("videoTipTitle"),T("videoTipBody"));
    return;
  }
  if(!((mode==="camera"&&cam.stage==="placed")||(mode==="xr8"&&xr.placed))){
    toast(T("placeFirst"));return;
  }
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){
    showMsg(T("noRecordTitle"),T("noRecordBody"));
    return;
  }
  recCanvas=document.createElement("canvas");
  recCanvas.width=720;
  recCanvas.height=mode==="xr8"?Math.round(720*innerHeight/innerWidth):1280;
  recCtx=recCanvas.getContext("2d");
  var stream=recCanvas.captureStream(30);
  var mimes=["video/mp4","video/webm;codecs=vp9","video/webm"];
  var mime="";
  for(var i=0;i<mimes.length;i++)
    if(MediaRecorder.isTypeSupported&&MediaRecorder.isTypeSupported(mimes[i])){mime=mimes[i];break;}
  try{recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined);}
  catch(e){showMsg(T("recordFailTitle"),T("recordFailBody"));return;}
  recChunks=[];
  recorder.ondataavailable=function(e){if(e.data&&e.data.size)recChunks.push(e.data);};
  recorder.onstop=function(){
    var type=recorder.mimeType||mime||"video/webm";
    lastVideoBlob=new Blob(recChunks,{type:type});
    lastVideoName="pixel-xmas-ar."+(type.indexOf("mp4")>=0?"mp4":"webm");
    var pv=document.getElementById("videoPreview");
    pv.src=URL.createObjectURL(lastVideoBlob);
    document.getElementById("videoModal").classList.add("open");
  };
  (function loop(){
    drawComposite(recCtx,recCanvas.width,recCanvas.height);
    if(recorder&&recorder.state==="recording")recRAF=requestAnimationFrame(loop);
  })();
  recorder.start(250);
  this.classList.add("recording");this.textContent=T("stop");
  toast(T("recordingToast"));
});
document.getElementById("closeVideo").addEventListener("click",function(){
  document.getElementById("videoModal").classList.remove("open");
});
document.getElementById("saveVideo").addEventListener("click",function(){
  if(lastVideoBlob)saveBlob(lastVideoBlob,lastVideoName,T("shareVideoTitle"));
});

/* ---- Instagram Story 1080x1920 with QR to PUBLIC_URL
   (assets/qr.png encodes PUBLIC_URL, defined in the config
   block at the top of this file) ---- */
var qrImg=new Image(); qrImg.src="assets/qr.png";
function contributorCount(){
  var seen={},n=0;
  allEntries.forEach(function(en){if(!seen[en.name]){seen[en.name]=1;n++;}});
  return n;
}
function downloadStory(){
  if(mode!=="normal"){toast(T("exitArFirst"));return;}
  var W=1080,H=1920,out=document.createElement("canvas");
  out.width=W;out.height=H;
  var ctx=out.getContext("2d");
  var grad=ctx.createLinearGradient(0,0,0,H);
  grad.addColorStop(0,"#f8f4e8");grad.addColorStop(.55,"#f4f0e4");grad.addColorStop(1,"#fde3f1");
  ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
  /* pixel confetti + frame */
  var r=rng(20261225),cols=["#f98cc7","#ff3f31","#c4dd68","#0dc681"];
  for(var i=0;i<220;i++){ctx.fillStyle=cols[(r()*cols.length)|0];
    ctx.globalAlpha=.35+r()*.6;var sz=6+r()*12;
    ctx.fillRect(r()*W,r()*H,sz,sz);}
  ctx.globalAlpha=1;
  for(var fx=0;fx<W;fx+=36){ctx.fillStyle=cols[(fx/36)%cols.length|0];
    ctx.fillRect(fx,0,36,18);ctx.fillRect(fx,H-18,36,18);}
  for(var fy=0;fy<H;fy+=36){ctx.fillStyle=cols[(fy/36)%cols.length|0];
    ctx.fillRect(0,fy,18,36);ctx.fillRect(W-18,fy,18,36);}
  ctx.textAlign="center";
  ctx.fillStyle="#07855a";
  ctx.font="700 30px 'Host Grotesk',sans-serif";
  ctx.fillText("P I X E L   X M A S",W/2,118);
  ctx.fillStyle="#0b3d2e";
  if(LANG==="zh"){
    ctx.font="900 72px 'Host Grotesk','PingFang TC','Microsoft JhengHei',sans-serif";
    ctx.fillText("一起裝飾聖誕樹",W/2,248);
  }else{
    ctx.font="400 44px 'Press Start 2P','Host Grotesk',monospace";
    ctx.fillText("Let's Decorate",W/2,202);
    ctx.fillText("the Christmas Tree",W/2,276);
  }
  
  /* Frame the full tree independently of the interactive camera. */
  var box={x:70,y:332,w:940,h:980};
  var photoCamera=new THREE.PerspectiveCamera(camera.fov,box.w/box.h,camera.near,camera.far);
  var treeCenter=new THREE.Vector3(0,25,0);
  photoCamera.position.copy(treeCenter).add(
    new THREE.Vector3().setFromSphericalCoords(112,1.49,0.35));
  photoCamera.lookAt(treeCenter);

  var rendererSize=renderer.getSize(new THREE.Vector2());
  var worldPosition=world.position.clone();
  var worldScale=world.scale.clone();
  try{
    renderer.setSize(box.w,box.h,false);
    world.position.set(0,0,0);
    world.scale.setScalar(1);
    renderer.render(scene,photoCamera);

    var bg=ctx.createLinearGradient(0,box.y,0,box.y+box.h);
    bg.addColorStop(0,skyCss.top);bg.addColorStop(0.6,skyCss.mid);bg.addColorStop(1,skyCss.horizon);
    ctx.fillStyle=bg;ctx.fillRect(box.x,box.y,box.w,box.h);
    ctx.drawImage(renderer.domElement,box.x,box.y,box.w,box.h);
  }finally{
    world.position.copy(worldPosition);
    world.scale.copy(worldScale);
    renderer.setSize(rendererSize.x,rendererSize.y,false);
    renderer.render(scene,camera);
  }
  ctx.lineWidth=8;ctx.strokeStyle="#0b3d2e";ctx.strokeRect(box.x,box.y,box.w,box.h);
  /* text left, QR right */
  var n=contributorCount();
  ctx.textAlign="left";ctx.fillStyle="#0b3d2e";
  ctx.font="900 50px 'Host Grotesk','PingFang TC','Microsoft JhengHei',sans-serif";
  var lines=LANG==="zh"
    ?(n===1?["我裝飾了聖誕樹，","把祝福送給你！"]
           :["我們 "+n+" 個人","一起裝飾了聖誕樹，","把祝福送給大家！"])
    :(n===1?["I decorated","the Christmas tree","and I'm sending","you my wishes!"]
           :[n+" of us decorated","the Christmas tree","together — sending","you our wishes!"]);
  lines.forEach(function(line,li){ctx.fillText(line,76,1420+li*72);});
  ctx.fillStyle="#ff3f31";ctx.font="700 34px 'Host Grotesk','PingFang TC','Microsoft JhengHei',sans-serif";
  ctx.fillText(LANG==="zh"?"聖誕快樂 🎄":"Merry Christmas 🎄",76,1745);
  var qrBox={x:716,y:1360,s:288};
  ctx.fillStyle="#ffffff";ctx.fillRect(qrBox.x-14,qrBox.y-14,qrBox.s+28,qrBox.s+28);
  ctx.lineWidth=6;ctx.strokeStyle="#0b3d2e";
  ctx.strokeRect(qrBox.x-14,qrBox.y-14,qrBox.s+28,qrBox.s+28);
  function finish(){
    if(qrImg.complete&&qrImg.naturalWidth)
      ctx.drawImage(qrImg,qrBox.x,qrBox.y,qrBox.s,qrBox.s);
    ctx.fillStyle="#0b3d2e";ctx.textAlign="center";
    ctx.font="900 38px 'Host Grotesk','PingFang TC','Microsoft JhengHei',sans-serif";
    ctx.fillText(T("decorateWithUs"),qrBox.x+qrBox.s/2,qrBox.y+qrBox.s+74);
    out.toBlob(function(blob){
      if(!blob)return;
      var canShareFile=false;
      try{canShareFile=!!(navigator.canShare&&navigator.canShare(
        {files:[new File([blob],"pixel-xmas-photo.png",{type:"image/png"})]}));}catch(e){}
      if(canShareFile){
        saveBlob(blob,"pixel-xmas-photo.png",T("sharePhotoTitle"));
        toast(T("saveImageShare"));
      }else if(isIOS){
        $("photoImg").src=out.toDataURL("image/png");
        var sv=$("savePhoto");sv.href=$("photoImg").src;
        sv.setAttribute("download","pixel-xmas-photo.png");
        document.querySelector("#photoModal h2").textContent=T("longPressSave");
        $("photoModal").classList.add("open");
      }else{
        saveBlob(blob,"pixel-xmas-photo.png",T("sharePhotoTitle"));
        toast(T("photoDownloaded"));
      }
    },"image/png");
  }
  if(qrImg.complete)finish();
  else{qrImg.onload=finish;qrImg.onerror=finish;}
}
if(document.fonts&&document.fonts.load)document.fonts.load('44px "Press Start 2P"').catch(function(){});
document.getElementById("storyBtn").addEventListener("click",downloadStory);
document.getElementById("collapseBtn").addEventListener("click",function(){
  var hadSelection=Boolean(selected);
  if(hadSelection)deselect();
  if(hadSelection&&window.innerWidth<900){
    setPanelCollapsed(false);
    return;
  }
  setPanelCollapsed(!$("sheet").classList.contains("collapsed"));
});
$("shutter").addEventListener("click",capturePhoto);
$("closePhoto").addEventListener("click",function(){$("photoModal").classList.remove("open");});
$("savePhoto").addEventListener("click",function(e){
  var href=this.href;
  if(href&&href.indexOf("data:image")===0&&navigator.canShare){
    e.preventDefault();
    fetch(href).then(function(r){return r.blob();}).then(function(blob){
      saveBlob(blob,"pixel-xmas-tree.png",T("shareTreeTitle"));
    }).catch(function(){});
  }
});
document.addEventListener("visibilitychange",function(){
  if(!document.hidden) clock.getDelta();
});
if(isDesktop()){var d=document.querySelector("details");if(d)d.open=true;}
layout();updateCamera();renderer.render(scene,camera);
window.addEventListener("load",function(){[60,400,1200].forEach(function(ms){setTimeout(function(){layout();if(mode!=="xr"){updateCamera();renderer.render(scene,camera);}},ms);});});
