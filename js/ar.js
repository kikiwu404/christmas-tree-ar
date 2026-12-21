/* ================================================================
   js/ar.js — AR 模式
   WebXR 地板偵測放置（Android Chrome），其他裝置用即時相機
   疊加（iPhone Safari）。載入順序：最後（用到 app.js 的
   mode / cam / xr / layout / applyWorld 等全域狀態）。
   ================================================================ */
"use strict";
/* ================================================================
   AR: WebXR floor placement where supported (Android Chrome),
   live-camera overlay everywhere else (iPhone Safari included)
   ================================================================ */
var arHint=$("arHint"),rotSlider=$("rotSlider");
var arHintTimer=null;
/* Show an AR hint; when miniHtml is given (placement done), shrink to
   that small one-liner after a few seconds so it stops covering the
   camera view. Any new hint cancels the pending shrink. */
function showArHint(html,miniHtml){
  clearTimeout(arHintTimer);
  arHint.classList.remove("hint-mini");
  arHint.innerHTML=html;
  if(miniHtml){
    arHintTimer=setTimeout(function(){
      arHint.innerHTML=miniHtml;
      arHint.classList.add("hint-mini");
    },6000);
  }
}
function resetArHint(){
  clearTimeout(arHintTimer);
  arHint.classList.remove("hint-mini");
}
var camStream=null;
function syncSliders(){
  if(mode==="camera")
    rotSlider.value=Math.round(THREE.MathUtils.radToDeg(cam.yaw)%360);
  else if(mode==="xr")
    rotSlider.value=Math.round(THREE.MathUtils.radToDeg(xr.yaw)%360);
}
rotSlider.addEventListener("input",function(){
  var v=THREE.MathUtils.degToRad(+rotSlider.value);
  if(mode==="camera")cam.yaw=v; else if(mode==="xr")xr.yaw=v;
  applyWorld();
});
function showMsg(title,body){
  $("msgTitle").textContent=title; $("msgBody").textContent=body;
  $("msgModal").classList.add("open");
}
$("msgOk").addEventListener("click",function(){$("msgModal").classList.remove("open");});

function setCameraStage(stageName){
  cam.stage=stageName;
  document.body.classList.toggle("floor-ready",stageName==="ready");
  document.body.classList.toggle("floor-placed",stageName==="placed");
  if(stageName==="ready")
    showArHint(T("hintReady"));
  else if(stageName==="placed")
    showArHint(T("hintPlaced"),T("hintPlacedMini"));
  applyWorld();
}
function cameraTap(clientX,clientY){
  if(cam.stage!=="ready")return;
  var nx=clientX/window.innerWidth, ny=clientY/window.innerHeight;
  if(ny<0.42){toast(T("tapLower"));return;}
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
  else if(mode==="xr"){
    xr.placed=false;xr.found=false;reticle.visible=false;
    document.body.classList.remove("floor-ready","floor-placed");
    document.body.classList.add("floor-scanning");
    applyWorld();
    showArHint(T("hintXrRescan"));}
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
  resetArHint();
  cam.stage="idle";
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
    document.body.classList.add("xr-on","floor-scanning");
    document.body.classList.remove("floor-ready","floor-placed");
    showArHint(T("hintXrScan"));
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
      if(xr.placed)showArHint(T("hintAnchored"),T("hintAnchoredMini"));
    });
    session.addEventListener("select",function(){
      if(reticle.visible&&!xr.placed){
        xr.pos.copy(reticle.position);
        xr.placed=true;
        document.body.classList.remove("floor-scanning","floor-ready");
        document.body.classList.add("floor-placed");
        applyWorld();
        if(xr.hitPose&&xr.hitPose.createAnchor){
          xr.hitPose.createAnchor().then(function(a){xr.anchor=a;}).catch(function(){});
        }
        showArHint(T("hintXrPlaced"),T("hintAnchoredMini"));
      }
    });
    session.addEventListener("end",function(){
      xr.session=null;xr.hitSource=null;xr.anchor=null;xr.lightProbe=null;reticle.visible=false;resetRoomLight();
      resetArHint();
      document.body.classList.remove("xr-on","floor-scanning","floor-ready","floor-placed");
      mode="normal"; layout();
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
      xr.placed=true; applyWorld();
    });
  }).catch(function(){
    enterCameraMode();   /* XR refused → camera overlay still works */
  });
}
$("arBtn").addEventListener("click",function(){
  // Use screen-space placement on iPhone regardless of XR availability.
  if(/iPhone|iPod/i.test(navigator.userAgent)){
    enterCameraMode();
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
  else if(mode==="camera") exitCameraMode();
});
