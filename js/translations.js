/* ================================================================
   js/translations.js — 中英文文案
   語言偵測、STR 文案表、T()/TF()，以及把文案套到靜態介面。
   載入順序：第一個（其他檔案執行時都靠 T()/TF() 讀文案）。
   ================================================================ */
"use strict";
/* ================================================================
   中英文雙語介面 / Bilingual UI (zh + en)
   Auto-detects the device language: the first of navigator.languages
   that is Chinese or English wins (zh-* -> 中文, en-* -> English);
   anything else falls back to English. All interface copy lives in
   STR below; dynamic strings in the main script read it via T()/TF().
   User-entered names, ornament answers and wishes are never
   translated — only the interface around them.
   ================================================================ */
var LANG=(function(){
  var ls=(navigator.languages&&navigator.languages.length)?navigator.languages
        :[navigator.language||"en"];
  for(var i=0;i<ls.length;i++){
    if(/^zh/i.test(ls[i]))return "zh";
    if(/^en/i.test(ls[i]))return "en";
  }
  return "en";
})();
var STR={
en:{
  docTitle:"Let's Decorate the AR Christmas Tree",
  titleKicker:"PIXEL XMAS · CO-CREATE AR",
  titleHtml:"Let's Decorate the <span class=\"hl\">Christmas Tree</span>",
  stageAria:"3D Christmas tree, drag to rotate, middle-drag to pan, pinch or scroll to zoom",
  sheetAria:"Decorate together", decorate:"Start decorating",
  soundOn:"♪ On", soundOff:"♪ Off", soundAria:"Toggle sound",
  hidePanel:"Hide panel", showPanel:"Show panel",
  nameLabel:"Your name", namePh:"e.g. Kiki",
  ornLabel:"Ornament to hang", ornPh:"e.g. snowman, hot cocoa, my cat…",
  wishLabel:"A wish for everyone", wishPh:"Leave blank for a default wish",
  tryLabel:"Try:", chips:["snowman","gingerbread","reindeer","my cat"],
  hang:"Hang it on the tree!", carving:"Carving your ornament…",
  openAR:"Open AR", downloadPhoto:"Download Photo",
  modeNote:"Tap an ornament to see who hung it and their wish. Drag to rotate · middle-drag to pan · pinch to zoom.",
  seeAll:"See all decorations",
  footerHtml:"Created by <a class=\"by-link\" href=\"https://instagram.com/kikiwu404\" target=\"_blank\" rel=\"noopener noreferrer\">Kiki Wu</a> with Muse AI 💜 <a class=\"coffee-link\" href=\"https://buymeacoffee.com/kikiwu\" target=\"_blank\" rel=\"noopener noreferrer\">Buy me a coffee</a>",
  ornCardAria:"Ornament details", closeAria:"Close",
  galleryAria:"All decorations", backTree:"← Back to the tree",
  galleryTitleHtml:"We Wish You a <span class=\"hl\">Merry Christmas</span>",
  galleryEmpty:"No decorations yet — head back to the tree and hang the first one!",
  arAria:"AR mode", rescan:"Rescan floor", reposition:"Reposition", exitAR:"Exit AR",
rotate:"Rotate", rotateAria:"Rotate tree",
  record:"● Record", stop:"■ Stop",
  pauseRot:"Pause rotation", resumeRot:"Resume rotation",
  shutterAria:"Take photo",
  photoAria:"Photo preview", gotIt:"Got the shot!", photoAlt:"Your AR Christmas tree photo",
  savePhotos:"Save to Photos", keepPlaying:"Keep playing",
  photoSaveTip:"Tap “Save to Photos”, then choose “Save Image” in the share sheet — or long-press the photo to save it.",
  videoAria:"Video preview", recorded:"Recorded!",
  videoSaveTip:"Tap “Save to Photos”, then choose “Save Video” in the share sheet to add it to your library.",
  clearAria:"Clear all ornaments", clearTitle:"Clear all ornaments?",
  notYet:"Not yet", yesClear:"Yes, clear", msgOk:"Got it",
  pageError:"Something went wrong: {0} — please refresh the page.",
  loadFailed:"load failed",
  defaultBlessing:"Merry Christmas, peace and joy to everyone!",
  hungBy:"Hung by {0}",
  hungToast:"<b>{0}</b> hung “{2}”<br><em>{3}</em>",
  letterOrn:"letter ornament", pixelOrn:"pixel ornament",
  needName:"Enter your name first, so everyone knows who hung it.",
  needOrn:"Type the ornament you want, e.g. “snowman”.",
  carvingToast:"Carving a pixel ornament for “{0}”…",
  clearedToast:"All ornaments cleared. Play again!",
  syncFail:"Saved on this device, but syncing to the shared tree failed. Check your connection and reload.",
  loadFail:"Couldn't load the shared tree — showing this device's ornaments for now.",
  noneHung:"You have not hung any ornaments yet — add one first!",
  cardAria:"Ornament {0} hung by {1}", thumbAria:"{0} ornament hung by {1}",
  hintReady:"<span class='mode'>Place the tree</span> Tap in the lower half of the screen.",
  hintPlaced:"<span class='mode'>Placed!</span> Drag to move. Pinch to resize · twist to rotate.",
  hintPlacedMini:"<span class='mode'>Placed!</span> Drag to move · pinch to resize · twist to rotate.",
  hintXrScan:"<span class='mode'>Detecting the floor…</span> Move your phone slowly to scan the floor.",
  hintXrRescan:"<span class='mode'>Detecting the floor…</span> Move your phone slowly to scan the floor; when the pink ring appears, tap to place the tree.",
  hintXrFound:"<span class='mode'>Floor found!</span> Aim the pink ring at the floor and tap to place the tree.",
  hintAnchored:"<span class='mode'>Anchored to the floor!</span> Hold and move your phone to drag it; release to re-anchor.",
  hintAnchoredMini:"<span class='mode'>Anchored!</span> Hold + move phone to drag it again.",
  hintXrPlaced:"<span class='mode'>Placed!</span> Anchored to the floor. Hold + move your phone to move it; the slider rotates it.",
  tapLower:"Tap in the lower half of the screen to place the tree.",
  camNoSupportTitle:"This browser cannot open the camera",
  camNoSupportBody:"This browser can't show the live camera. Try Chrome or Safari on your phone, or use Download Photo.",
  camDeniedTitle:"Camera unavailable",
  camDeniedBody:"Camera permission is off. Allow camera access in your browser settings, then tap Open AR again — or use Download Photo.",
  photoTipTitle:"Photo tip for AR mode",
  photoTipBody:"Use your phone's screenshot buttons, or exit AR and tap Download Photo.",
  videoTipTitle:"Video tip for AR mode",
  videoTipBody:"Use your phone's screen recording. In camera mode, Record works here.",
  placeFirst:"Place the tree on the floor first, then record.",
  noRecordTitle:"This browser cannot record video",
  noRecordBody:"This browser can't record video. Use the shutter or screen recording.",
  recordFailTitle:"Recording failed to start",
  recordFailBody:"Recording couldn't start. Try the shutter or screen recording.",
  recordingToast:"Recording… move slowly; the tree stays put.",
  exitArFirst:"Exit AR first, then tap Download Photo.",
  saveImageShare:"Choose “Save Image” in the share sheet to save it to Photos.",
  longPressSave:"Long-press the image to save it to Photos.",
  photoDownloaded:"Photo downloaded (1080×1920).",
  sharePhotoTitle:"Christmas Tree", shareVideoTitle:"Christmas tree AR video",
  shareTreeTitle:"Christmas Tree", decorateWithUs:"Decorate with us!",
},
zh:{
  docTitle:"一起裝飾AR聖誕樹",
  titleKicker:"PIXEL XMAS · 一起共創 AR",
  titleHtml:"一起裝飾<span class=\"hl\">聖誕樹</span>",
  stageAria:"3D 聖誕樹，拖曳旋轉、滑鼠中鍵拖曳平移、雙指或滾輪縮放",
  sheetAria:"一起裝飾", decorate:"開始裝飾吧",
  soundOn:"♪ 開", soundOff:"♪ 關", soundAria:"開關聲音",
  hidePanel:"收起面板", showPanel:"展開面板",
  nameLabel:"你的名字", namePh:"例如：Kiki",
  ornLabel:"想掛的裝飾", ornPh:"例如：雪人、熱可可、我的貓…",
  wishLabel:"給大家的祝福", wishPh:"留空就用預設祝福",
  tryLabel:"試試看：", chips:["雪人","薑餅人","馴鹿","我的貓"],
  hang:"掛上聖誕樹！", carving:"雕刻裝飾中…",
  openAR:"開啟 AR", downloadPhoto:"下載照片",
  modeNote:"點裝飾看是誰掛的和祝福。拖曳旋轉 · 中鍵平移 · 雙指縮放。",
  seeAll:"看全部裝飾",
  footerHtml:"Created by <a class=\"by-link\" href=\"https://instagram.com/kikiwu404\" target=\"_blank\" rel=\"noopener noreferrer\">Kiki Wu</a> with Muse AI 💜 <a class=\"coffee-link\" href=\"https://buymeacoffee.com/kikiwu\" target=\"_blank\" rel=\"noopener noreferrer\">Buy me a coffee</a>",
  ornCardAria:"裝飾詳情", closeAria:"關閉",
  galleryAria:"全部裝飾", backTree:"← 回到聖誕樹",
  galleryTitleHtml:"祝你<span class=\"hl\">聖誕快樂</span>",
  galleryEmpty:"還沒有裝飾——回到聖誕樹，掛上第一個吧！",
  arAria:"AR 模式", rescan:"重新掃描地板", reposition:"重新放置", exitAR:"離開 AR",
rotate:"旋轉", rotateAria:"旋轉聖誕樹",
  record:"● 錄影", stop:"■ 停止",
  pauseRot:"暫停旋轉", resumeRot:"繼續旋轉",
  shutterAria:"拍照",
  photoAria:"照片預覽", gotIt:"拍好了！", photoAlt:"你的 AR 聖誕樹照片",
  savePhotos:"存到相簿", keepPlaying:"繼續玩",
  photoSaveTip:"點「存到相簿」，在分享選單選「儲存影像」；也可以長按照片存下來。",
  videoAria:"影片預覽", recorded:"錄好了！",
  videoSaveTip:"點「存到相簿」，在分享選單選「儲存影片」，就會存進你的相簿。",
  clearAria:"清除全部裝飾", clearTitle:"清除全部裝飾？",
  notYet:"先不要", yesClear:"好，清除", msgOk:"知道了",
  pageError:"出了點問題：{0}——請重新整理頁面。",
  loadFailed:"載入失敗",
  defaultBlessing:"聖誕快樂，祝大家平安喜樂！",
  hungBy:"由 {0} 掛上",
  hungToast:"<b>{0}</b> 掛上了「{2}」<br><em>{3}</em>",
  letterOrn:"文字裝飾", pixelOrn:"像素裝飾",
  needName:"先填你的名字，大家才知道是誰掛的。",
  needOrn:"輸入想掛的裝飾，例如「雪人」。",
  carvingToast:"正在雕你的「{0}」像素裝飾…",
  clearedToast:"裝飾都清除了，再玩一次吧！",
  syncFail:"已存在這台裝置，但同步到大家的樹失敗。檢查網路後重新整理。",
  loadFail:"載入大家的樹失敗，先顯示這台裝置的裝飾。",
  noneHung:"你還沒掛任何裝飾——先掛一個吧！",
  cardAria:"「{0}」裝飾，由 {1} 掛上", thumbAria:"「{0}」裝飾，由 {1} 掛上",
  hintReady:"<span class='mode'>放置聖誕樹</span>點一下畫面下半部。",
  hintPlaced:"<span class='mode'>放好了！</span>拖曳可移動位置。雙指縮放 · 扭轉旋轉。",
  hintPlacedMini:"<span class='mode'>放好了！</span>拖曳移動 · 雙指縮放 · 扭轉旋轉。",
  hintXrScan:"<span class='mode'>正在偵測地板…</span>慢慢移動手機掃描地板。",
  hintXrRescan:"<span class='mode'>正在偵測地板…</span>慢慢移動手機掃描地板；粉紅色圓圈出現後，點一下放下聖誕樹。",
  hintXrFound:"<span class='mode'>找到地板了！</span>把粉紅色圓圈對準地板，點一下放下聖誕樹。",
  hintAnchored:"<span class='mode'>已固定在地板上！</span>按住螢幕移動手機拖曳，放開重新固定。",
  hintAnchoredMini:"<span class='mode'>已固定！</span>按住螢幕移動手機可再拖曳。",
  hintXrPlaced:"<span class='mode'>放好了！</span>已固定在地板上。按住螢幕移動手機可移動，滑桿調整旋轉。",
  tapLower:"點一下畫面下半部，放置聖誕樹。",
  camNoSupportTitle:"這個瀏覽器無法開啟相機",
  camNoSupportBody:"這個瀏覽器不支援即時相機。用手機 Chrome / Safari 開 AR，或用「下載照片」。",
  camDeniedTitle:"相機無法使用",
  camDeniedBody:"相機權限沒開。在瀏覽器設定允許相機，再點「開啟 AR」；或用「下載照片」。",
  photoTipTitle:"AR 模式拍照小提示",
  photoTipBody:"用手機截圖按鍵存下來，或離開 AR 點「下載照片」。",
  videoTipTitle:"AR 模式錄影小提示",
  videoTipBody:"用手機螢幕錄影；相機模式可以直接點錄影。",
  placeFirst:"先把聖誕樹放到地板上，再錄影。",
  noRecordTitle:"這個瀏覽器無法錄影",
  noRecordBody:"這個瀏覽器不支援網頁錄影。用拍照，或手機螢幕錄影。",
  recordFailTitle:"錄影無法開始",
  recordFailBody:"錄影開不起來。試試拍照或螢幕錄影。",
  recordingToast:"錄影中…慢慢移動，樹會固定在原地。",
  exitArFirst:"先離開 AR，再點「下載照片」。",
  saveImageShare:"在分享選單選「儲存影像」，存到相簿。",
  longPressSave:"長按圖片，存到相簿",
  photoDownloaded:"照片已下載（1080×1920）。",
  sharePhotoTitle:"聖誕樹", shareVideoTitle:"聖誕樹 AR 影片",
  shareTreeTitle:"聖誕樹", decorateWithUs:"一起來裝飾！",
}};
function T(k){var v=STR[LANG][k];return v==null?STR.en[k]:v;}
function TF(k){var s=T(k);for(var i=1;i<arguments.length;i++)
  s=s.split("{"+(i-1)+"}").join(arguments[i]);return s;}
/* apply the detected language to every static interface element */
(function applyI18n(){
  document.documentElement.lang=(LANG==="zh")?"zh-Hant":"en";
  document.title=T("docTitle");
  function el(id){return document.getElementById(id);}
  function qs(sel){return document.querySelector(sel);}
  function qsa(sel){return document.querySelectorAll(sel);}
  el("stage").setAttribute("aria-label",T("stageAria"));
  qs(".title-en").textContent=T("titleKicker");
  qs("h1").innerHTML=T("titleHtml");
  el("sheet").setAttribute("aria-label",T("sheetAria"));
  el("panelTitle").textContent=T("decorate");
  var sb=el("soundBtn");
  sb.textContent=T("soundOff"); sb.setAttribute("aria-label",T("soundAria"));
  el("collapseBtn").textContent=T("hidePanel");
  [["nickname","nameLabel","namePh"],["answer","ornLabel","ornPh"],
   ["blessing","wishLabel","wishPh"]].forEach(function(f,i){
    qs("label[for="+f[0]+"]").innerHTML=
      "<span class=\"num\">"+(i+1)+"</span>"+T(f[1]);
    el(f[0]).placeholder=T(f[2]);
  });
  qs(".chips .lab").textContent=T("tryLabel");
  el("hangBtn").textContent=T("hang");
  el("arBtn").textContent=T("openAR");
  el("storyBtn").textContent=T("downloadPhoto");
  el("modeNote").textContent=T("modeNote");
  el("seeAllBtn").innerHTML=T("seeAll")+
    " <span class=\"count\">(<span id=\"seeAllCount\"></span>)</span>"+
    " <span class=\"arr\" aria-hidden=\"true\">→</span>";
  qsa(".site-footer").forEach(function(f){f.innerHTML=T("footerHtml");});
  el("ornCard").setAttribute("aria-label",T("ornCardAria"));
  el("ornClose").setAttribute("aria-label",T("closeAria"));
  el("galleryView").setAttribute("aria-label",T("galleryAria"));
  el("galleryBack").textContent=T("backTree");
  qs(".gallery-title").innerHTML=T("galleryTitleHtml");
  el("galleryEmpty").textContent=T("galleryEmpty");
  el("arUI").setAttribute("aria-label",T("arAria"));
  el("rescanBtn").textContent=T(document.body.classList.contains("camera-on")?"reposition":"rescan");
  el("exitAr").textContent=T("exitAR");
  qs(".sliders label").childNodes[0].textContent=T("rotate");
  el("rotSlider").setAttribute("aria-label",T("rotateAria"));
  el("recordBtn").textContent=T("record");
  el("rotateBtn").textContent=T("pauseRot");
  el("shutter").setAttribute("aria-label",T("shutterAria"));
  el("photoModal").setAttribute("aria-label",T("photoAria"));
  qs("#photoModal h2").textContent=T("gotIt");
  el("photoImg").alt=T("photoAlt");
  el("savePhoto").textContent=T("savePhotos");
  el("closePhoto").textContent=T("keepPlaying");
  qs("#photoModal p").textContent=T("photoSaveTip");
  el("videoModal").setAttribute("aria-label",T("videoAria"));
  qs("#videoModal h2").textContent=T("recorded");
  el("saveVideo").textContent=T("savePhotos");
  el("closeVideo").textContent=T("keepPlaying");
  qs("#videoModal p").textContent=T("videoSaveTip");
  el("clearModal").setAttribute("aria-label",T("clearAria"));
  qs("#clearModal h2").textContent=T("clearTitle");
  el("cancelClear").textContent=T("notYet");
  el("confirmClear").textContent=T("yesClear");
  el("msgOk").textContent=T("msgOk");
})();
