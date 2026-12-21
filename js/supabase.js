/* ================================================================
   js/supabase.js — Supabase 串接設定 + 儲存層
   ★ 上傳 GitHub 前只需要看這個檔案最上方的設定區 ★
   PUBLIC_URL 與 SUPABASE_CONFIG 都在下面；建表 SQL 也在設定區
   註解裡，複製到 Supabase SQL Editor 執行一次即可。
   載入順序：translations.js 之後、app.js 之前。
   ================================================================ */
"use strict";
/* ================================================================
   ★ 設定區 / Site config（上傳 GitHub 前只需要看這裡）★
   ----------------------------------------------------------------
   PUBLIC_URL：Download Photo 裡 QR code 連到的公開網址。
   SUPABASE_CONFIG：填了 url + anonKey 就自動切換成共享模式
   （大家掛的裝飾彙總在同一棵樹上，即時同步）；留空就是本機版，
   裝飾只存在訪客自己裝置的 localStorage，行為和以前一樣。

   Supabase 串接步驟：
     1. 到 supabase.com 建一個專案（免費方案即可）。
     2. 左側選單 SQL Editor → New query，把下面這段 SQL 整段
        貼上執行（建表 + RLS + Realtime + 3 個種子裝飾，
        重複執行也安全，不會重複建種子）。
     3. 從專案的 Connect 取得 Project URL 和 Publishable key，
        填入下方的 url 和 anonKey，
        重新上傳到 GitHub 即可，不用改其他程式。
   前端可使用 Publishable key 或舊版 anon key。
   Secret key 和 service_role key 只應保存在後端。
   想隱藏某個裝飾：到 Supabase Dashboard → Table Editor →
   ornaments，把那一列的 is_hidden 改成 true，重新整理就消失
   （公開權限只有讀取未隱藏的 + 新增，不能改也不能刪）。

   ---------- 以下 SQL 整段複製到 Supabase SQL Editor ----------
   create extension if not exists pgcrypto;

   create table if not exists public.ornaments (
     id uuid primary key default gen_random_uuid(),
     name text not null check (char_length(name) between 1 and 12),
     ornament_text text not null
       check (char_length(ornament_text) between 1 and 24),
     wish text check (wish is null or char_length(wish) <= 60),
     model_kind text not null default 'glyph'
       check (model_kind in ('compositional', 'emoji', 'glyph')),
     model_key text check (model_key is null or char_length(model_key) <= 32),
     seed bigint not null default 0,
     slot_index integer not null default 0 check (slot_index >= 0),
     locale text check (locale is null or char_length(locale) <= 16),
     is_hidden boolean not null default false,
     created_at timestamptz not null default now()
   );
   create index if not exists ornaments_visible_created_idx
     on public.ornaments (created_at desc) where is_hidden = false;

   alter table public.ornaments enable row level security;
   grant select, insert on table public.ornaments to anon;
   drop policy if exists "anyone can read visible ornaments" on public.ornaments;
   create policy "anyone can read visible ornaments"
     on public.ornaments for select to anon using (is_hidden = false);
   drop policy if exists "anyone can hang an ornament" on public.ornaments;
   create policy "anyone can hang an ornament"
     on public.ornaments for insert to anon with check (is_hidden = false);
   -- 故意不建 update / delete policy：公開端不能改、不能刪。

   do $$
   begin
     alter publication supabase_realtime add table public.ornaments;
   exception when duplicate_object then null;
   end $$;

   insert into public.ornaments
     (id, name, ornament_text, wish, model_kind, model_key,
      seed, slot_index, locale, is_hidden)
   values
     ('00000000-0000-4000-8000-000000000001', 'Kiki', 'flower',
      'May something beautiful bloom for you this Christmas.',
      'compositional', 'flower', 1676522857, 0, 'en', false),
     ('00000000-0000-4000-8000-000000000002', 'Kiki', 'mulled wine',
      'Stay warm, stay cozy, and cheers to you!',
      'compositional', 'mulledwine', 3195217810, 1, 'en', false),
     ('00000000-0000-4000-8000-000000000003', 'Kiki', 'snowman',
      'Wishing you a soft, snowy, happy Christmas!',
      'compositional', 'snowman', 4175575151, 2, 'en', false)
   on conflict (id) do nothing;
   ---------- SQL 結束 ----------
   ================================================================ */
var PUBLIC_URL="https://kikiwu404.github.io/christmas-tree-ar";
var SUPABASE_CONFIG={
  url:"https://spqqbifrfcyzfazyycki.supabase.co",            /* ← Supabase Project URL，例："https://xxxx.supabase.co" */
  anonKey:"sb_publishable_Z6YhTeqOUFidhU6uwf5i0w_ShonOptz",        /* ← Publishable key（sb_publishable_...）或舊版 anon key */
  table:"ornaments"  /* ← 資料表名稱，和上面建表的表名一致 */
};

/* ================================================================
   儲存層 / Ornament storage
   ----------------------------------------------------------------
   設定區在本檔最上方（SUPABASE_CONFIG + 建表 SQL）。
   url + anonKey 都填了 → 共享模式：載入 ornaments 資料表
   最新 300 筆（is_hidden=false）、Realtime 訂閱新裝飾即時上樹、
   掛裝飾時 insert 並先樂觀顯示、回傳/即時推播用 id 去重、
   上傳失敗保留在本機並提示，之後自動補傳。
   沒填 → 本機模式：裝飾只存訪客裝置的 localStorage，行為不變。
   模型重建：compositional 用 model_key + seed；emoji / glyph
   用 ornament_text 重新跑原本的生成流程，seed 保證配色、
   圖案、大小在每台裝置都長一樣。slot_index 決定掛的位置。
   公開權限沒有 update / delete：清除功能只清這台裝置的畫面
   （記在本機 hiddenIds），不會刪掉大家樹上的裝飾；
   要下架裝飾請到 Supabase Dashboard 把 is_hidden 改成 true。
   名字欄位和祝福欄位的記憶永遠只存本機，不上傳。
   介面（呼叫端只用這幾個方法）：
     OrnamentStore.mode             "local" | "supabase"
     .loadLocal() / .attach(state) / .saveLocal()
     .add(entry) -> Promise<bool>   掛新裝飾：寫本機，共享模式再上傳
     .clearMine() -> Promise<bool>  只清本機（遠端無 delete 權限）
     .fetchShared() -> Promise<entry[]|null>  最新 300 筆，未隱藏
     .uploadMissing(entries, remoteIds) -> Promise<bool>  補傳未同步的
     .subscribeShared(onEntry) -> Promise<bool>  Realtime 新裝飾推播
   ================================================================ */
var SEED_IDS={ /* 和建表 SQL 裡種子裝飾的 id 一致，去重 + 中文文案靠它 */
  "00000000-0000-4000-8000-000000000001":"flower",
  "00000000-0000-4000-8000-000000000002":"mulledwine",
  "00000000-0000-4000-8000-000000000003":"snowman"
};
function isUuid(v){
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    .test(String(v||""));
}
function newUuid(){
  if(window.crypto&&crypto.randomUUID)return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c){
    var r=Math.random()*16|0;
    return (c==="x"?r:(r&0x3|0x8)).toString(16);
  });
}
function createOrnamentStore(config){
  var LS_KEY="pixel-xmas-ar-v1";
  var url=(config.url||"").trim().replace(/\/+$/,"");
  var anonKey=(config.anonKey||"").trim();
  var table=/^[A-Za-z0-9_]+$/.test(config.table||"")?config.table:"ornaments";
  var remote=!!(url&&anonKey&&window.fetch);
  var state=null;
  function lsGet(k){try{return localStorage.getItem(k);}catch(e){return null;}}
  function lsSet(k,v){try{localStorage.setItem(k,v);}catch(e){}}
  var deviceId=lsGet(LS_KEY+"-device");
  if(!deviceId){
    deviceId="d"+Date.now().toString(36)+"-"+
      Math.floor(Math.random()*1e9).toString(36);
    lsSet(LS_KEY+"-device",deviceId);
  }
  function saveLocal(){if(state)lsSet(LS_KEY,JSON.stringify(state));}
  function headers(extra){
    var h={apikey:anonKey};
    if(!anonKey.startsWith("sb_publishable_"))h.Authorization="Bearer "+anonKey;
    if(extra)for(var k in extra)h[k]=extra[k];
    return h;
  }
  function endpoint(qs){return url+"/rest/v1/"+table+(qs?"?"+qs:"");}
  function entrySeed(en){
    if(typeof en.seed==="number"&&isFinite(en.seed))return en.seed>>>0;
    en.seed=hashStr([en.answer,en.name,en.uid||en.ts||"",en.type].join("|"));
    return en.seed;
  }
  function entryToRow(en){
    /* id 在前端先產生：樂觀顯示的裝飾和 insert 回傳、Realtime
       推播都是同一個 id，去重靠它；重試上傳也不會變兩筆 */
    if(!isUuid(en.remoteId))en.remoteId=isUuid(en.uid)?en.uid:newUuid();
    var kind=MODELS[en.type]?"compositional"
      :(en.type==="emoji"?"emoji":"glyph");
    return {id:en.remoteId,
      name:String(en.name||"").slice(0,12),
      ornament_text:String(en.answer||"").slice(0,24),
      wish:String(en.blessing||"").slice(0,60)||null,
      model_kind:kind,
      model_key:kind==="compositional"?en.type
        :(kind==="emoji"?(en.emoji||null):null),
      seed:entrySeed(en),
      slot_index:(typeof en.slotIndex==="number"&&en.slotIndex>=0)
        ?Math.floor(en.slotIndex):0,
      locale:en.locale||LANG,
      is_hidden:false};
  }
  function rowToEntry(row){
    if(!row||!row.id||!row.name||!row.ornament_text)return null;
    var answer=String(row.ornament_text).slice(0,24);
    var en={uid:String(row.id),remoteId:String(row.id),
      name:String(row.name).slice(0,12),answer:answer,
      blessing:String(row.wish||"").slice(0,60),
      seed:(typeof row.seed==="number"&&isFinite(row.seed))
        ?row.seed>>>0:undefined,
      slotIndex:(typeof row.slot_index==="number"&&row.slot_index>=0)
        ?Math.floor(row.slot_index):undefined,
      locale:row.locale?String(row.locale).slice(0,16):undefined,
      ts:Date.parse(row.created_at)||0,pendingSync:false};
    if(row.model_kind==="compositional"&&MODELS[row.model_key]){
      en.type=row.model_key;              /* model_key + seed 重建 */
    }else if(row.model_kind==="emoji"){
      var em=matchEmoji(answer);          /* ornament_text 重生 */
      if(em){en.type="emoji";en.emoji=em.emoji;en.emojiLabel=em.label;}
      else en.type="glyph";
    }else if(row.model_kind==="glyph"){
      en.type="glyph";                    /* ornament_text 重生字形 */
    }else{                                /* 舊資料/欄位缺失時照新掛流程判斷 */
      var comp=matchModelLen(answer),em2=matchEmoji(answer);
      if(em2&&comp&&em2.len<=comp.len)em2=null;
      en.type=em2?"emoji":(comp?comp.type:"glyph");
      if(em2){en.emoji=em2.emoji;en.emojiLabel=em2.label;}
    }
    if(SEED_IDS[en.uid]){en.starter=true;en.starterKey=SEED_IDS[en.uid];}
    return en;
  }
  function postEntry(en){
    return fetch(endpoint(),{method:"POST",
      headers:headers({"Content-Type":"application/json",
        Prefer:"return=representation"}),
      body:JSON.stringify(entryToRow(en))})
      .then(function(res){
        if(res.status===409)return true; /* 已上傳過（重試），算成功 */
        if(!res.ok)throw new Error("supabase "+res.status);
        return res.json().then(function(rows){
          if(rows&&rows[0]&&rows[0].id)en.remoteId=String(rows[0].id);
          return true;
        });
      })
      .then(function(ok){
        if(ok){en.pendingSync=false;saveLocal();}
        return ok;
      })
      .catch(function(){
        en.pendingSync=true;saveLocal();   /* 保留本機，之後補傳 */
        return false;
      });
  }
  var realtimePromise=null;
  function subscribeShared(onEntry){
    if(!remote)return Promise.resolve(false);
    if(realtimePromise)return realtimePromise;
    /* 只在共享模式才載入 supabase-js（Realtime 用）；載入失敗
       就靠定時同步備援，不影響掛裝飾 */
    realtimePromise=new Promise(function(resolve){
      function start(){
        try{
          var client=window.supabase.createClient(url,anonKey);
          client.channel("ornaments-live")
            .on("postgres_changes",
              {event:"INSERT",schema:"public",table:table},
              function(payload){
                if(payload.new&&payload.new.is_hidden)return;
                var en=rowToEntry(payload.new);
                if(en)onEntry(en);
              })
            .subscribe(function(status){
              resolve(status==="SUBSCRIBED");
            });
        }catch(e){resolve(false);}
      }
      if(window.supabase&&window.supabase.createClient){start();return;}
      var sc=document.createElement("script");
      sc.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js";
      sc.onload=start;
      sc.onerror=function(){resolve(false);};
      document.head.appendChild(sc);
    });
    return realtimePromise;
  }
  return {
    mode:remote?"supabase":"local",
    deviceId:deviceId,
    loadLocal:function(){
      var s={nickname:"",blessing:"",mine:[],hiddenIds:[]};
      try{
        var saved=JSON.parse(lsGet(LS_KEY)||"null");
        if(saved&&Array.isArray(saved.mine))s=saved;
      }catch(e){}
      if(!Array.isArray(s.hiddenIds))s.hiddenIds=[];
      return s;
    },
    attach:function(s){state=s;},
    saveLocal:saveLocal,
    add:function(en){
      saveLocal();
      if(!remote)return Promise.resolve(true);
      en.pendingSync=true;saveLocal();
      return postEntry(en);
    },
    clearMine:function(){
      /* 遠端沒有 delete 權限，只清本機；clearAllOrnaments 會把
         自己裝飾的 id 記進 hiddenIds，這台裝置不再顯示它們 */
      saveLocal();
      return Promise.resolve(true);
    },
    fetchShared:function(){
      if(!remote)return Promise.resolve(null);
      return fetch(endpoint("select=id,name,ornament_text,wish,"+
          "model_kind,model_key,seed,slot_index,locale,created_at"+
          "&is_hidden=eq.false&order=created_at.desc&limit=300"),
        {headers:headers()})
        .then(function(res){
          if(!res.ok)throw new Error("supabase "+res.status);
          return res.json();
        })
        .then(function(rows){
          var out=[];
          (rows||[]).slice().reverse().forEach(function(row){
            var en=rowToEntry(row); if(en)out.push(en);
          });
          return out;   /* 最新 300 筆，轉回時間順序掛上樹 */
        })
        .catch(function(){return null;});
    },
    uploadMissing:function(entries,remoteIds){
      if(!remote)return Promise.resolve(true);
      var jobs=entries
        .filter(function(en){
          if(en.starter)return false;
          var rid=en.remoteId||(isUuid(en.uid)?en.uid:null);
          if(rid&&remoteIds[rid]){en.pendingSync=false;return false;}
          return en.pendingSync||!rid;
        })
        .map(function(en){return postEntry(en);});
      if(!jobs.length){saveLocal();return Promise.resolve(true);}
      return Promise.all(jobs).then(function(rs){
        saveLocal();
        return rs.every(function(ok){return ok;});
      });
    },
    subscribeShared:subscribeShared
  };
}
var OrnamentStore=createOrnamentStore(SUPABASE_CONFIG);
window.OrnamentStore=OrnamentStore; /* 下載後在 console 可檢查 mode */
