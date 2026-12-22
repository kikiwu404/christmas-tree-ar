"use strict";

var xr8Feed=$("xr8Feed");
var xr8Modules=[];
var xr8LoadPromise=null;
var xr8Ready=false;
var xr8LimitedSince=null;
var xr8Attempt=null;
var xr8Ray=new THREE.Raycaster();
var xr8Floor=new THREE.Plane(new THREE.Vector3(0,1,0),0);
var xr8Point=new THREE.Vector3();
var xr8ScreenPoint=new THREE.Vector2();

function xr8FloorPoint(x,y){
  xr8Ray.setFromCamera(xr8ScreenPoint.set(x,y),camera);
  var point=xr8Ray.ray.intersectPlane(xr8Floor,xr8Point);
  return point&&point.distanceTo(camera.position)<=8?point:null;
}

function placeXR8Tree(clientX,clientY){
  if(!xr8Ready||xr.placed)return;
  var bounds=stage.getBoundingClientRect();
  var point=xr8FloorPoint(
    (clientX-bounds.left)/bounds.width*2-1,
    1-(clientY-bounds.top)/bounds.height*2
  );
  if(!point)return;
  xr.pos.copy(point);
  xr.placed=true;
  setArStatus(null);
  reticle.visible=false;
  applyWorld();
}

function resetXR8Placement(){
  xr.placed=false;
  xr8Ready=false;
  xr8LimitedSince=null;
  reticle.visible=false;
  if(xr8Modules.length)window.XR8.XrController.recenter();
  setArStatus(xr8Modules.length?"arScanning":"arLoading");
  applyWorld();
}

function exitXR8(){
  if(mode!=="xr8")return;
  mode="normal";
  setArStatus(null);
  xr8Attempt=null;
  xr8LimitedSince=null;
  xr8Ready=false;
  xr.placed=false;
  reticle.visible=false;
  if(recorder&&recorder.state==="recording")stopRecording();
  var engine=window.XR8;
  if(engine){
    try{engine.stop();}catch(error){console.warn(error);}
    try{engine.removeCameraPipelineModules(xr8Modules);}catch(error){console.warn(error);}
  }
  xr8Modules=[];
  document.body.classList.remove("xr8-on");
  $("rescanBtn").textContent=T("rescan");
  resetRoomLight();
  layout();
  updateCamera();
}

function failXR8(error){
  if(mode!=="xr8")return;
  if(error)console.warn(error);
  exitXR8();
  showMsg(T("xr8ErrorTitle"),T("xr8ErrorBody"));
}

function startXR8(engine){
  if(mode!=="xr8")return;
  try{
    engine.XrController.configure({scale:"absolute"});
    xr8Modules=[
      engine.GlTextureRenderer.pipelineModule(),
      engine.XrController.pipelineModule(),
      {
        name:"christmas-tree-world",
        onStart:function(){
          setArStatus("arScanning");
          engine.XrController.updateCameraProjectionMatrix({
            origin:{x:0,y:1.6,z:0},
            facing:{x:0,y:0,z:0,w:1}
          });
        },
        onCameraStatusChange:function(event){
          if(event.status==="failed")failXR8();
        },
        onException:failXR8,
        onUpdate:function(event){
          if(mode!=="xr8")return;
          var pose=event.processCpuResult&&event.processCpuResult.reality;
          var position=pose&&pose.position, rotation=pose&&pose.rotation;
          xr8Ready=!!(position&&rotation&&pose.intrinsics&&pose.trackingStatus==="NORMAL");
          if(position&&rotation&&pose.intrinsics){
            camera.position.set(position.x,position.y,position.z);
            camera.quaternion.set(rotation.x,rotation.y,rotation.z,rotation.w);
            camera.projectionMatrix.fromArray(pose.intrinsics);
            camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
            camera.updateMatrixWorld();
          }
          var point=xr8Ready&&!xr.placed?xr8FloorPoint(0,-0.25):null;
          reticle.visible=!!point;
          if(xr8Ready||!xr.placed){
            xr8LimitedSince=null;
          }else if(xr8LimitedSince===null){
            xr8LimitedSince=performance.now();
          }
          var trackingLimited=xr8LimitedSince!==null&&performance.now()-xr8LimitedSince>=750;
          setArStatus(xr.placed
            ?(trackingLimited?"arTrackingLimited":null)
            :(point?"arPlace":"arScanning"));
          if(point)reticle.position.copy(point);
        }
      }
    ];
    engine.addCameraPipelineModules(xr8Modules);
    engine.run({canvas:xr8Feed,glContextConfig:{preserveDrawingBuffer:true}});
  }catch(error){
    failXR8(error);
  }
}

function enterXR8(){
  if(mode!=="normal")return;
  deselect();
  cancelFocus();
  xr.placed=false;
  xr.scale=0.5;
  xr.yaw=0;
  reticle.visible=false;
  mode="xr8";
  setArStatus("arLoading");
  document.body.classList.add("xr8-on");
  $("rescanBtn").textContent=T("reposition");
  syncSliders();
  layout();
  var attempt={};
  xr8Attempt=attempt;
  loadXR8().then(function(engine){
    if(mode==="xr8"&&xr8Attempt===attempt)startXR8(engine);
  }).catch(function(error){
    if(xr8Attempt===attempt)failXR8(error);
  });
}

function loadXR8(){
  if(window.XR8&&window.XR8.XrController)return Promise.resolve(window.XR8);
  if(xr8LoadPromise)return xr8LoadPromise;
  xr8LoadPromise=new Promise(function(resolve,reject){
    var script=document.createElement("script");
    var timer=setTimeout(function(){finish(false);},20000);
    function finish(loaded){
      clearTimeout(timer);
      window.removeEventListener("xrloaded",onLoaded);
      script.onerror=null;
      if(loaded)resolve(window.XR8);
      else{
        script.remove();
        reject(new Error("8th Wall engine failed to load"));
      }
    }
    function onLoaded(){finish(true);}
    window.addEventListener("xrloaded",onLoaded);
    script.src="https://cdn.jsdelivr.net/npm/@8thwall/engine-binary@1/dist/xr.js";
    script.crossOrigin="anonymous";
    script.dataset.preloadChunks="slam";
    script.onerror=function(){finish(false);};
    document.head.appendChild(script);
  }).catch(function(error){
    xr8LoadPromise=null;
    throw error;
  });
  return xr8LoadPromise;
}

// Start downloading after the normal page loads. Camera access still
// starts only when the visitor presses Open AR.
if(isIOS&&window.isSecureContext){
  window.addEventListener("load",function(){
    loadXR8().catch(function(){ /* A later Open AR tap can retry. */ });
  },{once:true});
}
