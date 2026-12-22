"use strict";
var rotSlider=$("rotSlider"),scaleSlider=$("scaleSlider"),arHint=$("arHint");
var arHintKey=null;
function setArStatus(key){
  if(arHintKey===key)return;
  arHintKey=key;
  arHint.textContent=key?T(key):"";
  arHint.hidden=!key;
}
var camStream=null;
function syncSliders(){
  if(mode==="camera")
    rotSlider.value=Math.round(THREE.MathUtils.radToDeg(cam.yaw)%360);
  else if(mode==="xr"||mode==="xr8")
    rotSlider.value=Math.round(THREE.MathUtils.radToDeg(xr.yaw)%360);
  scaleSlider.value=Math.round(100*(mode==="camera"?cam.userScale:xr.scale));
}
rotSlider.addEventListener("input",function(){
  var v=THREE.MathUtils.degToRad(+rotSlider.value);
  if(mode==="camera")cam.yaw=v; else if(mode==="xr"||mode==="xr8")xr.yaw=v;
  applyWorld();
});
function setARScale(scale){
  scale=THREE.MathUtils.clamp(scale,Number(scaleSlider.min)/100,Number(scaleSlider.max)/100);
  if(mode==="camera"){
    cam.userScale=scale;
    cam.scale=cam.floorScale*scale;
  }else if(mode==="xr"||mode==="xr8"){
    xr.scale=scale;
  }
  syncSliders();
  applyWorld();
}
scaleSlider.addEventListener("input",function(){setARScale(Number(scaleSlider.value)/100);});
function showMsg(title,body){
  $("msgTitle").textContent=title; $("msgBody").textContent=body;
  $("msgModal").classList.add("open");
}
$("msgOk").addEventListener("click",function(){$("msgModal").classList.remove("open");});

function setCameraStage(stageName){
  cam.stage=stageName;
  setArStatus(stageName==="ready"?"arOverlayPlace":null);
  document.body.classList.toggle("floor-ready",stageName==="ready");
  document.body.classList.toggle("floor-placed",stageName==="placed");
  applyWorld();
}
function cameraTap(clientX,clientY){
  if(cam.stage!=="ready")return;
  var nx=clientX/window.innerWidth, ny=clientY/window.innerHeight;
  if(ny<0.42)return;
  cam.x=THREE.MathUtils.clamp((nx-0.5)*72,-34,34);
  cam.y=THREE.MathUtils.clamp(26-(ny-0.5)*82,-20,24);
  cam.floorScale=THREE.MathUtils.clamp(0.99-cam.y*0.018,0.44,1.28);
  cam.scale=cam.floorScale*cam.userScale;
  setCameraStage("placed");
}
document.getElementById("rotateBtn").addEventListener("click",function(){
  autoRotOn=!autoRotOn;
  this.textContent=autoRotOn?T("pauseRot"):T("resumeRot");
});
document.getElementById("rescanBtn").addEventListener("click",function(){
  if(mode==="camera")setCameraStage("ready");
  else if(mode==="xr8"){
    resetXR8Placement();
  }else if(mode==="xr"){
    xr.placed=false;xr.found=false;reticle.visible=false;
    setArStatus("arScanning");
    document.body.classList.remove("floor-ready","floor-placed");
    document.body.classList.add("floor-scanning");
    applyWorld();
  }
});
function enterCameraMode(){
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){
    showMsg(T("camNoSupportTitle"),T("camNoSupportBody"));
    return;
  }
  navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false})
  .then(function(stream){
    camStream=stream;
    var video=$("camVideo");
    video.srcObject=stream;
    return video.play();
  }).then(function(){
    mode="camera";
    document.body.classList.add("camera-on");
    cam={x:0,y:0,scale:0.81,yaw:0,userScale:1,floorScale:0.81,stage:"ready"};
    deselect();
    $("rescanBtn").textContent=T("reposition");
    view.az=0.35;view.pol=1.22;view.radius=104;
    syncSliders(); layout(); setCameraStage("ready");
  }).catch(function(err){
    showMsg(T("camDeniedTitle"),T("camDeniedBody"));
  });
}
function exitCameraMode(){
  if(camStream){camStream.getTracks().forEach(function(t){t.stop();});camStream=null;}
  $("camVideo").srcObject=null;
  document.body.classList.remove("camera-on","floor-scanning","floor-ready","floor-placed");
  cam.stage="idle";
  setArStatus(null);
  $("rescanBtn").textContent=T("rescan");
  mode="normal"; resetRoomLight(); layout();
}
function enterXR(){
  var overlayRoot=document.getElementById("arUI");
  navigator.xr.requestSession("immersive-ar",{
    requiredFeatures:["hit-test"],
    optionalFeatures:["dom-overlay","local-floor","anchors","light-estimation"],
    domOverlay:{root:overlayRoot}
  }).then(function(session){
    xr.session=session; xr.placed=false; xr.found=false; xr.dragging=false; xr.scale=1; xr.yaw=0; deselect();
    mode="xr";
    setArStatus("arScanning");
    document.body.classList.add("xr-on","floor-scanning");
    document.body.classList.remove("floor-ready","floor-placed");
    syncSliders(); layout();   /* full-screen canvas for XR */
    session.addEventListener("selectstart",function(){
      xr.dragging=true;
      if(xr.anchor){try{xr.anchor.delete();}catch(e){} xr.anchor=null;}
    });
    session.addEventListener("selectend",function(){
      xr.dragging=false;
      if(xr.placed&&xr.hitPose&&xr.hitPose.createAnchor){
        xr.hitPose.createAnchor().then(function(a){xr.anchor=a;}).catch(function(){});
      }
    });
    session.addEventListener("select",function(){
      if(reticle.visible&&!xr.placed){
        xr.pos.copy(reticle.position);
        xr.placed=true;
        setArStatus(null);
        document.body.classList.remove("floor-scanning","floor-ready");
        document.body.classList.add("floor-placed");
        applyWorld();
        if(xr.hitPose&&xr.hitPose.createAnchor){
          xr.hitPose.createAnchor().then(function(a){xr.anchor=a;}).catch(function(){});
        }
      }
    });
    session.addEventListener("end",function(){
      xr.session=null;xr.hitSource=null;xr.anchor=null;xr.lightProbe=null;reticle.visible=false;resetRoomLight();
      document.body.classList.remove("xr-on","floor-scanning","floor-ready","floor-placed");
      mode="normal"; setArStatus(null); layout();
    });
    renderer.xr.setReferenceSpaceType("local");
    return renderer.xr.setSession(session).then(function(){
      return session.requestReferenceSpace("viewer");
    }).then(function(viewerSpace){
      xr.refSpace=renderer.xr.getReferenceSpace();
      return session.requestHitTestSource({space:viewerSpace});
    }).then(function(src){
      xr.hitSource=src;
      if(session.requestLightProbe)
        session.requestLightProbe().then(function(p){xr.lightProbe=p;}).catch(function(){});
    }).catch(function(){ /* hit-test unavailable: tree stays at default spot */ 
      xr.placed=true; setArStatus(null); applyWorld();
    });
  }).catch(function(){
    enterCameraMode();   /* XR refused → camera overlay still works */
  });
}
$("arBtn").addEventListener("click",function(){
  if(isIOS){
    enterXR8();
    return;
  }
  if(navigator.xr&&navigator.xr.isSessionSupported){
    navigator.xr.isSessionSupported("immersive-ar").then(function(ok){
      if(ok) enterXR(); else enterCameraMode();
    }).catch(enterCameraMode);
  }else{
    enterCameraMode();
  }
});
$("exitAr").addEventListener("click",function(){
  if(mode==="xr"&&xr.session) xr.session.end();
  else if(mode==="xr8") exitXR8();
  else if(mode==="camera") exitCameraMode();
});
