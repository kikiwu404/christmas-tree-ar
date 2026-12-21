/* ================================================================
   js/ornaments.js — 裝飾物生成器
   輸入文字 → voxel 像素模型（組成式模型 / emoji 雕刻 / 字形），
   generateOrnamentVoxel(entry, seed, acc) 是對外入口。
   載入順序：three.min.js 之後、app.js 之前（app 掛裝飾時呼叫）。
   ================================================================ */
"use strict";
/* ================================================================
   Decorate Christmas Tree — public prototype
   Voxel ornament library: each model is a pixel map extruded into
   3 layers of cubes. Per-instance seed (answer + nickname + saved uid)
   drives accent colors, hue shift, front pattern, accessory, size and
   tilt, so even the same word hung twice looks visibly different.
   ================================================================ */
function hashStr(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
function rng(seed){var a=seed>>>0;return function(){a|=0;a=a+0x6D2B79F5|0;var t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

var ACCENTS=[
  ["#ff3f31","#c4dd68"],["#f98cc7","#0dc681"],["#0dc681","#f98cc7"],["#c4dd68","#ff3f31"],
  ["#4361ee","#ffd60a"],["#ef476f","#06d6a0"],["#f77f00","#d62828"],["#00b4d8","#ff8fab"],
  ["#80b918","#ffb703"],["#e63946","#2ec4b6"],["#ff70a6","#ffd670"],["#5e60ce","#64dfdf"]
];
var BASE_PAL={
  K:"#232323",W:"#ffffff",w:"#e8f4ff",E:"#1a1a2e",R:"#ff3f31",r:"#d92c1e",O:"#f77f00",
  G:"#ffb703",g:"#e09f00",T:"#8a5a33",t:"#6b4226",S:"#ffd9b3",P:"#f98cc7",p:"#fbd7ea",
  N:"#2b2d5c",C:"#fff3d6",c:"#f4d8a0",L:"#bde0fe",B:"#a9713f",D:"#5c3a21",Y:"#ffe45e",
  V:"#0dc681",v:"#0a9e68",M:"#f98cc7",F:"#ffd60a",b:"#a9713f"
};

/* Each model: label (zh), keywords, palette overrides, pixel rows. */
var MODELS={
snowman:{label:"snowman",keys:["雪人","snowman","雪寶"],pal:{},rows:[
"....KKKKK","...KKKKKKK","...KAAAAAK","..KKKKKKKKK","....WWWWW","...WEWWWEW",
"...WWOOOWW","...WKWKWKW","....WWWWW","..AAAAAAAAA",".AAWWWWWWWAA","T..WWWWWWW..T",
".T.WWKWWKW.T.","..WWWWWWWWW","..WWWWKWWWW","..WWWWWWWWW","...WWWWWWW"]},
gingerbread:{label:"gingerbread person",keys:["薑餅人","餅乾人","gingerbread man","薑餅","gingerbread"],pal:{},rows:[
"....bbbbb","...bbbbbbb","..bWbbbbbWb","..bEbbbbEb","..bbbbbbb","..bbbRbbb",
"...bbbbb",".bbbAAAbbb","bb.bbbbb.bb","bW.bAbAb.Wb","...bbbbb","...bb.bb",
"..bb...bb",".bW.....Wb"]},
reindeer:{label:"reindeer",keys:["紅鼻子馴鹿","馴鹿","麋鹿","魯道夫","reindeer","rudolph","鹿"],pal:{},rows:[
".T..T...T..T",
".TT.T...T.TT",
"..TTT...TTT",
"...T.....T",
"..bbbbbbbbb",
".bbbbbbbbbbb",
".bEbbbbbbEb",
"..bbcccccbb",
"..bccRRRccb",
"...ccccccc",
"....AAAAA",
"...AAAAAAA"]},
santa:{label:"Santa",keys:["聖誕老人","聖誕老公公","耶誕老人","santa claus","santa","老公公"],pal:{},rows:[
".....RRRR","....RRRRRRW","...RRRRRR","..RRRRRRR",".WWWWWWWWW",
"..SSSSSSS","..SESSSES","..SSSPSSS",".WWWWWWWWW","WWWWWWWWWWW",
"WWWWAAWWWWW",".WWWWWWWWW","..WWWWWWW","...WWWWW"]},
star:{label:"star",keys:["樹頂星","五角星","星星","孤單","孤獨","tree topper","star","許願","星"],pal:{},rows:[
"......G",".....GGG",".....GGG","....GGGGG","GGGGGGGGGGGGG",".GGGGGGGGGGG",
"..GGEEGGEEGG","...GGPPPPGG","...GGGGGGG","..GGGGGGGGG","..GGG...GGG",
".GGG.....GGG","GG.........GG"]},
gift:{label:"gift",keys:["聖誕禮物","禮物盒","禮物","gift box","gift","present","包裹"],pal:{},rows:[
"..BB...BB",".B..B.B..B","..BBBBBBB",".AAAAAAAAAAA","AAAAAAAAAAAAA",
"BBBBBGGGBBBBB","AAAAAGGGAAAAA","AAAAAGGGAAAAA","AAAAAGGGAAAAA",
"AAAAAGGGAAAAA",".AAAAGGGAAAA"]},
cat:{label:"cat",keys:["貓","cat","喵"],pal:{},rows:[
".OO.......OO",".OPO.....OPO",".OOOOOOOOOOO",".OtOOOOOOOtO",".OEEOOOOOEEO",
".OOOOOPOOOOO",".WOOOOOOOOOW","..OOOKKKOOO","...AAAAAAA","..OOOOOOOOO",
".OOOOOOOOOOO",".OOOWWWWWOOO",".OOOWWWWWOOO","..OOOOOOOOO",".OOO.....OOO"]},
dog:{label:"dog",keys:["狗","dog","汪","小狗"],pal:{},rows:[
".DD.......DD",".DDD.....DDD",".DDcccccccDD",".DcEEcccEEcD","..cccccccc",
"..ccccccccc","..cccKKKccc","...ccPPPcc","....AAAAA","...ccccccc",
"..ccccccccc","..ccWWWWWcc","..ccWWWWWcc","...cc...cc"]},
coffee:{label:"coffee",keys:["咖啡","coffee","拿鐵","美式"],pal:{},rows:[
"..L...L","...L.L","..L...L",".CCCCCCCCC","CCCCCCCCCCC",".WWWWWWWWW",
".WAAAAAAAWW",".WAAWWAAW.W",".WAAAAAAAWW",".WWWWWWWWW","..WWWWWWW",
"...bbbbb"]},
cake:{label:"cake",keys:["蛋糕","cake","草莓蛋糕","甜點"],pal:{},rows:[
"......R",".....RRR","......T","..PPPPPPPPP",".PWPWPWPWPWP",
".CCCCCCCCCCC",".AAAAAAAAAAA",".CCCCCCCCCCC",".PPPPPPPPPPP",
"LLLLLLLLLLLLL",".LLLLLLLLLLL"]},
bell:{label:"bell",keys:["金鈴鐺","鈴鐺","聖誕歌","jingle bell","bell","鈴"],pal:{},rows:[
"...RR...RR...",
"..RRRR.RRRR..",
"...RRRGRRR...",
".....GGG.....",
"....GGGGG....",
"...GGGGGGG...",
"...GWGGGGG...",
"..GGGGGGGGG..",
"..GGGGGGGGG..",
".GGGGGGGGGGG.",
"GGGGGGGGGGGGG",
".....KKK....."]},
heart:{label:"heart",keys:["愛心","愛","心","heart","喜歡","戀愛"],pal:{},rows:[
".RRRR...RRRR","RWWRRRRRRRRRR","RWRRRRRRRRRRR","RRRERRRERRRRR",
"RRRRRPPPRRRRR",".RRRRRRRRRRR","..RRRRRRRRR","...RRRRRRR",
"....RRRRR",".....RRR","......R"]},
snowflake:{label:"snowflake",keys:["雪花","snowflake","下雪","雪"],pal:{L:"#5fb2ec"},rows:[
"L.....L.....L",
".L....L....L",
"..L...L...L",
"...L..L..L",
"L...L.L.L...L",
".LLLLLLLLLLL",
"....LLLLL",
".LLLLLLLLLLL",
"L...L.L.L...L",
"...L..L..L",
"..L...L...L",
".L....L....L",
"L.....L.....L"]},
stocking:{label:"stocking",keys:["聖誕襪子","聖誕襪","襪子","襪","christmas stocking","stocking","sock"],pal:{},rows:[
".WWWWWWWW",
".WWWWWWWW",
".RRRRRRRR",
".RWRWRWRW",
".RRRRRRRR",
".RRRRRRR",
".RRRRRR",
".RRRRRR",
".RRRRRRRR",
".RRRRRRRRR",
".WRRRRRRRRR",
".WWRRRRRRRW",
"..WWWWWWWWW"]},
candycane:{label:"candy cane",keys:["拐杖糖","candy cane","拐杖"],pal:{},rows:[
"..RRRRRRR..",".RWWRRWWWR.",".WW.....RR.",".RR.....WW.",".WW.....RR.",
".RR........",".WW........",".RR........",".WW........",".RR........",
".WW........",".RR........",".WW........",".RR........"]},
candy:{label:"candy",keys:["糖果","軟糖","硬糖","wrapped candy","candy","糖"],pal:{},rows:[
"BB...........BB",
"BBB..AAAAA..BBB",
".BBBAAAAAAABBB.",
"..BAAAAAAAAAB..",
".BBAAWAAAAAABB.",
"BBBAAAAAAAAABBB",
".BBAAAAABAAABB.",
"..BAAAAAAAAAB..",
".BBBAAAAAAABBB.",
"BBB..AAAAA..BBB",
"BB...........BB"]},
lollipop:{label:"lollipop",keys:["棒棒糖","lollipop","波板糖"],pal:{},rows:[
"....AAAAA....",
"..AAAAAAAAA..",
".AWABBBBBAAA.",
".AABBBBBBBAA.",
"AAABAAAAABAAA",
"AAABAABBBAAAA",
"AAABAABBBAAAA",
"AAABAAAAABAAA",
"AAABBBBBBBAAA",
".AABBBBBBBAA.",
".AAABBBBBAAA.",
"..AAAAAAAAA..",
"....AAAAA....",
"......c......",
"......c......"]},
santahat:{label:"Santa hat",keys:["聖誕老人帽","聖誕帽","耶誕帽","santa hat","christmas hat"],pal:{},rows:[
"......RRRR...",".....RRRRRWW.","....RRRRRRWW.","....RRRRRr...",
"...RRRRRr....","...RRRRr.....","..RRRRRr.....",".WWWWWWWWWWW.",
"WWWWWWWWWWWWW",".WWWWWWWWWWW."]},
bauble:{label:"bauble",keys:["聖誕彩球","聖誕球","彩球","裝飾球","球飾","christmas bauble","bauble","ornament ball"],pal:{},rows:[
".....GGG.....","....GGGGG....","...AAAAAAA...","..AAWAAAAAA..",
".AAWAAAAAAAB.",".AAAAAAAAAAA.","ABBBBBBBBBBBA",".AAAAAAAAAAA.",
".AABAAABAAAB.",".AAAAAAAAAAA.","..AAAAAAAAA..","...AAAAAAA...",
".....AAA....."]},
bow:{label:"ribbon bow",keys:["蝴蝶結","緞帶","絲帶","ribbon","bow"],pal:{},rows:[
"AAAA.......AAAA",
"AWAAAA...AAAAWA",
"AAAAABB.BBAAAAA",
".AAAABGGGBAAAA.",
"..AAABGGGBAAA..",
"...AABGGGBAA...",
"...AA.GGG.AA...",
"...AAA...AAA...",
"...AAA...AAA...",
"..AAAA...AAAA..",
"..AA.A...A.AA.."]},
wreath:{label:"wreath",keys:["聖誕花圈","花圈","christmas wreath","wreath"],pal:{},rows:[
".....VVVVV.....",
"...VVVVVVVVV...",
"..VVRVVVVVRVV..",
".VVVVVVVVVVVVV.",
".VVv.......vVV.",
"VVVv.......vVVV",
"VVRv.......vRVV",
"VVVv.......vVVV",
".VVv.......vVV.",
".VVVVVVVVVVVVV.",
"..VVRVVAAVRVV..",
"...VVVAAAAVVV...",
".....AA..AA...."]},
icicle:{label:"icicle",keys:["冰柱","冰錐","icicle"],pal:{L:"#7cc4f5"},rows:[
"....GGG....",
"...GGGGG...",
".WWWWWWWWW.",
"..WLLLLLW..",
"..LLLLLLL..",
"...LLLLL...",
"...LLWLL...",
"...LLLLL...",
"....LLL....",
"....LWL....",
"....LLL....",
".....L.....",
".....L.....",
".....W....."]},
holly:{label:"holly",keys:["冬青葉","冬青","holly"],pal:{},rows:[
".V.........V.",
"VVV.......VVV",
"VVVVV...VVVVV",
"VVVVVV.VVVVVV",
".VVVVRRRVVVV.",
"..VVVRWRVVV..",
"..VVVRRRVVV..",
".VVVVRRRVVVV.",
"VVVVVV.VVVVVV",
"VVVVV.V.VVVVV",
".VVV..V..VVV.",
"..V...V...V.."]},
mistletoe:{label:"mistletoe",keys:["槲寄生","mistletoe"],pal:{},rows:[
"......T......",
"..VVV.T.VVV..",
".VVVVVTVVVVV.",
".VVVVV.VVVVV.",
"..VVV...VVV..",
"......T......",
"..WW..T..WW..",
".WWWW...WWWW.",
".WWcW...WWcW.",
"..WW.....WW..",
"....WWWW.....",
"....WcWW.....",
".....WW......"]},
nutcracker:{label:"nutcracker",keys:["胡桃鉗","胡桃夾子","nutcracker"],pal:{},rows:[
"...KKKKKKK...","...KGGGGGK...","...KKKKKKK...","...SSSSSSS...",
"...SESSSES...","...SSSPSSS...","..WWWWWWWWW..","..WWKKKKKWW..",
"...WWWWWWW...",".GRRRRGRRRRG.",".SRRRRGRRRRS.","..RRRRGRRRR..",
"..GGGGGGGGG..","..NNNNNNNNN..","..NNN...NNN..",".KKKK...KKKK."]},
sleigh:{label:"sleigh",keys:["聖誕雪橇","雪橇","雪車","鹿車","sleigh"],pal:{},rows:[
"..AAAA.........",
".ABBBBA....RR..",
".VVVVVV...RRRR.",
"RRVVVVRRRRRRR..",
"RRRRRRRRRRRRRR.",
"RRWRRRRRRRRRR..",
".RRRRRRRRRR....",
"..RRRRRRRR.....",
"..G.......G....",
"..GGGGGGGGGGG..",
".GG........GGG."]},
minitree:{label:"mini tree",keys:["聖誕樹","耶誕樹","christmas tree","xmas tree","松樹","樹","tree"],pal:{},rows:[
".....G","....GGG",".....V","....VVV","...VVAVV","..VVVVVVV",
"...VVBVV","..VVVVVVV",".VVAVVVVAV","VVVVVVVVVVV",".VVVBVVVVV",
"....TTT","....TTT"]},
angel:{label:"angel",keys:["小天使","天使","christmas angel","angel"],pal:{},rows:[
"...GGGGGGG...",
"..G.......G..",
"...GGGGGGG...",
"..YYYYYYYYY..",
"..YSSSSSSSY..",
"..YSESSSESY..",
"...SSPPPSS...",
"....SSSSS....",
".LLWWWWWWWLL.",
"LLLWWWGGWWLLL",
"LL.WWGGWWW.LL",
"...WWGGWWWW...",
"..WWWWWWWWW..",
".WWWWWWWWWWW."]},
penguin:{label:"penguin",keys:["企鵝","penguin"],pal:{},rows:[
"....NNNNN","...NNNNNNN","..NWWNNNWWN","..NENNNNEN","..NNNOOONN",
"...NNNNNN","..AAAAAAAAA",".NNWWWWWWWNN","NNNWWWWWWWNNN","NN.WWWWWWW.NN",
".N.WWWWWWW.N","...WWWWWWW","...OO...OO"]},
cocoa:{label:"hot cocoa",keys:["熱可可","可可","cocoa","巧克力","熱巧克力"],pal:{},rows:[
"..L...L","...L.L",".DDDDDDDDD",".DWWWDWWWD",".AAAAAAAAA",
".AWWWWWWWA.A",".AWEEWEEWA..A",".AWWPPWWWA.A",".AAAAAAAAA",
"..AAAAAAA","...BBBBB"]},
poinsettia:{label:"poinsettia",keys:["聖誕紅","poinsettia"],pal:{},rows:[
".......R.......",
"..R...RRR...R..",
".RRR.RRRRR.RRR.",
".RRRRRRRRRRRRR.",
"..RRRRGGGRRRR..",
"RRRRRGGGGGRRRRR",
".RRRRGYGYGRRRR.",
"..RRRRGGGRRRR..",
".RRRRRRRRRRRRR.",
"..VVRRRRRRRVV..",
".VVVVV.R.VVVVV.",
"..VVV..T..VVV..",
"......TTT......"]},
flower:{label:"flower",keys:["花朵","玫瑰","鬱金香","向日葵","櫻花","花束","flower","rose","tulip","sunflower","花"],pal:{},rows:[
"....PPP.PPP....","...PpPPPPPpP...","..PPpPPPPPpPP..",".PPPPYYYYYPPPP.",
".PpPPYEYEYPPpP.","..PPYYYYYYYPP..","..PpPYYPYYPpP..","...PPYYYYYPP...",
"....PPPPPPP....",".......V.......","..VV...V.......",".VVVV..V..VV...",
"..VVV.V.VVVV...","....VVVVVV.....",".......V.......","......AAA......",".....AAAAA....."]},
mulledwine:{label:"mulled wine",keys:["熱紅酒","紅酒","葡萄酒","mulled","wine"],pal:{},rows:[
"..L.....L......","...L...L...TT..","..L.....L.TT...","...L...L.T.....",
".WWWWWWWWWT....",".WrrrrrrrW.OO..",".WrRrrRrRWOOYO.",".WrrrrrrrW.OO..",
"..WrrrrrW......","...WWWWW.......",".....WW........",".....WW........",
"....WWWW.......","...WWWWWW......"]},
gingerhouse:{label:"little house",keys:["薑餅屋","gingerbread house"],pal:{},rows:[
".......W.......","......WWW......",".....WRRRW.....","....WRRRRRW....",
"...WRRRRRRRW...","..WWWWWWWWWWW..","..bbbbbbbbbbb..","..bWWbbbbbWWb..",
"..bWEYbbbYEWb..","..bbbbbGbbbbb..","..bbbbTTTbbbb..","..bbbbTGTbbbb..",
"..bbbbTTTbbbb..",".WWbbbbbbbbbWW."]},
candle:{label:"candle",keys:["蠟燭","candle","燭光","溫暖","溫馨"],pal:{},rows:[
"......Y......",
".....YYY.....",
".....YOY.....",
"....YOOOY....",
".....YYY.....",
"......K......",
"..CCCCCCCCC..",
"..CAAAAAAAC..",
"..CCCCCCCCC..",
"..CCCCCCCCC..",
"..CAAAAAAAC..",
"..CCCCCCCCC..",
".GGGGGGGGGGG.",
"GGGGGGGGGGGGG"]},
sweater:{label:"sweater",keys:["毛衣","sweater","針織"],pal:{},rows:[
"....KKKKKKK....","...KWWWWWWWK...","..AAAAAAAAAAA..",".AAAAAAAAAAAAA.",
"AAAAAAAAAAAAAAA","AAA.AAAAAAA.AAA","AAA.AAWAAWAAAAA".replace("AAAAA",".AAA"),
"AAA.AAAAAAA.AAA",".AA.AAAAAAA.AA.",".AA.AAAAAAA.AA.","...AAAAAAAAA...",
"...ABABABABA...","...AAAAAAAAA..."]},
scarf:{label:"scarf",keys:["圍巾","圍脖","scarf"],pal:{},rows:[
"...AAAAAAAAA...","..AAAAAAAAAAA..","..ABABABABABA..","..AAAAAAAAAAA..",
"...AAAAAAAAA...","....AAAAAAA....","....ABABABA....","....AAAAAAA....",
"....ABABABA....","....AAAAAAA....","....A.A.A.A....","....A.A.A.A...."]},
gloves:{label:"gloves",keys:["連指手套","手套","gloves","mittens","mitten"],pal:{},rows:[
"..AAA.....AAA..",".AAAAA...AAAAA.",".AAAAAA.AAAAAA.","AAAAAAA.AAAAAAA",
"AAAAAAA.AAAAAAA",".AAAAA...AAAAA.",".AAAAA...AAAAA.",".WWWWW...WWWWW.",
".WABAW...WABAW.",".WWWWW...WWWWW."]},
turkey:{label:"turkey",keys:["火雞","turkey","烤雞"],pal:{},rows:[
".O..R..O..R..O.",".OO.RR.O.RR.OO.","..OOOOOOOOOOO..",".ORROOOOOOORRO.",
"..OOObbbbOOO...","...ObbbbbbbO...","..ObbEbbbEbO...","..ObbbbObbbO...",
"...ObbRRRbbO...","....bbbbbbb....","...WWbbbbbWW...","..WWWW...WWWW.."]},
cookie:{label:"cookie",keys:["薑餅餅乾","巧克力餅乾","聖誕餅乾","gingerbread cookie","christmas cookie","餅乾","cookie","曲奇"],pal:{},rows:[
"....ccccccc....","..ccccccccccc..",".cccDDccccDDcc.",".ccccccccccccc.",
"ccDDccccDDccccc","ccccccccccccccc","cccDDccccccDDcc",".ccccccccccccc.",
".ccDDccccDDccc.","..ccccccccccc..","....ccccccc...."]},
strawberry:{label:"strawberry",keys:["草莓","strawberry"],pal:{},rows:[
".......V.......","..VV..VVV..VV..",".VVVVVVVVVVVVV.","..RRRRRRRRRRR..",
".RRWRRRRRWRRRR.",".RRRRRWRRRRRRR.","..RRWRRRRRWRR..","..RRRRRWRRRRR..",
"...RRWRRRWRR...","...RRRRRRRRR...","....RRWRRRR....",".....RRRRR.....",
"......RRR......",".......R......."]},
apple:{label:"apple",keys:["蘋果","apple"],pal:{},rows:[
".......T.......",".......T.VVV...","......TTVVVVV..","....RRRR.VVV...",
"..RRRRRRRRRRR..",".RWWRRRRRRRRRR.",".RWRRRRRRRRRRR.",".RRRRRRRRRRRRR.",
".RRRRRRRRRRRRR.","..RRRRRRRRRRR..","..RRRRRRRRRRR..","...RRRR.RRRR..."]},
orange:{label:"orange",keys:["橘子","柳橙","orange","柑橘"],pal:{},rows:[
".......T.......","......TVVVV....",".....VVVVVV....","....OOOOOOOO...",
"..OOOOOOOOOOOO.",".OWWOOOOOOOOOO.",".OWOOOOOOOOOOO.","OOOOOOOOOOOOOOO",
"OOOOOOOOOOOOOOO",".OOOOOOOOOOOOO.","..OOOOOOOOOOO..","....OOOOOOO...."]},
milktea:{label:"bubble tea",keys:["奶茶","珍珠","手搖","bubble tea","milk tea"],pal:{},rows:[
"........AA.....",".......AA......","......AA.......","..WWWWWWWWWW...",
"..WCCCCCCCCW...","...WCCCCCCW....","...WCCCCCCW....","...WcCCCCcW....",
"...WCCCCCCW....","...WKKKKKKW....","...WKKKKKKW....","....WWWWWW....."]},
beer:{label:"beer",keys:["啤酒","beer"],pal:{},rows:[
"..WW..WW..WW...",".WWWWWWWWWWWW..",".WWWWWWWWWWWW..","..GGGGGGGGGG...",
"..GWGGGGGGG....","..GGGGGGGGG.GG.","..GGGGGGGGG..G.","..GWGGGGGGG.GG.",
"..GGGGGGGGG....","..GGGGGGGGG....","..WWWWWWWWWW..."]},
champagne:{label:"champagne",keys:["香檳","champagne"],pal:{},rows:[
"......GGG......",".....GGGGG.....",".....KAAAK.....","......VVV......",
"......VvV......",".....VVVVV.....","....VVVVVVV....","....VWVVVVV....",
"...VVVVVVVVV...","...VWWWWWWWV...","...VWAAAAAWV...","...VWWWWWWWV...",
"...VVVVVVVVV...","....VVVVVVV...."]},
guitar:{label:"guitar",keys:["吉他","guitar"],pal:{},rows:[
"..........TTTT.",".........TTTTT.","........TT....",".......TT......",
"......TT.......",".....TT........","....bbbbb......","...bbbbbbb.....",
"..bbbKKKbbb....","..bbKKKKKbb....",".bbbbKKKbbbb...",".bbbbbbbbb b...".replace(" ",""),
"..bbbbbbbbb....","...bbbbbbb....."]},
piano:{label:"piano",keys:["鋼琴","piano","琴鍵"],pal:{},rows:[
"..KKKKKKKKKKK..",".KKKKKKKKKKKKK.",".KKKKKKKKKKKK..",".KKKKKKKKK.....",
".KKKKKKKKKKKK..",".KKKKKKKKKKKKK.",".WWWWWWWWWWWWW.",".WKWKWKWKWKWKW.",
".WWWWWWWWWWWWW.",".KK...........K",".KK...........K",".KK...........K"]},
camera:{label:"camera",keys:["相機","camera","拍照","攝影"],pal:{},rows:[
".....KKKK......","....KKKKKK..R..","..KKKKKKKKKKKK.",".KKKKKKKKKKKKK.",
".KKKLLLLLKKKKK.",".KKLWWLLLLLKKK.",".KKLLLKKLLLKKK.",".KKLLKKKKLLKKK.",
".KKKLLLLLKKKKK.",".KKKKKKKKKKKKK.","..KKKKKKKKKKK.."]},
book:{label:"book",keys:["書本","小說","閱讀","book","書"],pal:{},rows:[
"..AAAAAAAAAAA..",".AAAAAAAAAAAAA.",".AWWWWWWWWWWWA.",".AWKKKKKKKKKWA.",
".AWWWWWWWWWWWA.",".AWKKKKKKKWWWA.",".AWWWWWWWWWWWA.",".AWKKKKKKKKKWA.",
".AWWWWWWWWWWWA.",".AAAAAAAAAAAAA.","..BBBBBBBBBBB.."]},
rabbit:{label:"rabbit",keys:["兔子","rabbit","bunny","兔"],pal:{},rows:[
"..WW.....WW....","..WPW....WPW...","..WPW....WPW...","..WPW....WPW...",
"..WWWWWWWWWW...",".WWWWWWWWWWWW..",".WWEWWWWWEWWW..",".WWWWPPWWWWWW..",
"..WWWWWWWWWW...","...AAAAAAAA....","..AAAAAAAAAA...","..AAWWWWWWAA...",
"..AAWWWWWWAA...","...AAAAAAAA....","..WWW....WWW..."]},
bear:{label:"bear",keys:["熊熊","泰迪熊","bear","熊"],pal:{},rows:[
".bbb.....bbb...",".bcb.....bcb...",".bbbbbbbbbbb...",".bbbbbbbbbbb...",
".bbEbbbbbEbb...",".bbbbcccbbbb...","..bbbCKCbbb....","...bbbbbbb.....",
"....AAAAA......","..bbbbbbbbb....",".bbbbcccccbbb..",".bbbccccc cbbb.".replace(" ",""),
".bbbcccccbbb...","..bbbbbbbbb....","..bbb...bbb...."]},
polarbear:{label:"polar bear",keys:["北極熊","polar bear"],pal:{},rows:[
".WWW.....WWW...",".WpW.....WpW...",".WWWWWWWWWWW...",".WWWWWWWWWWW...",
".WWEWWWWWEWW...",".WWWWwwwWWWW...","..WWWwKwWWW....","...WWWWWWW.....",
"....RRRRR......","..WWWWWWWWW....",".WWWWwwwwwWWW..",".WWWwwwwwWWW...",
".WWWwwwwwWWW...","..WWWWWWWWW....","..WWW...WWW...."]},
moon:{label:"moon",keys:["月亮","月亮","moon","月"],pal:{},rows:[
"......YYYY.....","....YYYY.......","...YYY....G....","..YYY.....GGG..",
"..YY.......G...",".YY............",".YY.....G......",".YY....GGG.....",
"..YY....G......","..YYY..........","...YYY.........","....YYYY.......",
"......YYYY....."]},
rainbow:{label:"rainbow",keys:["彩虹","rainbow"],pal:{},rows:[
"....RRRRRRR....","..RROOOOOOORR..",".ROOYYYYYYOOR..",".ROYVVVVVVYOR..",
"ROYVLLLLLLVYOR.","OYVLBBBBBBLVYO.","YVLBB.....BLVY.","WWWW.......WWWW",
"WWWWW.....WWWWW",".WWW.......WWW."]},
cloud:{label:"cloud",keys:["雲朵","白雲","cloud","雲"],pal:{},rows:[
".....WWWWW.....","...WWWWWWWWW...","..WWWWWWWWWWW..",".WWWWWWWWWWWWW.",
"WWWEWWWWWEWWWWW","WWWWWWPPWWWWWWW",".WWWWWWWWWWWWW.","..wwwwwwwwwww.."]},
diamond:{label:"diamond",keys:["鑽石","diamond","寶石","水晶"],pal:{},rows:[
"..LLLLLLLLLLL..",".LWWLLLLLLLLWL.","LLLLLLLLLLLLLLL",".LLLLLLLLLLLLL.",
"..LLLWWLLLLLL..","...LLLLLLLLL...","....LLLLLLL....",".....LLLLL.....",
"......LLL......",".......L......."]},
crown:{label:"crown",keys:["皇冠","crown","公主","王子"],pal:{},rows:[
".G.....G.....G.",".GG...GGG...GG.",".GGG.GGGGG.GGG.",".GGGGGGGGGGGGG.",
".GGRGGGLGGGPGG.",".GGGGGGGGGGGGG.",".GGGGGGGGGGGGG.","..GGGGGGGGGGG.."]},
popcorn:{label:"popcorn",keys:["爆米花","電影","popcorn","movie"],pal:{},rows:[
"..WW.WW.WW.WW..",".WWWWWWWWWWWWW.",".WWYWWWWYWWYWW.","..WWWWWWWWWWW..",
"..RWRWRWRWRWR..","..RWRWRWRWRWR..","...RWRWRWRWR...","...RWRWRWRWR...",
"....RWRWRWR....","....RWRWRWR....",".....RRRRR....."]},
airplane:{label:"airplane",keys:["飛機","旅行","airplane","plane","出國"],pal:{},rows:[
".......WW......","......WWWW.....","......WLLW.....",".....WWWWWW....",
".WWWWWWWWWWWWW.","WWWWWWWWWWWWWWW",".WWWWWWWWWWWWW.","....WWWWWW.....",
"....WW..WW.....","...WWW..WWW....","...WW....WW...."]},
sprout:{label:"sprout",keys:["希望","嫩芽","新芽","成長"],pal:{},rows:[
"...VV....VV....","..VVVV..VVVV...","..VvVVVVVVvV...","...VVVVVVVV....",
".....VVVV......",".......V.......",".......V.......","......TTT......",
".....TTTTT.....","....TTTTTTT....","....TTTTTTT....",".....TTTTT....."]},
paw:{label:"paw print",keys:[],pal:{},rows:[
"..PP...PP......",".PPPP.PPPP.PP..",".PPPP.PPPP.PPP.","..PP...PP...PP.",
"....PPPPPP.....","...PPPPPPPP....","..PPPPPPPPPP...","..PPPPPPPPPP...",
"...PPPPPPPP....","....PPPPPP....."]},
mountain:{label:"mountain",keys:[],pal:{},rows:[
".......G.......","......GGG......",".......W.......","......WWW......",
".....WWWWW.....","....VVWWVVV....","...VVVVVVVVV...","..VVvVVVVVvVV..",
".VVVVVVVVVVVVV.","VVVVVVVVVVVVVVV"]},
cupcake:{label:"cupcake",keys:[],pal:{},rows:[
".......R.......","......RRR......",".....PPPPP.....","...PPPPPPPPP...",
"..PpPPPPPPpPP..",".PPPPPPPPPPPPP.","..AAAAAAAAAAA..","..ABABABABABA..",
"...AAAAAAAAA...","...ABABABABA...","....AAAAAAA...."]}
,
torii:{label:"torii gate",keys:["鳥居","日本","京都","東京","torii","japan"],pal:{},rows:[
".RRRRRRRRRRRRR.","RRRRRRRRRRRRRRR","..RRRRRRRRRRR..","....RR...RR....",
"....RR...RR....","....RRRRRRR....","....RR...RR....","....RR...RR....",
"....RR...RR....","...RRR...RRR...","..RRRR...RRRR.."]},
unicorn:{label:"unicorn",keys:["獨角獸","unicorn"],pal:{},rows:[
".......G.......","......GGG......","....RRWWWW.....","...RROOWWWW....",
"..RROYOOWWEWW..","..ROYWWPPWWWW..","...RYWWWWWW....","....RWWWW......",
"....WWWWWWW....","...WWWWWWWWW...","...WW.WW.WW....","...WW.WW.WW...."]},
rocket:{label:"rocket",keys:["夢想","火箭","太空","rocket","dream"],pal:{},rows:[
".......R.......","......RRR......",".....RWWWR.....",".....WWWWW.....",
".....WLWLW.....",".....WWWWW.....","....RWWWWWR....","...RRWWWWWRR...",
"...RRWAAAWRR...","..RRR.AAA.RRR..","......OYO......",".....OYYYO.....",
"......OYO......"]},
dove:{label:"dove",keys:["平安","白鴿","鴿子","dove","peace"],pal:{},rows:[
"....WWWWW......","..WWWWWWWWW....",".WWWWWWWWWEW...","WWWWWWWWWWWO...",
".WWWWWWWWWW....","..WWWWWWV......","...WWWWVVV.....","..WWWWWW.......",
".WWWW..........","WW............."]},
homeheart:{label:"home & heart",keys:["家人","家庭","回家","family","home"],pal:{},rows:[
"....RRR.RRR....","...RRRRRRRRR...","...RRRRRRRRR...","....RRRRRRR....",
".....RRRRR.....","...TTTTTTTTT...","..TTTTTTTTTTT..","..TWWWWWWWWWT..",
"..TWSWSWSWWWT..","..TWWWWWWWWWT..","..TWWAAAAAWWT..","..TWWAAAAAWWT..",
"..TTTTTTTTTTT.."]},
church:{label:"church",keys:["教堂","church"],pal:{},rows:[
".......G.......","......GGG......",".......G.......","......TTT......",
".....TTTTT.....","....TTTTTTT....","...WWWWWWWWW...","...WWWGWWWWW...",
"...WWWWWWWWW...","...WWWTTTWWW...","...WWWTGTWWW...","...WWWTTTWWW...",
"...WWWWWWWWW..."]},
house:{label:"cottage",keys:["房子","小屋","house","雪屋"],pal:{},rows:[
"......TTT......",".....TTTTT.....","....TTTTTTT....","...TTTTTTTTT...",
"..TTTTTTTTTTT..","..WWWWWWWWWWW..","..WWLLWWLLWWW..","..WWLLWWLLWWW..",
"..WWWWTTTWWWW..","..WWWWTTTWWWW..","..WWWWTTTWWWW.."]},
car:{label:"car",keys:["汽車","車子","car","開車"],pal:{},rows:[
"....AAAAAAA....","...AAAAAAAAA...","..ALLLLLLLLA...","..ALLLLLLLLA...",
".AAAAAAAAAAAAA.","AAAAAAAAAAAAAAA","AAWAAAAAAAAAWAA",".KKK.......KKK.",
".KWK.......KWK.",".KKK.......KKK."]},
train:{label:"train",keys:["火車","train","捷運"],pal:{},rows:[
"..KK..........","..KK..AAAAAAA.","..KK.AAAAAAAAA.",".AAAAAAAAAAAAA.",
".ALALALALALALA.",".AAAAAAAAAAAAA.",".AAWAAAAAAAWAA.","..KK.KK.KK.KK..",
".KKKKKKKKKKKKK."]},
sun:{label:"sun",keys:["太陽","陽光","sun","sunrise","日出"],pal:{},rows:[
"Y....Y.Y....Y..",".Y...YYY...Y...","..Y.YYYYY.Y....","...YYYYYYY.....",
"..YYEYEYEYY....",".YYYPPPPYYYY...","..YYYYYYYYY....","...YYYYYYY.....",
"..Y.YYYYY.Y....",".Y...YYY...Y...","Y....Y.Y....Y.."]},
musicnote:{label:"music note",keys:["音符","音樂","music","旋律"],pal:{},rows:[
"......AAAAA....","......A...AA...","......A....A...","......A........",
"......A........","......A........","...AAAA........","..AAAAAA.......",
"..AAAAAA.......","...AAAA........"]},
person:{label:"little person",keys:["阿嬤","奶奶","爺爺","阿公","女孩","男孩","媽媽","爸爸","朋友","girl","boy"],pal:{},rows:[
"....TTTTTTT....","...TTTTTTTTT...","...TSSSSSSST...","...SESSSSES....",
"....SSPPPS.....",".....SSSSS.....","....AAAAAAA....","...AAAAAAAAA...",
"...AAAWAAWAA...","...AAAAAAAAA...","....AAAAAAA....","....NNN.NNN....",
"....NNN.NNN....","...KKK...KKK..."]},
fish:{label:"fish",keys:["魚","fish","金魚"],pal:{},rows:[
"....OOOO.......","..OOOOOOOO..O..",".OWEOOOOOOO.OO.","OOOOOOOOOOO.OOO",
".OOOOOOOOOO.OO.","..OOOOOOOO..O..","....OOOO......."]},
bird:{label:"bird",keys:["小鳥","鳥","bird"],pal:{},rows:[
".....LLLL......","....LLLLLL.....","....LELLLLO....","...LLLLLL......",
"..LLLLLLLL.....",".LLWLLLLLL.....","LLLLLLLLL......",".LLLLLL........",
"..T..T.........",".TT..TT........"]},
butterfly:{label:"butterfly",keys:["蝴蝶","butterfly"],pal:{},rows:[
".PP...K...PP...","PPPP..K..PPPP..","PWPP.KK.PPWP...","PPPP.KK.PPPP...",
".PPP.KK.PPP....","..PP.KK.PP.....",".AA..KK..AA....","AAAA.KK.AAAA...",
".AA..KK..AA...."]},
frog:{label:"frog",keys:["青蛙","frog"],pal:{},rows:[
"..VV.....VV....",".VWEV...VWEV...",".VVVVVVVVVVV...","VVVVVVVVVVVVV..",
"VVVVPPPPPVVVV..",".VVVVVVVVVV....","..CCCCCCCCC....",".VVCCCCCCCVV...",
".VVV.....VVV..."]},
pig:{label:"pig",keys:["豬","pig"],pal:{},rows:[
".PP.........PP.",".PPP.PPPPP.PPP.","..PPPPPPPPPPP..",".PPEPPPPPEP PP.".replace(" ",""),
".PPPPPPPPPPPP..",".PPPPppppPPP...","..PPpKKKpPPP...","..PPpppppPP....",
"...PPPPPPP....."]},
icecream:{label:"ice cream",keys:["冰淇淋","ice cream"],pal:{},rows:[
".....PPPPP.....","...PPPPPPPPP...","..PpPPPPPPpPP..","..PPPPPPPPPPP..",
"...CCCCCCCCC...","....TTTTTTT....",".....TBTBT.....","......TTT......",
"......TBT......",".......T......."]},
donut:{label:"donut",keys:["甜甜圈","donut"],pal:{},rows:[
"....PPPPPPP....","..PPPPPPPPPPP..",".PPWPPPPPPWPP..",".PPPPccccPPP...",
"PPPcc....ccPPP.","PPPcc....ccPPP.",".PPPPccccPPP...",".PPPPPPPPPPPP..",
"..PPPPPPPPPPP..","....PPPPPPP...."]},
pizza:{label:"pizza",keys:["披薩","pizza"],pal:{},rows:[
".CCCCCCCCCCCCC.","CCCCCCCCCCCCCCC",".YYRYYRYYRYYR..","..YYYYYYYYYY...",
"...YRYYYYRY....","....YYYYYY.....",".....YRYY......","......YY.......",
".......Y......."]},
teacup:{label:"hot tea",keys:["熱茶","茶杯","tea"],pal:{},rows:[
"..L....L.......","...L..L........","..L....L.......",".WWWWWWWWWW....",
".WCCCCCCCCW.W..",".WCCCCCCCCW..W.",".WCCCCCCCCW.W..","..WWWWWWWW.....",
"...BBBBBB......"]},
mushroom:{label:"mushroom",keys:["蘑菇","mushroom"],pal:{},rows:[
"....RRRRRRR....","..RRWRRRRWRR...",".RRRRRRRRRRRR..","RRWRRRRRRRWRRR.",
"RRRRRRRRRRRRRR.",".WWWWWWWWWWWW..","....CCCCCCC....","....CECCCEC....",
"....CCPPPC.....","....CCCCCCC....","...CCCCCCCCC..."]},
cactus:{label:"cactus",keys:["仙人掌","cactus"],pal:{},rows:[
".......P.......","......PPP......",".......V.......","..VV...V...VV..",
"..VV...V...VV..","..VVV..V..VVV..","...VVVVVVVV....",".......V.......",
".......V.......",".....TTTTT.....","....TTTTTTT....","....TTTTTTT...."]},
umbrella:{label:"umbrella",keys:["雨傘","傘","umbrella","下雨","雨"],pal:{},rows:[
".....AAAAA.....","...AAAAAAAAA...","..ABABABABABA..",".AAAAAAAAAAAAA.",
"AA.AA.AA.AA.AA.",".......K.......",".......K.......",".......K.......",
".......K..K....","........KKK...."]},
clock:{label:"clock",keys:["時鐘","時間","clock","鬧鐘"],pal:{},rows:[
"....WWWWWWW....","..WWWWWWWWWWW..",".WWWWWKWWWWWW..",".WWWWWKWWWWWW..",
"WWWWWWKKKKKWWW.","WWWWWWWWWWWWWW.",".WWWWWWWWWWWW..",".WWWWWWWWWWWW..",
"..WWWWWWWWWWW..","....WWWWWWW....","...KK.....KK..."]}


};
/* match order: longer / more specific first */
var MATCH_ORDER=["popcorn","poinsettia","gingerhouse","mulledwine","polarbear","milktea","unicorn",
"homeheart","torii","church","rocket","dove","musicnote","cocoa","nutcracker","mistletoe",
"santahat","candycane","lollipop","bauble","wreath","sleigh","icicle","holly","bow","candy",
"santa","snowman",
"gingerbread","reindeer","minitree","stocking","snowflake","penguin","angel","flower","candle",
"sweater","turkey","cake","strawberry","apple","orange","beer","champagne",
"guitar","piano","camera","rabbit","bear","cat","dog","fish","bird","butterfly","frog","pig",
"moon","rainbow","cloud","diamond","crown","airplane","car","train","house","sun",
"icecream","donut","pizza","teacup","mushroom","cactus","umbrella","clock","coffee","cookie",
"book","scarf","gloves","person","sprout","bell","heart","star","gift"];
function matchModel(answer){
  var m=matchModelLen(answer);
  return m?m.type:"glyph";
}
/* longest compositional keyword that matched, so the emoji layer can
   win when it names the subject more specifically (章魚 is an octopus,
   not the fish model that matched on 魚; 熊貓 is a panda, not a cat) */
/* simplified -> traditional (SIMP_MAP is built with the emoji layer
   below; every caller runs after the whole script has loaded), so
   圣诞帽 / 彩球 / 袜子 match the same models as 聖誕帽 / 襪子 */
function toTrad(s){
  if(typeof SIMP_MAP==="undefined")return s;
  return (s||"").split("").map(function(ch){return SIMP_MAP[ch]||ch;}).join("");
}
function matchModelLen(answer){
  var a=toTrad(answer.toLowerCase()), best=null, bestSubject=null;
  var accessory={santahat:1,scarf:1,gloves:1};
  for(var i=0;i<MATCH_ORDER.length;i++){
    var m=MODELS[MATCH_ORDER[i]];
    for(var j=0;j<m.keys.length;j++){
      var k=m.keys[j].toLowerCase();
      if(a.indexOf(k)>=0){
        if(!best||k.length>best.len)best={type:MATCH_ORDER[i],len:k.length};
        if(!accessory[MATCH_ORDER[i]]&&(!bestSubject||k.length>bestSubject.len))
          bestSubject={type:MATCH_ORDER[i],len:k.length};
      }
    }
  }
  /* 戴聖誕帽的貓 is a cat wearing a hat (the hat becomes a modifier
     overlay), not a hat; a bare 聖誕帽 still gets the hat model */
  if(best&&accessory[best.type]&&bestSubject&&/戴|穿|wearing|with an? /.test(a))
    return bestSubject;
  return best;
}
/* ================================================================
   Compositional voxel generator (no API)
   Parses the answer for subject / color / modifiers / quantity /
   emotion / place, then composes a voxel silhouette from designed
   parts. generateOrnamentVoxel(entry) -> {rows, palette, scaleMul}
   A stored entry.voxel {rows,palette} is rendered as-is, so a future
   generator can swap in without touching tree/click/AR/story code.
   Unclassifiable answers voxelize their key character glyph.
   ================================================================ */
var COLOR_WORDS=[
  [["粉紅","粉色","pink"],"#ff8fab"],[["紅色","紅","red"],"#e63946"],
  [["橘色","橙","orange"],"#f77f00"],[["黃色","黃","yellow"],"#ffd60a"],
  [["綠色","綠","green"],"#1b9e57"],[["藍色","藍","blue"],"#4361ee"],
  [["紫色","紫","purple"],"#9b5de5"],[["黑色","黑","black"],"#2b2b33"],
  [["白色","白","white"],"#f4f7fa"],[["金色","金","gold"],"#ffb703"],
  [["銀色","銀","silver"],"#c9d4e0"],[["咖啡色","棕色","棕","brown"],"#8a5a33"],
  [["灰色","灰","grey","gray"],"#8d99ae"]];
var MAIN_CHAR={cat:"O",dog:"c",sweater:"A",flower:"P",bear:"b",rabbit:"W",penguin:"N",
  gift:"A",heart:"R",star:"G",car:"A",train:"A",fish:"O",bird:"L",pig:"P",frog:"V",
  scarf:"A",gloves:"A",book:"A",camera:"K",umbrella:"A",house:"T",torii:"R",unicorn:"W",
  santahat:"R",bauble:"A",bow:"A",candy:"A",lollipop:"A",candycane:"R",sleigh:"R",
  icicle:"L",stocking:"R",cookie:"c"};
function parseAnswer(answer){
  var a=toTrad(answer.toLowerCase()), out={color:null,mods:{},qty:1,scaleMul:1};
  for(var i=0;i<COLOR_WORDS.length;i++){
    var words=COLOR_WORDS[i][0];
    for(var j=0;j<words.length;j++) if(a.indexOf(words[j])>=0){out.color=COLOR_WORDS[i][1];break;}
    if(out.color)break;
  }
  function has(list){for(var k=0;k<list.length;k++)if(a.indexOf(list[k])>=0)return true;return false;}
  out.mods.scarf=has(["圍巾","scarf"]);
  out.mods.hat=has(["帽子","聖誕帽","hat","cap"]);
  out.mods.glasses=has(["眼鏡","墨鏡","glasses"]);
  out.mods.snow=has(["雪","snow"]);
  out.mods.marshmallow=has(["棉花糖","marshmallow"]);
  out.mods.rainbow=has(["彩虹","rainbow"]);
  out.mods.blush=has(["開心","快樂","笑","happy","smile"]);
  out.mods.tear=has(["哭","難過","眼淚","cry","sad"]);
  out.mods.wings=has(["翅膀","飛翔","wings"]);
  if(has(["兩隻","兩個","一對","two","pair"]))out.qty=2;
  if(has(["三隻","三個","three"]))out.qty=3;
  if(has(["巨大","大大的","超大","big","giant"]))out.scaleMul=1.14;
  if(has(["小小","迷你","tiny","mini"]))out.scaleMul=0.88;
  return out;
}
function toGrid(rows){
  var W=0,i;for(i=0;i<rows.length;i++)W=Math.max(W,rows[i].length);
  return rows.map(function(r){
    var off=Math.floor((W-r.length)/2),g=new Array(W).fill(".");
    for(var x=0;x<r.length;x++)g[x+off]=r[x];
    return g;
  });
}
function gridRows(g){return g.map(function(r){return r.join("");});}
function growGrid(g,top,left,right){
  var W=g[0].length+left+right,out=[],i;
  for(i=0;i<top;i++)out.push(new Array(W).fill("."));
  g.forEach(function(r){out.push(new Array(left).fill(".").concat(r,new Array(right).fill(".")));});
  return out;
}
function overlay(g,sprite,x,y){
  for(var j=0;j<sprite.length;j++)for(var i=0;i<sprite[j].length;i++){
    var ch=sprite[j][i];if(ch==="."||ch===" ")continue;
    var gy=y+j,gx=x+i;
    if(gy>=0&&gy<g.length&&gx>=0&&gx<g[0].length)g[gy][gx]=ch;
  }
  return g;
}
function composeRows(type,parsed,answer){
  var g=toGrid(MODELS[type].rows), W=g[0].length, H=g.length, m=parsed.mods;
  var animals=["cat","dog","bear","polarbear","rabbit","penguin","reindeer","person","frog","pig","bird"];
  if(m.hat&&animals.indexOf(type)>=0){
    g=growGrid(g,4,0,0);
    overlay(g,[".....RRR","....RRRRW","...RRRRR","..WWWWWWW"],Math.floor(W/2)-4,0);
    H=g.length;
  }
  if(m.marshmallow&&(type==="cocoa"||type==="coffee"||type==="teacup"||type==="milktea")){
    overlay(g,["WW.WW.WW","WW.WW.WW"],Math.floor(W/2)-4,1);
    H=g.length;
  }
  if(m.scarf&&type!=="scarf"&&animals.indexOf(type)>=0){
    var neckY=Math.floor(H*0.64), band="";
    for(var i=0;i<W-2;i++)band+=(i%2?"W":"R");
    overlay(g,[band,band],1,neckY);
    overlay(g,["R","W","R"],W-3,neckY+2);
  }
  if(m.glasses&&animals.indexOf(type)>=0){
    overlay(g,["KKK...KKK","K.KKKKK.K"],Math.floor(W/2)-4,Math.floor(H*0.3));
  }
  if(m.blush){overlay(g,["PP"],1,Math.floor(H*0.42));overlay(g,["PP"],W-3,Math.floor(H*0.42));}
  if(m.tear){overlay(g,["L","L"],2,Math.floor(H*0.4));overlay(g,["L","L"],W-3,Math.floor(H*0.4));}
  if(m.wings&&animals.indexOf(type)>=0){
    g=growGrid(g,0,3,3);W=g[0].length;
    overlay(g,["WW.","WWW","WW."],0,Math.floor(H*0.35));
    overlay(g,[".WW","WWW",".WW"],W-3,Math.floor(H*0.35));
  }
  if(m.snow&&type!=="snowman"&&type!=="snowflake"){
    /* snow caps on top edges + falling snow voxels around the subject */
    g=growGrid(g,2,2,2);W=g[0].length;H=g.length;
    for(var x=0;x<W;x++){
      for(var y=0;y<H;y++)if(g[y][x]!=="."){
        if(y>0&&x%2===0)g[y-1][x]="W";
        break;
      }
    }
    [[1,1],[W-2,2],[2,4],[W-3,5],[1,7],[W-2,8]].forEach(function(pt){
      if(pt[1]<H)g[pt[1]][pt[0]]="w";
    });
  }
  if(m.rainbow&&type!=="rainbow"&&type!=="unicorn"){
    g=growGrid(g,3,0,0);W=g[0].length;
    overlay(g,["..RRRRRRRRR..",".ROOOOOOOOOR.","ROYVVVVVVYOR"],Math.floor(W/2)-6,0);
  }
  if(parsed.qty>1){
    var base=gridRows(g), joined=[];
    for(var y2=0;y2<base.length;y2++){
      var row=base[y2];
      for(var q=1;q<parsed.qty;q++)row+="."+base[y2];
      joined.push(row);
    }
    g=toGrid(joined);
  }
  return gridRows(g);
}
function glyphRows(answer){
  var stop="的了是我想一個有和與在去看來到很就都也";
  var ch="★";
  for(var i=0;i<answer.length;i++){
    var c=answer[i];
    if(stop.indexOf(c)>=0)continue;
    if(/[\u4e00-\u9fffA-Za-z0-9]/.test(c)){ch=c;break;}
  }
  var N=14,rows=[],x,y;
  try{
    var cv=document.createElement("canvas");cv.width=cv.height=56;
    var cx=cv.getContext("2d");
    cx.fillStyle="#000";cx.font="900 46px 'Host Grotesk','PingFang TC','Microsoft JhengHei',sans-serif";
    cx.textAlign="center";cx.textBaseline="middle";
    cx.fillText(ch.toUpperCase(),28,30);
    var data=cx.getImageData(0,0,56,56).data;
    for(y=0;y<N;y++){var row="";
      for(x=0;x<N;x++){
        var filled=0;
        for(var sy=0;sy<4;sy++)for(var sx=0;sx<4;sx++)
          if(data[(((y*4+sy)*56)+(x*4+sx))*4+3]>90)filled++;
        row+=filled>=5?"A":".";
      }
      rows.push(row);
    }
  }catch(e){rows=MODELS.star.rows.slice();}
  /* ornament cap: small gold star above the glyph */
  rows=["......G.......",".....GGG......"].concat(rows);
  return rows;
}
/* ================================================================
   Emoji-voxel fallback (pipeline step 2): concrete answers the
   compositional library doesn't cover match a keyword->emoji
   dictionary; the emoji is rendered to an offscreen canvas, sampled
   to a ~24px grid, alpha-thresholded for the silhouette, colors
   quantized to a small coherent palette, then extruded by the same
   voxelFromRows path as every other ornament — a real 3D voxel
   model with depth and shading, never a flat sprite, never a square
   backing. The emoji char + label are stored on the entry, and the
   sampling is deterministic per seed, so it rebuilds identically
   after reload, in the gallery, in AR and in Download Photo.
   (Emoji artwork itself is the platform's, so the exact pixels vary
   a little between Apple/Android/Windows — the subject doesn't.)
   Abstract answers with no emoji match fall through to the glyph.
   ================================================================ */
var EMOJI_MAP=[
[["章魚","octopus"],"🐙","octopus"],[["恐龍","dinosaur","dino"],"🦖","dinosaur"],
[["機器人","robot"],"🤖","robot"],[["外星人","alien"],"👽","alien"],
[["幽靈","ghost"],"👻","ghost"],[["骷髏","skull"],"💀","skull"],
[["南瓜","pumpkin"],"🎃","pumpkin"],[["獅子","lion"],"🦁","lion"],
[["老虎","tiger"],"🐯","tiger"],[["大象","elephant"],"🐘","elephant"],
[["長頸鹿","giraffe"],"🦒","giraffe"],[["猴子","monkey"],"🐵","monkey"],
[["熊貓","panda"],"🐼","panda"],[["無尾熊","考拉","koala"],"🐨","koala"],
[["袋鼠","kangaroo"],"🦘","kangaroo"],[["刺蝟","hedgehog"],"🦔","hedgehog"],
[["浣熊","raccoon"],"🦝","raccoon"],[["狐狸","fox"],"🦊","fox"],
[["斑馬","zebra"],"🦓","zebra"],[["河馬","hippo"],"🦛","hippopotamus"],
[["犀牛","rhino"],"🦏","rhinoceros"],[["駱駝","camel"],"🐫","camel"],
[["牛","小牛","乳牛","水牛","cow"],"🐮","cow"],[["馬","小馬","駿馬","騎馬","horse"],"🐴","horse"],
[["羊","小羊","綿羊","山羊","sheep","goat"],"🐑","sheep"],[["雞","小雞","母雞","公雞","chicken"],"🐔","chicken"],
[["鴨子","duck"],"🦆","duck"],[["貓頭鷹","owl"],"🦉","owl"],
[["蝙蝠","bat"],"🦇","bat"],[["蜜蜂","bee"],"🐝","bee"],
[["蝴蝶","butterfly"],"🦋","butterfly"],[["螞蟻","ant"],"🐜","ant"],
[["蜘蛛","spider"],"🕷️","spider"],[["螃蟹","crab"],"🦀","crab"],
[["蝦子","蝦","shrimp"],"🦐","shrimp"],[["鯨魚","whale"],"🐳","whale"],
[["海豚","dolphin"],"🐬","dolphin"],[["鯊魚","shark"],"🦈","shark"],
[["烏龜","turtle"],"🐢","turtle"],[["蛇","小蛇","蟒蛇","snake"],"🐍","snake"],
[["孔雀","peacock"],"🦚","peacock"],[["紅鶴","火烈鳥","flamingo"],"🦩","flamingo"],
[["天鵝","swan"],"🦢","swan"],[["老鷹","eagle"],"🦅","eagle"],
[["樹懶","sloth"],"🦥","sloth"],[["水獺","otter"],"🦦","otter"],
[["海豹","seal"],"🦭","seal"],[["貝殼","shell"],"🐚","shell"],
[["珊瑚","coral"],"🪸","coral"],[["水母","jellyfish"],"🪼","jellyfish"],
[["漢堡","burger","hamburger"],"🍔","burger"],[["薯條","fries"],"🍟","fries"],
[["熱狗","hot dog"],"🌭","hot dog"],[["壽司","sushi"],"🍣","sushi"],
[["拉麵","ramen","noodles"],"🍜","ramen"],[["餃子","dumpling"],"🥟","dumpling"],
[["飯糰","onigiri"],"🍙","rice ball"],[["咖哩","curry"],"🍛","curry"],
[["沙拉","salad"],"🥗","salad"],[["棒棒糖","lollipop"],"🍭","lollipop"],
[["麵包","bread"],"🍞","bread"],[["可頌","croissant"],"🥐","croissant"],
[["鬆餅","pancake"],"🥞","pancakes"],[["培根","bacon"],"🥓","bacon"],
[["煎蛋","fried egg"],"🍳","fried egg"],[["雞蛋","egg"],"🥚","egg"],
[["牛排","steak"],"🥩","steak"],[["雞腿","chicken leg"],"🍗","chicken leg"],
[["玉米","corn"],"🌽","corn"],[["胡蘿蔔","紅蘿蔔","carrot"],"🥕","carrot"],
[["花椰菜","broccoli"],"🥦","broccoli"],[["番茄","tomato"],"🍅","tomato"],
[["茄子","eggplant"],"🍆","eggplant"],[["辣椒","chili"],"🌶️","chili pepper"],
[["大蒜","garlic"],"🧄","garlic"],[["洋蔥","onion"],"🧅","onion"],
[["馬鈴薯","potato"],"🥔","potato"],[["地瓜","sweet potato"],"🍠","sweet potato"],
[["檸檬","lemon"],"🍋","lemon"],[["香蕉","banana"],"🍌","banana"],
[["葡萄","grapes"],"🍇","grapes"],[["西瓜","watermelon"],"🍉","watermelon"],
[["鳳梨","pineapple"],"🍍","pineapple"],[["桃子","peach"],"🍑","peach"],
[["櫻桃","cherry"],"🍒","cherries"],[["梨子","pear"],"🍐","pear"],
[["奇異果","kiwi"],"🥝","kiwi"],[["芒果","mango"],"🥭","mango"],
[["椰子","coconut"],"🥥","coconut"],[["酪梨","avocado"],"🥑","avocado"],
[["花生","peanut"],"🥜","peanuts"],[["栗子","chestnut"],"🌰","chestnut"],
[["牛奶","milk"],"🥛","milk"],[["果汁","juice"],"🧃","juice box"],
[["汽水","soda"],"🥤","soda"],[["威士忌","whiskey"],"🥃","whiskey"],
[["雞尾酒","cocktail"],"🍸","cocktail"],[["茶壺","teapot"],"🫖","teapot"],
[["氣球","balloon"],"🎈","balloon"],[["手機","phone"],"📱","phone"],
[["電腦","laptop","computer"],"💻","laptop"],[["耳機","headphones"],"🎧","headphones"],
[["麥克風","microphone"],"🎤","microphone"],[["小提琴","violin"],"🎻","violin"],
[["爵士鼓","drum"],"🥁","drum"],[["小號","trumpet"],"🎺","trumpet"],
[["薩克斯風","saxophone"],"🎷","saxophone"],[["手風琴","accordion"],"🪗","accordion"],
[["鉛筆","pencil"],"✏️","pencil"],[["調色盤","palette"],"🎨","palette"],
[["剪刀","scissors"],"✂️","scissors"],[["鑰匙","key"],"🔑","key"],
[["燈泡","light bulb"],"💡","light bulb"],[["手電筒","flashlight"],"🔦","flashlight"],
[["眼鏡","glasses"],"👓","glasses"],[["墨鏡","sunglasses"],"🕶️","sunglasses"],
[["帽子","hat","cap"],"🧢","cap"],[["戒指","ring"],"💍","ring"],
[["手錶","watch"],"⌚","watch"],[["背包","backpack"],"🎒","backpack"],
[["行李箱","suitcase"],"🧳","suitcase"],[["錢包","wallet","purse"],"👛","purse"],
[["鞋子","sneakers","shoes"],"👟","sneaker"],[["高跟鞋","heels"],"👠","high heel"],
[["靴子","boot"],"👢","boot"],[["洋裝","裙子","dress"],"👗","dress"],
[["滑板","skateboard"],"🛹","skateboard"],[["腳踏車","自行車","bicycle","bike"],"🚲","bicycle"],
[["摩托車","機車","motorcycle"],"🏍️","motorcycle"],[["巴士","公車","bus"],"🚌","bus"],
[["捷運","地鐵","metro","subway"],"🚇","metro"],[["高鐵","bullet train"],"🚄","bullet train"],
[["救護車","ambulance"],"🚑","ambulance"],[["消防車","fire truck"],"🚒","fire truck"],
[["警車","police car"],"🚓","police car"],[["計程車","taxi"],"🚕","taxi"],
[["輪船","ship"],"🚢","ship"],[["帆船","sailboat"],"⛵","sailboat"],
[["直升機","helicopter"],"🚁","helicopter"],[["飛碟","ufo"],"🛸","UFO"],
[["衛星","satellite"],"🛰️","satellite"],[["望遠鏡","telescope"],"🔭","telescope"],
[["顯微鏡","microscope"],"🔬","microscope"],[["地球","earth"],"🌍","Earth"],
[["星球","planet"],"🪐","planet"],[["閃電","lightning"],"⚡","lightning"],
[["火焰","fire","flame"],"🔥","fire"],[["水滴","droplet"],"💧","droplet"],
[["海浪","wave"],"🌊","wave"],[["棕櫚樹","palm tree"],"🌴","palm tree"],
[["森林","forest"],"🌳","tree"],[["四葉草","幸運草","clover"],"🍀","four-leaf clover"],
[["楓葉","maple"],"🍁","maple leaf"],[["竹子","bamboo"],"🎋","bamboo"],
[["菊花","daisy"],"🌼","daisy"],[["荷花","蓮花","lotus"],"🪷","lotus"],
[["火山","volcano"],"🌋","volcano"],[["沙漠","desert"],"🏜️","desert"],
[["海灘","beach"],"🏖️","beach"],[["小島","island"],"🏝️","island"],
[["足球","soccer"],"⚽","soccer ball"],[["籃球","basketball"],"🏀","basketball"],
[["網球","tennis"],"🎾","tennis ball"],[["棒球","baseball"],"⚾","baseball"],
[["桌球","乒乓球","ping pong"],"🏓","ping pong"],[["羽球","羽毛球","badminton"],"🏸","badminton"],
[["獎盃","trophy"],"🏆","trophy"],[["獎牌","medal"],"🏅","medal"],
[["遊戲手把","手把","game controller"],"🎮","game controller"],[["骰子","dice"],"🎲","dice"],
[["拼圖","puzzle"],"🧩","puzzle piece"],[["魔法棒","magic wand"],"🪄","magic wand"],
[["水晶球","crystal ball"],"🔮","crystal ball"],[["錢袋","money bag"],"💰","money bag"],
[["鈔票","money"],"💵","banknote"],[["硬幣","coin"],"🪙","coin"],
[["炸彈","bomb"],"💣","bomb"],[["磁鐵","magnet"],"🧲","magnet"],
[["扳手","wrench"],"🔧","wrench"],[["錘子","hammer"],"🔨","hammer"],
[["齒輪","gear"],"⚙️","gear"],[["試管","test tube"],"🧪","test tube"],
[["藥丸","pill"],"💊","pill"],[["城堡","castle"],"🏰","castle"],
[["摩天輪","ferris wheel"],"🎡","ferris wheel"],[["雲霄飛車","roller coaster"],"🎢","roller coaster"],
[["帳篷","tent"],"⛺","tent"],[["降落傘","parachute"],"🪂","parachute"],
[["風箏","kite"],"🪁","kite"],[["滑雪","ski"],"🎿","skis"],
[["衝浪","surfing"],"🏄","surfer"],[["跳舞","dancing"],"💃","dancer"],
[["精靈","fairy"],"🧚","fairy"],[["美人魚","mermaid"],"🧜","mermaid"],
[["吸血鬼","vampire"],"🧛","vampire"],[["殭屍","zombie"],"🧟","zombie"],
[["超級英雄","superhero"],"🦸","superhero"],[["忍者","ninja"],"🥷","ninja"],
[["公主","princess"],"👸","princess"],[["王子","prince"],"🤴","prince"],
[["巫師","wizard"],"🧙","wizard"],[["聖誕節","christmas tree"],"🎄","Christmas tree"],
[["生日","birthday"],"🎂","birthday cake"],[["煙火","fireworks"],"🎆","fireworks"],
[["紅包","red envelope"],"🧧","red envelope"],[["燈籠","lantern"],"🏮","lantern"],
[["畢業","graduation"],"🎓","graduation cap"],[["婚禮","wedding"],"💒","wedding chapel"],
[["晴天","sunny"],"☀️","sun"],[["龍捲風","tornado"],"🌪️","tornado"],
[["綠茶","紅茶","tea"],"🍵","tea"],[["山","mountain"],"⛰️","mountain"],
[["海","ocean","sea"],"🌊","ocean"]
];
/* simplified -> traditional for the characters our keywords use, so
   章鱼 / 机器人 / 恐龙 match the same entries as 章魚 / 機器人 / 恐龍 */
var SIMP_PAIRS="鱼魚龙龍机機灵靈髅髏狮獅长長颈頸猫貓无無猬蝟马馬骆駱驼駝鸭鴨头頭鹰鷹蚂螞蚁蟻虾蝦鲸鯨鲨鯊乌烏龟龜红紅鹤鶴鹅鵝树樹懒懶獭獺贝貝壳殼汉漢条條热熱寿壽面麵饺餃饭飯团糰松鬆饼餅鸡雞萝蘿葱蔥柠檸樱櫻异異壶壺气氣脑腦麦麥风風萨薩铅鉛调調盘盤钥鑰灯燈电電镜鏡表錶钱錢装裝脚腳车車运運铁鐵护護计計轮輪飞飛卫衛远遠显顯闪閃榈櫚叶葉枫楓莲蓮滩灘岛島篮籃网網奖獎游遊戏戲图圖钞鈔币幣弹彈锤錘齿齒试試药藥云雲帐帳伞傘筝箏冲衝尸屍级級师師圣聖诞誕节節烟煙笼籠毕畢业業礼禮绿綠绵綿袜襪铃鈴铛鐺饼餅干乾缎緞带帶结結丝絲蜡蠟烛燭围圍姜薑顶頂驯馴钳鉗";
var SIMP_MAP={};
for(var _si=0;_si<SIMP_PAIRS.length;_si+=2)SIMP_MAP[SIMP_PAIRS[_si]]=SIMP_PAIRS[_si+1];
function matchEmoji(answer){
  var a=(answer||"").toLowerCase().split("").map(function(ch){
    return SIMP_MAP[ch]||ch;
  }).join(""), best=null, bestLen=0;
  for(var i=0;i<EMOJI_MAP.length;i++){
    var keys=EMOJI_MAP[i][0];
    for(var j=0;j<keys.length;j++){
      var k=keys[j].toLowerCase();
      /* single-character keywords (牛/馬/山/海…) only on an exact
         answer, so 馬上 or 牛仔 never become a horse or a cow */
      var hit=k.length===1?a.trim()===k:a.indexOf(k)>=0;
      if(k.length>bestLen&&hit){
        best={emoji:EMOJI_MAP[i][1],label:EMOJI_MAP[i][2],len:k.length};
        bestLen=k.length;
      }
    }
  }
  return best;
}
var emojiVoxelCache={};
function emojiVoxel(emoji,seed){
  var N=19+(Math.abs(seed||0)%3);            /* 19-21 grid, per-instance */
  var off=(Math.abs(seed||0)%3)-1;           /* subtle sampling phase shift */
  var cacheKey=emoji+"|"+N+"|"+off;
  if(emojiVoxelCache[cacheKey])return emojiVoxelCache[cacheKey];
  var result=null;
  try{
    var S=160, cv=document.createElement("canvas");
    cv.width=cv.height=S;
    var cx=cv.getContext("2d",{willReadFrequently:true});
    cx.font="128px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif";
    cx.textAlign="center"; cx.textBaseline="middle";
    cx.fillText(emoji,S/2+off*2,S/2+4);
    var data=cx.getImageData(0,0,S,S).data;
    var cell=S/N, cells=[], x, y;
    for(y=0;y<N;y++)for(x=0;x<N;x++){
      var r=0,g=0,b=0,aSum=0,count=0;
      var x0=Math.floor(x*cell),x1=Math.floor((x+1)*cell);
      var y0=Math.floor(y*cell),y1=Math.floor((y+1)*cell);
      for(var py=y0;py<y1;py++)for(var px=x0;px<x1;px++){
        var idx=(py*S+px)*4, al=data[idx+3];
        if(al<24)continue;
        r+=data[idx]*al; g+=data[idx+1]*al; b+=data[idx+2]*al;
        aSum+=al; count++;
      }
      var coverage=aSum/(255*(x1-x0)*(y1-y0));
      if(coverage>0.36&&aSum>0){
        cells.push({x:x,y:y,
          r:r/aSum,g:g/aSum,b:b/aSum});
      }
    }
    if(cells.length>=12){
      /* quantize: 4-bit buckets, keep the 16 most-used, nearest wins */
      var buckets={};
      cells.forEach(function(c){
        var key=((c.r>>4)<<8)|((c.g>>4)<<4)|(c.b>>4);
        var bk=buckets[key]||(buckets[key]={n:0,r:0,g:0,b:0});
        bk.n++; bk.r+=c.r; bk.g+=c.g; bk.b+=c.b;
      });
      var paletteList=Object.keys(buckets).map(function(k){
        var bk=buckets[k];
        return {n:bk.n,r:bk.r/bk.n,g:bk.g/bk.n,b:bk.b/bk.n};
      }).sort(function(p,q){return q.n-p.n;}).slice(0,16);
      var CHARS="ABCDFGHIJLMNOPQRSTUVWXYZabcdefghijlmnpqrstuvwxyz0123456789";
      var palette={}, grid=[];
      for(y=0;y<N;y++)grid.push(new Array(N).fill("."));
      paletteList.forEach(function(p,i){
        function boost(v){return Math.max(0,Math.min(255,Math.round((v-128)*1.07+128)));}
        palette[CHARS[i]]="#"+[boost(p.r),boost(p.g),boost(p.b)].map(function(v){
          return ("0"+v.toString(16)).slice(-2);
        }).join("");
      });
      var minX=N,maxX=-1,minY=N,maxY=-1;
      cells.forEach(function(c){
        var bestI=0,bestD=1e12;
        paletteList.forEach(function(p,i){
          var d=(c.r-p.r)*(c.r-p.r)+(c.g-p.g)*(c.g-p.g)+(c.b-p.b)*(c.b-p.b);
          if(d<bestD){bestD=d;bestI=i;}
        });
        grid[c.y][c.x]=CHARS[bestI];
        if(c.x<minX)minX=c.x; if(c.x>maxX)maxX=c.x;
        if(c.y<minY)minY=c.y; if(c.y>maxY)maxY=c.y;
      });
      var rows=[];
      for(y=minY;y<=maxY;y++)rows.push(grid[y].slice(minX,maxX+1).join(""));
      result={rows:rows,palette:palette};
    }
  }catch(e){result=null;}
  emojiVoxelCache[cacheKey]=result;
  return result;
}
function generateOrnamentVoxel(entry,seed,acc){
  if(entry.voxel&&entry.voxel.rows&&entry.voxel.rows.length){
    return {rows:entry.voxel.rows,scaleMul:1,
      palette:Object.assign({},BASE_PAL,{A:acc[0],B:acc[1]},entry.voxel.palette||{}),
      source:entry.voxel.source||"generated"};
  }
  var parsed=parseAnswer(entry.answer||"");
  var pal=Object.assign({},BASE_PAL,(MODELS[entry.type]||{}).pal||{},{A:acc[0],B:acc[1]});
  if(parsed.color){
    pal.A=parsed.color;
    var main=MAIN_CHAR[entry.type];
    if(main&&main!=="A")pal[main]=parsed.color;
    if(entry.type==="cat"&&parsed.color==="#2b2b33"){pal.t="#45454f";pal.P="#ff8fab";}
    if(entry.type==="person"&&/阿嬤|奶奶|爺爺|阿公/.test(entry.answer))pal.T="#d8dee6";
  }
  /* pipeline step 2: emoji-voxel for concrete answers the
     compositional library doesn't cover (stored emoji wins; a
     legacy glyph entry re-matches from its answer) */
  /* a stored emoji never overrides a compositional model: ornaments
     hung before a basic (聖誕帽, 彩球, 棒棒糖…) had a model upgrade
     to it on reload instead of staying emoji/glyph */
  var emojiChar=MODELS[entry.type]?null:(entry.emoji||null);
  if(!emojiChar&&(entry.type==="emoji"||entry.type==="glyph"||!MODELS[entry.type])){
    var em=matchEmoji(entry.answer||"");
    if(em)emojiChar=em.emoji;
  }
  if(emojiChar){
    var ev=emojiVoxel(emojiChar,seed);
    if(ev)return {rows:ev.rows,
      palette:Object.assign({},BASE_PAL,ev.palette),
      scaleMul:parsed.scaleMul,source:"emoji"};
  }
  if(entry.type==="glyph"||entry.type==="emoji"||!MODELS[entry.type]){
    return {rows:glyphRows(entry.answer||"★"),palette:pal,scaleMul:parsed.scaleMul,source:"glyph"};
  }
  return {rows:composeRows(entry.type,parsed,entry.answer),palette:pal,
    /* a pair/trio shares one normalized bounding box; give it a
       little back so each figure doesn't shrink to half size */
    scaleMul:parsed.scaleMul*(parsed.qty>1?1.18:1),source:"compositional"};
}
