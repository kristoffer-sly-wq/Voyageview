/* VoyageWeather: independent canvas renderer and forecast tab. */
(function voyageWeather(){
"use strict";
const shell=document.querySelector(".shell"), header=shell.querySelector(".topbar"), voyage=shell.querySelector("main.grid");
const css=document.createElement("style");
css.textContent=`
.vw-tabs{display:flex;gap:10px;margin-bottom:12px;padding:10px 16px;border:1px solid var(--border);background:#0b1c2d;border-radius:14px;align-items:center}
.vw-tabs button{font-weight:750;min-width:160px}.vw-tabs button.active{border-color:#70dfff;background:#153e56}
#vw-page[hidden],.vw-hidden{display:none!important}
#vw-page .vw-toolbar{margin-bottom:14px;display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;align-items:center}
#vw-page .vw-toolbar h1{font-size:clamp(22px,2.4vw,36px)}#vw-page .vw-controls{display:flex;gap:8px;flex-wrap:wrap}
#vw-page .vw-grid{display:grid;grid-template-columns:minmax(0,1.58fr) minmax(330px,.62fr);gap:14px;align-items:start}
#vw-page canvas{display:block;width:100%;aspect-ratio:16/9;border-radius:0;background:#edf3f7}
#vw-page .vw-side{display:grid;gap:12px}#vw-page .vw-side label{gap:6px}
#vw-page input[type=checkbox]{width:auto}#vw-page .vw-check{display:flex;flex-direction:row;align-items:flex-start;gap:9px;line-height:1.5}
#vw-page .vw-check input{flex:none;margin-top:3px}
#vw-page .vw-mode-checks{display:flex;gap:18px;align-items:center;flex-wrap:wrap}
#vw-page .vw-dp-fields [hidden]{display:none!important}
#vw-page .vw-dp-fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,166px),1fr));gap:8px;padding:10px;border:1px solid var(--border);border-radius:8px;background:#10283a}
#vw-page .vw-dp-fields[hidden]{display:none}
#vw-page .vw-dp-fields input{min-width:0;width:100%;box-sizing:border-box}
#vw-page #vw-offset{width:100%;min-width:0;background:#122a3d;color:#fff;padding:9px;border:1px solid #365269;border-radius:8px;font:inherit;font-size:14px}
#vw-page .vw-date-field{display:grid;gap:6px}
#vw-page .vw-date-row{position:relative;display:flex;gap:6px;align-items:stretch;flex-wrap:wrap}
#vw-page .vw-date-row #vw-date{flex:1;min-width:100px;width:auto}
#vw-page .vw-date-row #vw-date-open{flex:none;padding:7px 10px}
#vw-page #vw-date-picker{position:absolute;right:0;bottom:0;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none}
#vw-page #vw-date-picker.vw-picker-fallback{position:static;width:100%;height:auto;opacity:1;pointer-events:auto;padding:8px;border:1px solid var(--border)}
#vw-page .vw-status{white-space:pre-line;line-height:1.5;color:#c1d9e8;font-size:13px;margin:6px 0}
#vw-page .vw-table{width:100%;border-collapse:collapse;font-size:12px;line-height:1.5}
#vw-page .vw-table td,#vw-page .vw-table th{text-align:left;padding:7px 3px;border-bottom:1px solid #ffffff15}
#vw-page .vw-table th{color:#9fb7d0}
#vw-page .vw-progress{height:5px;border-radius:4px;background:#294357;overflow:hidden;margin-top:10px}
#vw-page .vw-progress div{height:100%;width:0;background:#70dfff}
#vw-page a{color:#70dfff}#vw-page .vw-scenes{display:flex;gap:6px;flex-wrap:wrap;margin-top:9px}
#vw-page .vw-scenes button{flex:1;padding:8px;min-width:75px}
@media(max-width:900px){#vw-page .vw-grid{grid-template-columns:1fr}}
`;
document.head.append(css);
const tabs=document.createElement("nav");tabs.className="vw-tabs";tabs.setAttribute("aria-label","Application views");
tabs.innerHTML='<button id="vw-weather" aria-pressed="false">Weather Forecast</button><button id="vw-voyage" class="active" aria-pressed="true">Voyage Update Backup</button>';
shell.insertBefore(tabs,header);
const FORECAST_START_HOUR=4, FORECAST_END_OFFSET=24-FORECAST_START_HOUR;
const CARD_HOURS=[0,4,8,12,16,20];
const HOURLY_HOURS=Array.from({length:FORECAST_END_OFFSET+1},(_,h)=>h);
// Twenty hours of forecast time plus a three-hour-equivalent final hold.
const TIMELINE_HOURS=FORECAST_END_OFFSET+3;
const hourLabel=h=>String((FORECAST_START_HOUR+h)%24).padStart(2,"0")+":00";
function cardOffsets(firstHour){
 const next=4-firstHour%4;
 return [0,...Array.from({length:5},(_,i)=>next+i*4)];
}
function forecastCards(rows){
 return rows.filter((row,i)=>i===0||Number(row.label.slice(0,2))%4===0);
}
function timelineHours(rows){return rows.at(-1).hourOffset+3;}
// Signed UTC offset, not the opposite-signed nautical zone description.
// Whole-hour choices are listed first; fractional choices remain available.
function parseOffset(value){
 if(String(value??"").trim()==="")return NaN;
 const n=Number(value);
 return Number.isFinite(n)&&n>=-12&&n<=14&&Number.isInteger(n*4)?n:NaN;
}
function offsetLabel(n){
 if(!n)return "UTC±00:00";
 const minutes=Math.round(Math.abs(n)*60);
 return "UTC"+(n>0?"+":"−")+String(Math.floor(minutes/60)).padStart(2,"0")+":"+String(minutes%60).padStart(2,"0")+(n>0?" (East / ahead)":" (West / behind)");
}
function offsetOption(n){return '<option value="'+n+'">'+offsetLabel(n)+'</option>';}
const offsetEast=Array.from({length:14},(_,i)=>i+1),offsetWest=Array.from({length:12},(_,i)=>-i-1);
const offsetFractional=[...Array.from({length:56},(_,i)=>(i+1)/4),...Array.from({length:48},(_,i)=>-(i+1)/4)].filter(n=>!Number.isInteger(n));
function offsetExample(n){
 if(!Number.isFinite(n))return "Choose the offset shown by the ship’s clock.";
 const mins=720+n*60,clock=((mins%1440)+1440)%1440;
 return "Example: 12:00 UTC = "+String(Math.floor(clock/60)).padStart(2,"0")+":"+String(clock%60).padStart(2,"0")+" LT"+(mins>=1440?" (next day)":mins<0?" (previous day)":"");
}
const page=document.createElement("section");page.id="vw-page";page.hidden=true;
page.innerHTML=`<div class="topbar vw-toolbar"><h1 id="vw-title">NORMAND MAXIMUS — WEATHER FORECAST</h1><div class="vw-controls"><button id="vw-generate" class="primary">Generate Forecast</button><button id="vw-play">Preview Full Day</button><button id="vw-png">Export PNG</button><button id="vw-video" class="primary">Export Video</button></div></div>
<div class="vw-grid"><section class="canvas-card"><canvas id="vw-canvas" width="1920" height="1080" aria-label="Animated marine weather forecast"></canvas><div class="vw-progress"><div id="vw-bar"></div></div><div class="vw-scenes">${CARD_HOURS.map(h=>`<button data-scene="${h}">${hourLabel(h)}</button>`).join("")}<button id="vw-pause">Pause</button></div></section>
<aside class="panel vw-side"><div class="panel-title"><h2>Weather Settings</h2><span id="vw-input-mode" class="small">Shared voyage inputs</span></div>
<div id="vw-inputs" class="vw-status"></div>
<div class="vw-mode-checks"><label class="vw-check"><input id="vw-dp" type="checkbox" aria-controls="vw-dp-fields"><strong>ON DP</strong></label><label class="vw-check"><input id="vw-docked" type="checkbox" aria-controls="vw-dp-fields"><strong>Docked</strong></label></div>
<div id="vw-dp-fields" class="vw-dp-fields" hidden>
<div id="vw-dp-lat"></div>
<div id="vw-dp-lon"></div>
<p id="vw-dp-note" class="small" style="grid-column:1/-1;margin:0">Illustrative DP scene: cable lay, crane cycle, day shapes, red-white-red lights and work lights; not actual vessel status.</p>
</div>
<label>Vessel time zone (UTC offset)<select id="vw-offset" aria-describedby="vw-offset-example"><option value="">Select UTC offset</option>${offsetOption(0)}<optgroup label="East (+) — ahead of UTC">${offsetEast.map(offsetOption).join("")}</optgroup><optgroup label="West (−) — behind UTC">${offsetWest.map(offsetOption).join("")}</optgroup><optgroup label="Fractional UTC offsets">${offsetFractional.map(offsetOption).join("")}</optgroup></select><span id="vw-offset-example" class="small"></span></label>
<div class="vw-date-field"><label for="vw-date">Forecast day (vessel local date)</label><div class="vw-date-row"><input id="vw-date" type="text" placeholder="DD.MM.YY" autocomplete="off" aria-label="Forecast day DD.MM.YY"><button id="vw-date-open" type="button" aria-label="Choose forecast day">Calendar</button><input id="vw-date-picker" type="date" tabindex="-1" aria-label="Forecast calendar"></div></div>
<label>Video duration<select id="vw-duration" style="background:#122a3d;color:white;padding:9px;border:1px solid #365269;border-radius:8px"><option value="60">60 seconds</option><option value="75" selected>75 seconds</option><option value="90">90 seconds</option></select></label>
<label class="vw-check" id="vw-christmas-option"><input id="vw-christmas" type="checkbox" checked><span>Christmas Santa flyby (1–26 December only). Appears just before midnight in previews and exported videos.</span></label>
<p class="small">Use Open-Meteo's free endpoint only for eligible non-commercial testing. <a href="https://open-meteo.com/en/pricing" target="_blank" rel="noopener">Licence terms</a>. Production/company use requires an appropriate licence and secure API setup.</p>
<div id="vw-status" role="status" class="vw-status">Demo forecast • illustrative values only.</div>
<table class="vw-table"><thead><tr><th>Time LT</th><th id="vw-position-heading">Route position</th><th>NM from update</th></tr></thead><tbody id="vw-positions"></tbody></table>
<p id="vw-past-note" class="small" hidden>* Earlier route position estimated from the latest update, not an observed position.</p>
<p class="small">In transit, forecasts follow the imported RTZ at constant SOG. Earlier hours on the position update date use back-estimated route positions, not recorded track or observed weather. ON DP and Docked use a single fixed position for the whole forecast. Docked shows a fixed quay, shore buildings, calm water and deck floodlights. A complete modelled water-level forecast gently raises and lowers the vessel and sea together (illustrative vertical scale); incomplete or missing forecasts leave both still. When available, modelled water level replaces wave data (metres relative to global MSL, including tides and weather effects; not a harbour tide table or chart datum). Six selected times are shown in the bottom cards. Ship time offset is held constant during this forecast. Crew information only — not for navigation or operational decisions. Data: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (when using API). Animation is illustrative, not a prediction of ship motion.</p></aside></div>`;
shell.append(page);
const $=id=>document.getElementById("vw-"+id);
const canvas=$("canvas"), c=canvas.getContext("2d");
// Same-origin artwork is decoded before any export so the first video frame
// is identical to the preview and the canvas remains origin-clean.
const weatherAssetBase=new URL(".",document.currentScript.src);
function weatherAsset(path){
 const image=new Image();
 const loaded=new Promise(resolve=>{
  image.onload=()=>resolve(true);
  image.onerror=()=>resolve(false);
  image.src=new URL(path,weatherAssetBase).href;
 });
 return {image,loaded};
}
const shipArt=weatherAsset("assets/normand-maximus-weather.webp");
const flagArt=weatherAsset("assets/solstad-flag.webp");
const artworkReady=Promise.all([shipArt.loaded,flagArt.loaded]).then(results=>results.every(Boolean));
function assetAvailable(asset){return asset.image.complete&&asset.image.naturalWidth>0;}
async function requireArtwork(){if(!await artworkReady)throw Error("Weather artwork could not load. Refresh the page before exporting.");}
const demoAnchors=[
{temp:15,wind:12,gust:18,direction:315,wave:.9,period:6,code:2,cloud:50,day:0,swell:.6,pressure:1018},
{temp:16,wind:14,gust:20,direction:315,wave:1,period:6,code:1,cloud:20,day:1,swell:.7,pressure:1017},
{temp:18,wind:16,gust:22,direction:315,wave:1.2,period:7,code:0,cloud:5,day:1,swell:.8,pressure:1016},
{temp:17,wind:19,gust:25,direction:290,wave:1.4,period:7,code:2,cloud:45,day:1,swell:1,pressure:1014},
{temp:16,wind:21,gust:29,direction:270,wave:1.6,period:8,code:80,cloud:90,day:0,swell:1.1,pressure:1013},
{temp:14,wind:17,gust:24,direction:270,wave:1.4,period:7,code:1,cloud:15,day:0,swell:.9,pressure:1014}
].map((x,i)=>({...x,hourOffset:CARD_HOURS[i],label:hourLabel(CARD_HOURS[i])}));
const demo=HOURLY_HOURS.map(h=>{
 const j=Math.max(0, CARD_HOURS.findLastIndex(v=>v<=h));
 const a=demoAnchors[j],b=demoAnchors[Math.min(j+1,demoAnchors.length-1)];
 const f=b.hourOffset>a.hourOffset?(h-a.hourOffset)/(b.hourOffset-a.hourOffset):0;
 const row={...a,hourOffset:h,label:hourLabel(h),code:f<.5?a.code:b.code,day:h+FORECAST_START_HOUR>=6&&h+FORECAST_START_HOUR<18?1:0};
 for(const k of ["temp","wind","gust","direction","wave","period","cloud","swell","pressure"])row[k]=a[k]+(b[k]-a[k])*f;
 row.windWave=row.wave*.64;
 row.windWavePeriod=4.5;
 row.windWaveDirection=280;
 row.swellPeriod=10;
 row.swellDirection=65;
 row.seaLevel=.48*Math.sin((h-2)*Math.PI/6.2); // Fictional demo only.
 return row;
});
let data=demo, source="DEMO • FICTIONAL WEATHER", stamp="", forecastKey="", mode="demo", active=false, playing=true, elapsed=0, last=0, busy=false, recording=false, navSnapshot=null;
const storedOffset=parseOffset(localStorage.getItem("voyage-weather-offset-v1"));
if(Number.isFinite(storedOffset))$("offset").value=String(storedOffset);
function readOffset(){return parseOffset($("offset").value);}
function updateOffsetExample(){$("offset-example").textContent=offsetExample(readOffset());}
updateOffsetExample();
$("christmas").checked=localStorage.getItem("voyage-weather-christmas-v1")!=="off";
$("christmas").onchange=()=>{localStorage.setItem("voyage-weather-christmas-v1",$("christmas").checked?"on":"off");if(active&&!recording)draw(elapsed);};
function dateString(ms){return new Date(ms).toISOString().slice(0,10);}
// Native date inputs render in the browser's locale. Keep an explicit
// DD.MM.YY text value for display and ISO YYYY-MM-DD for all calculations.
function parseForecastDate(value){
 const v=String(value||"").trim();
 const short=/^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(v);
 let iso=short?(short[3].length===2?"20"+short[3]:short[3])+"-"+short[2].padStart(2,"0")+"-"+short[1].padStart(2,"0"):v;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||Number(iso.slice(0,4))<2000||Number(iso.slice(0,4))>2099)return "";
 const ms=Date.parse(iso+"T00:00:00Z");
 return Number.isFinite(ms)&&dateString(ms)===iso?iso:"";
}
function formatForecastDate(iso){
 return iso?iso.slice(8,10)+"."+iso.slice(5,7)+"."+iso.slice(2,4):"";
}
function forecastDate(){return parseForecastDate($("date").value);}
function setForecastDate(iso){
 $("date").value=formatForecastDate(iso);
 $("date-picker").value=iso;
}

function displayDate(iso){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(iso||"");
 if(!m)return "";
 const day=Number(m[3]),month=Number(m[2]),last=day%10;
 if(day<1||day>31||month<1||month>12)return "";
 const suffix=day%100>=11&&day%100<=13?"th":({1:"st",2:"nd",3:"rd"}[last]||"th");
 return day+suffix+" "+["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][month-1]+" "+m[1];
}
function localMs(d,t){return Date.parse(d+"T"+t+":00Z");}
function upcomingDate(d,vesselToday=d.dateLT){return d.dateLT>vesselToday?d.dateLT:vesselToday;}
function snapshot(){
const d=state.data;
return {vessel:d.vessel,dateLT:d.dateLT,timeLT:d.timeLT,position:{...d.position},sog:Number(d.navigation.sog),course:d.navigation.cog,pts:routePts().filter(p=>p.every(Number.isFinite))};
}
function dockedEnabled(){return $("docked").checked===true;}
function dpEnabled(){return $("dp").checked===true&&!dockedEnabled();}
function fixedEnabled(){return dpEnabled()||dockedEnabled();}
function weatherOperatingMode(){return dockedEnabled()?"docked":dpEnabled()?"dp":"transit";}
const fixedCoordinates = {
 lat:mountCoordinateField($("dp-lat"),"lat"),
 lon:mountCoordinateField($("dp-lon"),"lon")
};
const fixedCoordinateControls=[...fixedCoordinates.lat.controls,...fixedCoordinates.lon.controls];
function fixedPosition(){
 const lat=fixedCoordinates.lat.read(),lon=fixedCoordinates.lon.read();
 if(!Number.isFinite(lat)||!Number.isFinite(lon))throw Error("Enter a valid fixed latitude and longitude for the stationary forecast.");
 return {lat,lon};
}
function signature(n){
 const input=fixedEnabled()?{vessel:n.vessel,position:[fixedCoordinates.lat.read(),fixedCoordinates.lon.read()]}:n;
 return JSON.stringify([weatherOperatingMode(),input,readOffset(),forecastDate()]);
}
function status(s){$("status").textContent=s;}
function updateAutoDate(n){
 if(!$("date").value||$("date").dataset.auto==="1"){
  const off=readOffset();
  const today=dateString(Date.now()+(Number.isFinite(off)?off:0)*3600000);
  // Default to the current vessel-local day, without rolling over at 04:00.
  // Never default to a day before the voyage update in transit.
  setForecastDate(fixedEnabled()?today:upcomingDate(n,Number.isFinite(off)?today:n.dateLT));
  $("date").dataset.auto="1";
 }
}
function updateModeSummary(n){
 $("dp-fields").hidden=!fixedEnabled();
 $("dp-note").hidden=!dpEnabled();
 $("input-mode").textContent=fixedEnabled()?"Fixed-position forecast":"Shared voyage inputs";
 $("position-heading").textContent=fixedEnabled()?"Fixed position":"Route position";
 $("inputs").textContent=n.vessel+"\n"+(fixedEnabled()?(dockedEnabled()?"DOCKED":"ON DP")+" • One position for all forecast times":n.dateLT+" "+n.timeLT+" LT • "+fmtLat(n.position.lat)+" "+fmtLon(n.position.lon)+"\nSOG "+n.sog.toFixed(1)+" kn • "+n.pts.length+" route points");
}
function sync(){
 navSnapshot=snapshot();
 $("title").textContent=navSnapshot.vessel+" — WEATHER FORECAST";
 updateModeSummary(navSnapshot);
 updateAutoDate(navSnapshot);
 if(mode!=="demo"&&forecastKey!==signature(navSnapshot)){status("Voyage or weather inputs changed. Generate a new forecast before export.");}
}
function switchTab(weather){
if(state.isRecording||recording||busy){status("Finish the current operation before switching tabs.");return;}
if(weather){
applyForm();sync();
}
active=weather;header.classList.toggle("vw-hidden",weather);voyage.classList.toggle("vw-hidden",weather);page.hidden=!weather;
for(const [id,on] of [["voyage",!weather],["weather",weather]]){$(id).classList.toggle("active",on);$(id).setAttribute("aria-pressed",String(on));}
if(!weather)render();else{last=VVClock.now();draw(elapsed);}
}
$("voyage").onclick=()=>switchTab(false);$("weather").onclick=()=>switchTab(true);
function getPlan(n,hours,now=Date.now()){
const off=readOffset(), date=forecastDate();
if(!Number.isFinite(off)||off<-12||off>14)throw Error("Select the vessel's UTC offset.");
if(!date)throw Error("Enter a valid forecast day in DD.MM.YY format.");
const hourMs=3600000;
const nowLocal=now+off*hourMs;
const base=fixedEnabled()?nowLocal:localMs(n.dateLT,n.timeLT);
if(!Number.isFinite(base))throw Error("Check the voyage position update date and time.");
const selectedStart=localMs(date,date>dateString(nowLocal)?hourLabel(0):"00:00");
const first=Math.max(selectedStart,Math.round(Math.max(nowLocal,base)/hourMs)*hourMs);
const firstHour=new Date(first).getUTCHours();
const finalOffset=cardOffsets(firstHour).at(-1);
const labelAt=lt=>new Date(lt).toISOString().slice(11,16);
hours??=Array.from({length:finalOffset+1},(_,h)=>h);
if(fixedEnabled()){
 const pos=fixedPosition();
 return {plan:hours.map(h=>{
  const lt=first+h*3600000;
  return {hourOffset:h,label:labelAt(lt),date:dateString(lt),utc:lt-off*3600000,...pos,dist:0,atEnd:false,stationary:true};
 }),warning:""};
}
if(!Number.isFinite(n.sog)||n.sog<0||!Number.isFinite(n.position.lat)||!Number.isFinite(n.position.lon))throw Error("Check voyage position and SOG.");
if(n.pts.length<2&&n.sog>0)throw Error("Import the RTZ route in Voyage Update.");
if(first-base>48*3600000)throw Error("Update the vessel position before forecasting this date.");
const pos=[n.position.lat,n.position.lon];
// Unwrap longitudes for the existing route projection to work across the date line.
const pts=n.pts.map((p,i)=>[p[0],p[1]]);
if(pts.length){pts[0][1]=pos[1]+shortLon(pos[1],pts[0][1]);for(let i=1;i<pts.length;i++)pts[i][1]=pts[i-1][1]+shortLon(pts[i-1][1],pts[i][1]);}
const proj=pts.length>=2?projectOnRoute(pos,pts):null;
const total=pts.length>=2?totalDistance(pts):0;
const routeStart=proj?Math.max(0,Math.min(total,proj.distanceFromStart)):0;
const startDist=proj?proj.distanceNm:0;
const plan=hours.map(h=>{
 const lt=first+h*3600000, utc=lt-off*3600000, dist=(lt-base)/3600000*n.sog;
 let p=pos,routeDist=routeStart;
 const earlier=lt<base;
 if(n.sog>0&&proj&&dist!==0){
  // Use the same constant-SOG assumption in either time direction. Near
  // an off-route position interpolate to the nearest route segment.
  const travel=Math.abs(dist);
  if(travel<startDist&&startDist>0){
   const f=travel/startDist;p=[pos[0]+(proj.projected[0]-pos[0])*f,pos[1]+shortLon(pos[1],proj.projected[1])*f];
  }else{
   routeDist=routeStart+Math.sign(dist)*Math.max(0,travel-startDist);
   p=pointAlongRoute(pts,total?Math.max(0,Math.min(1,routeDist/total)):0);
  }
 }
 return {hourOffset:h,label:labelAt(lt),date:dateString(lt),utc,lat:p[0],lon:normLon(p[1]),dist,sog:n.sog,earlier,atStart:earlier&&n.sog>0&&!!proj&&Math.abs(dist)>=startDist&&routeDist<=0,atEnd:!earlier&&n.sog>0&&!!proj&&dist>=startDist&&routeDist>=total};
});
 for(let i=0;i<plan.length;i++){
  const current=plan[i], neighbors=[[current,plan[i+1]],[plan[i-1],current]];
  current.course=n.course;
  for(const [a,b] of neighbors){
   if(!a||!b)continue;
   const north=b.lat-a.lat;
   const east=shortLon(a.lon,b.lon)*cosDeg((a.lat+b.lat)/2);
   if(Math.hypot(north,east)<1e-6)continue;
   current.course=Math.atan2(east,north)/SKY_DEG;
   break;
  }
 }
 return {plan,warning:(plan.some(p=>p.earlier)?"Earlier times use back-estimated positions at the entered SOG, not actual track or observed weather. ":"")+(startDist>3?"Position is "+startDist.toFixed(1)+" NM off the route; uses nearest route segment. ":"")+(plan.some(p=>p.atStart)?"Some earlier points reach route start; position held there. ":"")+(plan.some(p=>p.atEnd)?"Some forecast points reach route end; position held there.":"")};
}
function showPlan(plan){
const fixed=plan[0]?.stationary;
$("past-note").hidden=!plan.some(p=>p.earlier);
$("positions").replaceChildren(...(fixed?plan.slice(0,1):forecastCards(plan)).map(p=>{const tr=document.createElement("tr");for(const v of [fixed?"All times":p.label+(p.earlier?" *":""),fmtLat(p.lat)+" "+fmtLon(p.lon),p.dist.toFixed(0)]){const td=document.createElement("td");td.textContent=v;tr.append(td);}return tr;}));
}
function invalidate(){
if(mode!=="demo")status("Settings changed. Generate a new forecast before export.");
}
function invalidatePosition(){
 forecastKey="";
 $("positions").replaceChildren();
 $("past-note").hidden=true;
 if(mode!=="demo")invalidate();else status(fixedEnabled()?"Enter or confirm the fixed position, then generate the forecast.":"Generate a route forecast.");
}
function changeOperatingMode(id,other){
 if($(id).checked)$(other).checked=false;
 const n=navSnapshot||snapshot();
 updateModeSummary(n);updateAutoDate(n);invalidatePosition();
 if(fixedEnabled()){elapsed=0;playing=true;last=VVClock.now();$("pause").textContent="Pause";}
}
$("dp").onchange=()=>changeOperatingMode("dp","docked");
$("docked").onchange=()=>changeOperatingMode("docked","dp");
for(const control of fixedCoordinateControls){
 control.oninput=invalidatePosition;
 control.onchange=invalidatePosition;
}
$("offset").onchange=()=>{localStorage.setItem("voyage-weather-offset-v1",$("offset").value);updateOffsetExample();updateAutoDate(navSnapshot||snapshot());invalidate();};
$("date").oninput=()=>{$("date").dataset.auto="0";invalidate();};
$("date").onblur=()=>{const iso=forecastDate();if(iso)setForecastDate(iso);};
$("date-open").onclick=()=>{
 const picker=$("date-picker");
 picker.value=forecastDate();
 if(typeof picker.showPicker==="function"){try{picker.showPicker();return;}catch{}}
 picker.classList.add("vw-picker-fallback");picker.focus();
};
$("date-picker").onchange=()=>{
 const iso=parseForecastDate($("date-picker").value);
 if(iso){setForecastDate(iso);$("date").dataset.auto="0";invalidate();}
 $("date-picker").classList.remove("vw-picker-fallback");
};

const atmospheric=["temperature_2m","weather_code","wind_speed_10m","wind_gusts_10m","wind_direction_10m","cloud_cover","is_day","pressure_msl"];
const marine=["wave_height","wave_period","wave_direction",
 "wind_wave_height","wind_wave_period","wind_wave_direction",
 "swell_wave_height","swell_wave_period","swell_wave_direction"];
const dockMarine=["sea_level_height_msl"];
async function requestSeries(host,path,points,fields,weather){
const p=points[0],last=points[points.length-1];
const query=new URLSearchParams({latitude:p.lat.toFixed(5),longitude:p.lon.toFixed(5),hourly:fields.join(","),timezone:"GMT",timeformat:"unixtime",start_date:dateString(p.utc-3600000),end_date:dateString(last.utc+3600000)});
if(weather){query.set("wind_speed_unit","kn");query.set("cell_selection","sea");}
const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
try{
 const res=await fetch("https://"+host+path+"?"+query,{signal:controller.signal});
 if(!res.ok)throw Error("Weather API HTTP "+res.status);
 const j=await res.json();if(j.error||!j.hourly||!Array.isArray(j.hourly.time))throw Error(j.reason||"No hourly forecast returned.");
 return points.map(p=>{
  const target=p.utc/1000;let k=-1,delta=Infinity;
  j.hourly.time.forEach((v,i)=>{const a=Math.abs(Number(v)-target);if(a<delta){k=i;delta=a;}});
  if(k<0||delta>1800)throw Error("Forecast valid time unavailable.");
  return Object.fromEntries(fields.map(f=>[f,Number.isFinite(j.hourly[f]?.[k])?j.hourly[f][k]:null]));
 });
}finally{clearTimeout(timer);}
}
async function request(host,path,p,fields,weather){return (await requestSeries(host,path,[p],fields,weather))[0];}
function setButtons(){
for(const id of ["generate","play","png","video","pause","offset","date","date-open","date-picker","duration","christmas","dp","docked"])$(id).disabled=busy||recording;
for(const control of fixedCoordinateControls)control.disabled=busy||recording;
for(const b of page.querySelectorAll("[data-scene]"))b.disabled=busy||recording;
}
function updateSceneButtons(rows){
 const cards=forecastCards(rows);
 for(const [index,button] of Array.from(page.querySelectorAll("[data-scene]")).entries()){
  const row=cards[index];
  button.dataset.scene=String(row.hourOffset);
  button.textContent=row.label;
  button.title=row.date?displayDate(row.date):"";
 }
}
function accept(d,src,key,kind){data=d;updateSceneButtons(d);source=src;forecastKey=key;mode=kind;stamp=new Date().toISOString();elapsed=0;playing=true;$("pause").textContent="Pause";last=VVClock.now();}
$("generate").onclick=async()=>{
 if(busy||recording)return;
 busy=true;setButtons();
 try{
 const n=snapshot();updateAutoDate(n);
 const key=signature(n),{plan,warning}=getPlan(n);showPlan(plan);
 const fixed=plan[0].stationary===true,docked=dockedEnabled();
 status(fixed?"Retrieving hourly atmospheric and marine forecasts at the fixed position…":"Retrieving hourly atmospheric and marine forecasts at "+plan.length+" route positions…");
 const combine=(p,a,m)=>{
 if(a.temperature_2m===null||a.weather_code===null||a.is_day===null||a.wind_speed_10m===null)throw Error("Atmospheric forecast incomplete for "+p.label+".");
 return {...p,temp:a.temperature_2m,pressure:a.pressure_msl??null,code:a.weather_code,wind:a.wind_speed_10m,gust:a.wind_gusts_10m,direction:a.wind_direction_10m,cloud:a.cloud_cover,day:a.is_day,wave:m?.wave_height??null,period:m?.wave_period??null,swell:m?.swell_wave_height??null,swellPeriod:m?.swell_wave_period??null,
 swellDirection:m?.swell_wave_direction??null,windWave:m?.wind_wave_height??null,
 windWavePeriod:m?.wind_wave_period??null,windWaveDirection:m?.wind_wave_direction??null,
 waveDirection:m?.wave_direction??null,seaLevel:m?.sea_level_height_msl??null};
 };
 const result=[];
 if(fixed){
  // Fetch the full forecast window once per service at the fixed position.
  const [a,m]=await Promise.all([requestSeries("api.open-meteo.com","/v1/forecast",plan,atmospheric,true),requestSeries("marine-api.open-meteo.com","/v1/marine",plan,docked?dockMarine:marine,false).catch(()=>null)]);
  result.push(...plan.map((p,i)=>combine(p,a[i],m?.[i])));
 }else{
  const loadHour=async p=>{
   const [a,m]=await Promise.all([request("api.open-meteo.com","/v1/forecast",p,atmospheric,true),request("marine-api.open-meteo.com","/v1/marine",p,marine,false).catch(()=>null)]);
   return combine(p,a,m);
  };
  // Limit concurrent route-point calls.
  for(let j=0;j<plan.length;j+=4){
   result.push(...await Promise.all(plan.slice(j,j+4).map(loadHour)));
   status("Retrieving hourly forecasts… "+result.length+"/"+plan.length);
  }
 }
 accept(result,fixed?"Open-Meteo • hourly fixed-position forecast":"Open-Meteo • hourly route forecast",key,"api");
 status(result.length+" hourly forecasts retrieved"+(fixed?" at one fixed position":" along the route")+". Six selected times displayed. "+(docked?(result.some(s=>s.seaLevel===null)?"Some modelled water levels unavailable; missing values omitted and tide animation disabled. ":""):(result.some(s=>s.wave===null||s.period===null)?"Some marine data unavailable; shown as N/A. ":""))+warning);
 }catch(e){forecastKey="";status("Forecast not updated: "+(e.message||e)+". Existing preview retained; regenerate before export.");}
 finally{busy=false;setButtons();}
};
const CIVIL_TWILIGHT_ELEVATION=-6;
const NAUTICAL_TWILIGHT_ELEVATION=-12;
const SUNRISE_ELEVATION=-.833;
function condition(s,solar){
 const k=s.code;
 if(k===0){
  if(solar.elevation>=SUNRISE_ELEVATION)return "Clear skies";
  if(solar.elevation>=NAUTICAL_TWILIGHT_ELEVATION)return solar.hour<12?"Clear dawn":"Clear dusk";
  const period=periodName(s.label);
  if(period==="EVENING")return "Clear evening";
  return period==="NIGHT"?"Clear night":"Clear skies";
 }
 if(k===1||k===2)return "Partly cloudy";
 if(k===3)return "Overcast";
 if(k===45||k===48)return "Fog";
 if(k>=95)return "Thunderstorms";
 if((k>=71&&k<=77)||k===85||k===86)return "Snow";
 if(k>=80&&k<=82)return "Rain showers";
 if(k>=51&&k<=67)return k<=57?"Drizzle":"Rain";
 return "Weather unavailable";
}
const clampV=(x,a,b)=>Math.max(a,Math.min(b,x));
const numText=(x,d=0)=>Number.isFinite(x)?x.toFixed(d):"N/A";
const dir=x=>Number.isFinite(x)?["N","NNE","NE","ENE","E","ESE","SE","SSE","S","SSW","SW","WSW","W","WNW","NW","NNW"][Math.round(x/22.5)%16]:"—";
function windText(s,unitGap=" "){return Number.isFinite(s.wind)?dir(s.direction)+" "+numText(s.wind)+unitGap+"kn":"N/A";}
function gustText(s,unitGap=" "){return "Gusts "+(Number.isFinite(s.gust)?numText(s.gust)+unitGap+"kn":"N/A");}
function fill(path,color){c.fillStyle=color;c.fill(new Path2D(path));}
function stroke(path,color,w=2){c.strokeStyle=color;c.lineWidth=w;c.lineCap="round";c.lineJoin="round";c.stroke(new Path2D(path));}
function rect(x,y,w,h,color,r=0){c.fillStyle=color;if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}else c.fillRect(x,y,w,h);}
function circle(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function text(t,x,y,size,color="#f2f8fc",weight=500,align="left",max){c.font=weight+" "+size+"px Segoe UI, Arial, sans-serif";c.fillStyle=color;c.textAlign=align;c.textBaseline="alphabetic";if(max)c.fillText(String(t),x,y,max);else c.fillText(String(t),x,y);}
function mix(a,b,f){const p=a.match(/\w\w/g).map(x=>parseInt(x,16)),q=b.match(/\w\w/g).map(x=>parseInt(x,16));return "rgb("+p.map((x,i)=>Math.round(x+(q[i]-x)*f)).join(",")+")";}
function blend(a,b,f){return Number.isFinite(a)&&Number.isFinite(b)?a+(b-a)*f:Number.isFinite(a)?a:0;}
function colorGradient(y,h,a,b){const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);g.addColorStop(1,b);return g;}
function cloudOutline(){
 c.beginPath();c.roundRect(-47,0,125,22,11);
 for(const [cx,cy,r] of [[-20,0,20],[10,-13,30],[47,0,22]]){
  c.moveTo(cx+r,cy);c.arc(cx,cy,r,0,Math.PI*2);
 }
}
function cloud(x,y,scale,color,alpha=1){
 c.save();c.globalAlpha=clampV(alpha,0,1);c.translate(x,y);c.scale(scale,scale);
 c.fillStyle=color;cloudOutline();c.fill();c.restore();
}
// Clean celestial artwork shared by the scene and the small forecast icons.
function sun(x,y,r,alpha,compact=false,warm=0){
 if(alpha<=0)return;
 c.save();c.globalAlpha=clampV(alpha,0,1);c.translate(x,y);
 if(!compact){
   const halo=c.createRadialGradient(0,0,r*.65,0,0,r*2.35);
   halo.addColorStop(0,"#ffdc8970");halo.addColorStop(.45,"#ffd27830");halo.addColorStop(1,"#ffd27800");
   circle(0,0,r*2.35,halo);
 }
 const disc=c.createRadialGradient(-r*.25,-r*.28,r*.08,0,0,r);
 disc.addColorStop(0,compact?"#fff1a7":"#fff7cf");
 disc.addColorStop(.65,mix("#ffde75","#ffca78",warm));disc.addColorStop(1,mix("#f7b73e","#f39a4e",warm));
 circle(0,0,r,disc);
 if(compact){
   c.strokeStyle="#dca02e";c.lineWidth=1.65;c.lineCap="round";
   for(let j=0;j<8;j++){const a=j*Math.PI/4;c.beginPath();c.moveTo(Math.cos(a)*(r+3),Math.sin(a)*(r+3));c.lineTo(Math.cos(a)*(r+6),Math.sin(a)*(r+6));c.stroke();}
 }
 c.restore();
}
const SKY_DEG=Math.PI/180;
const wrapDegrees=x=>((x%360)+360)%360;
const sinDeg=x=>Math.sin(x*SKY_DEG);
const cosDeg=x=>Math.cos(x*SKY_DEG);

// Low-precision lunar elements and perturbations from Paul Schlyter's
// "Computing planetary positions" (stjarnhimlen.se/comp/ppcomp.html).
function lunarOrbit(utc){
 const days=(utc-Date.UTC(1999,11,31))/86400000;
 const node=wrapDegrees(125.1228-.0529538083*days);
 const periapsis=wrapDegrees(318.0634+.1643573223*days);
 const anomaly=wrapDegrees(115.3654+13.0649929509*days);
 const sunAnomaly=wrapDegrees(356.047+.9856002585*days);
 const sunMeanLongitude=sunAnomaly+282.9404+.0000470935*days;
 const moonMeanLongitude=node+periapsis+anomaly;
 const elongation=moonMeanLongitude-sunMeanLongitude;
 const argument=moonMeanLongitude-node;
 const e=.0549, m=anomaly*SKY_DEG;
 let eccentric=m+e*Math.sin(m);
 for(let i=0;i<3;i++)eccentric-=(eccentric-e*Math.sin(eccentric)-m)/(1-e*Math.cos(eccentric));
 const ax=Math.cos(eccentric)-e,ay=Math.sqrt(1-e*e)*Math.sin(eccentric);
 const u=Math.atan2(ay,ax)+periapsis*SKY_DEG;
 const longitude=node+Math.atan2(Math.sin(u)*cosDeg(5.1454),Math.cos(u))/SKY_DEG
  -1.274*sinDeg(anomaly-2*elongation)+.658*sinDeg(2*elongation)-.186*sinDeg(sunAnomaly)
  -.059*sinDeg(2*anomaly-2*elongation)-.057*sinDeg(anomaly-2*elongation+sunAnomaly)
  +.053*sinDeg(anomaly+2*elongation)+.046*sinDeg(2*elongation-sunAnomaly)
  +.041*sinDeg(anomaly-sunAnomaly)-.035*sinDeg(elongation)-.031*sinDeg(anomaly+sunAnomaly)
  -.015*sinDeg(2*argument-2*elongation)+.011*sinDeg(anomaly-4*elongation);
 const latitude=Math.asin(Math.sin(u)*sinDeg(5.1454))/SKY_DEG
  -.173*sinDeg(argument-2*elongation)-.055*sinDeg(anomaly-argument-2*elongation)
  -.046*sinDeg(anomaly+argument-2*elongation)+.033*sinDeg(argument+2*elongation)+.017*sinDeg(2*anomaly+argument);
 const distance=60.2666*Math.hypot(ax,ay)-.58*cosDeg(anomaly-2*elongation)-.46*cosDeg(2*elongation);
 const sunLongitude=sunMeanLongitude+1.915*sinDeg(sunAnomaly)+.020*sinDeg(2*sunAnomaly);
 const tilt=23.4393-.0000003563*days;
 const x=cosDeg(longitude)*cosDeg(latitude);
 const y=sinDeg(longitude)*cosDeg(latitude)*cosDeg(tilt)-sinDeg(latitude)*sinDeg(tilt);
 const z=sinDeg(longitude)*cosDeg(latitude)*sinDeg(tilt)+sinDeg(latitude)*cosDeg(tilt);
 return {ra:Math.atan2(y,x)/SKY_DEG,dec:Math.asin(z)/SKY_DEG,distance,
  phase:wrapDegrees(longitude-sunLongitude)/360};
}
function lunarPhase(utc){return lunarOrbit(utc).phase;}
function moonView(utc,lat,lon){
 const orbit=lunarOrbit(utc);
 const days=utc/86400000+2440587.5-2451545;
 const hourAngle=wrapDegrees(280.46061837+360.98564736629*days+lon-orbit.ra+180)-180;
 const sinAltitude=sinDeg(lat)*sinDeg(orbit.dec)+cosDeg(lat)*cosDeg(orbit.dec)*cosDeg(hourAngle);
 // Horizontal parallax for a sea-level observer, with standard horizon refraction.
 const horizontal=orbit.distance*Math.sqrt(Math.max(0,1-sinAltitude*sinAltitude));
 const elevation=Math.atan2(orbit.distance*sinAltitude-1,horizontal)/SKY_DEG+.55;
 const horizonAngle=Math.acos(clampV(-Math.tan(lat*SKY_DEG)*Math.tan(orbit.dec*SKY_DEG),-1,1))/SKY_DEG;
 const x=475+350*clampV(hourAngle/Math.max(1,horizonAngle),-1.08,1.08);
 // Exaggerated disk for a TV display, with a continuous crossing of y=214.
 const y=214-16*elevation/(1+Math.abs(elevation)/12);
 return {x,y,elevation,phase:orbit.phase};
}
function phaseTime(s){
 if(Number.isFinite(s.utc))return s.utc;
 const date=forecastDate()||navSnapshot?.dateLT;
 const t=date?Date.parse(date+"T"+(s.label||"00:00")+":00Z"):NaN;
 return Number.isFinite(t)?t+(s.label==="00:00"?86400000:0):Date.now();
}
function moon(x,y,r,alpha,phase=.125,compact=false){
 const angle=phase*2*Math.PI,terminator=Math.cos(angle),side=phase<.5?1:-1;
 if(alpha<=0)return;
 c.save();c.globalAlpha=clampV(alpha,0,1);c.translate(x,y);
 if(compact){
   circle(0,0,r,"#e1e9ef");
   c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.strokeStyle="#b0c2cf";c.lineWidth=.85;c.stroke();
 }else if((1-terminator)/2>.02){
   const halo=c.createRadialGradient(0,0,r*.7,0,0,r*1.7);
   halo.addColorStop(0,"#dbe8ff24");halo.addColorStop(1,"#dbe8ff00");
   circle(0,0,r*1.7,halo);
 }
 if((1-terminator)/2<.005){c.restore();return;}
 c.beginPath();c.moveTo(0,-r);
 for(let j=1;j<=48;j++){const a=j*Math.PI/48;c.lineTo(side*r*Math.sin(a),-r*Math.cos(a));}
 for(let j=47;j>=0;j--){const a=j*Math.PI/48;c.lineTo(side*terminator*r*Math.sin(a),-r*Math.cos(a));}
 c.closePath();
 const disc=c.createRadialGradient(-r*.32,-r*.35,r*.04,0,0,r);
 disc.addColorStop(0,"#fff9e6");disc.addColorStop(.72,"#ebeadf");disc.addColorStop(1,"#c6cdd1");
 c.fillStyle=disc;c.fill();c.clip();
 // Subtle lunar maria, clipped to the actual illuminated portion.
 for(const [a,b,size] of [[-.31,-.27,.23],[.25,.18,.27],[.18,-.46,.13],[-.42,.39,.11]]){
   circle(a*r,b*r,size*r,"#8998a225");
 }
 c.restore();
}
function skyTrack(u){
 // Wide continuous arc with a high central section and a true sea-horizon
 // crossing. Keep the setting disk near the stern, behind the vessel layer.
 u=clampV(u,-.055,1.055);
 const q=2*u-1;
 return {x:120+715*u,y:214-174*(1-Math.pow(q,4))};
}
function particleSeed(j,salt){
 let n=Math.imul(j+1,0x9e3779b1)^Math.imul(salt+1,0x85ebca6b);
 n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
function fallbackShip(night,docked=false){
if(!docked)drawBowBulb(night);
fill("M22 190L86 178L229 166L265 190H320L321 205H612V230Q611 242 590 244H65Q45 240 35 218Z","#ee4826");
const depth=docked?0:HULL_KEEL_Y-SHIP_ART_BOTTOM;
fill("M35 228H612L605 "+(239+depth)+"Q600 "+(244+depth)+" 581 "+(244+depth)+"H65Q45 "+(241+depth)+" 35 228Z","#a82f2b");
fill("M22 190L67 185L112 167L139 150L150 113H244L256 143L266 190V205L22 201Z","#f3f5ef");
fill("M145 113H248L242 101H159Z","#ed5b33");fill("M151 115H246L241 129H156Z",mix("#163e57","#b5a56b",clampV(night,0,1)));
stroke("M167 114L170 129M184 114L185 129M201 114V129M219 114L217 129M235 114L232 129","#e9f2f0",2.7);
stroke("M150 140H250","#cfdae0");rect(174,147,42,7,"#31556a",2);
for(const [x,y,w] of [[139,154,8],[154,164,7],[169,164,9],[188,164,22],[223,144,7],[236,144,7],[245,161,8],[111,175,6],[99,181,6]])rect(x,y,w,5,"#23465c",1);
fill("M12 164L44 187L90 178L119 161Z","#8fa9b3");stroke("M30 166L48 183L71 165M71 181L94 163","#456579",3.5);
fill("M5 159Q60 149 121 159L125 164L7 165Z","#425e6c");stroke("M5 159Q60 149 121 159L125 164L7 165Z","#f4f4ee",2.5);
c.beginPath();c.ellipse(65,158,22,3.4,0,0,Math.PI*2);c.strokeStyle="#eac84d";c.lineWidth=2;c.stroke();text("H",65,160,5,"#fff",700,"center");
fill("M198 101L216 58H224L210 101Z","#3c596b");stroke("M196 73H230M204 61H234M188 87H216","#eef4f3",4);
stroke("M218 58V44M182 101V67M243 101V79","#edf4f3",2);circle(229,92,10,"#f6f7f3");
stroke("M149 101H245","#f4f6f4",3);stroke("M153 95V101M164 95V101M185 95V101M202 95V101M220 95V101M241 95V101M151 95H245","#f6f8f6",1.5);
for(const x of [166,214]){rect(x,178,43,29,"#a4312b",3);rect(x+3,184,37,15,"#ff971d",7);fill("M"+(x+5)+" 195H"+(x+38)+"L"+(x+33)+" 200H"+(x+10)+"Z","#d65e12");stroke("M"+(x+11)+" 204V212M"+(x+31)+" 204V212M"+(x+10)+" 205H"+(x+33)+"M"+(x+10)+" 212H"+(x+33),"#f3f4ed",1.6);}
text("NORMAND MAXIMUS",92,211,8.5,"#fff",700,"center");
for(const x of [46,125])rect(x,219,13,4,"#712e29",1);for(const x of [160,177,194])circle(x,221,2,"#712e29");
for(const x of [74,96]){c.beginPath();c.arc(x,228,4,0,Math.PI*2);c.strokeStyle="#fff";c.lineWidth=1.8;c.stroke();stroke("M"+(x-4)+" 228H"+(x+4)+"M"+x+" 224V232","#fff",1.5);}
fill("M326 205V37H349V205Z","#d8a31c");fill("M334 205V24H359V205Z","#f4c52e");fill("M350 205V46H361V205Z","#bc8d14");fill("M324 29H372V36H324ZM330 15H367V21H330Z","#ffd94b");stroke("M349 22L366 43M336 23L352 35M331 37L347 52","#b48b1b",3);fill("M362 52Q403 65 375 99L365 90Q387 68 360 66Z","#ffd23c");
rect(310,58,22,111,"#426073");for(const y of [74,97,122,148])rect(306,y,31,6,"#426073");
for(const y of [54,92,131,171]){rect(303,y,43,5,"#ffcf39");stroke("M308 "+y+"V"+(y-9)+"H332V"+y,"#eff4ee",1.8);}
rect(339,81,15,42,"#fff7df",1.5);c.save();c.translate(342,86);c.rotate(Math.PI/2);text("imca",0,0,11.5,"#b62924",900);c.restore();
fill("M497 205V187L513 173V116H534V174L548 187V205Z","#e1ae20");fill("M514 119L544 47L553 49L536 123Z","#f7c82c");rect(540,47,13,7,"#273c46");stroke("M527 85H551M522 111H543M510 154H537M508 176H542","#ffd951",4);
circle(517,95,14,"#ffd43c");circle(517,95,4,"#bc8e15");stroke("M517 82V108M504 95H530M508 86L526 104M508 104L526 86","#bb8e17",2);
stroke("M546 50L359 125M545 55L375 130M543 82L407 131","#415966",1.5);
fill("M283 143L304 127H502L534 145H282Z","#cfa023");stroke("M283 143L304 127H502L534 145H282Z","#ffd13a",4);
let zig="M290 140";for(let x=305,i=0;x<=510;x+=13,i++)zig+="L"+x+" "+(i%2?143:129);stroke(zig,"#ffdc51",3);
stroke("M281 146L263 173M305 146L268 184","#eab529",7);
fill("M389 146L379 205H408L398 146Z","#e9b82b");stroke("M379 159H415","#ffdc50",5);stroke("M370 157V150H416V157","#eaf3f1",1.5);
for(const [a,b] of [[269,316],[363,492],[550,610]]){stroke("M"+a+" 202H"+b+"M"+a+" 194H"+b,"#f6f2df",1.6);for(let x=a+4;x<b;x+=14)stroke("M"+x+" 194V205","#f6f2df",1.5);}
// The three marked lanterns: forward helideck light, white masthead
// light, and red port-side light. These are illustrative, not a COLREG diagram.
const lanternAlpha=clampV((night-.08)/.82,0,1);
function lantern(x,y,core,halo,r=13){
 if(lanternAlpha<=0)return;
 c.save();c.globalAlpha=lanternAlpha;
 const g=c.createRadialGradient(x,y,0,x,y,r);
 g.addColorStop(0,halo+"b8");g.addColorStop(.35,halo+"60");g.addColorStop(1,halo+"00");
 c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
 circle(x,y,2.6,core);c.restore();
}
if(docked)return;
lantern(13,163,"#ffe9a8","#ffd36b",13);
lantern(218,44,"#ffe9a8","#ffd36b",15);
lantern(148,179,"#ff4247","#ff2838",14);
}
// Lantern anchor positions are measured in the approved 2172 × 724 artwork,
// then mapped through exactly the same scale, heave and pitch as the hull.
// They are illustrative lights, not a COLREG or navigation-light diagram.
const SHIP_ART_CROP={x:58,y:8,w:2070,h:700};
const SHIP_ART_WIDTH=620;
const SHIP_ART_SCALE=SHIP_ART_WIDTH/SHIP_ART_CROP.w;
const SHIP_ART_LEFT=5, SHIP_ART_BOTTOM=244;
const HULL_LOWER_ART_Y=676;
const HULL_ART_DEPTH_EXTENSION=86;
const HULL_DEPTH_EXTENSION=HULL_ART_DEPTH_EXTENSION*SHIP_ART_SCALE;
const HULL_BULB_JOIN_Y=244;
const HULL_KEEL_Y=263;
// Deterministic cycle: preview, pause, seek and export use the same timeline.
function cranePose(progress,docked=false){
 const smooth=(a,b)=>{const t=clampV((progress-a)/(b-a),0,1);return t*t*(3-2*t);};
 const lift=smooth(.08,.27)*(1-smooth(.79,.94));
 if(lift<=0)return null;
 const lower=smooth(.35,.52)*(1-smooth(.60,.74));
 return {lift,angle:55*Math.PI/180*lift,yaw:0,lower,docked,wheelAngle:-lower*Math.PI*4*(docked?.82:1),
  hookOpacity:smooth(.29,.34)*(1-smooth(.74,.79))};
}
function activeCrane(progress){
 if(!dpEnabled()&&!dockedEnabled())return null;
 return cranePose(progress,dockedEnabled());
}
// Avoid a separate canvas filter pass for every spoke, cable and fitting.
// Cache only the current twilight shade, shared across the whole ship.
const gearPalette=new Map();
const vesselShading={original:{canvas:null,shade:-1},extended:{canvas:null,shade:-1}};
let gearShade=-1,extendedVesselArt=null;
function gearColor(hex,night){
 const shade=Math.round(clampV(night,0,1)*82);
 if(!shade)return hex;
 if(gearShade!==shade){gearPalette.clear();gearShade=shade;}
 if(!gearPalette.has(hex))gearPalette.set(hex,mix(hex,"#000000",shade/256));
 return gearPalette.get(hex);
}
function vesselArtwork(night,deepHull=false){
 const image=deepHull?deepHullArtwork():shipArt.image;
 const shade=Math.round(clampV(night,0,1)*82);
 if(!shade)return image;
 const cache=deepHull?vesselShading.extended:vesselShading.original;
 if(!cache.canvas){
  cache.canvas=document.createElement("canvas");
  cache.canvas.width=image.naturalWidth??image.width;
  cache.canvas.height=image.naturalHeight??image.height;
 }
 if(cache.shade!==shade){
  const ctx=cache.canvas.getContext("2d");
  ctx.globalCompositeOperation="copy";
  ctx.drawImage(image,0,0);
  ctx.globalCompositeOperation="source-atop";
  ctx.fillStyle="rgba(0,0,0,"+(shade/256)+")";
  ctx.fillRect(0,0,cache.canvas.width,cache.canvas.height);
  ctx.globalCompositeOperation="source-over";
  cache.shade=shade;
 }
 return cache.canvas;
}
function deepHullArtwork(){
 if(extendedVesselArt)return extendedVesselArt;
 const art=shipArt.image,{x,y,h}=SHIP_ART_CROP;
 const width=art.naturalWidth,bottom=y+h,lower=bottom-HULL_LOWER_ART_Y;
 const canvas=document.createElement("canvas");
 canvas.width=width;canvas.height=bottom+HULL_ART_DEPTH_EXTENSION;
 const ctx=canvas.getContext("2d");
 ctx.drawImage(art,0,0,width,HULL_LOWER_ART_Y,0,0,width,HULL_LOWER_ART_Y);
 ctx.drawImage(art,0,HULL_LOWER_ART_Y,width,lower,0,HULL_LOWER_ART_Y,width,lower+HULL_ART_DEPTH_EXTENSION);
 // Remove the aft grille before sampling the red hull or applying shade.
 ctx.clearRect(1940,633,90,39);
 ctx.drawImage(art,1900,633,38,39,1940,633,90,39);

 // Continue the existing topside colour into the extended hull, blending
 // above the old paint line while keeping the hull markings and silhouette.
 const sampleStart=646,paintStart=660;
 const paintEnd=Math.round(bottom+(HULL_BULB_JOIN_Y-SHIP_ART_BOTTOM)/SHIP_ART_SCALE);
 const strip=ctx.getImageData(0,sampleStart,width,paintEnd-sampleStart);
 const pixels=strip.data,stride=width*4;
 for(let column=0;column<width;column++){
  let red=0,green=0,blue=0,count=0;
  for(let row=sampleStart;row<675;row++){
   const i=(row-sampleStart)*stride+column*4;
   if(pixels[i+3]>=170&&pixels[i]>209&&pixels[i+1]<69&&pixels[i+2]<65){
    red+=pixels[i];green+=pixels[i+1];blue+=pixels[i+2];count++;
   }
  }
  const r=count?red/count:244,g=count?green/count:40,b=count?blue/count:27;
  for(let row=paintStart;row<paintEnd;row++){
   const i=(row-sampleStart)*stride+column*4;
   if(!pixels[i+3])continue;
   const marking=row<HULL_LOWER_ART_Y?ramp(62,110,pixels[i+1]):0;
   const amount=ramp(paintStart,672,row)*(1-marking);
   pixels[i]+=(r-pixels[i])*amount;
   pixels[i+1]+=(g-pixels[i+1])*amount;
   pixels[i+2]+=(b-pixels[i+2])*amount;
  }
 }
 ctx.putImageData(strip,0,sampleStart);
 // Carve the sweep of the lower stem in the same coordinates as the bulb.
 const scale=SHIP_ART_SCALE;
 ctx.setTransform(1/scale,0,0,1/scale,x-SHIP_ART_LEFT/scale,y-(SHIP_ART_BOTTOM-h*scale)/scale);
 ctx.globalCompositeOperation="destination-out";
 ctx.fill(new Path2D("M-4 222H18C20 226 24 231 29 235C35 240 40 242 42 245C45 249 49 254 55 258C59 262 59 266 64 271H-4Z"));
 extendedVesselArt=canvas;
 return canvas;
}
// Reuse the original lattice-boom artwork. Its pivot and the new cable
// anchors are projected in ship coordinates; the IMECA tower never rotates.
function movingCrane(night,pose,toX,toY,scale){
 const {angle,yaw,lower,hookOpacity,wheelAngle}=pose;
 c.save();c.translate(toX(0),toY(0));c.scale(scale,scale);
 const px=1830,py=438, cs=Math.cos(yaw),sn=Math.sin(yaw);
 const k=cs, v=.12*sn;
 const P=(x,y)=>[px+(x-px)*k, y-(x-px)*v];
 const B=(x,y)=>{
  const d=x-px,h=y-py,xx=d*Math.cos(angle)-h*Math.sin(angle);
  return [px+xx*k,py+d*Math.sin(angle)+h*Math.cos(angle)-xx*v];
 };
 const poly=(pts,color)=>{c.beginPath();c.moveTo(...pts[0]);for(const pt of pts.slice(1))c.lineTo(...pt);c.closePath();c.fillStyle=color;c.fill();};
 const line=(a,b,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.lineCap="round";c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();};
 // Restore the portion of the fixed tower previously obscured by the parked boom.
 c.drawImage(vesselArtwork(night),1263,332,35,12,1263,350,35,39);
 poly([[1197,385],[1264,385],[1264,455],[1197,455]],gearColor("#ffbe06",night));
 poly([[1264,385],[1297,385],[1297,455],[1264,455]],gearColor("#b97b08",night));
 poly([[1127,385],[1197,385],[1197,455],[1127,455]],gearColor("#404a53",night));
 // Upper A-frame and winch rotate about the fixed pedestal.
 const mast=[[1765,438],[1804,348],[1869,147],[1920,147],[1877,438]];
 const depth=12*Math.abs(sn);
 poly(mast.map(([x,y])=>{const p=P(x,y);return [p[0]+depth,p[1]+4*Math.abs(sn)];}),gearColor("#b5810e",night));
 poly(mast.map(([x,y])=>P(x,y)),gearColor("#ffc019",night));
 poly([[1869,136],[1918,136],[1924,150],[1864,150]].map(([x,y])=>P(x,y)),gearColor("#303a40",night));
 for(const [y,x1,x2] of [[255,1837,1910],[343,1804,1891],[438,1760,1890]]){
  poly([[x1,y],[x2,y],[x2,y+12],[x1,y+12]].map(([x,y])=>P(x,y)),gearColor("#d49608",night));
  poly([[x1,y-6],[x2,y-6],[x2,y+2],[x1,y+2]].map(([x,y])=>P(x,y)),gearColor("#ffd04a",night));
 }
 // Draw the rotating winch behind the lattice boom. The boom occludes
 // the wheel naturally wherever their silhouettes intersect, in every pose.
 const wheel=P(1788,309),rx=Math.max(15,44*Math.abs(k)),ry=44;
 c.fillStyle=gearColor("#b9840c",night);c.beginPath();c.ellipse(wheel[0],wheel[1],rx,ry,0,0,Math.PI*2);c.fill();
 c.strokeStyle=gearColor("#ffc322",night);c.lineWidth=8;c.stroke();
 for(let j=0;j<8;j++){const a=j*Math.PI/4+wheelAngle;line(wheel,[wheel[0]+rx*Math.cos(a),wheel[1]+ry*Math.sin(a)],gearColor("#ffc322",night),6);}
 // Draw the same truss image with an affine luff/slew transform, excluding
 // the fixed tower and supporting structure outside the yellow boom polygon.
 c.save();c.translate(px,py);
 c.transform(k*Math.cos(angle),Math.sin(angle)-v*Math.cos(angle),-k*Math.sin(angle),Math.cos(angle)+v*Math.sin(angle),0,0);
 c.translate(-px,-py);
 // The solid fly-jib is part of the rotating boom, not the ship.
 // Its lower end is reconstructed from the artwork silhouette to avoid
 // copying adjacent red hull pixels into the moving crane.
 poly([[1065,389],[1082,415],[1058,452],[939,566],[939,521],[1012,445]],gearColor("#ffc31b",night));
 poly([[1058,452],[939,566],[951,553],[1065,439]],gearColor("#d2960d",night));
 c.beginPath();c.moveTo(1013,427);c.lineTo(1065,389);c.lineTo(1732,389);
 c.lineTo(1817,430);c.lineTo(1817,451);c.lineTo(1013,451);c.closePath();c.clip();
 c.drawImage(vesselArtwork(night),1009,384,815,72,1009,384,815,72);
 c.restore();
 // Edge-on silhouette remains visible even as the side projection narrows.
 if(Math.abs(k)<.32){
  const a=B(1035,420),b=B(1817,438);
  line([a[0]-depth,a[1]+3],[b[0]-depth,b[1]+3],gearColor("#b67b09",night),17);
  line(a,b,gearColor("#ffc21c",night),12);
 }
 const anchor=B(1084,386),tip=B(939,552);
 for(const [x,y,w] of [[1871,146,6.8],[1871,166,6.8],[1767,267,7.2]])line(P(x,y),anchor,gearColor("#39434c",night),w);
 // Hoist cable is vertical in the ship-relative view. In Docked the hook
 // stops at deck level; in DP it passes below the waterline and is clipped.
 if(hookOpacity>0){
  c.globalAlpha=hookOpacity;
  const water=705,deckY=619,targetY=pose.docked?deckY-24:water+74, hookY=tip[1]+30+(targetY-tip[1]-30)*lower;
  c.save();c.beginPath();c.rect(-500,-1200,3500,water+1200);c.clip();
  line(tip,[tip[0],hookY],gearColor("#39434c",night),3.5);
  const x=tip[0],y=hookY;
  poly([[x-12,y-17],[x+12,y-17],[x+15,y+4],[x-15,y+4]],gearColor("#f9b914",night));
  line([x,y+4],[x,y+13],gearColor("#42494b",night),5);
  c.beginPath();c.arc(x+5,y+15,7,0,Math.PI*1.35);c.strokeStyle=gearColor("#42494b",night);c.lineWidth=5;c.stroke();
  c.restore();
 }
 c.restore();
}
// Deck equipment. Permanent cable guide and starboard crane are always drawn;
// reels and moving cable are ON DP only. Coordinates match the 2172 × 724 artwork.
// Reel motion is tied to playback progress, so preview, seeking and export agree.
function dpCableMotion(progress){
 const rotation=clampV(progress,0,1)*Math.PI*6;
 return {rotation,travel:rotation*96};
}
function deckGear(night,progress,toX,toY,scale){
 const onDP=progress!==null;
 const {rotation,travel}=dpCableMotion(onDP?progress:0);
 c.save();c.translate(toX(0),toY(0));c.scale(scale,scale);
 const poly=(pts,color)=>{c.beginPath();c.moveTo(...pts[0]);for(const pt of pts.slice(1))c.lineTo(...pt);c.closePath();c.fillStyle=color;c.fill();};
 const line=(a,b,color,width)=>{c.strokeStyle=color;c.lineWidth=width;c.lineCap="round";c.beginPath();c.moveTo(...a);c.lineTo(...b);c.stroke();};
 // The smaller starboard pedestal crane is a permanent far-side feature.
 // Its parked, solid boom points forward below the larger lattice crane.
 // Muted golden/orange shadows convey depth without changing the cartoon style.
 // Shift its pedestal forward to the marked deck position.
 c.save();c.translate(-70,0);
 poly([[1460,619],[1468,587],[1533,587],[1541,619]],gearColor("#94611c",night));
 rect(1471,480,56,120,gearColor("#b27c23",night),3);
 rect(1471,480,19,120,gearColor("#d49c32",night),2);
 rect(1463,561,72,9,gearColor("#8d5f1c",night),2);
 rect(1458,488,83,12,gearColor("#8d5f1b",night),3);
 rect(1460,478,79,12,gearColor("#d3a13b",night),3);
 // Main body / pivot housing with restrained dark-gold side and cap.
 poly([[1444,447],[1470,429],[1525,429],[1553,453],[1553,478],[1440,478]],gearColor("#a87524",night));
 poly([[1455,445],[1476,434],[1521,434],[1545,454],[1545,463],[1450,463]],gearColor("#c99535",night));
 // Parked forward-reaching hydraulic boom and supporting arm.
 poly([[1285,449],[1472,442],[1481,466],[1300,479],[1285,470]],gearColor("#b68329",night));
 poly([[1285,449],[1472,442],[1477,451],[1293,458]],gearColor("#d09a35",night));
 poly([[1310,478],[1468,461],[1439,486],[1354,499]],gearColor("#8d621d",night));
 line([1355,487],[1475,470],gearColor("#d3a13b",night),7);
 rect(1289,472,31,9,gearColor("#8e601f",night),2);
 // A compact rail/cab silhouette set behind the nearer deck equipment.
 rect(1532,450,23,20,gearColor("#946525",night),3);rect(1535,453,16,10,gearColor("#48535a",night),2);
 line([1450,474],[1554,474],gearColor("#d0a954",night),5);
 for(const x of [1455,1477,1536,1550])line([x,474],[x,462],gearColor("#d0a954",night),3);
 c.restore();
 // Aft-facing "backpack" winch, separate from the pedestal and mounted
 // behind the crane cab at the marked position under the main boom.
 poly([[1466,443],[1470,435],[1505,438],[1517,454],[1505,477],[1468,477]],gearColor("#94641d",night));
 poly([[1466,443],[1470,435],[1505,438],[1512,448],[1470,453]],gearColor("#c39234",night));
 const backpackX=1494,backpackY=452;
 circle(backpackX,backpackY,25,gearColor("#80571c",night));circle(backpackX,backpackY,19,gearColor("#bc8b2f",night));
 for(let j=0;j<6;j++){const a=j*Math.PI/3;line([backpackX,backpackY],[backpackX+17*Math.cos(a),backpackY+17*Math.sin(a)],gearColor("#8d5e1b",night),4);}
 circle(backpackX,backpackY,5,gearColor("#604a29",night));
 if(onDP){
 // Draw all three reels BEFORE the ship and the crane: the crane pedestal,
 // boom and original railing therefore occlude them, never the reverse.
 for(const [i,x] of [1550,1770,1990].entries()){
  const y=510,r=96;
  poly([[x-100,619],[x-75,582],[x+75,582],[x+100,619]],gearColor("#204d78",night));
  rect(x-105,614,210,8,gearColor("#183c59",night),2);
  circle(x+12,y-5,r,gearColor("#163f69",night));
  circle(x,y,r,gearColor("#125d9e",night));
  c.save();c.translate(x,y);c.rotate(i===0?rotation:0);
  circle(0,0,r-5,gearColor("#0879cf",night));
  for(let j=0;j<12;j++){
   const a=j*Math.PI/6,ux=Math.cos(a),uy=Math.sin(a);
   line([ux*32,uy*32],[ux*83,uy*83],gearColor("#07528e",night),8);
   line([ux*77,uy*77],[ux*89,uy*89],gearColor("#172d41",night),8);
  }
  // Two non-symmetric dark blocks distinguish motion from a repeating spoke pattern.
  c.save();c.rotate(.24);rect(53,-7,31,14,gearColor("#19252e",night),2);c.restore();
  c.save();c.rotate(2.48);rect(62,-5,19,10,gearColor("#19252e",night),2);c.restore();
  circle(0,0,30,gearColor("#194b78",night));circle(0,0,19,gearColor("#142c3c",night));circle(0,0,8,gearColor("#5a829b",night));
  c.restore();
 }
 }
 // Orange inclined cable-handling unit: lower the guide head while keeping
 // its pedestal and foot planted on the deck.
 const guideDrop=24;
 poly([[1338,619],[1338,522+guideDrop],[1378,507+guideDrop],[1394,619]],gearColor("#c6541b",night));
 poly([[1338,541+guideDrop],[1370,529+guideDrop],[1370,605],[1338,605]],gearColor("#ef7725",night));
 rect(1329,609,74,13,gearColor("#af4015",night),2);
 c.save();c.translate(0,guideDrop);
 poly([[1315,458],[1328,449],[1408,525],[1418,552],[1395,559],[1310,479]],gearColor("#a6471c",night));
 poly([[1320,449],[1415,531],[1400,547],[1308,468]],gearColor("#f78a29",night));
 line([1321,461],[1401,536],gearColor("#ffbf57",night),8);
 for(const [x,y] of [[1328,469],[1346,488],[1367,507],[1386,525],[1400,537]]){
  circle(x,y,6,gearColor("#733e2c",night));
 }
 circle(1402,542,11,gearColor("#944016",night));circle(1402,542,5,gearColor("#2c363c",night));
 c.restore();
 // One continuous yellow cable from reel to the lowered guide roller and
 // up the tower, rendered in front of the guide with uninterrupted markings.
 if(onDP){
  c.lineCap="round";c.lineJoin="round";c.beginPath();
  c.moveTo(1502,593);
  c.bezierCurveTo(1465,581,1430,552+guideDrop,1402,542+guideDrop);
  c.quadraticCurveTo(1378,532+guideDrop,1357,501+guideDrop);
  c.bezierCurveTo(1325,469+guideDrop,1312,388+guideDrop*.4,1323,346);
  c.bezierCurveTo(1331,297,1358,245,1370,194);
  c.quadraticCurveTo(1377,163,1367,138);
  strokeDpCable(travel,night);
 }
 // Permanent low green hatch coaming in the near deck layer. Render after
 // deck equipment but before the original white railing and red hull.
 rect(1358,602,240,23,gearColor("#42692e",night));
 rect(1358,602,240,3,gearColor("#628442",night));
 rect(1358,622,240,3,gearColor("#365527",night));
 c.restore();
}
function strokeDpCable(travel,night){
 c.strokeStyle=gearColor("#735320",night);c.lineWidth=10;c.stroke();
 c.strokeStyle=gearColor("#ffe12c",night);c.lineWidth=7;c.stroke();
 c.save();c.strokeStyle=gearColor("#252b2b",night);c.lineWidth=5;
 // Twelve equally spaced marks per turn: the cable and reel loop seamlessly.
 const spacing=2*Math.PI*96/12;
 c.setLineDash([14,spacing-14]);c.lineDashOffset=-travel;c.stroke();c.restore();
}
function dpCableExit(night,progress,toX,toY,scale){
 const {travel}=dpCableMotion(progress);
 c.save();c.translate(toX(0),toY(0));c.scale(scale,scale);
 // Product reappears below the tower and enters the moonpool in the deck.
 // Clip at the top edge of the railing so no cable passes over the hull.
 c.beginPath();c.rect(0,0,2172,598);c.clip();
 c.lineCap="round";c.beginPath();c.moveTo(1171,523);
 c.quadraticCurveTo(1173,581,1175,598);
 strokeDpCable(travel+113,night);
 c.restore();
}
// The day signal erects only once the night lanterns are fully extinguished.
 // At dusk it folds back down before the lanterns fade in.
function dpDaySignalProgress(night){
 const t=clampV((.08-night)/.08,0,1);
 return t*t*(3-2*t);
}
function dpDaySignal(night,toX,toY,scale){
 const raised=dpDaySignalProgress(night);
 if(raised<=0)return;
 c.save();c.translate(toX(552),toY(324));c.scale(scale,scale);
 c.rotate(Math.PI/2*(1-raised));c.globalAlpha=Math.min(1,raised*3);
 c.strokeStyle="#20252a";c.lineWidth=4;c.lineCap="round";
 c.beginPath();c.moveTo(0,0);c.lineTo(0,-106);c.stroke();
 // Two equal black balls, separated by the black diamond.
 circle(0,-24,11,"#20252a");
 c.fillStyle="#20252a";c.beginPath();c.moveTo(0,-74);c.lineTo(12,-56);
 c.lineTo(0,-38);c.lineTo(-12,-56);c.closePath();c.fill();
 circle(0,-88,11,"#20252a");
 c.restore();
}
// Rasterize the soft-edged beam once. Each lamp only needs a scaled sprite.
let beamTexture;
function workBeam(){
 if(beamTexture)return beamTexture;
 const surface=document.createElement("canvas");
 surface.width=256;surface.height=384;
 const g=surface.getContext("2d");
 for(let i=0;i<12;i++){
  const spread=(1.29-i*.1)*98,a=.023+(i/11)*.006;
  const fade=g.createLinearGradient(0,0,0,384);
  fade.addColorStop(0,"rgba(245,253,255,"+a+")");
  fade.addColorStop(.45,"rgba(244,251,255,"+(a*.75)+")");
  fade.addColorStop(1,"rgba(244,251,255,0)");
  g.fillStyle=fade;g.beginPath();g.moveTo(124,0);g.lineTo(128-spread,384);
  g.lineTo(128+spread,384);g.lineTo(132,0);g.closePath();g.fill();
 }
 beamTexture=surface;return surface;
}
// Docked and ON DP night: directed white work lights and red aviation beacons.
// Positions are anchored to the original artwork, not the canvas viewport.
function workLighting(night,toX,toY,scale,crane=null,atmosphere=null){
 const intensity=clampV((night-.08)/.82,0,1);
 if(intensity<=0)return;
 c.save();c.translate(toX(0),toY(0));c.scale(scale,scale);
 c.globalAlpha=intensity;
 function glow(x,y,r,color,core=5){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color+"d0");g.addColorStop(.24,color+"69");g.addColorStop(.6,color+"22");g.addColorStop(1,color+"00");
  circle(x,y,r,g);
  circle(x,y,core,color);
 }
 function flood(x,y,tx,ty,width,power=1){
  const dx=tx-x,dy=ty-y;
  c.save();
  c.translate(x,y);c.rotate(Math.atan2(dy,dx)-Math.PI/2);
  c.globalAlpha*=power;
  const length=Math.hypot(dx,dy);
  const rain=atmosphere?.rain||0,fog=atmosphere?.fog||0;
  c.drawImage(workBeam(),-width*1.3,0,width*2.6,length);
  if(rain+fog>.01){
   c.globalAlpha*=Math.min(.7,.44*fog+.25*rain);
   c.drawImage(workBeam(),-width*1.3,0,width*2.6,length);
  }
  if(rain>.01){
   // Clip in the beam's coordinates, then undo its rotation before moving
   // the drops. The beam can point up while the rain falls down.
   c.beginPath();c.moveTo(-2,0);c.lineTo(-width*1.07,length);
   c.lineTo(width*1.07,length);c.lineTo(2,0);c.closePath();c.clip();
   c.rotate(Math.PI/2-Math.atan2(dy,dx)-(atmosphere.roll||0));
   const spanY=Math.abs(dy)+2*width;
   const spanX=Math.abs(dx)+2*width;
   c.globalAlpha=intensity*power*rain*.36;
   c.strokeStyle="#edfaff";c.lineWidth=1.7;c.lineCap="round";c.beginPath();
   for(let j=0;j<20;j++){
    const travel=particleSeed(j+x,54)*spanY+atmosphere.t*(205+particleSeed(j,55)*45);
    const py=Math.min(0,dy)-width+travel%spanY;
    const px=Math.min(0,dx)-width+particleSeed(j+y,56)*spanX;
    c.moveTo(px,py);
    c.lineTo(px,py+8);
   }
   c.stroke();
  }
  c.restore();
 }
 // The lights attached to the lattice boom must move with it during luffing.
 const boomPoint=(x,y)=>{
  const angle=crane?.angle||0,dx=x-1830,dy=y-438;
  return [1830+dx*Math.cos(angle)-dy*Math.sin(angle),438+dx*Math.sin(angle)+dy*Math.cos(angle)];
 };
 const deck=[
  [902,485,1100,608,90],[1750,499,1658,608,83],[1870,489,2035,603,80]
 ];
 for(const [x,y,tx,ty,w] of [[1076,445,1175,610,83],[1322,452,1365,613,82],[1539,451,1515,613,87]]){
  const [bx,by]=boomPoint(x,y);
  deck.push([bx,by,bx+(tx-x),ty,w]);
 }
 // Only the remaining tower-mounted projectors; the four red-marked
 // deck/pedestal uplights have been removed.
 const structure=[[1117,481,1232,225,60],[1109,350,1239,122,50],[1122,250,1231,43,38]];
 for(const [x,y,tx,ty,w] of deck)flood(x,y,tx,ty,w,1);
 for(const [x,y,tx,ty,w] of structure)flood(x,y,tx,ty,w,.9);
 const wet=atmosphere?.wet||0;
 if(wet>.01){
  // Short highlights confined to the open deck below the work lights.
  c.save();
  c.beginPath();c.rect(1020,589,1025,33);c.clip();
  const deckGlint=c.createLinearGradient(0,594,0,622);
  deckGlint.addColorStop(0,"#ecfaff00");
  deckGlint.addColorStop(.68,"#ecfaffb0");
  deckGlint.addColorStop(1,"#ecfaff00");
  c.globalAlpha*=wet*.72;
  for(const [x,y,tx,ty] of deck){
   const shimmer=.8+.2*Math.sin(atmosphere.t*2.7+tx*.13);
   rect(tx-24*shimmer,593,48*shimmer,29,deckGlint,7);
   rect(tx-12,610,25,2,"#e8faff",1);
  }
  c.restore();
 }

 // A restrained diffuse spill at the decks and platforms.
 for(const [x,y,r] of [[1130,596,94],[1360,597,90],[1530,597,88],[1660,597,90],[2030,602,85],[1237,300,88],[1230,125,61]]){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,"#ecfaff33");g.addColorStop(1,"#ecfaff00");circle(x,y,r,g);
 }
 for(const [x,y] of [...deck,...structure]){
  rect(x-6,y-3,12,6,"#dce7ec",2);glow(x,y,34,"#f4fcff",5);
 }
 // Three round white lamps along the marked upper edge of the boom.
 for(const [x,y] of [[1076,398],[1327,394],[1546,394]]){
  const [bx,by]=boomPoint(x,y);
  circle(bx,by,7,"#dce7ec");glow(bx,by,35,"#f4fcff",6);
 }
 // Steady red obstruction lights on the tower, crane mast and fly-jib tip.
 glow(1236,13,39,"#ff343b",6);
 glow(1891,130,38,"#ff343b",6);
 const [tipX,tipY]=boomPoint(939,525);
 glow(tipX,tipY,38,"#ff343b",6);
 c.restore();
}
function snowCoverAt(rows,clock){
 let amount=0;
 for(let j=0;j<rows.length;j++){
  const scene=rows[j], end=rows[j+1]?.hourOffset??timelineHours(rows);
  const span=clampV(clock-scene.hourOffset,0,end-scene.hourOffset);
  if(!span)break;
  const temp=scene.temp;
  if(weatherKind(scene).snow&&Number.isFinite(temp)&&temp<=.5){
   const cold=clampV((.75-temp)/2,.17,1);
   amount=1-(1-amount)*Math.exp(-span*cold*.74);
  }else if(Number.isFinite(temp)&&temp>0){
   amount*=Math.exp(-span*(.25+temp*.15+(weatherKind(scene).rain?.30:0)));
  }
 }
 return amount;
}
function drawSettledSnow(amount,night,toX,toY,scale){
 if(amount<.015)return;
 const color=mix("#f2f7fc","#9caec2",night);
 // Thin, uneven caps on horizontal surfaces. Keep markings and equipment visible.
 const strips=[[84,412,60],[157,411,48],[282,412,77],[380,416,46],
  [494,331,70],[595,330,74],[705,330,76],
  [1166,15,51],[1236,15,53],[1076,620,56],[1396,620,66],[1565,620,119],[1954,620,123]];
 c.save();c.translate(toX(0),toY(0));c.scale(scale,scale);
 c.fillStyle=color;
 for(let j=0;j<strips.length;j++){
  const [x,y,w]=strips[j], seed=particleSeed(j,188);
  const spread=w*(.22+.78*amount);
  const h=(2+seed*3)*amount;
  c.globalAlpha=amount*(.68+seed*.28);
  c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+spread*.27,y-h*1.6,x+spread*.52,y-h*.85);
  c.quadraticCurveTo(x+spread*.86,y-h*1.35,x+spread,y);
  c.quadraticCurveTo(x+spread*.56,y+h*.55,x,y);c.fill();
 }
 c.restore();
}
function drawBowBulb(night){
 const shade=c.createLinearGradient(0,HULL_BULB_JOIN_Y,0,HULL_KEEL_Y);
 shade.addColorStop(0,gearColor("#a40030",night));
 shade.addColorStop(.55,gearColor("#94002b",night));
 shade.addColorStop(1,gearColor("#90002a",night));
 // Continue the underside into the keel, behind the swept-in stem.
 fill("M42 242C35 243 31 245 25 246C18 246 13 248 12 252C10 258 15 263 24 "+HULL_KEEL_Y+"H66L68 250L55 244Z",shade);
}
function ship(night,crane=null,dpProgress=null,docked=false,atmosphere=null){
 if(!assetAvailable(shipArt)){
  // Reserve the placeholder for a failed image, not the initial download.
  if(shipArt.image.complete)fallbackShip(night,docked);
  return;
 }
 if(docked){dpProgress=null;}
 const artNight=clampV(night+(atmosphere?.cloudShade||0)*.62,0,1);
 const {x:sx,y:sy,w:sw,h:sh}=SHIP_ART_CROP;
 const scale=SHIP_ART_SCALE,dx=SHIP_ART_LEFT,dy=SHIP_ART_BOTTOM-sh*scale;
 const depth=docked?0:HULL_DEPTH_EXTENSION;
 const width=sw*scale,height=sh*scale+depth;
 const toX=x=>dx+(x-sx)*scale,toY=y=>dy+(y-sy)*scale;
 if(depth)drawBowBulb(artNight);
 deckGear(night,dpProgress,toX,toY,scale);
 c.save();
 c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
 // Remove the original cable paths from the artwork before drawing the
 // three new cables; leave the crane, wheel and tower geometry in place.
 // One continuous sky mask also clears the original anti-aliased edges
 // of all three cables, avoiding faint duplicate wires at any scale.
 const oldCableMasks=[[[1263,356],[1868,137],[1869,173.5],[1853,177],[1743.8,290],[1743.8,318],[1330,388.7],[1263,388.7]]];
 // The previously removed short sheave-to-cap cable stays hidden.
 const wireMask=[[1862,177],[1873,177],[1873,180],[1869,188],[1864,198],[1857.5,205.5],[1853.5,210],[1806,264.2],[1803,264.7],[1798,263.5],[1789,262.7],[1790,259],[1843,199],[1855,185]];
 const outline=pts=>{c.moveTo(toX(pts[0][0]),toY(pts[0][1]));for(const [x,y] of pts.slice(1))c.lineTo(toX(x),toY(y));c.closePath();};
 if(crane){
  c.beginPath();c.rect(dx,dy,width,height);
  c.rect(toX(1011),toY(387),(1935-1011)*scale,(454-387)*scale);
  outline([[1011,417],[1011,454],[1061,454],[969,541],[969,580],[945,580],[941,562],[938,541],[937,520],[1007,446],[1007,418]]);
  c.rect(toX(1735),toY(125),(1940-1735)*scale,(387-125)*scale);
  // Remove original crane wires outside the mast rectangle: the standard
  // old-cable mask handles the original art there.
  c.clip("evenodd");
 }
 c.beginPath();c.rect(dx,dy,width,height);
 c.rect(toX(521),toY(285),49*scale,39*scale);
 // Remove the two dark rectangular stubs on the wheelhouse roof.
 c.rect(toX(584),toY(279),25*scale,45*scale);
 c.rect(toX(755),toY(279),25*scale,45*scale);
 c.rect(toX(1121),toY(85),50*scale,39*scale);
 outline(wireMask);
 for(const mask of oldCableMasks)outline(mask);
 c.clip("evenodd");
 const art=vesselArtwork(artNight,!!depth);
 c.drawImage(art,sx,sy,sw,sh+(depth?HULL_ART_DEPTH_EXTENSION:0),dx,dy,width,height);
 // The unextended docked artwork still needs the aft grille covered.
 if(docked)c.drawImage(art,1900,633,38,39,toX(1940),toY(633),90*scale,39*scale);
 c.restore();
 if(!crane){
 // Restore the small gold portion of the crane cap that the removed cable
 // formerly crossed; only the intersection of these paths receives paint.
 c.save();
 c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
 c.beginPath();outline(wireMask);c.clip();
 c.beginPath();outline([[1860,177],[1875,177],[1869,191],[1862,201],[1857,205.5],[1855,205.5],[1864,185],[1859,184.5]]);c.clip();
 c.drawImage(art,1884,177,4,30,toX(1855),toY(177),20*scale,30*scale);
 c.restore();
 // Restore the original gold finish behind the old cables where they
 // crossed the side of the tower, and leave the adjacent sky transparent.
 c.save();
 c.imageSmoothingEnabled=true;c.imageSmoothingQuality="high";
 c.drawImage(art,1263,332,35,12,toX(1263),toY(350),35*scale,39*scale);
 c.restore();
 // Three taut, individually attached cables meet on the marked forward
 // end of the truss. The single sheave wire now leaves its upper-left rim.
 // Render in the ship coordinate system so these stay attached as she heaves.
 c.save();
 // The wires run continuously in front of the central tower.
 c.beginPath();c.rect(dx,dy,sw*scale,sh*scale);c.clip();
 c.strokeStyle=mix("#39434c","#272e38",.55*clampV(night,0,1));
 c.lineCap="round";
 const attach=[1084,386];
 for(const [x,y,width] of [[1871,146,6.8],[1871,166,6.8],[1767,267,7.2]]){
  c.lineWidth=width*scale;
  c.beginPath();c.moveTo(toX(attach[0]),toY(attach[1]));c.lineTo(toX(x),toY(y));c.stroke();
 }
 c.restore();
 }else movingCrane(night,crane,toX,toY,scale);
 drawSettledSnow(atmosphere?.snowCover||0,night,toX,toY,scale);
 if(dpProgress!==null){dpCableExit(night,dpProgress,toX,toY,scale);dpDaySignal(night,toX,toY,scale);}
 const alpha=clampV((night-.08)/.82,0,1);
 if(alpha<=0)return;
 // Preserve the original warm wheelhouse-window lighting without baking it
 // into the daytime image. Each polygon follows one pane of the new bridge.
 c.save();c.globalAlpha=alpha*.58;c.translate(dx,dy);c.scale(scale,scale);c.translate(-sx,-sy);
 for(const pane of [
  [[491,366],[527,366],[539,399],[504,399]],
  [[538,366],[582,366],[591,399],[549,399]],
  [[590,366],[634,366],[642,399],[599,399]],
  [[644,366],[695,366],[687,399],[650,399]],
  [[703,366],[747,366],[737,399],[696,399]],
  [[755,366],[801,366],[788,399],[746,399]]
 ]){
  c.beginPath();c.moveTo(...pane[0]);for(const pt of pane.slice(1))c.lineTo(...pt);c.closePath();
  c.fillStyle="#d8bd76";c.fill();
 }
 // Light only selected accommodation windows. The dark window frames
 // remain visible around each warm pane, and the pattern stays fixed.
 for(const [x,y,level] of [[375,478,.70],[459,450,.53],[498,478,.87],
  [618,478,.64],[781,424,.72],[881,478,.56]]){
  c.globalAlpha=alpha*level;
  rect(x-6,y-4.5,12,9,"#ffe2a0",1.3);
 }
 c.restore();
 // In DP, draw the same working lights before the navigation signals, so
 // the existing lantern cores remain clearly visible above their glow.
 if(docked||dpProgress!==null)workLighting(night,toX,toY,scale,crane,atmosphere);
 if(docked)return;
 // Only the retained white masthead / helideck and red port-side lights.
 function lantern(px,py,core,halo,r){
  const x=toX(px),y=toY(py);
  c.save();c.globalAlpha=alpha;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,halo+"b8");g.addColorStop(.35,halo+"60");g.addColorStop(1,halo+"00");
  circle(x,y,r,g);circle(x,y,2.6,core);c.restore();
 }
 lantern(83,422,"#ffe9a8","#ffd36b",13);
 lantern(724,140,"#ffe9a8","#ffd36b",15);
 lantern(478,496,"#ff4247","#ff2838",14);
 // Illustrative restricted-manoeuvrability signal, DP scene only.
 // Keep the existing masthead light and show a distinct vertical R-W-R stack.
 if(dpProgress!==null){
  lantern(735,192,"#ff4549","#ff2838",9);
  lantern(735,226,"#fff9ef","#fff0ca",9);
  lantern(735,260,"#ff4549","#ff2838",9);
 }
}
function weatherKind(s){
 const code=s.code, overcast=code===3?1:0;
 const cloud=Number.isFinite(s.cloud)?clampV(s.cloud/100,0,1):code===0?.05:.70;
 return {
  night:s.day===0?1:0,
  rain:((code>=51&&code<=67)||(code>=80&&code<=82)||code>=95)?1:0,
  snow:((code>=71&&code<=77)||code===85||code===86)?1:0,
  fog:code===45||code===48?1:0,
  thunder:code>=95?1:0,
  overcast,
  // Follow the condition code when the separate cloud-cover field disagrees.
  cloud:code===0?Math.min(cloud,.10):overcast?Math.max(cloud,.88):cloud
 };
}
// Approximate solar elevation and solar time along the predicted route.
// Both disks use the forecast position and UTC whenever those are available.
function solarScene(s,b,f){
  const valid=[s.utc,b.utc,s.lat,b.lat,s.lon,b.lon].every(Number.isFinite);
  let hour, elevation, moonPos, rise=6, set=18;
  if(valid){
    const utc=s.utc+(b.utc-s.utc)*f;
    const lat=(s.lat+(b.lat-s.lat)*f)*Math.PI/180;
    const lon=s.lon+shortLon(s.lon,b.lon)*f;
    moonPos=moonView(utc,lat/SKY_DEG,lon);
    const d=new Date(utc), start=Date.UTC(d.getUTCFullYear(),0,1);
    const day=(utc-start)/86400000+1;
    const h=d.getUTCHours()+d.getUTCMinutes()/60+d.getUTCSeconds()/3600+d.getUTCMilliseconds()/3600000;
    const g=2*Math.PI/365*(day-1+(h-12)/24);
    const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
    const decl=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
    hour=((h+lon/15+eq/60)%24+24)%24;
    const horizon=(Math.sin(SUNRISE_ELEVATION*Math.PI/180)-Math.sin(lat)*Math.sin(decl))/(Math.cos(lat)*Math.cos(decl));
    const arc=Math.acos(clampV(horizon,-1,1))*12/Math.PI;
    rise=12-arc;set=12+arc;
    const ha=(hour-12)*Math.PI/12;
    elevation=Math.asin(clampV(Math.sin(lat)*Math.sin(decl)+Math.cos(lat)*Math.cos(decl)*Math.cos(ha),-1,1))*180/Math.PI;
  }else{
    hour=(Number(s.label.slice(0,2))+(b.hourOffset-s.hourOffset)*f)%24;
    elevation=48*Math.sin((hour-6)*Math.PI/12);
  }
  const smooth=x=>{x=clampV(x,0,1);return x*x*(3-2*x);};
  const daylight=smooth((elevation+9)/24), twilight=(1-smooth(Math.abs(elevation)/18))*smooth((elevation-NAUTICAL_TWILIGHT_ELEVATION)/9);
  const sunPos=skyTrack((hour-rise)/Math.max(.1,set-rise));
  if(!moonPos){
    // The sample forecast has no geographic position. Use an illustrative arc.
    const nightLength=Math.max(.1,24-set+rise);
    const nightHour=hour>=set?hour-set:hour<rise?hour+24-set:0;
    const pos=skyTrack(nightHour/nightLength);
    moonPos={...pos,elevation:elevation<0?(214-pos.y)/5:-10,
     phase:lunarPhase(phaseTime(s)+f*(b.hourOffset-s.hourOffset)*3600000)};
  }
  return {hour,elevation,daylight,twilight,night:1-daylight,
    sunX:sunPos.x,sunY:sunPos.y,moonX:moonPos.x,moonY:moonPos.y,
    moonElevation:moonPos.elevation,moonPhase:moonPos.phase};
}
function goldenHour(solar,w){
 const clear=clampV(1-Math.max(w.cloud*.95,w.rain,w.snow,w.fog),0,1);
 const smooth=x=>{x=clampV(x,0,1);return x*x*(3-2*x);};
 // Colours develop smoothly before sunrise/after sunset and fade into blue sky.
 return Math.pow(clear,1.55)*smooth((solar.elevation+13)/12)*(1-smooth((solar.elevation-2)/23));
}
function scenePalette(solar,w){
 const overcast=clampV(Math.max(w.cloud*.88,w.rain*.95,w.snow*.85,w.fog*.85),0,1);
 const night=["#07172e","#34516c","#1b4d65","#09273f","#43546e"];
 const day=["#3c87bf","#75b5dd","#479cb8","#237a9c","#afd5e8"];
 const grey=["#607b91","#879faf","#416c83","#1b405e","#b0c2cf"];
 const dawn=["#4d5186","#e7a5ad","#63889e","#234862","#ffcf9c"];
 const dusk=["#514171","#ec8b85","#69758b","#253b60","#ffd08a"];
 const warm=solar.hour<12?dawn:dusk;
 const rgb=h=>h.match(/\w\w/g).map(x=>parseInt(x,16));
 const lerp=(p,q,t)=>p.map((x,j)=>x+(q[j]-x)*t);
 const factor=goldenHour(solar,w);
 return night.map((v,j)=>{
   let col=lerp(rgb(v),lerp(rgb(day[j]),rgb(grey[j]),overcast),solar.daylight);
   col=lerp(col,rgb(warm[j]),factor*.96);
   return "rgb("+col.map(Math.round).join(",")+")";
 });
}
// Illustrative sea state, not a vessel-motion or seakeeping model.
function seaStyle(height,wind,period){
 const h=Number.isFinite(height)?Math.max(0,height):0;
 const w=Number.isFinite(wind)?Math.max(0,wind):0;
 const p=clampV(Number.isFinite(period)&&period>0?period:8,3,22);
 return {
   amp:clampV(0.7+h*3.6,.7,65),
   wavelength:75+19*p,
   foam:clampV((h-2.5)/10+Math.max(0,w-16)/125,0,.78)*clampV(h/3,0,1),
   heave:Math.min(18,h*1.3),
   pitch:Math.min(.12,h*.008),
   period:p
 };
}
function waterSurface(y,amp,phase,wavelength,swell){
 const k=2*Math.PI/wavelength;
 // The slightly oblique view lets a beam swell cross the screen diagonally.
 const swellK=swell?2*Math.PI*(swell.alongView+.16*swell.acrossView)/swell.wavelength:0;
 return x=>y+amp*(Math.sin(x*k-phase)+.15*Math.sin(x*k*2-phase*1.35+.7))
  +(swell?swell.amp*Math.sin(x*swellK-swell.phase):0);
}
function wave(y,amp,phase,color,wavelength,foam=0,night=0,swell=null,shadow=null,profile=null){
 const k=2*Math.PI/wavelength;
 const yy=profile??waterSurface(y,amp,phase,wavelength,swell);
 c.fillStyle=color;c.beginPath();c.moveTo(0,500);c.lineTo(0,yy(0));
 for(let x=3;x<=900;x+=3)c.lineTo(x,yy(x));
 c.lineTo(900,500);c.closePath();c.fill();
 if(shadow){c.fillStyle=shadow;c.fill();}
 // Only continuous short strokes on the crest itself. No detached spray,
 // dots, droplets, or floating foam particles.
 if(foam>.015){
   c.save();c.globalAlpha=foam;c.strokeStyle=mix("#d9eff3","#819fb2",night);
   c.lineWidth=1.1+foam*1.4;c.lineCap="round";c.lineJoin="round";
   let run=[];
   const paint=()=>{
     if(run.length>=4){c.beginPath();c.moveTo(run[0],yy(run[0])+1);
       for(let j=1;j<run.length;j++)c.lineTo(run[j],yy(run[j])+1);
       c.stroke();}
     run=[];
   };
   for(let x=3;x<=897;x+=3){
     if(Math.sin(x*k-phase)<-.88)run.push(x);else if(run.length)paint();
   }
   if(run.length)paint();
   c.restore();
 }
}
const FRONT_WAVE_LEVEL=266;
function surfaceRipples(x,t){
 return .75*Math.sin(x*.15-t*2.7)+.32*Math.sin(x*.23+t*1.6);
}
function hullContactAt(surface,heave,roll){
 const keel=hullPoint(310,HULL_KEEL_Y,heave,roll);
 const slope=Math.tan(roll);
 return x=>{
  const side=ramp(385,410,x)*(1-ramp(842,866,x));
  const depth=keel.y+(x-keel.x)*slope-7*(1-side)-surface(x);
  return side*ramp(0,3,depth)*(1-ramp(15,25,depth));
 };
}
function drawHullContact(surface,contactAt,night,t,height){
 const left=384,right=866;
 const shadow=c.createLinearGradient(left,0,right,0);
 const shade=night>.5?"9,27,49":"16,53,77";
 const opacity=night>.5?.65:.5;
 for(let i=0;i<=32;i++){
  const x=left+(right-left)*i/32;
  shadow.addColorStop(i/32,"rgba("+shade+","+(opacity*contactAt(x))+")");
 }
 c.save();c.fillStyle=shadow;c.beginPath();
 c.moveTo(left,surface(left)+.15);
 for(let x=left+2;x<=right;x+=2)c.lineTo(x,surface(x)+.15);
 for(let x=right;x>=left;x-=2)c.lineTo(x,surface(x)+1.7);
 c.closePath();c.fill();
 // Short reflections move along the same foreground profile as the hull overlap.
 c.strokeStyle=mix("#b6e5ec","#83b1d0",night);
 c.lineCap="round";
 const strength=.15+.16*ramp(.4,3,height);
 for(let j=0;j<15;j++){
  const seed=particleSeed(j,124);
  const x=left+(j*34+seed*20+t*(17+seed*9))%(right-left);
  const end=x+6+seed*13;
  const inset=2.3+seed*4;
  c.globalAlpha=strength*(.40+seed*.60)*Math.min(contactAt(x),contactAt(end));
  c.lineWidth=.65+seed*.52;
  c.beginPath();c.moveTo(x,surface(x)+inset);
  c.lineTo((x+end)/2,surface((x+end)/2)+inset);
  c.lineTo(end,surface(end)+inset);c.stroke();
 }
 c.restore();
}
// Averaging three hull sections softens short crests. The difference
// in surface height between bow and stern drives the vessel's pitch.
function waveFollowingPose(surface,sea,beamSwell=0){
 if(!sea.heave&&!sea.pitch)return {heave:0,roll:0};
 const section=x=>(surface(x-26)+2*surface(x)+surface(x+26))/4;
 const bow=section(409),mid=section(616),stern=section(823);
 const lift=(bow+2*mid+stern)/4-FRONT_WAVE_LEVEL;
 const slope=Math.atan2(stern-bow,823-409);
 const heaveLimit=sea.heave*(1+beamSwell);
 const pitchLimit=sea.pitch*(1-.70*beamSwell);
 return {
  heave:heaveLimit?heaveLimit*Math.tanh(lift/heaveLimit):0,
  roll:pitchLimit?pitchLimit*Math.tanh(.94*slope/pitchLimit):0
 };
}
function hullPoint(x,y,lift,roll){
 const dx=x-310,dy=y-225;
 return {
  x:371+.79*(310+dx*Math.cos(roll)-dy*Math.sin(roll)),
  y:74+lift+.79*(225+dx*Math.sin(roll)+dy*Math.cos(roll))
 };
}
function drawWake(stern,sog,t,night){
 const strength=clampV((sog-.5)/13,0,1);
 if(!strength)return;
 const length=32+100*strength, speed=19+25*strength;
 const color=mix("#e5f5f2","#91b7c8",night);
 c.save();c.strokeStyle=color;c.lineCap="round";
 // Two spreading foam trails. Short streaks advect aft and break up as they fade.
 for(let lane=0;lane<2;lane++){
  for(let j=0;j<20;j++){
   const distance=(j*length/20+t*speed)%length;
   const spread=distance/length;
   const x=stern.x-3+distance;
   if(x>902)continue;
   const y=stern.y+1+lane*2+distance*(lane?.15:.06)
    +Math.sin(distance*.13+j*.9)*(.7+spread*1.8);
   c.globalAlpha=strength*(1-spread)**2*(lane?.33:.50);
   c.lineWidth=.55+strength*(1-spread)*1.5;
   c.beginPath();c.moveTo(x,y);
   c.quadraticCurveTo(x+4,y-.6,x+6+particleSeed(j,lane+62)*9,y+lane*.8);
   c.stroke();
  }
 }
 c.restore();
}
function drawHullFoam(age,height,night,heave,roll,surface){
 const strength=clampV((height-1.6)/3.2,0,1);
 const tail=age/2.1;
 const fade=ramp(0,.15,age)*(1-ramp(.55,1,tail));
 const speed=62+strength*60;
 const head=age*speed;
 c.save();c.strokeStyle=mix("#dceff0","#8eafbe",night);c.lineCap="round";
 for(let j=0;j<18;j++){
  const distance=head-j*(2.5+strength*2.7);
  if(distance<0)break;
  const point=hullPoint(17+distance/.79,239,heave,roll);
  const seed=particleSeed(j,189), x=point.x+(seed-.5)*5;
  const y=Math.max(point.y,surface(x)+.8)+seed*2.5;
  const length=3+seed*11;
  c.globalAlpha=fade*(.24+strength*.42)*(1-j/21);
  c.lineWidth=.55+seed*(.9+strength*.33);
  c.beginPath();c.moveTo(x,y);
  c.quadraticCurveTo(x+length*.56,y-1.6,x+length,y+.5);
  c.stroke();
 }
 c.restore();
}
function drawBowSpray(impact,age,height,wind,night){
 const force=clampV((height-1.6)/4,0,1);
 const fade=(1-age/.75)**2;
 const color=mix("#ebf7f6","#9bbdcc",night);
 c.save();c.fillStyle=color;c.strokeStyle=color;c.lineCap="round";
 // Water fans aft along the hull, with heavier drops falling before the mist.
 for(let j=0;j<25;j++){
  const launch=particleSeed(j,65), scatter=particleSeed(j,66);
  const x=impact.x+(8+wind*.44+scatter*42)*age+(launch-.45)*5;
  const y=impact.y-(12+launch*(22+force*54))*age+73*age*age;
  if(y>impact.y+1)continue;
  const size=(.32+scatter*.85)*(.8+force*.45);
  c.globalAlpha=fade*(.22+force*.40)*(.5+launch*.5);
  circle(x,y,size,color);
 }
 c.globalAlpha=fade*force*.42;c.lineWidth=1.5;
 c.beginPath();c.moveTo(impact.x-4,impact.y+1);
 c.quadraticCurveTo(impact.x+3,impact.y-7*fade,impact.x+10+age*16,impact.y-3*fade);
 c.stroke();
 c.restore();
}
function swellInView(s){
 const ahead=Number.isFinite(s.course)?s.course:s.windWaveDirection??s.waveDirection??s.direction;
 const angle=Number.isFinite(s.swellDirection)&&Number.isFinite(ahead)?(s.swellDirection-ahead)*SKY_DEG:0;
 return {along:Math.cos(angle),across:Math.sin(angle)};
}
// Integrate movement across the hourly timeline instead of multiplying the
// current speed by elapsed time. This avoids clouds jumping backwards and
// wave phases resetting when the forecast changes or a scene is selected.
function motionAt(rows,ms,duration){
 const runHours=timelineHours(rows);
 const clock=clampV(ms/duration,0,1)*runHours;
 const secondsPerHour=duration/1000/runHours;
 const speed=s=>2+Math.max(0,Number.isFinite(s.wind)?s.wind:0)*.85;
 const frequency=(period,fallback)=>2*Math.PI*2.5/clampV(period>0?period:fallback,3,22);
 const windFrequency=s=>frequency(s.windWavePeriod,s.period>0?s.period:8);
 const swellFrequency=s=>frequency(s.swellPeriod,11);
 let cloudTravel=0,wavePhase=0,swellPhase=0;
 for(let j=0;j<rows.length-1;j++){
   const a=rows[j],b=rows[j+1],span=b.hourOffset-a.hourOffset;
   if(span<=0||clock<=a.hourOffset)continue;
   const f=clampV((clock-a.hourOffset)/span,0,1);
   const area=f*f*f-.5*f*f*f*f;
   cloudTravel+=span*secondsPerHour*(speed(a)*f+(speed(b)-speed(a))*area);
   wavePhase+=span*secondsPerHour*(windFrequency(a)*f+(windFrequency(b)-windFrequency(a))*area);
   swellPhase+=span*secondsPerHour*(swellFrequency(a)*f+(swellFrequency(b)-swellFrequency(a))*area);
 }
 const last=rows[rows.length-1],hold=Math.max(0,clock-last.hourOffset)*secondsPerHour;
 return {cloudTravel:cloudTravel+hold*speed(last),wavePhase:wavePhase+hold*windFrequency(last),
  swellPhase:swellPhase+hold*swellFrequency(last)};
}
function icon(s,x,y,r){
 const w=weatherKind(s),k=s.code;
 c.save();c.translate(x,y);c.scale(r/20,r/20);
 c.beginPath();c.rect(-34,-23,68,46);c.clip();
 // A single rounded silhouette with a restrained cool outline.
 function miniCloud(cx,cy,scale=1,dark=false){
   c.save();c.translate(cx,cy);c.scale(scale,scale);
   const p=new Path2D("M-21 8 C-28 8 -29 -3 -20 -6 C-19 -15 -10 -19 -3 -13 C3 -23 17 -18 19 -8 C31 -9 34 8 22 8 Z");
   const g=c.createLinearGradient(0,-20,0,9);
   g.addColorStop(0,dark?"#b4c6d5":"#f5f9fc");g.addColorStop(1,dark?"#8da5b9":"#c5d5e0");
   c.fillStyle=g;c.fill(p);c.strokeStyle=dark?"#718da5":"#9eb4c6";c.lineWidth=1.1;c.lineJoin="round";c.stroke(p);c.restore();
 }
 function flake(x,y){
   c.save();c.translate(x,y);c.strokeStyle="#629dbd";c.lineWidth=1.45;c.lineCap="round";
   for(let j=0;j<3;j++){const a=j*Math.PI/3;c.beginPath();c.moveTo(-Math.cos(a)*3.2,-Math.sin(a)*3.2);c.lineTo(Math.cos(a)*3.2,Math.sin(a)*3.2);c.stroke();}
   c.restore();
 }
 const sky=solarScene(s,s,0);
 const nightIcon=sky.elevation<CIVIL_TWILIGHT_ELEVATION;
 const phase=sky.moonPhase;
 if(w.fog){
   miniCloud(0,-4,.79);
   for(let j=0;j<3;j++)stroke("M"+(-18+j*2)+" "+(8+j*5)+"H"+(18-j*2),"#829fb2",2);
 }else if(w.rain||w.snow){
   miniCloud(0,-4,.82,true);
   if(w.thunder){
     fill("M2 5L-5 14H1L-3 22L10 10H4L8 5Z","#e6a32e");
     stroke("M-15 9l-3 7M15 9l-3 7","#438fb9",2.1);
   }else for(let j=0;j<3;j++){
     const dx=-13+j*13;
     if(w.snow)flake(dx,13+(j%2)*4);
     else stroke("M"+dx+" 10l-4 8","#438fb9",2.1);
   }
 }else if(k===0){
   if(nightIcon)moon(0,0,17,1,phase,true);else sun(0,0,13,1,true);
 }else if(k===1||k===2){
   if(nightIcon)moon(-12,-7,13,1,phase,true);else sun(-12,-7,10,1,true);
   miniCloud(7,7,k===1?.71:.88);
 }else if(k===3){
   miniCloud(0,4,.93,true);
 }else{
   text("?",0,9,24,"#7896aa",700,"center");
 }
 c.restore();
}
// CHRISTMAS EFFECT — self-contained, no assets or API requests.
// Uses the forecast's vessel-local calendar day; automatically off after Dec 26.
function christmasSeason(date){
 return typeof date==="string"&&/^\d{4}-12-(0[1-9]|1\d|2[0-6])$/.test(date);
}
function christmasProgress(clock,date,enabled,midnight=FORECAST_END_OFFSET,runHours=TIMELINE_HOURS){
 // Retain the original flight duration (about 8.6 seconds per 60-second video).
 const span=runHours/7,start=midnight-span;
 if(!enabled||!christmasSeason(date)||clock<start||clock>=midnight)return null;
 return (clock-start)/span;
}
// A deterministic trail works identically in preview, seeking and video export.
function christmasPath(p){
 const angle=4*Math.PI*p-.65;
 return {x:-238+1162*p,y:43+15*Math.sin(angle)+3*Math.sin(p*Math.PI),
 tilt:Math.atan2(60*Math.PI*Math.cos(angle)+3*Math.PI*Math.cos(p*Math.PI),1162)*.7};
}
function drawChristmasSparkles(p){
 const endFade=clampV((1-p)/.095,0,1);
 // Each particle is emitted behind the runners and stays near its original
 // point on the curved flight path, gently spreading and fading with age.
 for(let j=0;j<52;j++){
   const age=((p*8.6+j/52*1.12)%1.12)/1.12;
   const born=p-age*1.12/8.6;
   if(born<0)continue;
   const q=christmasPath(born);
   const spread=2+age*10;
   const x=q.x-12+Math.cos(j*2.39)*spread;
   const y=q.y+10+Math.sin(j*2.39)*spread+age*5;
   const twinkle=.55+.45*Math.sin(p*8.6*8+j*2.1)**2;
   const alpha=(1-age)**1.55*twinkle*endFade;
   const r=(.8+particleSeed(j,71)*2.1)*(1-age*.48);
   c.save();c.globalAlpha=alpha*.28;
   circle(x,y,r*2.3,"#f7bd4c");
   c.globalAlpha=alpha;
   if(j%4===0){
     fill("M"+x+" "+(y-r*2.2)+" Q"+(x+r*.25)+" "+(y-r*.25)+" "+(x+r*1.4)+" "+y+" Q"+(x+r*.25)+" "+(y+r*.25)+" "+x+" "+(y+r*2.2)+" Q"+(x-r*.25)+" "+(y+r*.25)+" "+(x-r*1.4)+" "+y+" Q"+(x-r*.25)+" "+(y-r*.25)+" "+x+" "+(y-r*2.2)+" Z","#ffe4a0");
   }else circle(x,y,r*.65,j%3===0?"#fff1c8":"#edbd5b");
   c.restore();
 }
}
// Stylized flying reindeer: richer silhouettes with antlers, cream markings,
// animated jointed legs, dark hooves, red harnesses and a red-nosed lead deer.
function drawFlyingReindeer(j,flightTime,night){
 const dark=night>.45;
 const body=dark?"#a16b43":"#b77f4b",light=dark?"#c39566":"#d6a06a";
 const belly="#e1c49b",edge=dark?"#61463b":"#724b32";
 const hooves="#35313a",antler=dark?"#cfbda1":"#a18766";
 const stride=flightTime*6.8+j*.8;
 const back=Math.sin(stride),front=Math.sin(stride+.65);
 // The near and far limbs have separate hip/knee/hoof joints; phased
 // strokes give a smooth leaping gallop without breaking the silhouette.
 function leg(x,y,kx,ky,hx,hy,color){
  stroke("M"+x+" "+y+" Q"+(x+(kx-x)*.54)+" "+(y+(ky-y)*.34)+" "+kx+" "+ky,color,4.2);
  stroke("M"+kx+" "+ky+" L"+hx+" "+hy,color,2.7);
  const a=Math.atan2(hy-ky,hx-kx);
  c.save();c.translate(hx,hy);c.rotate(a);rect(-1.5,-1.7,4.4,3.4,hooves,.7);c.restore();
 }
 leg(-9,2,-15-back*4,11+back*2,-25+back*4,12+back*4,edge);
 leg(9,1,13-front*5,12-front*2,22-front*4,15-front*4,edge);
 leg(-13,2,-8+back*5,10-back*3,-17+back*7,17-back*4,body);
 leg(13,0,20+front*4,9+front*2,28+front*3,5-front*3,body);
 // Short tufted tail and one clean elongated deer silhouette.
 fill("M-15 -8 Q-22 -13 -23 -9 Q-22 -4 -17 -4Z",light);
 const shape="M-19 -5 Q-17 -12 -8 -12 Q2 -13 11 -9 Q14 -10 17 -18 Q19 -24 25 -23 Q29 -23 30 -19 L34 -17 Q36 -14 33 -12 Q30 -10 24 -12 L19 -7 Q18 1 11 5 Q1 9 -9 7 Q-18 6 -19 -1Z";
 fill(shape,body);stroke(shape,edge,.85);
 fill("M-17 -6 Q-9 -13 3 -11 Q10 -10 13 -7 Q2 -9 -5 -5 Q-11 -3 -17 -4Z",light);
 fill("M-13 3 Q-3 6 8 2 Q12 0 16 -6 L19 -13 L23 -12 Q21 -4 17 2 Q9 8 0 8 Q-10 8 -13 3Z",belly);
 // Two branching antlers (the rear one is subtly darker) and pointed ears.
 stroke("M20 -21 Q17 -26 16 -32 L12 -37 M16 -31 L10 -33 M14 -35 L15 -40",edge,1.7);
 stroke("M24 -22 Q23 -28 26 -33 L29 -40 M26 -33 L21 -38 M27 -35 L34 -36 M24 -29 L18 -31",antler,2);
 fill("M20 -21 Q14 -27 12 -23 Q15 -18 20 -19Z",body);
 stroke("M16 -23 L19 -21",light,1.1);
 fill("M27 -17 Q29 -19 31 -17 L34 -16 Q36 -14 32 -12 Q29 -12 27 -14Z",belly);
 circle(26,-19,1.45,"#302a2b");circle(26.4,-19.5,.48,"#fff1dd");
 if(j===3){
  const glow=c.createRadialGradient(34,-15,0,34,-15,7);
  glow.addColorStop(0,"#ff5757a8");glow.addColorStop(1,"#ff414100");
  circle(34,-15,7,glow);circle(34,-15,2.8,"#e84b4e");circle(33.3,-16,1,"#ffb8a6");
 }else circle(34,-15,1.9,hooves);
 // Red collar with a tiny golden bell; saddle strap connects to reins.
 stroke("M14 -10 Q16 -5 19 -3","#a83e43",3.3);
 stroke("M14 -10 Q16 -5 19 -3","#e9b957",.85);
 circle(18,-3,1.9,"#f1cb73");
 stroke("M-4 -11 L-1 6","#8f343d",2.5);
 stroke("M-4 -11 L-1 6","#d9a85b",.65);
}
function drawChristmasFlyby(clock,night,t,date,midnight,runHours){
 const p=christmasProgress(clock,date,$("christmas").checked,midnight,runHours);
 if(p===null)return;
 // Left to right, a small distant sleigh above the ship. All elements share
 // a transform so reindeer, harness and sleigh remain a single moving team.
 const {x,y,tilt}=christmasPath(p);
 const flightTime=p*8.6;
 c.save();c.beginPath();c.rect(0,-44,900,258);c.clip();
 drawChristmasSparkles(p);
 c.translate(x,y);c.rotate(tilt);c.scale(.82,.82);
 const dark=night>.45;
 // Reins drawn behind the team, so they do not obscure faces and harnesses.
 stroke("M48 -4 Q75 8 105 -5 L253 -5",dark?"#c8a772":"#927245",1.25);
 for(let j=0;j<4;j++){
   const dx=105+j*49,dy=-3-Math.sin(j*.7+flightTime*2.1)*3;
   c.save();c.translate(dx,dy);drawFlyingReindeer(j,flightTime,night);c.restore();
 }
 // Sleigh runners and curved body.
 stroke("M-9 12 Q-4 23 14 23 H62 Q79 23 81 13 M5 10 L10 23 M54 10 L59 23", "#d9ac58",2.5);
 fill("M-8 -4 Q-14 -13 -3 -12 L6 -2 H48 Q58 -2 65 -14 Q74 -19 78 -13 Q76 8 61 14 H10 Q-3 13 -8 -4 Z","#a83e43");
 stroke("M-7 -4 Q4 3 14 3 H53 Q65 1 74 -11","#e7bd72",1.6);
 // Gift sack, Santa's coat, fur trim, beard and hat.
 fill("M1 -4 Q-9 -18 1 -25 Q13 -29 25 -13 L25 -3 Z","#b79567");
 fill("M27 -4 Q23 -17 29 -23 Q38 -31 46 -20 L53 -5 Z","#bc4149");
 stroke("M27 -5 H51","#f4e9d8",2.5);
 circle(39,-26,7,"#efd6b8");
 fill("M33 -24 Q40 -19 46 -25 Q47 -16 39 -14 Q33 -16 33 -24 Z","#f5eee4");
 fill("M31 -30 Q31 -42 46 -38 L50 -29 L42 -31 Z","#c3464d");
 stroke("M31 -30 L47 -29","#f5eee4",2.5);circle(49,-29,2.4,"#f5eee4");
 stroke("M45 -17 L56 -8 L66 -8","#b63e46",3);
 circle(65,-8,2,"#f3e7d2");
 c.restore();
}
function timelineSample(rows,progress,cards=forecastCards(rows)){
 const end=rows.at(-1).hourOffset, runHours=timelineHours(rows);
 const rawClock=clampV(progress,0,1)*runHours;
 const clock=Math.abs(rawClock-Math.round(rawClock))<1e-9?Math.round(rawClock):rawClock;
 const h=Math.min(end,clock);
 let index=rows.length-1;
 for(let j=0;j<rows.length-1;j++){if(h<rows[j+1].hourOffset){index=j;break;}}
 const s=rows[index],b=rows[Math.min(index+1,rows.length-1)];
 const f=b.hourOffset>s.hourOffset?clampV((h-s.hourOffset)/(b.hourOffset-s.hourOffset),0,1):0;
 let cardIndex=0;
 for(let j=0;j<cards.length;j++)if(h>=cards[j].hourOffset)cardIndex=j;
 return {s,b,f,index,cardIndex,clock,hold:clampV((clock-end)/(runHours-end),0,1)};
}
// Equal card widths, using the actual time between the card forecasts.
const CARD_SPAN=876,CARD_GAP=4;
const CARD_WIDTH=(CARD_SPAN-CARD_GAP*(CARD_HOURS.length-1))/CARD_HOURS.length;
function cardProgress(clock,cardIndex,cards,runHours){
 const start=cards[cardIndex].hourOffset;
 const end=cards[cardIndex+1]?.hourOffset??runHours;
 const left=cardIndex*(CARD_WIDTH+CARD_GAP);
 const width=cardIndex===cards.length-1?CARD_WIDTH:CARD_WIDTH+CARD_GAP;
 return clampV((left+width*clampV((clock-start)/(end-start),0,1))/CARD_SPAN,0,1);
}
function periodName(label){
 const hour=Number(label.slice(0,2));
 return hour===0?"NIGHT":hour<6?"EARLY MORNING":hour<12?"MORNING":hour<16?"MIDDAY":hour<20?"AFTERNOON":hour<24?"EVENING":"NIGHT";
}
function waterLevelText(v){
 if(!Number.isFinite(v))return "N/A";
 const m=Math.abs(v)<.005?0:v;
 return (m>0?"+":"")+m.toFixed(2)+" m";
}
function waterLevelTrend(rows,s,b){
 let a=s,next=b;
 if(a===next){
  const i=rows.indexOf(s);if(i<=0)return null;
  a=rows[i-1];next=s;
 }
 if(!Number.isFinite(a.seaLevel)||!Number.isFinite(next.seaLevel)||next.hourOffset<=a.hourOffset)return null;
 const rate=(next.seaLevel-a.seaLevel)/(next.hourOffset-a.hourOffset);
 return Math.abs(rate)<.015?"Steady":rate>0?"Rising":"Falling";
}
// Fixed shore geometry with illustrative, vertically exaggerated water levels.
// Never invent/interpolate across missing observations: freeze the entire berth
// at its neutral waterline if the forecast series is incomplete.
function dockedTideOffset(rows,s,b,f){
 if(!rows.length||!rows.every(row=>Number.isFinite(row.seaLevel)))return 0;
 const level=s.seaLevel+(b.seaLevel-s.seaLevel)*clampV(f,0,1);
 return -clampV(level*7,-14,14);
}
// A quiet industrial quay in the background, completely separate from the
// vessel artwork. Every building, bollard and wall joint stays shore-fixed.
function drawDockedHarbour(night,tide){
 const shade=(day,dark)=>mix(day,dark,clampV(night,0,1));
 const lit=clampV((night-.08)/.82,0,1);
 const land=shade("#b5bfc0","#3e4c59");
 const edge=shade("#d1d2c8","#65717a");
 const wall=shade("#879a9e","#344c5c");
 const joints=shade("#6d858b","#263d4b");
 const waterline=267+tide;
 c.save();
 // Wide paved apron bounded by an angled end and a straight retaining wall.
 fill("M382 211L900 211L900 238L354 238Z",land);
 fill("M354 238H900V310H354Z",wall);
 fill("M354 238L382 211V281L354 310Z",shade("#758a8e","#314754"));
 // A small curb and fixed joints, visible as the water recedes.
 rect(354,237,546,4,edge);
 for(let x=385;x<900;x+=47)rect(x,241,1.3,69,joints);
 rect(354,246,546,2,shade("#a0abad","#536770"));
 // Low shore warehouses, with side walls and simple pitched roofs.
 function warehouse(x,w,h,body,roof,bays){
  const y=212-h,depth=9;
  const front=shade(body,"#46586a"),side=shade("#89999f","#354656"),roofColor=shade(roof,"#2c3c4e");
  fill("M"+(x+w)+" "+y+"l"+depth+" -6v"+h+"l-"+depth+" 6Z",side);
  rect(x,y,w,h,front);
  fill("M"+(x-4)+" "+y+"L"+(x+w*.48)+" "+(y-14)+"L"+(x+w+5)+" "+y+"Z",roofColor);
  fill("M"+(x+w*.48)+" "+(y-14)+"l"+depth+" -5L"+(x+w+depth+5)+" "+(y-6)+"L"+(x+w+5)+" "+y+"Z",shade("#677a86","#344657"));
  rect(x-3,y,w+6,3,shade("#647782","#304252"));
  rect(x+2,208,w-4,4,shade("#87999e","#3a4b56"));
  for(let i=0;i<bays;i++){
   const k=x+9+i*(w-14)/bays,ww=Math.min(13,(w-14)/bays-5);
   const wy=y+10,wh=7,on=i%4!==2;
   rect(k-1,wy-1,ww+2,wh+2,shade("#6d828c","#273746"),1);
   if(lit>0&&on){
    const glow=c.createRadialGradient(k+ww/2,wy+wh/2,0,k+ww/2,wy+wh/2,13);
    glow.addColorStop(0,"rgba(255,209,127,"+(lit*.35)+")");glow.addColorStop(1,"rgba(255,209,127,0)");
    circle(k+ww/2,wy+wh/2,13,glow);
   }
   rect(k,wy,ww,wh,shade("#476c7c",on?"#ffd58a":"#263d4c"),.7);
   rect(k+ww*.48,wy,.8,wh,shade("#a4b0b0","#7f7361"));
  }
  // Loading door, clearly part of the building and not the ship.
  const doorW=Math.max(16,Math.min(26,w*.24)),doorX=x+w*.53;
  rect(doorX,191,doorW,21,shade("#81969d","#344654"),1);
  for(let z=195;z<211;z+=4)rect(doorX+1,z,doorW-2,.65,shade("#65808d","#293b4a"));
 }
 warehouse(378,95,34,"#c0c6c3","#748792",4);
 warehouse(495,126,45,"#aebfbd","#637c8a",5);
 warehouse(647,111,34,"#b6c0c6","#72838f",4);
 warehouse(785,105,47,"#bac0b5","#71818a",4);
 // The apron lane, fixed quay bollards and rubber fenders mark the berth.
 rect(371,228,529,1,shade("#e5d7a1","#756e53"));
 for(const x of [362,425,489,553,617,681,745,809,889]){
  rect(x-3,233,6,5,shade("#59686e","#283d4b"),1);
  rect(x-4,232,8,2,shade("#c8a74e","#88713d"),1);
 }
 for(const x of [376,452,528,604,680,756,832,890]){
  rect(x,241,6,24,shade("#394e55","#1c2f3b"),1);
  rect(x+1,242,1,22,shade("#546970","#2c414d"));
 }
 // A few modest apron lights; their glow and window lighting follow dusk.
 for(const x of [481,634,771,898]){
  rect(x,183,1.6,48,shade("#63747b","#2c3e4c"));
  rect(x-6,181,9,2.4,shade("#687d85","#364955"),1);
  if(lit>0){
   const g=c.createRadialGradient(x-3,184,0,x-3,184,18);
   g.addColorStop(0,"rgba(255,223,164,"+(lit*.63)+")");g.addColorStop(1,"rgba(255,223,164,0)");
   circle(x-3,184,18,g);
   const pool=c.createRadialGradient(x-4,228,0,x-4,228,20);
   pool.addColorStop(0,"rgba(255,211,135,"+(lit*.23)+")");pool.addColorStop(1,"rgba(255,211,135,0)");
   c.save();c.translate(x-4,228);c.scale(1,.27);circle(0,0,20,pool);c.restore();
  }
  rect(x-6,183,8,1.7,shade("#dfded1","#ffde9e"),.6);
 }
 // Calm water covers the submerged wall; no moving wave phase or pitch.
 rect(0,waterline,900,Math.max(0,315-waterline),shade("#418ea8","#1e435a"));
 rect(354,waterline,546,.7,shade("#87b6bd","#496b7a"));
 // Lines from the fixed shore bollards flex with the vessel's elevation.
 stroke("M362 234Q373 "+(238+tide*.45)+" 391 "+(249+tide),shade("#465457","#24333c"),1.2);
 stroke("M889 234Q877 "+(239+tide*.4)+" 859 "+(250+tide),shade("#465457","#24333c"),1.2);
 c.restore();
}
function drawDockedWaterForeground(night,tide){
 // Flat, stable layers, shifted only by the water-level forecast.
 rect(0,272+tide,900,Math.max(0,315-272-tide),mix("#358eae","#173d58",night));
 rect(0,296+tide,900,Math.max(0,315-296-tide),mix("#237a9e","#102b44",night));
 c.save();c.globalAlpha=.16;
 for(let j=0;j<12;j++){
  const y=278+tide+particleSeed(j,35)*22;
  const x=370+particleSeed(j,36)*515;
  rect(x,y,10+particleSeed(j,37)*25,.8,mix("#a6d9df","#6e9aaf",night),.4);
 }
 c.restore();
}
// Keep the first bolt immediate and add two softer cloud flashes between bolts.
const LIGHTNING_INTERVAL=1.7;
function lightningAt(rows,scene,clock,duration){
 if(scene.code<95)return null;
 let start=rows.indexOf(scene);
 while(start>0&&rows[start-1].code>=95)start--;
 const since=Math.max(0,clock-rows[start].hourOffset)*duration/1000/timelineHours(rows);
 const phase=since%LIGHTNING_INTERVAL;
 if(phase>=.65)return null;
 const pulse=Math.floor(since/LIGHTNING_INTERVAL);
 return {phase,strike:start+pulse,inCloud:pulse%3!==0};
}
function drawLightning(flash,clouds){
 if(!flash)return;
 const {phase,strike}=flash;
 const zone=(strike*2+2)%5;
 const x=100+zone*175+(particleSeed(strike,41)-.5)*65;
 const y=30+particleSeed(strike,42)*90;
 const glow=Math.exp(-phase*7);
 if(flash.inCloud&&clouds.length){
  const cell=clouds[strike%clouds.length];
  c.save();c.translate(cell.x,cell.y);c.scale(cell.size,cell.size);
  cloudOutline();c.clip();
  const light=c.createRadialGradient(13,-6,3,13,-6,84);
  light.addColorStop(0,"#f7f6ff");
  light.addColorStop(.4,"#dbe6ffb0");
  light.addColorStop(1,"#abbcff00");
  c.globalAlpha=glow*.92;
  rect(-82,-57,190,85,light);
  c.restore();
  return;
 }
 c.save();
 c.beginPath();c.rect(0,-44,900,258);c.clip();
 c.translate(x,y);
 c.globalAlpha=glow*.42;
 const light=c.createRadialGradient(0,20,5,0,20,170);
 light.addColorStop(0,"#d9e8ff");
 light.addColorStop(1,"#d9e8ff00");
 rect(-170,-150,340,340,light);
 if(flash.inCloud){c.restore();return;}
 c.globalAlpha=glow;
 c.scale(strike%2===0?1:-1,.75+particleSeed(strike,43)*.35);
 stroke("M0 0L-21 36L-7 32L-32 74L-19 69L-42 107M-21 36L-39 54L-36 71","#fff0bd",3.1);
 c.restore();
}
function ramp(a,b,x){
 const f=clampV((x-a)/(b-a),0,1);
 return f*f*(3-2*f);
}
// Let cloud cover build over a little longer than precipitation or fog.
// Both fades are centered on the forecast timestamp, when the heading switches.
const CLOUD_TRANSITION_HOURS=16/60;
const WEATHER_TRANSITION_HOURS=12/60;
function sceneWeather(rows,index,clock){
 const current=rows[index];
 const next=rows[index+1];
 let from=current,to=next;
 if(index>0&&clock<current.hourOffset+CLOUD_TRANSITION_HOURS){
  from=rows[index-1];
  to=current;
 }else if(!next||clock<=next.hourOffset-CLOUD_TRANSITION_HOURS){
  return weatherKind(current);
 }
 const edge=to.hourOffset;
 const weatherFade=ramp(edge-WEATHER_TRANSITION_HOURS,edge+WEATHER_TRANSITION_HOURS,clock);
 const cloudFade=ramp(edge-CLOUD_TRANSITION_HOURS,edge+CLOUD_TRANSITION_HOURS,clock);
 const a=weatherKind(from),b=weatherKind(to);
 return Object.fromEntries(Object.keys(a).map(key=>[
  key,blend(a[key],b[key],key==="cloud"||key==="overcast"?cloudFade:weatherFade)
 ]));
}
function wetDeckAt(rows,ms,duration,rain){
 let wet=rain;
 // Look back a few seconds so a deck dries gradually after the rain passes.
 for(let age=.28;wet<.98&&age<=4.2&&age<=ms/1000;age+=.28){
  const sample=timelineSample(rows,(ms-age*1000)/duration);
  const pastRain=sceneWeather(rows,sample.index,sample.clock).rain;
  wet=Math.max(wet,pastRain*Math.exp(-age/1.45));
 }
 return wet;
}
function drawHaze(fog,night,near){
 if(fog<=0)return;
 const shade=mix("#c7d5da","#7891a4",night);
 const clear=shade.replace(")",",0)").replace("rgb(","rgba(");
 const gradient=c.createLinearGradient(0,52,0,315);
 gradient.addColorStop(0,clear);
 gradient.addColorStop(.61,shade);
 gradient.addColorStop(1,clear);
 c.save();c.globalAlpha=fog*(near?.27:.79);
 rect(0,52,900,263,gradient);
 c.restore();
}
function drawSeaLight(x,strength,color,t,amplitude){
 if(strength<=.01)return;
 c.save();c.beginPath();c.rect(0,214,900,101);c.clip();
 for(let j=0;j<26;j++){
  const depth=j/26;
  const y=215+depth*81+Math.sin(t*1.1+j*1.9)*Math.min(4,amplitude*.18)*depth;
  const width=3+depth*56+particleSeed(j,31)*12;
  const center=x+Math.sin(t*1.3+j*1.7)*(2+depth*12);
  c.globalAlpha=strength*(.22+.33*particleSeed(j,32))*(1-depth*.85);
  rect(center-width/2,y,width,1+depth*1.4,color,.7);
 }
 c.restore();
}
function seaShadowAt(shadows,x){
 let shade=0;
 for(const {center,width,strength} of shadows){
  shade=Math.max(shade,strength*(1-ramp(.16,1,Math.abs(x-center)/width)));
 }
 return shade;
}
function seaShadowPaint(shadows){
 if(!shadows.length)return null;
 const paint=c.createLinearGradient(0,0,900,0);
 for(let x=0;x<=900;x+=30)paint.addColorStop(x/900,"rgba(15,35,54,"+seaShadowAt(shadows,x)+")");
 return paint;
}
function drawRainRings(t,rain,height,night,surface){
 const calm=1-ramp(.65,3.8,Math.max(0,height));
 const opacity=rain*(.22+.78*calm);
 if(opacity<.02)return;
 c.save();
 c.strokeStyle=mix("#d9edf1","#86a7bc",night);
 c.lineWidth=.61;
 for(let j=0;j<60;j++){
  const gate=particleSeed(j,191);
  const density=rain*(.35+.65*calm);
  if(gate>=density)continue;
  const age=(t*(1.3+particleSeed(j,192)*.9)+particleSeed(j,193))%1;
  const cycle=Math.floor(t*(1.3+particleSeed(j,192)*.9)+particleSeed(j,193));
  const x=particleSeed(j+cycle*61,194)*900;
  const y=surface(x)+3+particleSeed(j+cycle*61,195)*13;
  if(y>313)continue;
  const radius=.5+age*(2+particleSeed(j,196)*2);
  c.globalAlpha=opacity*.58*(1-age)**1.4*clampV((density-gate)*12,0,1);
  c.beginPath();c.ellipse(x,y,radius,radius*.26,0,0,2*Math.PI);c.stroke();
 }
 c.restore();
}
function draw(ms){
 if(canvas.width!==1920||canvas.height!==1080){canvas.width=1920;canvas.height=1080;}
const duration=Number($("duration").value)*1000,t=ms/1000;
const cards=forecastCards(data),runHours=timelineHours(data);
const {s,b,f,index,cardIndex,clock}=timelineSample(data,ms/duration,cards);
const progress=cardProgress(clock,cardIndex,cards,runHours);
// Keep numeric forecasts on the existing smooth interpolation.
const transition=f*f*(3-2*f);
const weather=sceneWeather(data,index,clock);
const rainHere=weather.rain;
const snowCover=snowCoverAt(data,clock);
const wet=(fixedEnabled())?wetDeckAt(data,ms,duration,rainHere):0;
const solar=solarScene(s,b,f);
weather.night=solar.night;
const colors=scenePalette(solar,weather);
const height=blend(s.wave,b.wave,transition), wind=blend(s.wind,b.wind,transition);
const period=Number.isFinite(s.period)&&s.period>0
 ? (Number.isFinite(b.period)&&b.period>0?blend(s.period,b.period,transition):s.period)
 : Number.isFinite(b.period)&&b.period>0?b.period:8;
const docked=dockedEnabled();
const sea=docked?{amp:.65,wavelength:250,foam:0,heave:0,pitch:0}:seaStyle(height,wind,period), motion=motionAt(data,ms,duration);
const interp=key=>Number.isFinite(s[key])||Number.isFinite(b[key])
 ? blend(s[key]??b[key],b[key]??s[key],transition):null;
const windWave=interp("windWave"),swellHeight=interp("swell");
const hasComponents=windWave!==null&&swellHeight!==null&&Math.hypot(windWave,swellHeight)>0;
const componentHeight=Math.hypot(windWave,swellHeight);
const amp=hasComponents?sea.amp*windWave/componentHeight:sea.amp;
const swellA=swellInView(s),swellB=swellInView(b);
const swell=hasComponents&&swellHeight>0?{
 amp:sea.amp*swellHeight/componentHeight,
 wavelength:75+19*clampV(interp("swellPeriod")||11,3,22),
 // A swell crossing the view rises and falls here even when its crests
 // travel mainly toward or away from the camera.
 alongView:blend(swellA.along,swellB.along,transition),
 acrossView:blend(swellA.across,swellB.across,transition),
 phase:motion.swellPhase
}:null;
const windWavelength=hasComponents?75+19*clampV(interp("windWavePeriod")||period,3,22):sea.wavelength;
const phase=docked?0:motion.wavePhase,night=weather.night;
const gustStrength=clampV(((interp("gust")??wind)-wind)/22,0,1);
const gustPhase=t*2.15+.45*Math.sin(t*.73);
const gustPulse=Math.pow(.5-.5*Math.cos(gustPhase),3)*gustStrength;
const gustTravel=2.1*gustPulse;
const windDrift=2+Math.max(0,wind)*.85;
const rainSlope=(windDrift*2.8+30*gustPulse)/180;
const spray=clampV(sea.foam+.16*gustPulse*clampV(height/3,0,1),0,.85);
const tide=docked?dockedTideOffset(data,s,b,f):0;
const swellLayer=(weight,depth,m=motion)=>swell&&{...swell,amp:swell.amp*weight,phase:m.swellPhase-depth*swell.acrossView};
const swellProfile=m=>waterSurface(FRONT_WAVE_LEVEL,amp*.90,m.wavePhase+1.9,windWavelength*.91,swellLayer(.90,1.9,m));
const shipSwell=swellProfile(motion);
const foreground=x=>shipSwell(x)+surfaceRipples(x,t);
const beamSwell=swell?Math.abs(swell.acrossView)*swell.amp/sea.amp:0;
// Short ripples remain visible at the waterline. The ship rides the longer wave underneath.
const {heave,roll}=waveFollowingPose(shipSwell,sea,beamSwell);
c.setTransform(1920/900,0,0,1920/900,0,0);
// Full-bleed animated scene: no outer frame, no weather over the cards.
rect(0,0,900,506.25,"#edf3f7");
c.save();c.beginPath();c.rect(0,0,900,359);c.clip();c.translate(0,44);
const skyGradient=c.createLinearGradient(0,-44,0,214);
skyGradient.addColorStop(0,colors[0]);skyGradient.addColorStop(.55,colors[1]);skyGradient.addColorStop(1,colors[4]);
rect(0,-44,900,359,skyGradient);
const overcastTransmission=1-ramp(0,.5,weather.overcast);
const starAlpha=overcastTransmission*(1-ramp(NAUTICAL_TWILIGHT_ELEVATION,CIVIL_TWILIGHT_ELEVATION,solar.elevation))*(1-clampV(weather.cloud,0,1));
if(starAlpha>0){
 c.save();c.globalAlpha=starAlpha;
 // Gentle, deterministic eastward star-field drift, tied to the forecast clock.
 // Wrap eight pixels outside the scene so stars never visibly jump at an edge.
 const starDrift=clock*2.1;
 for(let j=0;j<85;j++){
  const x=(particleSeed(j,7)*900+8+starDrift)%916-8;
  const y=-40+particleSeed(j,8)*245;
  circle(x,y,.65+particleSeed(j,9)*.95,"#e7f2ff");
 }
 c.restore();
}
// Celestial bodies travel through the sky and disappear below the sea horizon.
c.save();c.beginPath();c.rect(0,-44,900,258);c.clip();
// An overcast forecast is a continuous cloud deck, even where individual
// illustrated clouds leave gaps. Fade the disks as overall cover thickens.
const cloudTransmission=overcastTransmission*(1-ramp(.78,.95,weather.cloud));
const visibility=cloudTransmission*(1-.62*weather.fog)*(1-.55*Math.max(weather.rain,weather.snow));
const lunar=solar.moonPhase;
const sunAlpha=visibility*ramp(CIVIL_TWILIGHT_ELEVATION,0,solar.elevation);
const warm=goldenHour(solar,weather);
// The sea horizon clips the disk naturally as it rises or sinks.
sun(solar.sunX,solar.sunY,23,sunAlpha,false,warm);
const moonAlpha=visibility*(.30+.70*solar.night)*(1-ramp(230,255,solar.moonY));
moon(solar.moonX,solar.moonY,24,moonAlpha,lunar);
c.restore();
const stormClouds=[], seaShadows=[];
let moonTransmission=1;
const darkCloud=[100,116,135], warmCloud=solar.hour<12?[255,195,172]:[243,162,146];
const cloudDarkness=Math.max(weather.cloud*.18,weather.rain,weather.snow*.5,weather.night*.65);
const cloudWarmth=clampV(warm*3,0,.72);
const cloudColor="rgb("+[244,249,252].map((channel,i)=>{
 const shaded=blend(channel,darkCloud[i],cloudDarkness);
 return Math.round(blend(shaded,warmCloud[i],cloudWarmth));
}).join(",")+")";
for(let j=0;j<12;j++){
 const depth=.72+particleSeed(j,16)*.46;
 const x=-130+((particleSeed(j,11)*1160+motion.cloudTravel*depth)%1160);
 const y=-42+particleSeed(j,12)*195, size=.55+particleSeed(j,13)*.75;
 const appear=.06+particleSeed(j,14)*.59;
 const settle=appear+.25+particleSeed(j,17)*.09;
 const cover=ramp(appear,settle,weather.cloud);
 const opacity=cover*clampV(.24+weather.cloud*.79+particleSeed(j,15)*.22,0,1);
 cloud(x,y,size,cloudColor,opacity);
 const moonDistance=Math.hypot((solar.moonX-x-12*size)/(73*size),(solar.moonY-y+5*size)/(35*size));
 moonTransmission*=1-opacity*(1-ramp(.7,1.3,moonDistance));
 if(x>65&&x<835&&y>20&&opacity>.3)stormClouds.push({x,y,size});
 if(sunAlpha>.08&&weather.cloud>.12&&opacity>.1){
  const sunDistance=Math.hypot((solar.sunX-x-12*size)/(89*size),(solar.sunY-y+5*size)/(53*size));
  const coverage=opacity*(1-ramp(.42,1.35,sunDistance));
  if(coverage>.02)seaShadows.push({center:x+(x-solar.sunX)*.5,width:75+72*size,strength:.24*sunAlpha*coverage});
 }
}
// Behind flying objects, the sea, and the ship. Keep the glow in the sky.
drawLightning(lightningAt(data,s,clock,duration),stormClouds);
const midnight=data.find(row=>row.hourOffset>0&&row.label==="00:00");
if(midnight){
 const christmasDate=midnight.date?dateString(localMs(midnight.date,"00:00")-86400000):forecastDate()||navSnapshot?.dateLT;
 drawChristmasFlyby(clock,night,t,christmasDate,midnight.hourOffset,runHours);
}
if(weather.night<1&&weather.rain<1){c.save();c.globalAlpha=(1-weather.night)*(1-weather.rain)*(1-weather.snow);c.translate(Math.sin(t*.25)*35,Math.sin(t*.5)*4);stroke("M490 113Q500 108 509 117Q518 108 528 113M535 132Q542 128 548 134Q554 127 561 132","#eaf4f5",2);c.restore();}
const shadow=seaShadowPaint(seaShadows);
rect(0,214,900,101,colorGradient(214,101,colors[2],colors[3]));
if(shadow&&!docked)rect(0,214,900,101,shadow);
if(docked)drawDockedHarbour(night,tide);
else wave(230,amp*.68,phase,mix("#57a9c2","#25485f",night),windWavelength,spray*.46,night,swell&&{...swell,amp:swell.amp*.68},shadow);
if(!docked){
 drawSeaLight(solar.sunX,warm*sunAlpha,"#ffcf91",t,sea.amp);
 drawSeaLight(solar.moonX,moonAlpha*moonTransmission*solar.night*ramp(0,4,solar.moonElevation)*.28*(1-Math.cos(lunar*2*Math.PI)),"#d9eaff",t,sea.amp);
}
drawHaze(weather.fog,night,false);
if(!fixedEnabled()){
 const sog=s.atEnd?0:(s.sog??(mode==="demo"?(navSnapshot?.sog??12):0));
 if(sog>.5)drawWake(hullPoint(617,238,heave,roll),sog,t,night);
}
c.save();c.translate(371,74+tide+heave);c.scale(.79,.79);c.translate(310,225);c.rotate(roll);c.translate(-310,-225);ship(night,activeCrane(ms/duration),dpEnabled()?ms/duration:null,docked,{rain:rainHere,fog:weather.fog,t,roll,wet,snowCover,cloudShade:seaShadowAt(seaShadows,590)});c.restore();
const nearSwell=swellLayer(.74,3.8);
if(docked)drawDockedWaterForeground(night,tide);
else{
 wave(FRONT_WAVE_LEVEL,amp*.90,phase+1.9,mix("#358eae","#173d58",night),windWavelength*.91,spray*.82,night,null,shadow,foreground);
 drawHullContact(foreground,hullContactAt(foreground,heave,roll),night,t,height);
 wave(296,amp*.74,phase+3.8,mix("#237a9e","#102b44",night),windWavelength*.83,spray*.56,night,nearSwell,shadow);
}
if(rainHere>0){
 const surface=docked?()=>296+tide:waterSurface(296,amp*.74,phase+3.8,windWavelength*.83,nearSwell);
 drawRainRings(t,rainHere,docked?0:height,night,surface);
}
// Detect a rising crest reaching the bow using the same profile drawn above.
// A short lookback keeps each burst stable when seeking or rendering offline.
if(!docked&&height>=1.8){
 let later=null;
 for(let frame=0;frame<=42;frame++){
  const age=frame/20;
  if(age>t)break;
  const at=frame===0?motion:motionAt(data,ms-age*1000,duration);
  const profile=frame===0?shipSwell:swellProfile(at);
  const pose=frame===0?{heave,roll}:waveFollowingPose(profile,sea,beamSwell);
  const bow=hullPoint(17,239,pose.heave,pose.roll);
  const surface=profile(bow.x)+surfaceRipples(bow.x,t-age);
  const gap=surface-bow.y;
  if(later&&later.gap<=0&&gap>0){
   if(later.age<.75)drawBowSpray(later.point,Math.max(.035,later.age),height,wind,night);
   drawHullFoam(later.age,height,night,heave,roll,foreground);
   break;
  }
  later={gap,age,point:{x:bow.x,y:surface}};
 }
}
drawHaze(weather.fog,night,true);
// Use the same accumulated wind travel as the clouds. Rain falls faster
// than snow, so the two layers have different angles at the same wind speed.
if(rainHere>0){
 c.save();c.beginPath();c.rect(0,-44,900,359);c.clip();
 // Independent, deterministic particle seeds avoid the previous repeating diagonal rows.
 // Two depth layers, varied streak lengths/speeds, and gentle wind slant.
 for(let j=0;j<300;j++){
   const near=j%3===0, speed=(near?155:105)+particleSeed(j,2)*100;
   const fall=particleSeed(j,1)*410+t*speed;
   const y=((fall%410)+410)%410-65;
   const slope=rainSlope*180/speed;
   const rawX=particleSeed(j,0)*980+motion.cloudTravel*2.8+gustTravel;
   const x=-40+((rawX%980)+980)%980;
   const len=(near?9:5)+particleSeed(j,3)*(near?8:6);
   c.globalAlpha=rainHere*(near?.46:.23)*(.55+particleSeed(j,4)*.45);
   stroke("M"+x+" "+y+"l"+(slope*len)+" "+len,near?"#dcebf5":"#a8c7dd",near?1.15:.7);
 }
 c.restore();
}
if(weather.snow>0){
 c.save();for(let j=0;j<180;j++){
 const layer=j%3,rawX=particleSeed(j,21)*980+motion.cloudTravel*1.15+Math.sin(t*.8+j)*2;
 const x=-40+((rawX%980)+980)%980,y=(particleSeed(j,22)*390+t*(10+layer*10+particleSeed(j,23)*8))%390-60;
 c.globalAlpha=weather.snow*(.35+layer*.20);circle(x,y,1.1+layer*.8,"#f8fcff");
 }c.restore();
}

// Transparent contrast scrims, confined to the information area.
const lightText=solar.daylight<.46;
const ink=lightText?"#f5f9fc":"#17394f",muted=lightText?"#d4e6f0":"#35586d";
// One continuous sky from the top edge to the horizon. No header panel
// or rectangular overlay starting beneath the logo. Keep the sky saturated.
const infoFade=c.createLinearGradient(0,-44,475,-44);
infoFade.addColorStop(0,lightText?"#081c326b":"#edf7fc38");
infoFade.addColorStop(.45,lightText?"#081c3248":"#edf7fc26");
infoFade.addColorStop(.8,lightText?"#081c3218":"#edf7fc0c");
infoFade.addColorStop(1,lightText?"#081c3200":"#edf7fc00");
rect(0,-44,475,258,infoFade);
const seaFade=c.createLinearGradient(0,0,430,0);
seaFade.addColorStop(0,"#0b34517d");seaFade.addColorStop(.65,"#0b345151");seaFade.addColorStop(1,"#0b345100");
rect(0,214,430,101,seaFade);
// Branding is drawn directly over the animated sky. A small text-only
// shadow preserves contrast when a cloud passes behind it.
if(assetAvailable(flagArt)){
 // Crop the transparent padding and the exposed flagpole beneath the flag.
 // At 25 px wide, the flag body is vertically centered on the wordmark.
 c.drawImage(flagArt.image,100,112,400,293,25,-31,25,293*25/400);
}
c.save();c.shadowColor=lightText?"#071b2c99":"#f0f9fbb3";c.shadowBlur=3;c.shadowOffsetY=.5;
text("VOYAGE",55,-15,17,ink,800);
const brandX=55+c.measureText("VOYAGE").width;
text("WEATHER",brandX,-15,17,lightText?"#80dbe5":"#07546e",800);
c.restore();
const sceneDate=displayDate(s.date);
text(s.label+" LT · "+periodName(s.label)+(sceneDate?" · "+sceneDate:""),30,25,12,muted,700);
const heading=condition(s,solar);
text(heading,30,66,34,ink,750,"left",360);
text("Air pressure: "+(Number.isFinite(s.pressure)?numText(s.pressure)+" hPa":"N/A"),30,92,15,muted,500,"left",356);
text(numText(s.temp)+"°",28,169,72,ink,750);text("Air temperature",32,192,15,muted,500);
// Reserve separate metric columns inside the left information area.
const metrics=[{value:windText(s),label:"WIND",x:30,width:118}];
const hasLevel=docked&&data.some(row=>Number.isFinite(row.seaLevel));
if(docked){
 if(hasLevel){
  if(Number.isFinite(s.seaLevel))metrics.push({value:waterLevelText(s.seaLevel),label:"WATER LEVEL MSL",x:160,width:106});
  const trend=waterLevelTrend(data,s,b);
  if(trend)metrics.push({value:trend,label:"TIDE TREND",x:270,width:96});
 }
}else metrics.push(
 {value:numText(s.wave,1)+(Number.isFinite(s.wave)?" m":""),label:"SIG. WAVES",x:160,width:98},
 {value:numText(s.period)+(Number.isFinite(s.period)?" sec":""),label:"WAVE PERIOD",x:270,width:96}
);
for(const {value,label,x,width} of metrics){
 c.font="750 22px Segoe UI, Arial, sans-serif";
 const measured=c.measureText(String(value)).width;
 const size=Math.max(16,Math.min(22,Math.floor(22*width/Math.max(1,measured))));
 text(value,x,247,size,"#fff",750,"left",width);
 text(label,x,264,10,"#d1e5ef",600,"left",width);
}
text(gustText(s)+(docked?(hasLevel?"  ·  Modelled tide + weather":""):"  ·  Swell "+(Number.isFinite(s.swell)?numText(s.swell,1)+" m":"N/A")),30,287,12,"#d1e5ef",500,"left",360);
c.restore();
rect(0,359,900,3,"#c7dce6");rect(12,359,CARD_SPAN*progress,3,"#168fae");
// Six evenly sized cards; keep the icon and temperature in separate columns.
const cardGap=CARD_GAP,cardW=CARD_WIDTH;
for(let j=0;j<cards.length;j++){
 const x=12+j*(cardW+cardGap),ss=cards[j];
 const selected=j===cardIndex;
 if(ss.label==="00:00"&&ss.date){
  const [year,month,day]=ss.date.split("-");
  text(day+"."+month+"."+year.slice(-2),x+cardW/2,372,10,"#36576d",700,"center");
 }
 rect(x,376,cardW,98,selected?"#dceff6":"#ffffff",7);
 c.strokeStyle=selected?"#168fae":"#cbdce5";c.lineWidth=selected?1.8:1;
 c.beginPath();c.roundRect(x,376,cardW,98,7);c.stroke();
 text(ss.label,x+10,395,14,"#24465c",700);
 text(periodName(ss.label),x+cardW-9,394,9,"#526e80",600,"right",cardW-62);
 icon(ss,x+34,417,16);
 text(numText(ss.temp)+"°",x+cardW-10,430,27,"#17394f",750,"right",cardW-73);
 const wind=windText(ss,""),gust=gustText(ss,"");
 text(gust,x+cardW-10,450,10.5,"#4c6575",500,"right");
 const windRoom=cardW-26-c.measureText(gust).width;
 c.font="600 13px Segoe UI, Arial, sans-serif";
 const windSize=Math.min(13,13*windRoom/c.measureText(wind).width);
 text(wind,x+10,450,windSize,"#24465c",600);
 if(docked){
  if(Number.isFinite(ss.seaLevel))text("Level "+waterLevelText(ss.seaLevel)+" MSL",x+10,466,12,"#36576d",500,"left",cardW-20);
 }else text("Waves "+(Number.isFinite(ss.wave)?numText(ss.wave,1)+" m":"N/A"),x+10,466,13,"#36576d",500,"left",cardW-20);
}
text(mode==="demo"?source:source+" · Retrieved "+stamp.slice(0,16).replace("T"," ")+" UTC",20,491,10,"#526e80",500,"left",580);
text("CREW INFORMATION ONLY",880,491,10,"#526e80",600,"right");
if(s.date)text((s.stationary?"Fixed position ":s.earlier?"Estimated earlier position ":"Predicted ")+fmtLat(s.lat)+" "+fmtLon(s.lon),880,503,9,"#526e80",500,"right");
$("bar").style.width=(progress*100)+"%";page.querySelectorAll("[data-scene]").forEach(el=>el.classList.toggle("active",Number(el.dataset.scene)===cards[cardIndex].hourOffset));
}
function tick(now){const dt=Math.min(100,Math.max(0,now-last));last=now;if(active&&!recording){if(playing)elapsed=(elapsed+dt)%(Number($("duration").value)*1000);draw(elapsed);}requestAnimationFrame(tick);}
$("play").onclick=()=>{elapsed=0;playing=true;last=VVClock.now();$("pause").textContent="Pause";};
$("pause").onclick=()=>{playing=!playing;$("pause").textContent=playing?"Pause":"Play";last=VVClock.now();};
page.querySelectorAll("[data-scene]").forEach(btn=>btn.onclick=()=>{elapsed=Number(btn.dataset.scene)/timelineHours(data)*Number($("duration").value)*1000;playing=false;$("pause").textContent="Play";draw(elapsed);});
$("duration").onchange=()=>{elapsed=0;};
function ready(){
if(mode==="demo")throw Error("Generate a real forecast before exporting.");
if(signature(snapshot())!==forecastKey)throw Error("Voyage or weather settings changed. Regenerate the forecast.");
if(Date.now()-Date.parse(stamp)>6*3600000)throw Error("Forecast was retrieved more than six hours ago. Refresh before exporting.");
}
function save(blob,ext){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;const base="VoyageWeather_"+safe(navSnapshot.vessel)+"_"+forecastDate();a.download=ext==="png"?base+".png":videoFilename(base,ext);document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove();},1500);}
$("png").onclick=async()=>{try{ready();await requireArtwork();ready();draw(elapsed);canvas.toBlob(b=>{if(b)save(b,"png");else status("PNG export failed.");});}catch(e){status(e.message);}};
// Unchanged real-time MediaRecorder export, used when WebCodecs H.264 is unavailable.
async function recordWeatherRealtime(){
 let stream,rec;
 try{
 ready();await requireArtwork();ready();if(!canvas.captureStream||!window.MediaRecorder)throw Error("Canvas video export is not supported in this browser.");
 recording=true;setButtons();const duration=Number($("duration").value)*1000,mime=selectVideoMime(),chunks=[];
 draw(0);stream=canvas.captureStream(30);rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:12000000}:{videoBitsPerSecond:12000000});
 const finished=new Promise((resolve,reject)=>{rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};rec.onstop=()=>resolve(new Blob(chunks,{type:rec.mimeType||mime||"video/webm"}));rec.onerror=e=>reject(e.error||Error("Recording failed."));});
 rec.start(250);const start=performance.now();
 await Promise.race([finished.then(()=>{throw Error("Recording stopped early.");}),new Promise(resolve=>{function frame(now){if(rec.state!=="recording"){resolve();return;}const ms=Math.min(duration-1,now-start);draw(ms);status("Recording weather video… "+Math.max(0,Math.ceil((duration-ms)/1000))+" s remaining");if(now-start<duration)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame);})]);
 if(rec.state==="recording")rec.stop();const blob=await finished;if(!blob.size)throw Error("Empty recording.");const ext=videoExtensionForMime(blob.type);save(blob,ext);status("Weather video exported ("+ext.toUpperCase()+"). "+(ext==="webm"?"Check TV compatibility; convert to H.264 MP4 if needed.":""));
 }catch(e){status(e.message||"Video export failed.");}
 finally{if(rec&&rec.state==="recording")rec.stop();if(stream)stream.getTracks().forEach(t=>t.stop());recording=false;setButtons();elapsed=0;playing=true;last=performance.now();}
}
// Frame-by-frame export: draw frame n at n/30 s, encode it, repeat. No real-time capture.
$("video").onclick=async()=>{
 if(recording)return;
 let session=null;
 try{
 ready();await requireArtwork();ready();
 const duration=Number($("duration").value)*1000,fps=VVExport.FPS,total=Math.round(duration/1000*fps);
 recording=true;setButtons();
 session=await VVExport.createSession({canvas,bitrate:VVExport.WEATHER_BITRATE,totalFrames:total,title:"Exporting weather video"});
 if(!session){
  console.warn("Weather export: "+(await VVExport.unsupportedReason(VVExport.WEATHER_BITRATE)||"frame export unavailable")+". Using real-time recording.");
  recording=false;setButtons();return await recordWeatherRealtime();
 }
 status("Exporting weather video frame by frame…");
 const base=VVExport.realNow();
 for(let n=0;n<total;n++){VVClock.setFrame(base,n);draw(n*1000/fps);await session.addFrame();}
 VVClock.release();
 const result=await session.finish();session=null;
 save(result.blob,"mp4");status("Weather video exported (H.264 MP4). "+VVExport.describeResult(result)+".");
 }catch(e){
 if(session)await session.abort();
 if(e instanceof VVExport.CancelError)status("Weather video export cancelled.");else{console.error(e);status(e.message||"Video export failed.");}
 }
 finally{VVClock.release();recording=false;setButtons();elapsed=0;playing=true;last=VVClock.now();}
};
requestAnimationFrame(tick);

// Separate Voyage Veiw 2.0 display. Reuses the existing route and metrics.
function installV2(){
const tab=document.createElement('button'), panel=document.createElement('section');
tab.textContent='Voyage View 2.0';tab.setAttribute('aria-pressed','false');
tabs.style.flexWrap='wrap';tabs.insertBefore(tab,$('voyage'));shell.append(panel);panel.className='vv2-fit-panel';panel.hidden=true;
panel.innerHTML=`<style>#vv2{background:#0b1c2d;padding:8px;border-radius:12px}#vv2 canvas{width:100%;display:block}#vv2:fullscreen{display:grid;place-content:center;background:#061523}#vv2:fullscreen canvas{width:min(100vw,177.77vh)}#vv2:fullscreen .vbar{display:none}.vbar{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}.vbar button{flex:auto}.vbar .sel{background:#14516a;border-color:#65dff6}.vv2-camera{display:flex;align-items:end;gap:14px;flex-wrap:wrap;margin:12px 0 2px;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:#0b1c2d}.vv2-camera label{flex:1;min-width:145px;max-width:250px;font-size:12px;font-weight:650}.vv2-camera select{color:#eaf4ff;background:#122a40;border:1px solid #3b5870;border-radius:8px;padding:9px 10px;font:inherit;font-size:14px;min-height:38px}.vv2-camera output{color:#9fb7d0;font-size:13px;padding:0 3px 11px;flex:1;min-width:160px}.vv2-camera button{margin-left:auto}#vv2-fleet{margin-top:12px;padding:12px 14px;border:1px solid var(--border);border-radius:12px;background:#0b1c2d;color:#eaf4ff}#vv2-fleet .fleet-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#vv2-fleet label{display:flex;align-items:center;gap:7px;font-size:13px;font-weight:600}#vv2-fleet input[type=checkbox]{width:auto;margin:0;accent-color:#00a4c4}#vv2-fleet output,#vv2-fleet small{color:#a6bbcc;font-size:12px}#vv2-fleet details{margin-top:10px;font-size:12px;color:#a6bbcc}#vv2-fleet summary{cursor:pointer}#vv2-fleet input[type=url]{width:min(100%,520px);box-sizing:border-box;background:#122a40;color:#eaf4ff;border:1px solid #3b5870;border-radius:8px;padding:9px}#vv2-fleet .fleet-settings{margin-top:10px;display:grid;gap:8px}
/* Fit the desktop preview and its controls into the available browser viewport.
   Only CSS display dimensions change; the recording canvas stays 1920 x 1080. */
.vv2-main,.vv2-settings{min-width:0}
/* Highlight the primary daily voyage editing action. */
#vv2-update-voyage{background:linear-gradient(135deg,#8debf1,#43c8d8);color:#082b3d;border:1px solid #a1f2f7;font-weight:800;box-shadow:0 2px 8px rgba(0,164,196,.20)}
#vv2-update-voyage:hover:not(:disabled){background:linear-gradient(135deg,#b2f3f6,#65dbe5);border-color:#c3fcff}
#vv2-update-voyage:focus-visible{outline:2px solid #b2f3f6;outline-offset:3px}
.vv2-preview{display:grid;place-items:center}
.vv2-monitor-row label{display:inline-flex;flex-direction:row;align-items:center;gap:6px}
.vv2-monitor-row input{width:auto;margin:0;accent-color:#00a4c4}
#vv2:fullscreen{padding:0;border-radius:0}
#vv2:fullscreen .vv2-preview{width:100vw;height:100dvh}
#vv2:fullscreen canvas{width:min(100vw,177.777dvh);height:auto;max-height:100dvh}
@media (min-width:960px) and (min-height:540px){
 .shell.vv2-fit-shell{height:calc(100dvh - 28px);display:flex;flex-direction:column;max-width:min(1880px,calc((100dvh - 154px)*1.77778 + 470px))}
 .vv2-fit-shell>.vw-tabs{flex:none;margin-bottom:8px;padding:7px 12px;gap:8px}
 .vv2-fit-shell>.vw-tabs button{padding:8px 13px;min-width:145px;font-size:14px}
 .vv2-fit-panel:not([hidden]){display:flex;flex:1;min-height:0;flex-direction:column}
 .vv2-workspace{display:grid;grid-template-columns:minmax(0,1fr) clamp(310px,25vw,420px);gap:10px;flex:1;min-height:0}
 .vv2-main{display:flex;flex-direction:column;gap:6px;min-height:0}
 .vv2-main>.vbar{flex:none;margin:0}
 .vv2-main .vbar button{font-size:13px;padding:8px 10px;border-radius:8px;white-space:nowrap;min-width:0}
 .vv2-main #vv2:not(:fullscreen){display:flex;flex:1;min-height:0;flex-direction:column;padding:6px}
 #vv2:not(:fullscreen) .vv2-preview{flex:1;min-height:0;min-width:0;container-type:size}
 #vv2:not(:fullscreen) canvas{width:min(100cqw,177.777cqh);height:auto;aspect-ratio:16/9}
 #vv2:not(:fullscreen) .vbar{flex:none;margin-top:6px}
 .vv2-main .progress{flex:none;margin-top:0}
 .vv2-settings{display:flex;flex-direction:column;gap:8px;min-height:0;overflow:auto;scrollbar-width:thin;padding-right:2px;overscroll-behavior:contain}
 .vv2-settings>.vv2-camera{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:0;padding:10px;border-radius:12px;align-items:end;flex:none}
 .vv2-settings .vv2-camera label{min-width:0;max-width:none;gap:4px}
 .vv2-settings .vv2-camera select{width:100%;min-height:32px;font-size:13px;padding:6px 7px}
 .vv2-settings .vv2-camera output{min-width:0;font-size:12px;line-height:1.35;padding:0;overflow-wrap:anywhere;align-self:center}
 .vv2-settings .vv2-camera button{margin:0;font-size:12px;padding:8px}
 .vv2-settings #vv2-fleet{margin:0;padding:10px;flex:none}
 .vv2-settings #vv2-fleet .fleet-row{gap:7px}
 .vv2-settings #vv2-fleet .fleet-row strong{flex-basis:100%}
 .vv2-settings #vv2-fleet button{font-size:12px;padding:7px 9px;border-radius:8px}
 .vv2-settings #vv2-fleet label,.vv2-settings #vv2-fleet summary{font-size:12px}
 .vv2-settings #vv2-fleet label{flex-direction:row;gap:5px}
 .vv2-settings #vv2-fleet select{color:#eaf4ff;background:#122a40;border:1px solid #3b5870;border-radius:6px;font-size:12px;padding:4px 5px}
 .vv2-settings #vv2-fleet .fleet-row:nth-child(2){row-gap:6px}
 .vv2-settings #vv2-fleet output{flex-basis:100%;overflow-wrap:anywhere}
 .vv2-settings #vv2-fleet details{margin-top:8px;padding-top:8px}
 .vv2-settings #vv2-fleet summary{margin-bottom:4px}
 .vv2-settings .vv2-diagnostics{flex:none;padding:9px 10px;border:1px solid var(--border);border-radius:12px;background:#0b1c2d}
 .vv2-settings .vv2-monitor-row{margin-top:0!important}
 .vv2-settings #vv2-stats{display:block;line-height:1.5;margin-top:4px}
 .vv2-settings #vv2-stats[hidden]{display:none}
 .vv2-settings #vv2-tile-usage{margin:6px 0!important;line-height:1.35}
 .vv2-settings .vv2-credits{font-size:11px!important;line-height:1.4;margin:0}
}
@media (min-width:960px) and (min-height:540px) and (max-height:680px){
 .vv2-settings{gap:6px}
 .vv2-settings>.vv2-camera{gap:6px;padding:8px}
 .vv2-settings .vv2-camera select{min-height:30px;padding:5px}
 .vv2-settings #vv2-fleet{padding:8px}
 .vv2-settings #vv2-fleet details{margin-top:5px;padding-top:5px}
 .vv2-settings #vv2-fleet summary{margin-bottom:0}
 .vv2-settings .vv2-diagnostics{padding:7px 8px}
}
@media (max-width:959px), (max-height:539px){
 #vv2:not(:fullscreen) canvas{width:min(100%,max(280px,calc((100dvh - 200px)*1.77778)));height:auto;aspect-ratio:16/9;max-width:100%}
}
</style>
<div class="vv2-workspace"><div class="vv2-main"><div id="vv2"><div class="vv2-preview"><canvas width="1920" height="1080"></canvas></div><div class="vbar"></div></div>
<div class="vbar"><button id="vv2-update-voyage" type="button">Update Voyage</button><button>Import RTZ</button><button>Full screen</button><button class="primary">Export Video</button></div>
<div class="progress" id="vv2-record-progress"><div class="progress-top"><span id="vv2-record-text" role="status">Preparing video…</span><span id="vv2-record-time"></span></div><div class="bar"><span id="vv2-record-bar"></span></div></div>
</div><div class="vv2-settings"><div class="vv2-camera" aria-label="Camera settings">
 <label>Flyover speed<select id="vv2-camera-speed"><option value="0.5">Very slow · 0.5×</option><option value="0.75">Slow · 0.75×</option><option value="1">Normal · 1×</option><option value="1.25">Faster · 1.25×</option><option value="1.5">Fast · 1.5×</option></select></label>
 <label title="Automatically speeds up to 2× the selected rate when no fetched AIS vessel is in view.">Globe spin speed<select id="vv2-globe-speed"><option value="0.25">Extra slow · 0.25×</option><option value="0.5" selected>Very slow · 0.5×</option><option value="0.75">Slow · 0.75×</option><option value="1">Normal · 1×</option><option value="1.25">Faster · 1.25×</option><option value="1.5">Fast · 1.5×</option></select></label>
 <label>Position zoom<select id="vv2-position-zoom"><option value="-1.5">Very wide</option><option value="-0.75">Wide</option><option value="0">Balanced</option><option value="0.75">Close</option><option value="1.5">Extra close</option><option value="3.5">Super close</option></select></label>
 <label>Destination zoom<select id="vv2-destination-zoom"><option value="-1.5">Very wide</option><option value="-0.75">Wide</option><option value="0">Balanced</option><option value="0.75">Close</option><option value="1.5">Extra close</option><option value="3.5">Super close</option></select></label>
 <label>Depth detail<select id="vv2-depth"><option value="adaptive">Adaptive</option><option value="full">Full detail</option><option value="reduced">Reduced detail</option><option value="off">Seabed colours only</option></select></label>
 <button type="button" id="vv2-reset-camera">Reset camera</button>
 <output id="vv2-auto-duration" style="grid-column:1/-1"></output>
</div>
<section id="vv2-fleet" aria-label="Solstad fleet">
 <div class="fleet-row"><strong style="font-size:14px;margin-right:8px">Solstad Fleet</strong><button type="button" class="primary" id="vv2-get-ais">Get Solstad AIS</button><button type="button" id="vv2-cancel-ais" hidden>Stop update</button><button type="button" id="vv2-preview-ais">Preview fleet</button><button type="button" id="vv2-clear-ais">Clear</button><output id="vv2-fleet-status" role="status"></output></div>
 <div class="fleet-row" style="margin-top:10px"><label><input id="vv2-fleet-globe" type="checkbox" checked> Globe only</label><label><input id="vv2-fleet-record" type="checkbox" checked> Include AIS in video</label><label for="vv2-fleet-age">Maximum position age <select id="vv2-fleet-age"><option value="12">12 hours</option><option value="24">24 hours</option><option value="48" selected>48 hours</option><option value="72">72 hours</option><option value="168">7 days</option></select></label></div>
 <details id="vv2-fleet-source"><summary>AIS source settings</summary><div class="fleet-settings">
  <small>Default: <a href="https://openwaters.io/ais/" target="_blank" rel="noopener" style="color:inherit">Open Waters AIS</a> · no key required · one request, filtered to 36 Solstad vessels. Maximus is excluded. Coverage varies.</small>
  <label for="vv2-fleet-url">Optional alternative fleet endpoint (HTTPS)</label><input type="url" id="vv2-fleet-url" placeholder="https://your-approved-proxy.example/fleet" autocomplete="off" spellcheck="false">
  <small>Leave blank to use Open Waters AIS. For a custom source, use a CORS-enabled, authorized service that returns only Solstad vessels. Keep any provider keys on the server. JSON: an array or {"vessels":[...]} with name, lat, lon, timestamp (UTC ISO 8601), optional MMSI and COG.</small>
  <div class="fleet-row"><button type="button" id="vv2-fleet-import">Import AIS JSON</button><input id="vv2-fleet-file" type="file" accept=".json,application/json" hidden></div>
  <small>Older reports are faded, and their age is available in Fetched vessels. Choose a maximum age, then Get Solstad AIS to fetch any additional reports. Preview uses simulated positions and is never exported.</small>
  <small>Personal use only. <a href="https://openwaters.io/ais/faq/license/" target="_blank" rel="noopener" style="color:inherit">AIS source terms and attribution</a>.</small>
 </div></details>
 <details id="vv2-fleet-list" style="margin-top:8px"><summary id="vv2-fleet-list-summary">Fetched vessels</summary><div id="vv2-fleet-list-rows" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:4px 16px;font-size:12px;color:#a6bbcc;margin-top:8px"></div></details>
 <div id="vv2-fleet-credits" style="font-size:11px;color:#a6bbcc;line-height:1.55;margin-top:8px" hidden></div>
</section>
<div class="vv2-diagnostics"><div class="vv2-monitor-row" style="font-size:12px;color:#a6bbcc;margin-top:10px;font-variant-numeric:tabular-nums"><label><input type="checkbox" id="vv2-monitor"> Performance monitor</label> <span id="vv2-stats" hidden></span></div>
<p id="vv2-tile-usage" style="font-size:12px;color:#a6bbcc;margin:12px 0 4px" title="Browser-local count of tile requests initiated by this map, including cached responses. Not a provider quota or billing count."></p>
<p class="vv2-credits" style="font-size:12px;color:#a6bbcc">Map data © <a href="https://www.openstreetmap.org/copyright" style="color:inherit">OpenStreetMap contributors</a> · <a style="color:inherit" href="https://openwaters.io/">Open Waters Seamap / Seascape</a> · Natural Earth · Crew information only</p></div></div></div>
<dialog style="color:white;background:#10273c;border:1px solid #54738e;border-radius:16px;max-width:520px"><form><h3>Update voyage</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,165px),1fr));gap:12px"></div><p></p><button>Save update</button> <button type="button">Cancel</button></form></dialog>`;
const screen=panel.querySelector('#vv2'),c=screen.querySelector('canvas'),g=c.getContext('2d'),[edit,upload,full,record]=panel.querySelectorAll('.vbar')[1].children;
// More room for the chart; leave a clean 28px bottom margin below the cards.
const MAP_HEIGHT=850,CARD_TOP=868,CARD_HEIGHT=184;
// Original Normand Maximus plan-view marker; embedded so the canvas stays exportable.
const maximusIcon=new Image();maximusIcon.src='data:image/webp;base64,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';
let vesselSprite=null;
function prepareVesselSprite(){
 if(vesselSprite||!maximusIcon.complete||!maximusIcon.naturalWidth)return vesselSprite;
 const height=188,beam=height*maximusIcon.naturalWidth/maximusIcon.naturalHeight,pad=12;
 const sprite=document.createElement('canvas');sprite.width=Math.ceil(beam+pad*2);sprite.height=height+pad*2;
 const ctx=sprite.getContext('2d'),left=(sprite.width-beam)/2;
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.filter='brightness(1.12) saturate(1.1)';
 ctx.shadowColor='#ffffff';ctx.shadowBlur=6;ctx.drawImage(maximusIcon,left,pad,beam,height);
 ctx.shadowColor='#122d4890';ctx.shadowBlur=4;ctx.shadowOffsetY=2;ctx.drawImage(maximusIcon,left,pad,beam,height);
 vesselSprite={canvas:sprite,height};return vesselSprite;
}
// Count normal map tile request attempts, not HTTP transfers or provider billing.
const usageOutput=panel.querySelector('#vv2-tile-usage'),USAGE_KEY='voyageview-v2-tile-usage-v1';
function localDay(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function readTileUsage(day,fallback){try{const data=JSON.parse(localStorage.getItem(USAGE_KEY)||'null');if(data?.day===day)return {day,openWaters:Number(data.openWaters)||0,versaTiles:Number(data.versaTiles)||0}}catch{}return fallback||{day,openWaters:0,versaTiles:0}}
let tileUsage=readTileUsage(localDay()),pendingTiles={openWaters:0,versaTiles:0},usageTimer=null;
function showTileUsage(){usageOutput.textContent='Map tile requests today · Open Waters '+tileUsage.openWaters.toLocaleString('en-GB')+' · VersaTiles '+tileUsage.versaTiles.toLocaleString('en-GB')+' (browser estimate)'}
function flushTileUsage(){
 if(usageTimer!==null){clearTimeout(usageTimer);usageTimer=null}
 const totals=readTileUsage(tileUsage.day,tileUsage);
 totals.openWaters+=pendingTiles.openWaters;totals.versaTiles+=pendingTiles.versaTiles;
 if(pendingTiles.openWaters||pendingTiles.versaTiles){try{localStorage.setItem(USAGE_KEY,JSON.stringify(totals))}catch{}}
 pendingTiles={openWaters:0,versaTiles:0};tileUsage=totals;
 const day=localDay();if(tileUsage.day!==day)tileUsage=readTileUsage(day);
 showTileUsage();
}
function trackTileRequest(url,type){
 if(type==='Tile'){
  let provider=null;
  try{const host=new URL(url,location.href).hostname;if(host==='tiles.openwaters.io')provider='openWaters';else if(host==='tiles.versatiles.org')provider='versaTiles'}catch{}
  if(provider){
   if(tileUsage.day!==localDay())flushTileUsage();
   pendingTiles[provider]++;if(monitor.checked)tilesStarted++;
   if(usageTimer===null)usageTimer=setTimeout(flushTileUsage,800);
  }
 }
 return {url};
}
showTileUsage();window.addEventListener('pagehide',flushTileUsage);
const recordProgress=panel.querySelector('#vv2-record-progress'),recordText=panel.querySelector('#vv2-record-text'),recordTime=panel.querySelector('#vv2-record-time'),recordBar=panel.querySelector('#vv2-record-bar');
const dialog=panel.querySelector('dialog'),form=dialog.querySelector('form');
const fields=['from','to','dateLT','timeLT','lat','lon','cog','sog','manualEta'];
const names=['Departure','Destination','Date LT','Time LT','Latitude','Longitude','Course °','Speed (kn)','Manual ETA LT (optional)'];
const formFields=form.querySelector('div');
const inputs=fields.map((id,i)=>{
 if(id==="lat"||id==="lon"){
  const root=document.createElement('div');
  formFields.append(root);
  return mountCoordinateField(root,id);
 }
 const label=document.createElement('label'),input=el[id].cloneNode();
 input.removeAttribute('id');
 input.required=id!=="manualEta";
 label.append(names[i],input);
 formFields.append(label);
 return input;
});
edit.onclick=()=>{
 inputs.forEach((input,i)=>{
  const id=fields[i];
  if(id==="lat"||id==="lon")input.write(state.data.position[id]);
  else input.value=id==="manualEta"&&!el.etaEnabled.checked?'':el[id].value;
 });
 form.querySelector('p').textContent=el.metricsEnabled.checked?'Manual distance overrides are active in Voyage Update Backup.':'';
 dialog.showModal();
};
form.querySelector('[type=button]').onclick=()=>dialog.close();
form.onsubmit=e=>{
 e.preventDefault();
 const lat=inputs[4].read(),lon=inputs[5].read();
 const course=inputs[6].valueAsNumber,speed=inputs[7].valueAsNumber;
 if(!Number.isFinite(lat)||!Number.isFinite(lon)||!Number.isFinite(course)||course<0||course>360||!Number.isFinite(speed)||speed<0){
  form.querySelector('p').textContent='Check coordinates, course and speed. Coordinate minutes must be below 60.';
  return;
 }
 voyageCoordinates.lat.write(lat);
 voyageCoordinates.lon.write(lon);
 fields.forEach((id,i)=>{if(id!=="lat"&&id!=="lon")el[id].value=inputs[i].value;});
 el.etaEnabled.checked=!!inputs[8].value;
 applyForm();
 dialog.close();
 refresh();
 if(mode===4){if(autoPaused)paused=false;startAutoCountdown();buttons();}
};
upload.onclick=()=>{el.rtzInput.value='';el.rtzInput.click()};
full.onclick=()=>screen.requestFullscreen();
const CAMERA_PREF_KEY='voyageview-v2-camera-v1';
let globeIntroTurns=1;
const GLOBE_TURN_DURATION=20,GLOBE_PERIOD=GLOBE_TURN_DURATION,DEFAULT_GLOBE_SPEED=0.5;
const STANDARD_TIMELINE=[[20,0],[32,1],[46,1],[57,2],[69,2],[77,1],[87,3],[95,3],[105,0],[109,0]];
// Allocate longer Super close approaches and departures independently.
const CAMERA_TIMELINES=[STANDARD_TIMELINE];
for(let mask=1;mask<4;mask++){
 const extra=[0,0,0,mask&1?11:0,0,mask&1?10:0,mask&2?12:0,0,mask&2?12:0,0];
 let added=0;
 CAMERA_TIMELINES.push(STANDARD_TIMELINE.map(([end,view],i)=>{added+=extra[i];return [end+added,view]}));
}
let CAMERA_TIMELINE=STANDARD_TIMELINE,AUTO_DURATION=STANDARD_TIMELINE.at(-1)[0];
const speedSelect=panel.querySelector('#vv2-camera-speed'),globeSpeedSelect=panel.querySelector('#vv2-globe-speed'),positionZoomSelect=panel.querySelector('#vv2-position-zoom'),destinationZoomSelect=panel.querySelector('#vv2-destination-zoom'),loopOutput=panel.querySelector('#vv2-auto-duration');
const allowedSpeed=[0.5,0.75,1,1.25,1.5],allowedGlobeSpeed=[0.25,...allowedSpeed],allowedZoom=[-1.5,-0.75,0,0.75,1.5,3.5];
let prefs={pace:1,globePace:DEFAULT_GLOBE_SPEED,positionZoom:0,destinationZoom:0};
try {
 const saved=JSON.parse(localStorage.getItem(CAMERA_PREF_KEY)||'null');
 if(saved){
  if(allowedSpeed.includes(saved.pace))prefs.pace=saved.pace;
  if(allowedGlobeSpeed.includes(saved.globePace))prefs.globePace=saved.globePace;
  // Migrate the former shared zoom to both settings without losing preferences.
  const legacy=allowedZoom.includes(saved.zoom)?saved.zoom:0;
  prefs.positionZoom=allowedZoom.includes(saved.positionZoom)?saved.positionZoom:legacy;
  prefs.destinationZoom=allowedZoom.includes(saved.destinationZoom)?saved.destinationZoom:legacy;
 }
}catch{}
const requestedZooms=()=>[prefs.positionZoom,prefs.destinationZoom];
let zoomEffective=requestedZooms(),zoomTween=null;
let map,ready=false,loading=false,msg='',raf,previous,seconds=0,mode=4,paused=false,routeRef,views,manualFlight=null;
// Auto stops after this many full rounds so the open tab does not keep the map
// rendering in the background. Opening the tab, Auto, Update voyage, Export
// Video and Resume after an automatic pause start a new countdown.
const AUTO_PAUSE_ROUNDS=5;
let autoPauseRound=0,autoPaused=false;
function startAutoCountdown(){autoPauseRound=Math.ceil(seconds/AUTO_DURATION-1e-9)+AUTO_PAUSE_ROUNDS;autoPaused=false}
let needsPaint=false,exporting=false,exportRun=null,lastPaint=0,lastCameraChange=-Infinity,depthDirty=true;
let fleetInView=null,globeBoost=1,globeEmptyFor=0,fleetClosingPainted=false;
function resetAdaptiveSpin(){fleetInView=null;globeBoost=1;globeEmptyFor=0}
let mapErrorSerial=0,mapRateLimitUntil=0,preparingMap=false;
const depthSelect=panel.querySelector('#vv2-depth');
try{
 const saved=localStorage.getItem('vv2.depth');
 if([...depthSelect.options].some(o=>o.value===saved))depthSelect.value=saved;
}catch{}
let depthModeApplied='',depthMoving=false;
function syncDepth(moving){
 const mode=depthSelect.value;
 const light=mode==='adaptive'&&moving&&!preparingMap;
 if(!ready||(mode===depthModeApplied&&light===depthMoving))return;
 const reduced=mode==='reduced';
 if(reduced!==(depthModeApplied==='reduced')){
  for(const [id,min] of [['contours-fine',reduced?20:10],['contours-harbour',reduced?5:0],['soundings',reduced?5:0]]){
   const filter=structuredClone(map.getFilter(id));
   filter.at(-1)[2]=min;
   map.setFilter(id,filter);
  }
 }
 for(const id of ['contours-coarse','contours-medium','contours-fine','contours-harbour','soundings']){
  const visible=mode!=='off'&&(!light||id==='contours-coarse'||id==='contours-medium');
  if((map.getLayoutProperty(id,'visibility')!=='none')!==visible)
   map.setLayoutProperty(id,'visibility',visible?'visible':'none');
 }
 depthModeApplied=mode;depthMoving=light;
 depthDirty=true;depthLabels=[];depthLast=-Infinity;needsPaint=true;map.triggerRepaint();
}
depthSelect.onchange=()=>{
 try{localStorage.setItem('vv2.depth',depthSelect.value)}catch{}
 syncDepth(performance.now()-lastCameraChange<450);
};
let routeSourceKey=null;
// Fleet snapshots are requested only by the operator. Example data are kept
// separate from authorized AIS data and can never be included in an export.
const FLEET_KEY='voyageview-v2-fleet-v1',FLEET_ENDPOINT_KEY='voyageview-v2-fleet-endpoint-v1',OW_AIS_COOLDOWN_KEY='voyageview-v2-openwaters-ais-cooldown-v1';
// Roster checked against Solstad's published fleet (2026-12-19), IMO
// identifiers from Gard vessel records or VesselFinder (Commander).
// Sources: https://www.solstad.com/the-fleet/ and:
// https://gard.no/vessels/62957/
// https://gard.no/vessels/55755/
// https://gard.no/vessels/57233/
// https://www.vesselfinder.com/pt/vessels/details/9349370
// https://gard.no/vessels/46958/
// https://gard.no/vessels/51393/
// https://gard.no/vessels/46109/
// https://gard.no/vessels/45715/
// https://gard.no/vessels/34962/
// https://gard.no/vessels/46917/
// https://gard.no/vessels/64194/
// https://gard.no/vessels/43026/
// https://gard.no/vessels/63188/
// https://gard.no/vessels/46961/
// https://gard.no/vessels/64394/
// https://gard.no/vessels/63251/
// https://gard.no/vessels/56298/
// https://gard.no/vessels/46955/
// https://gard.no/vessels/69512/
// https://gard.no/vessels/51392/
// https://gard.no/vessels/50606/
// https://gard.no/vessels/50128/
// https://gard.no/vessels/50924/
// https://gard.no/vessels/46307/
// https://gard.no/vessels/51102/
// https://gard.no/vessels/49263/
// https://gard.no/vessels/64779/
// https://gard.no/vessels/62018/
// https://gard.no/vessels/62466/
// https://gard.no/vessels/49807/
// https://gard.no/vessels/68277/
// https://gard.no/vessels/71841/
// https://gard.no/vessels/71842/
// https://gard.no/vessels/71843/
// https://gard.no/vessels/50415/
// https://gard.no/vessels/62684/
const SOLSTAD_ROSTER=[["Normand Australis",9502477],["Normand Baltic",9468190],["Normand Carioca",9573440],["Normand Commander",9349370],["Normand Cutter",9231535],["Normand Drott",9447964],["Normand Energy",9367009],["Normand Ferking",9361770],["Normand Flower",9249489],["Normand Fortress",9371218],["Normand Frontier",9687241],["Normand Installer",9328819],["Normand Jarstein",9686821],["Normand Mermaid",9249348],["Normand Navigator",9687356],["Normand Ocean",9678939],["Normand Pacific",9491977],["Normand Pioneer",9179751],["Normand Poseidon",9422330],["Normand Prosper",9447952],["Normand Ranger",9413432],["Normand Sagaris",9417828],["Normand Samson",9400497],["Normand Sapphire",9372169],["Normand Saracen",9417842],["Normand Scorpion",9417816],["Normand Sentinel",9707716],["Normand Sigma",9659062],["Normand Sirius",9659074],["Normand Subsea",9411551],["Normand Superior",9766877],["Normand Topazio",9274874],["Normand Turmalina",9329954],["Normand Turquesa",9329966],["Normand Valiant",9468580],["Normand Vision",9665530]];
const SOLSTAD_BY_NAME=new Map(SOLSTAD_ROSTER.map(([name,imo])=>[name.toUpperCase(),{name,imo}]));
const OW_AIS_URL='https://ais.openwaters.io/v1/vessels?q=Normand&kind=vessel&max_age=';
const FLEET_AGE_KEY='voyageview-v2-fleet-age-hours-v1',FLEET_AGE_OPTIONS=[12,24,48,72,168],HOUR_MS=3600000;
let fleetAgeHours=48,fleetExportTime=0;
let owAISController=null,owAISCooldown=0,fleetProgress='',fleetExportSource='',fleetExportCredits=[];
const fleetStatus=panel.querySelector('#vv2-fleet-status'),fleetGet=panel.querySelector('#vv2-get-ais'),fleetCancel=panel.querySelector('#vv2-cancel-ais'),fleetDemo=panel.querySelector('#vv2-preview-ais'),fleetClear=panel.querySelector('#vv2-clear-ais'),fleetGlobe=panel.querySelector('#vv2-fleet-globe'),fleetRecord=panel.querySelector('#vv2-fleet-record'),fleetSource=panel.querySelector('#vv2-fleet-source'),fleetURL=panel.querySelector('#vv2-fleet-url'),fleetFile=panel.querySelector('#vv2-fleet-file'),fleetImport=panel.querySelector('#vv2-fleet-import'),fleetCredits=panel.querySelector('#vv2-fleet-credits'),fleetAge=panel.querySelector('#vv2-fleet-age'),fleetListSummary=panel.querySelector('#vv2-fleet-list-summary'),fleetListRows=panel.querySelector('#vv2-fleet-list-rows');
let fleetSnapshot=null,fleetPreview=false,fleetBusy=false,fleetExport=null;
try{const savedAge=Number(localStorage.getItem(FLEET_AGE_KEY));if(FLEET_AGE_OPTIONS.includes(savedAge))fleetAgeHours=savedAge}catch{}
fleetAge.value=String(fleetAgeHours);
function fleetAgeOpacity(age){return age<=6*HOUR_MS?1:age<=24*HOUR_MS?.8:age<=48*HOUR_MS?.5:.35}
function fleetPositionLabel(v){return v.name}
function normalizeFleet(raw,now=Date.now()){
 const rows=Array.isArray(raw)?raw:raw?.vessels;
 if(!Array.isArray(rows)||rows.length>300)throw Error('Expected a fleet JSON array (maximum 300 vessels).');
 const byName=new Map();
 for(const r of rows){
  if(!r||typeof r.name!=='string')continue;
  const name=r.name.trim().replace(/\s+/g,' ').slice(0,50);
  const approved=SOLSTAD_BY_NAME.get(name.toUpperCase());
  if(!approved||Number(r.mmsi)===258987000||(r.imo&&Number(r.imo)!==approved.imo))continue;
  if(r.lat===null||r.lon===null||r.lat===''||r.lon==='')continue;
  const lat=Number(r.lat),lon=Number(r.lon),at=typeof r.timestamp==='string'?Date.parse(r.timestamp):NaN,cog=r.cog==null?NaN:Number(r.cog);
  if(!Number.isFinite(lat)||Math.abs(lat)>90||!Number.isFinite(lon)||Math.abs(lon)>180||!Number.isFinite(at)||at>now+300000)continue;
  const key=approved.name.toUpperCase(),v={name:approved.name,lat,lon,timestamp:new Date(at).toISOString(),cog:Number.isFinite(cog)&&cog>=0&&cog<360?cog:null};
  // Keep the reporting source alongside each cached AIS position.
  if(typeof r.source==='string'&&r.source.trim())v.source=r.source.trim().slice(0,150);
  if(typeof r.credit==='string'&&r.credit.trim())v.credit=r.credit.trim().slice(0,500);
  if(!byName.has(key)||Date.parse(byName.get(key).timestamp)<at)byName.set(key,v)
 }
 return [...byName.values()];
}
function recentFleet(snapshot,now=Date.now(),hours=fleetAgeHours){return (snapshot?.vessels||[]).filter(v=>now-Date.parse(v.timestamp)<=hours*HOUR_MS)}
function formatFleetTime(t){return new Date(t).toISOString().slice(0,16).replace('T',' ')+' UTC'}
function refreshFleetUI(){
 fleetGet.disabled=fleetBusy||exporting;fleetAge.disabled=fleetBusy||exporting;fleetCancel.hidden=!owAISController;fleetCancel.disabled=!owAISController||exporting;fleetDemo.textContent=fleetPreview?'Hide preview':'Preview fleet';fleetDemo.disabled=fleetBusy||exporting;fleetClear.disabled=fleetBusy||exporting;fleetImport.disabled=fleetBusy||exporting;fleetFile.disabled=fleetBusy||exporting;fleetRecord.disabled=fleetPreview||exporting;
 if(fleetBusy)fleetStatus.textContent=fleetProgress||'Fetching fleet snapshot…';
 else if(fleetPreview)fleetStatus.textContent='DEMO · simulated positions · excluded from video';
 else if(fleetSnapshot){const active=recentFleet(fleetSnapshot).length;fleetStatus.textContent=active+'/'+SOLSTAD_ROSTER.length+' reports · ≤'+fleetAgeHours+'h · '+(fleetSnapshot.source==='openwaters'?'Open Waters AIS · ':'')+formatFleetTime(fleetSnapshot.fetchedAt)}
 else fleetStatus.textContent='No AIS snapshot · Get Solstad AIS or preview';
 const current=recentFleet(fleetSnapshot),selectedNames=new Set(current.map(v=>v.name));
 fleetListSummary.textContent='Fetched vessels · '+(fleetSnapshot?.vessels.length||0)+' ('+current.length+' within age limit)';
 fleetListRows.textContent='';
 for(const v of [...(fleetSnapshot?.vessels||[])].sort((a,b)=>a.name.localeCompare(b.name))){const row=document.createElement('div'),age=Math.max(0,Date.now()-Date.parse(v.timestamp));row.textContent=v.name+' · '+(age<HOUR_MS?Math.floor(age/60000)+'m':Math.floor(age/HOUR_MS)+'h')+' ago'+(selectedNames.has(v.name)?'':' · outside age limit');fleetListRows.append(row)}
 const credits=!fleetPreview&&fleetSnapshot?.source==='openwaters'?getFleetCredits(current):[];
 fleetCredits.hidden=!credits.length;fleetCredits.textContent='';
 if(credits.length){
  // Render the provider's source credit with its official links, never raw HTML.
  for(const [i,line] of credits.entries()){
   if(i)fleetCredits.append(document.createElement('br'));
   for(const chunk of line.split(/(https?:\/\/[^\s)]+)/g)){
    if(/^https?:\/\//.test(chunk)){
     const a=document.createElement('a');a.textContent=chunk;a.href=chunk;a.target='_blank';a.rel='noopener';a.style.color='inherit';fleetCredits.append(a)
    }else fleetCredits.append(document.createTextNode(chunk))
   }
  }
  const link=document.createElement('a');link.textContent='Source licenses';link.href='https://openwaters.io/ais/faq/license/';link.target='_blank';link.rel='noopener';link.style.color='inherit';fleetCredits.append(document.createTextNode(' · '),link)
 }
}
function getFleetCredits(vessels){
 const base='Open Waters AIS (https://openwaters.io/ais/)';
 return [...new Set([base,...vessels.map(v=>String(v.credit||base).replace(/^Open Waters AIS \(https:\/\/openwaters\.io\/ais\/\)\.?\s*/, '').trim()).filter(Boolean)])];
}
function repaintFleet(restartAuto=false){syncFleetSpin(restartAuto);needsPaint=true;if(ready)map.triggerRepaint();refreshFleetUI()}
function acceptFleet(raw,source='import'){
 const vessels=normalizeFleet(raw);
 if(!vessels.length)throw Error('No valid Solstad vessel reports were returned (excluding Maximus).');
 fleetSnapshot={fetchedAt:Date.now(),vessels,source};fleetPreview=false;
 try{localStorage.setItem(FLEET_KEY,JSON.stringify(fleetSnapshot))}catch{}
 repaintFleet(true)
}
try{
 fleetURL.value=localStorage.getItem(FLEET_ENDPOINT_KEY)||'';
 const saved=JSON.parse(localStorage.getItem(FLEET_KEY)||'null');
 // Do not display or mix cached positions from the replaced Facha provider.
 if(saved&&saved.source!=='facha'&&Number.isFinite(saved.fetchedAt)&&saved.fetchedAt<=Date.now()+300000)fleetSnapshot={fetchedAt:saved.fetchedAt,vessels:normalizeFleet(saved.vessels),source:saved.source==='openwaters'?'openwaters':'import'};
 else if(saved?.source==='facha')localStorage.removeItem(FLEET_KEY)
}catch{}
const demoFleet=[
 ['Normand Jarstein',59.9,3.8,210],['Normand Sentinel',56.4,1.9,35],['Normand Navigator',53.6,4.0,95],['Normand Pacific',43.2,-9.6,190],['Normand Australis',-25.3,154.6,45],['Normand Carioca',-22.9,-41,120],['Normand Mermaid',7.0,-54.1,14],['Normand Frontier',-4.1,7.8,275],['Normand Ocean',-34.5,19.5,70],['Normand Commander',24.7,55.8,106],['Normand Sapphire',5.0,103.5,60],['Normand Drott',29.6,-89.2,125]
].map(([name,lat,lon,cog])=>({name,lat,lon,cog}));
fleetDemo.onclick=()=>{if(exporting||fleetBusy)return;fleetPreview=!fleetPreview;repaintFleet()};
fleetClear.onclick=()=>{if(exporting||fleetBusy)return;fleetPreview=false;fleetSnapshot=null;try{localStorage.removeItem(FLEET_KEY)}catch{}repaintFleet()};
fleetGlobe.onchange=()=>repaintFleet();fleetRecord.onchange=refreshFleetUI;
fleetAge.onchange=()=>{if(exporting||fleetBusy){fleetAge.value=String(fleetAgeHours);return}const hours=Number(fleetAge.value);if(!FLEET_AGE_OPTIONS.includes(hours))return;const wider=hours>fleetAgeHours;fleetAgeHours=hours;try{localStorage.setItem(FLEET_AGE_KEY,String(hours))}catch{}repaintFleet();if(wider&&!fleetPreview)fleetStatus.textContent+=' · Get Solstad AIS to refresh'};
fleetImport.onclick=()=>{if(!exporting&&!fleetBusy){fleetFile.value='';fleetFile.click()}};
fleetFile.onchange=async()=>{if(exporting||fleetBusy||!fleetFile.files?.[0])return;fleetBusy=true;refreshFleetUI();try{
 const file=fleetFile.files[0];if(file.size>1000000)throw Error('Fleet JSON is too large.');
 acceptFleet(JSON.parse(await file.text()))
 }catch(e){alert('AIS import: '+e.message)}finally{fleetBusy=false;refreshFleetUI()}};
function owAISBlockedUntil(){
 try{return Math.max(owAISCooldown,Number(localStorage.getItem(OW_AIS_COOLDOWN_KEY))||0)}catch{return owAISCooldown}
}
function registerOWAISLimit(response){
 const value=response?.headers?.get?.('Retry-After');
 const wait=value?(Number.isFinite(Number(value))?Number(value)*1000:Date.parse(value)-Date.now()):60000;
 owAISCooldown=Date.now()+Math.max(60000,Number.isFinite(wait)?wait:60000);
 try{localStorage.setItem(OW_AIS_COOLDOWN_KEY,String(owAISCooldown))}catch{}
 return 'Open Waters AIS rate limit · retry after '+formatFleetTime(owAISCooldown)
}
function parseOpenWatersFleet(raw,now=Date.now(),hours=fleetAgeHours){
 if(raw?.type!=='FeatureCollection'||!Array.isArray(raw.features)||raw.features.length>300)throw Error('Invalid Open Waters vessel snapshot.');
 const vessels=[];
 for(const f of raw.features){
  const props=f?.properties,coords=f?.geometry?.coordinates;
  if(f?.geometry?.type!=='Point'||!Array.isArray(coords)||coords.length<2||typeof props?.name!=='string')continue;
  if(typeof coords[0]!=='number'||typeof coords[1]!=='number'||props.kind&&props.kind!=='vessel')continue;
  const entry=SOLSTAD_BY_NAME.get(props.name.trim().replace(/\s+/g,' ').toUpperCase());
  // An exact roster name must match, and any reported IMO must agree.
  if(!entry||Number(props.imo)===9744518||Number(props.mmsi)===258987000||(props.imo&&Number(props.imo)!==entry.imo))continue;
  if(typeof props.seen!=='string'||now-Date.parse(props.seen)>hours*HOUR_MS)continue;
  if(typeof props.source!=='string'||!props.source.trim())continue;
  const source=props.source,credit=raw.attribution?.[source]||raw.attribution?.[source.split(':')[0]];
  if(typeof credit!=='string'||!credit.trim())continue; // do not display uncredited source data
  vessels.push({name:entry.name,lat:coords[1],lon:coords[0],timestamp:props.seen,cog:props.cog,source,credit})
 }
 return normalizeFleet(vessels,now)
}
async function fetchOpenWatersFleet(){
 if(exporting||fleetBusy)return;
 const blocked=owAISBlockedUntil();
 if(blocked>Date.now()){fleetStatus.textContent='Open Waters AIS rate limit · retry after '+formatFleetTime(blocked);return}
 const run=new AbortController();owAISController=run;fleetBusy=true;
 let error='',found=0;fleetProgress='Open Waters AIS · fetching fleet…';refreshFleetUI();
 const timeout=setTimeout(()=>run.abort(),15000);
 try{
  // Exactly one request for the entire name-prefix search. No polling.
  const response=await fetch(OW_AIS_URL+fleetAgeHours+'h',{signal:run.signal,credentials:'omit'});
  if(response.status===429)throw Error(registerOWAISLimit(response));
  if(!response.ok)throw Error('Open Waters AIS HTTP '+response.status);
  const raw=await response.json(),vessels=parseOpenWatersFleet(raw);
  found=vessels.length;
  if(!found)throw Error('No matching recent Solstad positions received');
  // Replace rather than mix locations from other providers. A valid snapshot
  // is kept only in the user's browser, not in GitHub or a public server.
  acceptFleet(vessels,'openwaters');
 }catch(e){error=e.name==='AbortError'?'AIS request stopped or timed out.':(e.message||'AIS request failed');if(/failed to fetch|networkerror|load failed/i.test(error))error='Open Waters unavailable or browser access blocked'}
 finally{
  clearTimeout(timeout);owAISController=null;fleetBusy=false;fleetProgress='';refreshFleetUI();
  fleetStatus.textContent=error?error+' · Previous snapshot retained.':'Open Waters AIS · '+found+'/'+SOLSTAD_ROSTER.length+' reports ≤'+fleetAgeHours+'h · '+formatFleetTime(fleetSnapshot.fetchedAt);
 }
}
fleetCancel.onclick=()=>owAISController?.abort();
fleetGet.onclick=async()=>{
 if(exporting||fleetBusy)return;
 if(!fleetURL.value.trim()){try{localStorage.removeItem(FLEET_ENDPOINT_KEY)}catch{}return fetchOpenWatersFleet()}
 let url;
 try{url=new URL(fleetURL.value.trim());if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw Error()}catch{fleetStatus.textContent='Enter an HTTPS endpoint without credentials, query parameters or fragments.';fleetSource.open=true;return}
 fleetBusy=true;refreshFleetUI();
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000);
 let error='';
 try{
  const response=await fetch(url.href,{signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'});
  if(!response.ok)throw Error(response.status===429?'Rate limit reached; wait before trying again.':'HTTP '+response.status);
  const body=await response.text();if(body.length>1000000)throw Error('Fleet response is too large.');
  acceptFleet(JSON.parse(body),'custom');
  try{localStorage.setItem(FLEET_ENDPOINT_KEY,url.href)}catch{}
 }catch(e){error=e.name==='AbortError'?'AIS request timed out.':(e.message||'AIS request failed.')}
 finally{clearTimeout(timeout);fleetBusy=false;refreshFleetUI();if(error)fleetStatus.textContent=error+' Previous snapshot retained.'}
};
refreshFleetUI();
const smoother=f=>{f=clamp(f,0,1);return f*f*f*(f*(f*6-15)+10)};
function saveCameraPrefs(){try{localStorage.setItem(CAMERA_PREF_KEY,JSON.stringify(prefs))}catch{}}
function desiredGlobeTurns(){
 const active=exporting?fleetExport:(!fleetPreview?recentFleet(fleetSnapshot):null);
 return active?.length?2:1;
}
function syncFleetSpin(restartAuto=false){
 const changed=desiredGlobeTurns()!==globeIntroTurns;
 if(!changed&&!restartAuto)return;
 resetAdaptiveSpin();selectCameraTimeline();updateCameraControls();
 if(mode===4){seconds=0;manualFlight=null;if(ready)transitionToGlobe()}
}
function selectCameraTimeline(){
 globeIntroTurns=desiredGlobeTurns();
 const base=CAMERA_TIMELINES[(prefs.positionZoom===3.5?1:0)+(prefs.destinationZoom===3.5?2:0)];
 // The Auto clock is in flyover-speed units. Scale only the intro so its
 // real duration is independent of the flyover speed, including in exports.
 const introShift=globeIntroTurns*GLOBE_TURN_DURATION*prefs.pace/prefs.globePace-base[0][0];
 const next=base.map(([end,view])=>[end+introShift,view]);
 if(next.every(([end,view],i)=>end===CAMERA_TIMELINE[i][0]&&view===CAMERA_TIMELINE[i][1]))return;
 // Keep the current phase and its progress when speeds or zoom change in Auto.
 if(mode===4){
  const t=seconds%AUTO_DURATION;
  let previousEnd=0,nextPrevious=0;
  for(let i=0;i<CAMERA_TIMELINE.length;i++){
   const end=CAMERA_TIMELINE[i][0],newEnd=next[i][0];
   if(t<=end){seconds=nextPrevious+(newEnd-nextPrevious)*clamp((t-previousEnd)/(end-previousEnd),0,1);break}
   previousEnd=end;nextPrevious=newEnd;
  }
 }
 CAMERA_TIMELINE=next;AUTO_DURATION=next.at(-1)[0];
}
function updateCameraControls(){
 speedSelect.value=String(prefs.pace);globeSpeedSelect.value=String(prefs.globePace);positionZoomSelect.value=String(prefs.positionZoom);destinationZoomSelect.value=String(prefs.destinationZoom);
 const duration=Math.round(AUTO_DURATION/prefs.pace),mins=Math.floor(duration/60),secs=duration%60;
 loopOutput.textContent='Auto loop · '+globeIntroTurns+(globeIntroTurns===1?' globe turn':' globe turns')+' · up to '+mins+'m '+String(secs).padStart(2,'0')+'s';
}
function updateZoomViews(){
 if(!views)return;
 // Super close adds two zoom levels beyond Extra close. Expand the upper
 // limit continuously during the existing zoom tween, retaining all other presets.
 const fit=views[1].zoom;
 for(const [index,base,offset] of [[2,6.25,1.25],[3,7,1.65]]){
  const effective=zoomEffective[index-2],maxZoom=10.4+Math.max(0,effective-1.5);
  views[index].zoom=clamp(Math.max(base,fit+offset)+effective,Math.min(maxZoom,fit+0.2),maxZoom);
 }
}
const radians=Math.PI/180;
function unitPoint(c){const lon=c.lng*radians,lat=c.lat*radians;return [Math.cos(lat)*Math.cos(lon),Math.cos(lat)*Math.sin(lon),Math.sin(lat)]}
function angularDistance(a,b){const u=unitPoint(a),v=unitPoint(b);return Math.acos(clamp(u[0]*v[0]+u[1]*v[1]+u[2]*v[2],-1,1))/radians}
function interpolateCenter(a,b,f){
 if(f<=0)return [a.lng,a.lat];if(f>=1)return [b.lng,b.lat];
 const u=unitPoint(a),v=unitPoint(b),omega=angularDistance(a,b)*radians;
 const denom=Math.sin(omega);
 if(Math.abs(denom)<0.00001)return [a.lng+shortLon(a.lng,b.lng)*f,a.lat+(b.lat-a.lat)*f];
 const A=Math.sin((1-f)*omega)/denom,B=Math.sin(f*omega)/denom,x=A*u[0]+B*v[0],y=A*u[1]+B*v[1],z=A*u[2]+B*v[2];
 return [Math.atan2(y,x)/radians,clamp(Math.atan2(z,Math.hypot(x,y))/radians,-85,85)]
}
// Pan, zoom and a small camera tilt share a continuous flight curve. A long
// transfer between two tight views gently pulls back before approaching again.
function flightPose(a,b,t){
 t=clamp(t,0,1);
 const p=maplibregl.LngLat.convert(a.center),q=maplibregl.LngLat.convert(b.center);
 const delta=b.zoom-a.zoom,offset=Math.min(0.35,Math.abs(delta)*0.14);
 const phase=t*(1-t);
 let pan=smoother(t+(delta>0?offset:delta<0?-offset:0)*phase),zoomT=smoother(t+(delta>0?-offset:delta<0?offset:0)*phase);
 // Reach the target geographic position before the final deep descent.
 // On departure, pull away first, avoiding fast lateral movement at high zoom.
 const deepIn=smoother(b.zoom-8)*smoother((delta-2)/0.7);
 const deepOut=smoother(a.zoom-8)*smoother((-delta-2)/0.7);
 if(deepIn>0){pan+=(smoother(t/0.55)-pan)*deepIn;zoomT+=(smoother((t-0.10)/0.90)-zoomT)*deepIn}
 else if(deepOut>0){pan+=(smoother((t-0.45)/0.55)-pan)*deepOut;zoomT+=(smoother(t/0.90)-zoomT)*deepOut}
 const f=smoother(t),distance=angularDistance(p,q),travelZoom=clamp(Math.log2(650/Math.max(distance,1)),2.43,10.4);
 const arc=Math.max(0,Math.min(a.zoom,b.zoom)-travelZoom-0.2)*Math.pow(Math.sin(Math.PI*f),2);
 const pitchTravel=Math.min(11,distance*0.45+Math.abs(delta)*1.25)*Math.pow(Math.sin(Math.PI*f),2);
 let zoom=Math.max(Math.min(a.zoom,b.zoom,2.43),a.zoom+delta*zoomT-arc);
 // Manually jumping between two highly zoomed views: climb, travel, descend.
 if(Math.min(a.zoom,b.zoom)>=8&&distance>0.5){
  const transfer=Math.min(a.zoom,b.zoom,travelZoom);
  zoom=a.zoom+(transfer-a.zoom)*smoother(t/0.42)+(b.zoom-transfer)*smoother((t-0.58)/0.42);
  pan=smoother((t-0.30)/0.40);
 }
 // Ease back to a steady overhead chart on the final approach.
 const pitch=(a.pitch||0)+((b.pitch||0)-(a.pitch||0))*f+pitchTravel*clamp((zoom-3.8)/1.5,0,1)*clamp((10.4-zoom)/2.4,0,1);
 return {center:interpolateCenter(p,q,pan),zoom,pitch}
}
function cameraDuration(from,target){
 const current=maplibregl.LngLat.convert(from.center),center=maplibregl.LngLat.convert(target.center);
 const distance=angularDistance(current,center),zoomDelta=Math.abs(target.zoom-from.zoom);
 if(Math.max(from.zoom,target.zoom)>=9){
  const travelZoom=clamp(Math.log2(650/Math.max(distance,1)),2.43,10.4);
  const travel=distance>0.5&&Math.min(from.zoom,target.zoom)>=8?Math.max(zoomDelta,from.zoom+target.zoom-2*Math.min(from.zoom,target.zoom,travelZoom)):zoomDelta;
  return clamp(5.2+1.65*travel+distance*0.035,6,25)
 }
 return clamp(3.6+0.88*zoomDelta+distance*0.025,4.2,12.5)
}
function actualPose(){return {center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch()}}
function beginFlight(target){
 if(!ready||!target||Date.now()<mapRateLimitUntil)return;
 map.stop();
 const from=actualPose(),to={...target,pitch:0};
 if(angularDistance(maplibregl.LngLat.convert(from.center),maplibregl.LngLat.convert(to.center))<0.015&&Math.abs(from.zoom-to.zoom)<0.015&&Math.abs(from.pitch)<0.1){manualFlight=null;jumpCamera(to);return}
 manualFlight={from,to,elapsed:0,duration:cameraDuration(from,to)};
}
function transitionToView(id){if(ready&&views&&id>=1&&id<=3)beginFlight(views[id])}
function transitionToGlobe(){if(ready&&views){seconds=0;beginFlight(views[0])}}
function changeZoom(changedView=0){
 // Preserve the phase and blend each target independently during Auto.
 selectCameraTimeline();
 const target=requestedZooms();
 if(mode===4){
  const distance=Math.max(...target.map((value,i)=>Math.abs(value-zoomEffective[i])));
  zoomTween={from:[...zoomEffective],to:target,elapsed:0,duration:distance>2?5:3};
 }else{
  zoomEffective=target;zoomTween=null;updateZoomViews();
  if((mode===2||mode===3)&&(!changedView||mode===changedView)){paused=false;transitionToView(mode);buttons()}
 }
}
speedSelect.onchange=()=>{if(exporting)return;const value=Number(speedSelect.value);if(!allowedSpeed.includes(value))return;prefs.pace=value;selectCameraTimeline();saveCameraPrefs();updateCameraControls()};
globeSpeedSelect.onchange=()=>{if(exporting)return;const value=Number(globeSpeedSelect.value);if(!allowedGlobeSpeed.includes(value))return;prefs.globePace=value;selectCameraTimeline();saveCameraPrefs();updateCameraControls()};
positionZoomSelect.onchange=()=>{prefs.positionZoom=Number(positionZoomSelect.value);saveCameraPrefs();changeZoom(2);updateCameraControls()};
destinationZoomSelect.onchange=()=>{prefs.destinationZoom=Number(destinationZoomSelect.value);saveCameraPrefs();changeZoom(3);updateCameraControls()};
panel.querySelector('#vv2-reset-camera').onclick=()=>{prefs={pace:1,globePace:DEFAULT_GLOBE_SPEED,positionZoom:0,destinationZoom:0};saveCameraPrefs();changeZoom();updateCameraControls()};
selectCameraTimeline();updateCameraControls();
const controls=['Globe','Full route','Current position','Destination','Auto','Pause'].map((name,i)=>{
 const b=document.createElement('button');b.textContent=name;screen.lastElementChild.append(b);
 b.onclick=()=>{
  if(i===5){paused=!paused;if(!paused&&autoPaused)startAutoCountdown()}
  else{
   mode=i;paused=false;seconds=0;manualFlight=null;resetAdaptiveSpin();if(i===4){selectCameraTimeline();updateCameraControls();startAutoCountdown()}
   zoomEffective=requestedZooms();zoomTween=null;updateZoomViews();
   if(ready){if(i>0&&i<4)transitionToView(i);else transitionToGlobe()}
  }
  buttons()
 };
 return b
});
function buttons(){controls.forEach((b,i)=>b.classList.toggle('sel',i===mode));controls[5].textContent=paused?'Resume':'Pause'}
function refresh(){
routeRef=state.data.route;if(!ready)return;
const pts=routePts(),d=state.data,pos=[d.position.lon,d.position.lat],bounds=new maplibregl.LngLatBounds();
let lastLon=pts[0]?.[1]??pos[0];
for(const [lat,lon] of pts){lastLon+=shortLon(lastLon,lon);bounds.extend([lastLon,lat])}
bounds.extend([lastLon+shortLon(lastLon,pos[0]),pos[1]]);
const fit=map.cameraForBounds(bounds,{padding:{top:112,bottom:112,left:180,right:110},maxZoom:7,bearing:0,pitch:0})||{center:pos,zoom:3};
views=[{center:[maplibregl.LngLat.convert(fit.center).lng,12],zoom:2.46},fit,{center:pos,zoom:6.25},{center:pts.length?[...pts.at(-1)].reverse():pos,zoom:7}];
updateZoomViews();
const parts=pts.length>1?splitRoute():{sailed:[],remaining:[]};
// Avoid re-indexing identical GeoJSON in workers on replay/export.
const sourceKey=JSON.stringify([parts,pts[0],pts.at(-1),d.from,d.to]);
if(sourceKey!==routeSourceKey){
for(const id of ['sailed','remaining'])map.getSource(id).setData({type:'FeatureCollection',features:parts[id].length<2?[]:[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:parts[id].map(([a,b])=>[b,a])}}]});
map.getSource('ports').setData({type:'FeatureCollection',features:pts.length?[{type:'Feature',properties:{name:d.from,kind:'departure'},geometry:{type:'Point',coordinates:[pts[0][1],pts[0][0]]}},{type:'Feature',properties:{name:d.to,kind:'arrival'},geometry:{type:'Point',coordinates:[pts.at(-1)[1],pts.at(-1)[0]]}}]:[]});
 routeSourceKey=sourceKey;
}
if(mode>0&&mode<4)transitionToView(mode);
needsPaint=true;depthDirty=true;map.triggerRepaint();
}
function init(){
if(map||loading)return;loading=true;msg='Loading chart…';
if(!window.maplibregl){const js=document.createElement('script');js.src='https://unpkg.com/maplibre-gl@5.6.1/dist/maplibre-gl.js';js.onload=build;js.onerror=()=>{loading=false;msg='Map unavailable · reconnect and reopen tab'};document.head.append(js)}else build()
}
function build(){
try{
const container=document.createElement('div');container.style.cssText='position:fixed;left:-5000px;top:0;width:1330px;height:'+MAP_HEIGHT+'px;pointer-events:none';document.body.append(container);
const src=(name,minzoom,maxzoom=14)=>({type:'vector',tiles:['https://tiles.openwaters.io/'+name+'/{z}/{x}/{y}.pbf'],minzoom,maxzoom});
const empty=()=>({type:'geojson',data:{type:'FeatureCollection',features:[]}});
const halo={'text-halo-color':'rgba(250,254,255,0.93)','text-halo-width':1.4,'text-halo-blur':0.5};
const placeName=['coalesce',['get','name_en'],''];
// Natural Earth 1:10m marine areas, English names and representative interior label points.
const englishMarine=[["Black Sea",31.3008,43.46,1],["Philippine Sea",133.0542,17.8682,1],["Great Barrier Reef",151.9224,-21.6806,4],["Tasman Sea",159.6647,-39.7455,1],["Bay of Bengal",86.4399,12.4622,1],["South China Sea",114.7157,14.0962,1],["Arabian Sea",63.3928,13.3304,1],["Beaufort Sea",-135.2167,71.9616,1],["Caribbean Sea",-78.64,13.7331,1],["Gulf of Mexico",-92.5016,25.194,1],["Labrador Sea",-52.6712,56.6802,1],["Hudson Bay",-87.2134,59.7286,1],["Caspian Sea",51.2567,38.6756,1],["Baffin Bay",-67.8835,73.4903,1],["Gulf of Alaska",-145.6527,58.5292,1],["Red Sea",40.4152,17.3687,1],["Sea of Okhotsk",149.1884,54.9356,1],["Weddell Sea",-42.2051,-74.5615,1],["Persian Gulf",53.0879,25.49,1],["Celebes Sea",122.7769,3.6645,2],["Sulu Sea",119.7435,7.6886,2],["Norwegian Sea",0.5793,67.2918,2],["Greenland Sea",-3.2391,77.3674,2],["Banda Sea",125.3223,-5.607,2],["Luzon Strait",120.8712,22.0861,2],["Bay of Biscay",-4.2367,45.4801,2],["Mozambique Channel",39.4084,-21.1912,2],["Gulf of Guinea",1.0615,3.801,2],["Scotia Sea",-54.8101,-61.1561,2],["Baltic Sea",18.9789,55.8897,2],["Barents Sea",38.2663,75.1595,2],["North Sea",3.2455,56.0981,2],["Bristol Channel",-5.3024,51.1629,4],["Sea of the Hebrides",-7.0628,56.1126,4],["Irish Sea",-5.3714,52.4756,2],["Java Sea",109.6319,-4.8541,2],["Andaman Sea",95.4713,9.991,2],["Yellow Sea",123.2664,34.7621,2],["East China Sea",125.9851,29.8288,2],["Chukchi Sea",-171.8074,69.2299,2],["Bay of Campeche",-94.0477,19.6161,2],["Arafura Sea",135.1972,-9.3064,2],["Timor Sea",127.5627,-11.1566,2],["Gulf of Thailand",102.2167,9.0043,2],["Laccadive Sea",75.3456,5.7051,2],["Bellingshausen Sea",-80.8151,-71.6204,2],["Amundsen Sea",-106.5907,-74.1625,2],["Davis Strait",-57.9037,63.0408,2],["Kara Sea",80.4952,77.5557,2],["Laptev Sea",122.46,75.8469,2],["Drake Passage",-63.9903,-64.539,2],["Great Australian Bight",130.4141,-35.1102,3],["Gulf of Aden",49.5421,12.8916,3],["Gulf of Oman",59.5714,24.3128,3],["Tyrrhenian Sea",11.9284,39.7861,3],["White Sea",42.5196,67.9133,3],["Sea of Azov",36.664,46.0605,5],["James Bay",-80.5753,53.933,3],["Gulf of Carpentaria",139.1301,-14.3304,3],["Gulf of California",-109.1036,24.5725,3],["Hudson Strait",-67.9478,61.3705,3],["Gulf of Finland",27.1416,59.9801,4],["English Channel",-3.8862,49.5009,3],["Gulf of Honduras",-87.9913,16.3045,3],["Gulf of Lion",4.0428,43.0236,4],["Gulf of Bothnia",19.3824,61.3282,3],["Adriatic Sea",15.0167,43.0888,3],["Florida Strait",-79.2675,25.5195,4],["Bay of Plenty",176.8575,-37.504,4],["Northwest Passage",-102.4483,74.4213,4],["Queen Charlotte Sound",-129.0727,51.7616,7],["Ionian Sea",18.505,38.0027,4],["Gulf of Saint Lawrence",-62.9118,48.164,4],["Molucca Sea",125.6566,-0.329,4],["Bismarck Sea",148.14,-3.8218,4],["Solomon Sea",153.1547,-7.0839,4],["Gulf of Tonkin",107.3626,19.4001,4],["Bay of Fundy",-66.4715,44.7375,4],["Río de la Plata",-56.5086,-35.4124,4],["Strait of Malacca",98.5844,6.0991,4],["Singapore Strait",104.2361,1.2486,4],["Makassar Strait",117.5621,-3.2177,4],["Ceram Sea",131.1665,-2.441,4],["Seto Inland Sea",134.4715,34.4959,4],["Taiwan Strait",119.4269,24.1979,4],["Tikahtnu Inlet",-153.1663,59.3245,4],["Bristol Bay",-160.0628,57.6451,4],["Melville Bay",-60.7914,75.4671,4],["Gulf of Maine",-68.3376,43.4059,4],["Chesapeake Bay",-76.0186,37.8282,4],["Strait of Gibraltar",-5.9197,35.7832,4],["San Jorge Gulf",-66.666,-46.1646,4],["Balearic Sea",1.9072,40.3938,4],["Aegean Sea",24.4077,39.3399,4],["Gulf of Mannar",78.9557,8.4359,4],["Shelikhov Gulf",157.6784,59.8367,4],["Bohai Sea",119.9146,38.6034,4],["Gulf of Kutch",69.329,22.5782,4],["Gulf of Panama",-79.1554,8.2028,4],["Amundsen Gulf",-120.6239,70.5661,4],["Viscount Melville Sound",-110.4131,73.7988,4],["Ungava Bay",-67.3491,59.4994,4],["Great Barrier Reef",142.924,-10.138,4],["Yucatán Channel",-86.9853,21.533,5],["Bering Sea",-172.7608,56.5339,2],["East Siberian Sea",157.9135,73.5995,5],["Lincoln Sea",-57.1211,82.7448,5],["Bass Strait",145.4277,-39.7983,5],["Franklin Bay",-125.4237,69.465,7],["Dixon Entrance",-132.3751,54.4036,5],["M'Clure Strait",-119.8869,74.9962,5],["Boca Grande",-60.8189,8.87,5],["Marajó Bay",-49.0888,-1.686,7],["San Matías Gulf",-64.3053,-41.5486,5],["Gulf of Corcovado",-73.4496,-43.6309,5],["Wrigley Gulf",-129.6096,-74.226,5],["Sulzberger Bay",-152.5826,-76.9753,5],["Ronne Entrance",-74.721,-72.3335,5],["Bransfield Strait",-56.1779,-62.3385,5],["McMurdo Sound",166.0641,-75.5451,5],["Baía de São Marcos",-43.9411,-2.3899,7],["Cumberland Sound",-66.1131,65.3976,5],["Frobisher Bay",-66.1757,62.7192,5],["Disko Bay",-52.1789,69.0597,5],["Hamilton Inlet",-59.7288,53.6794,7],["Storfjorden",19.8336,77.7997,5],["Vestfjorden",13.8375,67.6832,5],["Skagerrak",9.7335,58.1567,5],["Kara Strait",57.5927,70.7302,7],["Vilkitsky Strait",101.7109,77.8061,5],["Sognefjord",5.0926,61.1248,7],["Trondheimsfjord",9.3086,63.6831,7],["Kattegat",11.3221,56.9718,5],["Gulf of Khambhat",72.2801,20.6495,5],["Palk Strait",79.5213,9.6524,7],["Kronotsky Gulf",160.4066,53.9726,5],["Uda Gulf",137.5282,55.5687,5],["Uchiura Bay",142.0614,41.7816,5],["Tsugaru Strait",140.597,41.4174,7],["Strait of Tartary",141.5394,52.9393,7],["Shark Bay",113.6502,-25.422,5],["Gulf of Gabès",10.5956,34.185,5],["Mackenzie Bay",-136.7913,69.2856,5],["Norton Sound",-163.377,63.8547,5],["Kotzebue Sound",-162.8546,66.4385,5],["Gulf of Boothia",-87.1349,69.3805,5],["Kane Basin",-68.6899,79.6589,5],["Foxe Basin",-80.21,65.8723,5],["Gulf of Tehuantepec",-94.7464,15.865,5],["Gulf of Guayaquil",-80.5619,-3.095,5],["Gulf of Masirah",58.1719,20.097,5],["Yana Bay",137.4414,72.9608,5],["Dmitry Laptev Strait",142.3675,72.9849,7],["La Pérouse Strait",141.8544,45.4429,5],["East Korea Bay",127.9234,39.3744,5],["Qiongzhou Strait",110.4818,20.1883,7],["Cook Strait",174.4461,-41.4862,7],["Torres Strait",142.3038,-9.8998,5],["Geographe Bay",115.3773,-31.9256,5],["Gulf of Papua",144.5713,-8.3067,5],["Olenyok Gulf",121.8424,73.2471,5],["Gulf of Riga",23.4064,57.9071,5],["Wadden Sea",5.1083,53.1481,7],["Gulf of Sidra",19.0618,31.2265,5],["Sea of Crete",24.0902,36.3579,5],["Ligurian Sea",8.9505,43.8563,5],["Alboran Sea",-3.8525,36.0104,7],["Bight of Benin",4.1272,5.7146,5],["Bight of Biafra",8.2692,4.045,5],["Strait of Belle Isle",-55.7869,51.7767,7],["Prince William Sound",-147.1722,60.6461,7],["Strait of Magellan",-69.0553,-52.4496,6],["Bahía Blanca",-61.9984,-39.1359,5],["Gulf of Penas",-74.8932,-47.194,5],["Bahía Grande",-68.6164,-50.8057,5],["Marguerite Bay",-68.7197,-68.651,5],["Prydz Bay",72.6918,-68.8731,5],["Vincennes Bay",109.2896,-66.4704,5],["Porpoise Bay",128.5219,-66.7147,5],["Davis Sea",95.1367,-64.7211,5],["Lützow-Holm Bay",37.6706,-69.2266,5],["Antongil Bay",49.9,-15.9543,7],["Hangzhouwan",121.5829,30.503,5],["Karaginsky Gulf",162.9802,58.2729,5],["Kamchatka Gulf",162.4601,55.9041,5],["Bosporus",29.0161,41.0338,5],["Bab-el-Mandeb",43.4053,12.9665,7],["Gulf St Vincent",136.8458,-34.4329,5],["Gulf of Urabá",-76.9624,8.4148,7],["Maputo Bay",32.8115,-25.6161,5],["St. Helena Bay",18.2986,-32.5678,5],["Boknafjord",5.7152,59.1805,5],["Joseph Bonaparte Gulf",128.8182,-14.2499,5],["Gulf of Martaban",96.9122,15.978,5],["Sakhalin Gulf",141.5288,53.8325,5],["Scoresby Sound",-24.6715,70.5457,5],["Saint Lawrence River",-65.7562,49.7547,6],["Chaunskaya Bay",169.818,69.3379,6],["Khatanga Gulf",110.8327,74.2505,6],["Garabogazköl",53.4983,41.3256,6],["Gulf of Suez",33.8229,27.6936,6],["Gulf of Ob",73.0177,67.1639,6],["Yenisei Gulf",81.5484,72.085,6],["Dardanelles",26.2794,40.0571,7],["Sea of Marmara",28.3279,40.7277,6],["Gulf of Aqaba",34.6072,28.4139,7],["Lake Maracaibo",-71.5667,9.7558,6],["Denmark Strait",-25.4009,66.2722,6],["Massachusetts Bay",-70.3181,41.901,7],["Delaware Bay",-75.134,39.0454,7],["Long Island Sound",-72.7819,41.1227,7],["Albemarle Sound",-76.0054,36.0869,7],["Pamlico Sound",-76.2996,35.1589,7],["Smith Sound",-127.9803,51.7905,8],["Queen Charlotte Strait",-126.798,50.7259,8],["Baird Inlet",-163.6733,60.7321,8],["Husky Lakes",-133.0032,68.9237,8],["Lake Pontchartrain",-90.1501,30.2026,8],["Szczecin Lagoon",14.4337,53.7669,8],["Darnley Bay",-123.8112,69.5346,7],["Prince of Wales Strait",-119.6771,71.8978,7],["Minto Inlet",-117.8816,71.274,8],["Richard Collinson Inlet",-113.8464,72.77,8],["Prince Albert Sound",-116.6271,70.3941,7],["Liddon Gulf",-114.1307,74.9538,7],["Wynniatt Bay",-110.8224,72.6922,8],["Hadley Bay",-107.8278,71.901,7],["Bathurst Inlet",-107.6577,67.1089,8],["Goldsmith Channel",-106.6549,73.3325,8],["Sherman Basin",-97.6476,67.8112,8],["Wager Bay",-88.8522,65.4888,8],["Fury and Hecla Strait",-83.1892,69.8453,7],["Jones Sound",-86.3146,75.9656,6],["Eclipse Sound",-79.1061,72.5728,7],["Hall Basin",-62.6416,81.5698,7],["Uummannaq fjord",-52.7841,70.9598,7],["Peacock Sound",-101.1473,-72.6087,7],["George VI Sound",-68.2568,-72.556,7],["Seno Skyring",-72.5996,-52.6642,8],["Seno Otway",-71.6688,-53.0559,8],["Inútil Bay",-70.2299,-53.5772,8],["Patos Lagoon",-51.7354,-31.5032,7],["Amazon",-51.0081,-0.5376,4],["Bras d'Or Lake",-60.8121,45.8479,9],["Kaliningrad",20.9683,55.0409,8],["Matochkin Strait",55.9215,73.3062,8],["Lake Mogotoyevo",144.932,72.3236,8],["Guba Gusinaya",145.7415,71.8417,8],["Bali Sea",115.9392,-7.669,7],["Davao Gulf",125.7372,6.7568,7],["Halmahera Sea",128.9903,-0.549,7],["Bali Strait",114.7638,-8.5928,9],["Gulf of Tomini",120.909,-0.3407,7],["Flores Sea",119.5252,-7.3668,7],["Sibuyan Sea",122.4625,12.854,7],["Dampier Strait",131.1205,-0.6212,8],["Buli Bay",128.9985,0.7727,7],["Kao Bay",128.3139,1.7652,8],["Bohol Sea",124.0099,9.0635,7],["Surigao Strait",125.3642,10.1757,9],["Ragay Gulf",122.9095,13.3471,9],["Samar Sea",124.3141,11.9194,8],["Tayabas Bay",121.5453,13.4615,8],["Leyte Gulf",125.3593,10.8446,9],["Visayan Sea",123.6236,11.4941,8],["Savu Sea",122.4368,-9.7861,7],["Hecate Strait",-131.1184,54.4249,7],["Cordova Bay",-132.4606,54.8029,8],["Murchison Sound",-70.5891,77.4067,7],["Robeson Channel",-60.7771,82.1066,8],["Kennedy Channel",-66.2003,80.8643,7],["Canal Perigoso",-49.6795,0.1101,9],["Canal do Sul",-50.5432,-0.0844,8],["Canal do Norte",-50.2545,0.6956,9],["Øresund",12.6727,55.5187,7],["Bay of Mecklenburg",11.7461,54.3998,7],["Sargasso Sea",-58.4212,27.6072,2],["San Francisco Bay",-122.3866,38.0608,7],["Monterey Bay",-121.9227,36.8091,7],["Yangtze",121.7937,31.3513,4],["Columbia River",-123.7196,46.238,4],["Salish Sea",-123.5265,49.1695,6],["Gulf of Anadyr",-177.5349,64.2096,6],["Mediterranean Sea",16.4396,34.3807,1],["Ross Sea",-167.4343,-75.0295,1],["Coral Sea",156.7943,-18.5014,1],["Sea of Japan",133.6499,39.5338,1],["Korea Strait",128.1185,33.6873,4]];
const globeNames=[
 ['NORTH AMERICA',-102,45,'land'],['SOUTH AMERICA',-60,-18,'land'],['EUROPE',17,53,'land'],['AFRICA',20,8,'land'],['ASIA',91,49,'land'],['AUSTRALIA',135,-25,'land'],
 ['NORTH ATLANTIC OCEAN',-40,31,'sea'],['SOUTH ATLANTIC OCEAN',-17,-27,'sea'],['NORTH PACIFIC OCEAN',-153,29,'sea'],['SOUTH PACIFIC OCEAN',-132,-29,'sea'],['INDIAN OCEAN',78,-27,'sea'],['ARCTIC OCEAN',30,79,'sea'],['SOUTHERN OCEAN',3,-61,'sea']
];
const country=(id,minzoom,filter,size)=>({id,type:'symbol',source:'places','source-layer':'boundary_labels',minzoom,filter:['all',['in',['get','admin_level'],['literal',[2,'2']]],['!=',['get','maritime'],true],['!',['in','Territorial Waters',placeName]],['!',['in','Exclusive Economic Zone',placeName]],filter],layout:{'text-field':placeName,'text-font':['Noto Sans Medium'],'text-size':size,'text-transform':'uppercase','text-letter-spacing':0.11,'text-padding':12,'text-max-width':10},paint:{...halo,'text-color':'#536b73'}});
const city=(id,minzoom,kinds,size)=>({id,type:'symbol',source:'places','source-layer':'place_labels',minzoom,filter:['in',['get','kind'],['literal',kinds]],layout:{'text-field':placeName,'text-font':['Noto Sans Regular'],'text-size':size,'text-padding':10,'symbol-sort-key':['-', ['to-number',['get','population'],0]],'text-max-width':9},paint:{...halo,'text-color':'#334f61'}});
const metric=['any',['!', ['has','sys']],['==',['get','sys'],'m']];
// Feature filters below avoid non-metric labels. Zoom-dependent thinning is done with
// separate layers, since feature filters cannot use zoom interpolation.
const contourBand=(id,minzoom,maxzoom,minDepth)=>({id,type:'line',source:'depth','source-layer':'contours',minzoom,maxzoom,filter:['all',metric,['<=',['get','depth_m'],0],['>=',['get','depth_abs_m'],minDepth]],paint:{'line-color':'#528bb0','line-opacity':0.32,'line-width':0.8}});
map=new maplibregl.Map({container,interactive:false,attributionControl:false,pixelRatio:1,maxTileCacheZoomLevels:8,maxTileCacheSize:160,transformRequest:trackTileRequest,canvasContextAttributes:{preserveDrawingBuffer:false},style:{version:8,
glyphs:'https://tiles.openwaters.io/fonts/{fontstack}/{range}.pbf',
sky:{'sky-color':'#eff9ff','horizon-color':'#c4e6f4','fog-color':'#eaf6ff','atmosphere-blend':['interpolate',['linear'],['zoom'],0,0.62,4,0.22,6,0]},
sources:{
 land:src('seamap',0),
 depth:src('seascape',4,15),
 relief:{type:'raster-dem',tiles:['https://tiles.openwaters.io/seascape/{z}/{x}/{y}.webp'],minzoom:0,maxzoom:7,tileSize:512,encoding:'terrarium'},
 places:{type:'vector',tiles:['https://tiles.versatiles.org/tiles/osm/{z}/{x}/{y}'],minzoom:0,maxzoom:14},
 globeNames:{type:'geojson',data:{type:'FeatureCollection',features:globeNames.map(([name,lon,lat,kind])=>({type:'Feature',properties:{name,kind},geometry:{type:'Point',coordinates:[lon,lat]}}))}},
 englishMarine:{type:'geojson',data:{type:'FeatureCollection',features:englishMarine.map(([name,lon,lat,rank])=>({type:'Feature',properties:{name,rank},geometry:{type:'Point',coordinates:[lon,lat]}}))}},
 sailed:empty(),remaining:empty(),ports:empty()
},layers:[
{id:'ocean',type:'background',paint:{'background-color':'#b4dff4'}},
{id:'relief',type:'color-relief',source:'relief',paint:{'color-relief-color':['interpolate',['linear'],['elevation'],-11000,'#4e8fb8',-6000,'#73afd1',-4000,'#94c6e0',-2000,'#b3d9ee',-500,'#c7eaf6',-100,'#e1f4f9',0,'#ebf7fa',1,'#e5e6cf',800,'#cdd9b9',2500,'#ded4ba',5000,'#f1e7d8',9000,'#f4f1e8'],'color-relief-opacity':0.93}},
{id:'depth',type:'fill',source:'depth','source-layer':'depare',minzoom:4,filter:metric,layout:{'fill-sort-key':['to-number',['get','rank'],0]},paint:{'fill-color':['interpolate',['linear'],['to-number',['get','drval1'],0],0,'#e7f8fb',50,'#d7eff8',200,'#c3e3f2',1000,'#b5d9ec',4000,'#95c5e1',8000,'#7eb4d7'],'fill-opacity':0.52}},
contourBand('contours-coarse',4,6,500),contourBand('contours-medium',6,8,100),contourBand('contours-fine',8,10,10),contourBand('contours-harbour',10,24,0),
{id:'land',type:'fill',source:'land','source-layer':'land',paint:{'fill-color':'#f6edd8','fill-opacity':0.72,'fill-outline-color':'#83a8ab'}},
{id:'borders',type:'line',source:'places','source-layer':'boundaries',minzoom:2,filter:['all',['in',['get','admin_level'],['literal',[2,'2']]],['!=',['get','maritime'],true],['!=',['get','coastline'],true]],paint:{'line-color':'#9bafa6','line-width':['interpolate',['linear'],['zoom'],2,0.45,7,1.05],'line-opacity':0.65}},
...['remaining','sailed'].map(id=>({id:id+'-halo',type:'line',source:id,layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':9,'line-color':'#ffffff','line-opacity':0.78,...(id==='remaining'?{'line-dasharray':[2,2]}:{})}})),
...['remaining','sailed'].map((id,i)=>({id,type:'line',source:id,layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':5.5,'line-color':i?'#ed8726':'#087baf',...(i?{}:{'line-dasharray':[2,2]})}})),
{id:'global-land-labels',type:'symbol',source:'globeNames',maxzoom:3.35,filter:['==',['get','kind'],'land'],layout:{'text-field':['get','name'],'text-font':['Noto Sans Medium'],'text-size':18,'text-letter-spacing':0.12,'text-padding':8,'text-max-width':8},paint:{...halo,'text-color':'#53646b','text-opacity':['interpolate',['linear'],['zoom'],3,1,3.35,0]}},
{id:'global-water-labels',type:'symbol',source:'globeNames',maxzoom:5.7,filter:['==',['get','kind'],'sea'],layout:{'text-field':['get','name'],'text-font':['Noto Sans Medium Italic'],'text-size':16,'text-letter-spacing':0.17,'text-max-width':6,'text-padding':12},paint:{...halo,'text-color':'#307694','text-halo-width':0.6,'text-opacity':['interpolate',['linear'],['zoom'],5.15,1,5.7,0]}},
country('country-large',3.1,['>=',['get','way_area'],90000000],17),
country('country-medium',3.8,['all',['>=',['get','way_area'],10000000],['<',['get','way_area'],90000000]],15),
country('country-small',5,['<',['get','way_area'],10000000],13),
...[[3.0,8.5,1,1,19],[3.6,9,2,2,17],[4.4,10,3,3,16],[5.0,11,4,5,16],[6.3,12,6,7,15],[7.5,14,8,15,14]].map(([minzoom,maxzoom,low,high,size],i)=>({id:i===0?'sea-names':'sea-names-'+i,type:'symbol',source:'englishMarine',minzoom,maxzoom,filter:['all',['>=',['get','rank'],low],['<=',['get','rank'],high]],layout:{'text-field':['get','name'],'text-font':['Noto Sans Medium Italic'],'text-size':size,'text-letter-spacing':0.09,'text-max-width':10,'text-padding':15,'symbol-sort-key':['get','rank']},paint:{...halo,'text-color':'#367c99','text-halo-width':0.9}})),
city('capitals',4.4,['capital','state_capital'],16),city('cities',5.5,['city'],15),city('towns',8,['town','island'],14),
{id:'soundings',type:'symbol',source:'depth','source-layer':'soundings',minzoom:7.5,filter:['all',['has','depth_m'],['>=',['get','depth_m'],0]],layout:{'text-field':['to-string',['/', ['round',['*',['get','depth_m'],10]],10]],'text-font':['Noto Sans Medium Italic'],'text-size':14,'text-padding':15,'symbol-sort-key':['case',['==',['get','prime'],1],-1000000,['get','depth_m']]},paint:{...halo,'text-color':'#356d8b'}},
{id:'port-points',type:'circle',source:'ports',minzoom:2.6,paint:{'circle-radius':8,'circle-color':['match',['get','kind'],'departure','#ed8726','#087baf'],'circle-stroke-color':'white','circle-stroke-width':3}},
{id:'port-labels',type:'symbol',source:'ports',minzoom:2.6,layout:{'text-field':['get','name'],'text-size':19,'text-font':['Noto Sans Medium'],'text-offset':[0,-0.75],'text-anchor':'bottom','text-allow-overlap':true,'text-padding':12,'text-max-width':12},paint:{'text-color':'#102f46','text-halo-color':'#ffffff','text-halo-width':2,'text-halo-blur':0.4}}
]}});
map.on('render',renderChartFrame);
map.on('sourcedata',e=>{if(['depth','places','land'].includes(e.sourceId))depthDirty=true});
map.on('error',e=>{
 const err=e.error||e;mapErrorSerial++;console.warn('VoyageView 2.0 chart:',err?.message||err);
 if(Number(err?.status)===429||/\b429\b|too many requests/i.test(err?.message||'')){
  // Do not automatically retry or move to new chart views during a rate limit.
  const header=err?.response?.headers?.get?.('Retry-After'),delay=header?(Number.isFinite(Number(header))?Number(header)*1000:Date.parse(header)-Date.now()):0;
  mapRateLimitUntil=Math.max(mapRateLimitUntil,Date.now()+Math.max(60000,Number.isFinite(delay)?delay:0));
  paused=true;manualFlight=null;buttons();msg='Map provider rate limit · wait before retrying';
 }else if(Date.now()>=mapRateLimitUntil)msg='Chart data incomplete · check connection';
 needsPaint=true;map.triggerRepaint()
});
map.once('style.load',()=>{map.setProjection({type:'globe'});ready=true;syncDepth(false);msg='';refresh()});
}catch(e){msg='Chart unavailable · check WebGL';loading=false}
}
function jumpCamera(v){
 if(Date.now()<mapRateLimitUntil)return;
 const c=map.getCenter(),p=maplibregl.LngLat.convert(v.center),pitch=v.pitch||0;
 if(Math.abs(shortLon(c.lng,p.lng))>0.00005||Math.abs(c.lat-p.lat)>0.00005||Math.abs(map.getZoom()-v.zoom)>0.00005||Math.abs(map.getPitch()-pitch)>0.015){
  lastCameraChange=performance.now();depthDirty=true;needsPaint=true;
  syncDepth(true);
  map.jumpTo({...v,pitch,bearing:0});
 }
}
// Ease into and out of a near-constant-speed orbit, without an abrupt restart.
function orbitProgress(t){
 const ramp=0.17,integral=u=>u*u*u*(1-u/2);
 if(t<ramp)return ramp*integral(t/ramp)/(1-ramp);
 if(t>1-ramp)return 1-ramp*integral((1-t)/ramp)/(1-ramp);
 return (t-ramp/2)/(1-ramp)
}
// Integrate the rotation clock rather than changing the camera angle directly.
// This keeps the selected number of full turns intact and leaves every later flyover unchanged.
function advanceGlobeClock(realDt,rate,automatic){
 if(realDt<=0)return;
 const phase=automatic?seconds%AUTO_DURATION:0,introEnd=CAMERA_TIMELINE[0][0];
 const inSpin=!automatic||phase<introEnd;
 if(!inSpin){globeBoost=1;globeEmptyFor=0;seconds+=realDt*rate;return}
 // Only accelerate when a real, non-empty snapshot is being shown. Briefly
 // wait for a stable zero count, then ease up; slow down promptly on a ship.
 if(fleetInView===0)globeEmptyFor+=realDt;else globeEmptyFor=0;
 const empty=globeEmptyFor>=0.35;
 const taper=automatic?clamp((introEnd-phase)/(rate*2.5),0,1):1;
 const target=1+(empty?1:0)*taper;
 globeBoost+=(target-globeBoost)*(1-Math.exp(-realDt/(target>globeBoost?.65:.22)));
 const multiplier=automatic?1+(globeBoost-1)*taper:globeBoost;
 const delta=realDt*rate*multiplier;
 if(automatic&&delta>introEnd-phase){
  const untilIntroEnd=(introEnd-phase)/(rate*multiplier);
  seconds+=introEnd-phase+(realDt-untilIntroEnd)*rate;globeBoost=1;globeEmptyFor=0;
 }else seconds+=delta;
}
function camera(){
 if(!views)return;
 const t=exporting?Math.min(seconds,AUTO_DURATION):seconds%AUTO_DURATION,center=maplibregl.LngLat.convert(views[0].center);
 if(mode===0){
  const ramp=2.5,u=clamp(seconds/ramp,0,1);
  const orbitTime=seconds<ramp?ramp*u*u*u*(1-u/2):seconds-ramp/2;
  jumpCamera({center:[center.lng+(orbitTime%GLOBE_PERIOD)*360/GLOBE_PERIOD,center.lat],zoom:views[0].zoom,pitch:0});return
 }
 if(t<CAMERA_TIMELINE[0][0]){
  jumpCamera({center:[center.lng+360*globeIntroTurns*orbitProgress(t/CAMERA_TIMELINE[0][0]),center.lat],zoom:views[0].zoom,pitch:0});return
 }
 for(let i=1;i<CAMERA_TIMELINE.length;i++){
  const [end,j]=CAMERA_TIMELINE[i],[start,k]=CAMERA_TIMELINE[i-1];
  if(t>end)continue;
  if(j===k){jumpCamera(views[j]);break}
  jumpCamera(flightPose(views[k],views[j],(t-start)/(end-start)));break
 }
}


let depthLabels=[],depthLast=0,depthZoom=-1;
function chooseDepthLabels(now){
 if(!ready||map.getZoom()<4){depthLabels=[];depthZoom=-1;return}
 const zoom=map.getZoom();
 if(!depthDirty||now-lastCameraChange<450||now-depthLast<1200)return;
 // Let tile loading settle before running expensive feature/label queries.
 if(!map.areTilesLoaded()&&now-lastCameraChange<2200)return;
 depthDirty=false;depthLast=now;depthZoom=zoom;
 const layers=['contours-coarse','contours-medium','contours-fine','contours-harbour'];
 const features=map.queryRenderedFeatures({layers}),cells=new Map();
 const vessel=map.project([state.data.position.lon,state.data.position.lat]);
 // Bound the work on unusually dense harbour charts.
 const featureStride=Math.max(1,Math.ceil(features.length/1400));
 for(let index=0;index<features.length;index+=featureStride){
  const f=features[index],value=Number(f.properties?.depth_abs_m);
  if(!Number.isFinite(value)||value<0||Number(f.properties?.depth_m)>0)continue;
  const lines=f.geometry.type==='LineString'?[f.geometry.coordinates]:f.geometry.type==='MultiLineString'?f.geometry.coordinates:[];
  for(const coords of lines){
   const stride=Math.max(1,Math.floor(coords.length/11));
   for(let j=0;j<coords.length;j+=stride){
    const ll=coords[j],p=map.project(ll);
    if(p.x<185||p.x>1240||p.y<65||p.y>MAP_HEIGHT-95||Math.hypot(p.x-vessel.x,p.y-vessel.y)<115)continue;
    const cX=Math.floor((p.x-185)/192),cY=Math.floor((p.y-65)/148);
    const key=cX+','+cY;
    const rank=(value%1000===0?16:value%500===0?11:value%100===0?6:0)-Math.hypot(p.x-(185+cX*192+96),p.y-(65+cY*148+74))*0.36;
    const arr=cells.get(key)||[];
    arr.push({ll,value,p,rank});arr.sort((a,b)=>b.rank-a.rank);if(arr.length>5)arr.pop();cells.set(key,arr);
   }
  }
 }
 const avoid=['remaining','sailed','country-large','country-medium','country-small','sea-names','sea-names-1','sea-names-2','sea-names-3','sea-names-4','sea-names-5','capitals','cities','towns','port-labels','port-points','soundings','global-water-labels'];
 const selected=[];
 for(const a of cells.values()){
  for(const f of a){
   const {x,y}=f.p;
   if(selected.some(q=>Math.abs(x-q.p.x)<130&&Math.abs(y-q.p.y)<72))continue;
   if(map.queryRenderedFeatures([[x-36,y-14],[x+36,y+14]],{layers:avoid}).length||map.queryRenderedFeatures([x,y],{layers:['land']}).length)continue;
   selected.push(f);break;
  }
 }
 depthLabels=selected.slice(0,20);
}
function drawDepthLabels(){
 if(depthModeApplied==="off"||depthMoving||!ready||preparingMap||map.getZoom()<4)return;
 const now=performance.now();
 if(now-lastCameraChange<450){depthLabels=[];return}
 chooseDepthLabels(now);
 g.save();g.font='600 17px Arial';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';
 for(const f of depthLabels){
  const p=map.project(f.ll),q=map.unproject(p);
  if(p.x<185||p.x>1250||p.y<50||p.y>MAP_HEIGHT-90||Math.abs(shortLon(q.lng,f.ll[0]))>0.6||Math.abs(q.lat-f.ll[1])>0.6)continue;
  const label=f.value+' m';
  g.lineWidth=3.5;g.strokeStyle='rgba(236,249,255,0.93)';g.strokeText(label,590+p.x,p.y);
  g.fillStyle='#387899';g.fillText(label,590+p.x,p.y);
 }
 g.restore();
}

// MapLibre 5.6.1 exposes the same globe occlusion test used by its own markers.
function vesselMarkerPose(ll,cog,fleetLength){
 const transform=map.transform,position=maplibregl.LngLat.convert(ll);
 if(transform?.isLocationOccluded?.(position))return null;
 const v=map.project(ll),p=map.unproject(v),x=590+v.x,y=v.y;
 const length=fleetLength??clamp(28+(map.getZoom()-2.43)*12,26,94);
 // Keep the entire small ship clear of the globe limb and map panel edge.
 const pad=length/2+4;
 if(x<754+pad||x>1920-pad||y<pad||y>MAP_HEIGHT-pad||Math.abs(shortLon(p.lng,ll[0]))>0.5||Math.abs(p.lat-ll[1])>0.5)return null;
 if(transform?.isPointOnMapSurface){
  for(const [dx,dy] of [[-pad,0],[pad,0],[0,-pad],[0,pad],[-pad,-pad],[pad,-pad],[-pad,pad],[pad,pad]]){
   if(!transform.isPointOnMapSurface({x:v.x+dx,y:v.y+dy}))return null;
  }
 }
 const lat=ll[1]*radians,lon=ll[0]*radians,step=0.00035;
 const destLat=Math.asin(clamp(Math.sin(lat)*Math.cos(step)+Math.cos(lat)*Math.sin(step)*Math.cos(cog),-1,1));
 const destLon=lon+Math.atan2(Math.sin(cog)*Math.sin(step)*Math.cos(lat),Math.cos(step)-Math.sin(lat)*Math.sin(destLat));
 const ahead=map.project([ll[0]+shortLon(ll[0],destLon/radians),destLat/radians]),dx=ahead.x-v.x,dy=ahead.y-v.y;
 let angle=Math.atan2(dy,dx)+Math.PI/2;
 if(!Number.isFinite(angle)||Math.hypot(dx,dy)<0.001)angle=cog;
 return {x,y,length,angle};
}
// Keep every front-facing fleet position, even when ships are close together.
// Resolve label collisions by moving text rather than deleting vessel markers.
function fleetLabelPlacement(x,y,width,size,markers,labels,own){
 const h=17,offsets=[0,-20,20,-40,40,-60,60,-80,80,-100,100,-120,120,-140,140,-160,160];
 const overlap=(a,b)=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+2&&a.y+a.h+2>b.y;
 for(const dy of offsets){for(const side of [1,-1]){
  const left=side===1?x+size/2+6:x-size/2-6-width,top=y+dy-h/2,rect={x:left,y:top,w:width,h};
  if(left<775||left+width>1885||top<72||top+h>MAP_HEIGHT-70)continue;
  if(labels.some(b=>overlap(rect,b))||markers.some(m=>overlap(rect,{x:m.x-m.length/2-1,y:m.y-m.length/2-1,w:m.length+2,h:m.length+2})))continue;
  if(own&&overlap(rect,{x:own.x-own.length/2-3,y:own.y-own.length/2-3,w:own.length+6,h:own.length+6}))continue;
  return {...rect,side,dy};
 }}
 return null;
}
function closingGlobePhase(){
 if(!exporting&&mode!==4)return false;
 const phase=exporting?Math.min(seconds,AUTO_DURATION):seconds%AUTO_DURATION;
 // Hide every AIS element from the start of the final zoom-out through the globe hold.
 return phase>=CAMERA_TIMELINE.at(-3)[0];
}
function drawSolstadFleet(own){
 fleetInView=null;fleetClosingPainted=closingGlobePhase();
 if(fleetClosingPainted)return;
 const preview=!exporting&&fleetPreview,snapshot=exporting?fleetExport:(preview?demoFleet:recentFleet(fleetSnapshot));
 if(!snapshot?.length)return;
 const zoom=map.getZoom(),globeOnly=exporting?fleetExportGlobe:fleetGlobe.checked;
 const alpha=globeOnly?clamp((3.45-zoom)/0.42,0,1):clamp((8-zoom)/0.8,0,1);
 if(alpha<=0)return;
 const size=clamp(13+(zoom-2.46)*1.8,12,22),markers=[],labels=[];
 const ownName=String(state.data.vessel||'').trim().toUpperCase(),now=exporting?fleetExportTime:Date.now();
 for(const v of snapshot){
  if(v.name.trim().toUpperCase()===ownName)continue;
  const heading=v.cog==null?0:v.cog*radians,pose=vesselMarkerPose([v.lon,v.lat],heading,size);
  if(!pose)continue;
  const age=preview?0:Math.max(0,now-Date.parse(v.timestamp));
  markers.push({...pose,v,opacity:fleetAgeOpacity(age),nameLabel:fleetPositionLabel(v)});
 }
 if(!preview)fleetInView=markers.length;
 // Newer reports are painted over older ones at identical locations.
 markers.sort((a,b)=>a.opacity-b.opacity||a.v.name.localeCompare(b.v.name));
 g.save();g.font='600 15px Arial';g.textAlign='left';g.textBaseline='middle';g.lineJoin='round';
 for(const {x,y,length,angle,v,opacity} of markers){
  g.globalAlpha=alpha*opacity;
  g.save();g.translate(x,y);
  g.fillStyle='#31576e';g.strokeStyle='#f6fbff';g.lineWidth=1.5;
  if(v.cog==null){g.beginPath();g.arc(0,0,length*.35,0,Math.PI*2);g.fill();g.stroke()}
  else{g.rotate(angle);g.beginPath();g.moveTo(0,-length*.54);g.lineTo(length*.27,length*.13);g.lineTo(length*.22,length*.48);g.lineTo(-length*.22,length*.48);g.lineTo(-length*.27,length*.13);g.closePath();g.fill();g.stroke()}
  g.restore();
 }
 // Place labels independently of ship symbols, without a fixed 4/8-label cap.
 for(const m of [...markers].sort((a,b)=>b.opacity-a.opacity||a.v.name.localeCompare(b.v.name))){
  const {x,y,opacity,nameLabel}=m,width=g.measureText(nameLabel).width,rect=fleetLabelPlacement(x,y,width,size,markers,labels,own);
  if(!rect)continue;
  labels.push(rect);const ty=rect.y+rect.h/2;
  g.globalAlpha=alpha*Math.max(.68,opacity);
  if(rect.dy){g.strokeStyle='rgba(49,87,110,.65)';g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(rect.side===1?rect.x-3:rect.x+width+3,ty);g.stroke()}
  g.strokeStyle='rgba(251,254,255,.92)';g.lineWidth=3.5;g.strokeText(nameLabel,rect.x,ty);g.fillStyle='#25475c';g.fillText(nameLabel,rect.x,ty);
 }
 g.restore();
 // Real AIS has no fleet banner; simulated positions must remain identified.
 if(preview){
  const label='DEMO — SIMULATED POSITIONS';
  g.save();g.globalAlpha=alpha;g.font='600 17px Arial';g.textBaseline='middle';g.textAlign='left';
  const bw=g.measureText(label).width+44,bx=1885-bw,by=28;
  g.fillStyle='rgba(255,244,215,.94)';g.beginPath();g.roundRect(bx,by,bw,36,10);g.fill();
  g.fillStyle='#795314';g.beginPath();g.arc(bx+15,by+18,4,0,2*Math.PI);g.fill();g.fillText(label,bx+28,by+18);g.restore();
 }
 // Source credit is included in video only while AIS is on screen.
 // The interactive map carries full linked credits in its control panel.
 if(exporting&&fleetExportCredits.length){
  const lines=[],limit=690;g.save();g.font='500 14px Arial';
  for(const credit of [...fleetExportCredits,'Source licenses: openwaters.io/ais/faq/license/']){
   let line='';
   for(const word of credit.split(/\s+/)){const next=line?line+' '+word:word;if(line&&g.measureText(next).width>limit){lines.push(line);line=word}else line=next}
   if(line)lines.push(line)
  }
  const x=1885-limit-24,y=72,h=lines.length*18+16;
  g.globalAlpha=alpha;g.fillStyle='rgba(245,252,255,.92)';g.beginPath();g.roundRect(x,y,limit+24,h,10);g.fill();
  g.fillStyle='#345568';g.textAlign='left';g.textBaseline='middle';
  lines.forEach((line,i)=>g.fillText(line,x+12,y+16+i*18));g.restore()
 }
}
let fleetExportGlobe=true;
// A soft atmosphere hugs the actual visible globe limb. Reuse its gradient
// during the orbit; fade before the globe fills the viewport. No map requests.
let atmosphere=null;
function drawGlobeAtmosphere(){
 const zoom=map.getZoom(),pitch=map.getPitch(),lat=map.getCenter().lat,transform=map.transform;
 const opacity=clamp((3.3-zoom)/0.42,0,1)*clamp((2-pitch)/2,0,1);
 if(opacity<=0||!transform?.isPointOnMapSurface)return;
 const w=map.getCanvas().width,h=map.getCanvas().height;
 const key=[Math.round(zoom*80),Math.round(lat*10),Math.round(pitch*10),w,h].join('/');
 if(!atmosphere||atmosphere.key!==key){
  atmosphere={key};
  const cx=w/2,cy=h/2,on=(x,y)=>transform.isPointOnMapSurface({x,y});
  if(!on(cx,cy)||on(0,cy)||on(w,cy)||on(cx,0)||on(cx,h))return;
  function edge(dx,dy,max){let lo=0,hi=max;for(let i=0;i<12;i++){const m=(lo+hi)/2;if(on(cx+dx*m,cy+dy*m))lo=m;else hi=m}return lo}
  const left=edge(-1,0,cx),right=edge(1,0,cx),top=edge(0,-1,cy),bottom=edge(0,1,cy);
  const rx=(left+right)/2,ry=(top+bottom)/2,r=(rx+ry)/2;
  if(r<10||Math.abs(rx-ry)>r*0.06)return;
  const x=590+cx+(right-left)/2,y=cy+(bottom-top)/2,spread=20;
  const margin=Math.min(cx-left,cx-right,cy-top,cy-bottom);
  const gradient=g.createRadialGradient(x,y,Math.max(1,r-2),x,y,r+spread);
  gradient.addColorStop(0,'rgba(104,188,234,0)');
  gradient.addColorStop(.12,'rgba(95,177,226,.40)');
  gradient.addColorStop(.35,'rgba(117,196,239,.23)');
  gradient.addColorStop(.70,'rgba(139,209,246,.08)');
  gradient.addColorStop(1,'rgba(139,209,246,0)');
  atmosphere={key,gradient,x,y,r:r+spread,margin:clamp(margin/28,0,1)};
 }
 if(!atmosphere.gradient)return;
 const a=atmosphere;
 g.save();g.globalAlpha=opacity*a.margin;g.fillStyle=a.gradient;g.fillRect(a.x-a.r,a.y-a.r,a.r*2,a.r*2);g.restore();
}
// Cache a translucent, glass-inspired legend surface so flyovers never need
// to recalculate shadows or run an expensive backdrop blur on each frame.
let routeGlassSurface=null;
function drawRouteGlass(x,y,w,h){
 const pad=14;
 if(!routeGlassSurface||routeGlassSurface.w!==w||routeGlassSurface.h!==h){
  const sprite=document.createElement('canvas');sprite.width=w+2*pad;sprite.height=h+2*pad;
  const ctx=sprite.getContext('2d'),r=Math.min(13,h/2);
  const path=(inset=0)=>{ctx.beginPath();ctx.roundRect(pad+inset,pad+inset,w-2*inset,h-2*inset,r-inset)};
  // A cool translucent material lets the nautical chart gently show through.
  const material=ctx.createLinearGradient(0,pad,0,pad+h);
  material.addColorStop(0,'rgba(255,255,255,.89)');
  material.addColorStop(.42,'rgba(250,254,255,.68)');
  material.addColorStop(.72,'rgba(225,242,250,.72)');
  material.addColorStop(1,'rgba(244,251,255,.86)');
  ctx.save();ctx.shadowColor='rgba(25,70,95,.20)';ctx.shadowBlur=10;ctx.shadowOffsetY=3;
  path();ctx.fillStyle=material;ctx.fill();ctx.restore();
  // A fine coloured lower rim and brighter upper rim give the rounded rectangle its depth.
  const rim=ctx.createLinearGradient(0,pad,0,pad+h);
  rim.addColorStop(0,'rgba(255,255,255,.98)');
  rim.addColorStop(.45,'rgba(255,255,255,.70)');
  rim.addColorStop(1,'rgba(111,160,184,.45)');
  path(.7);ctx.lineWidth=1.4;ctx.strokeStyle=rim;ctx.stroke();
  const inner=ctx.createLinearGradient(0,pad,0,pad+h);
  inner.addColorStop(0,'rgba(255,255,255,.72)');
  inner.addColorStop(.5,'rgba(255,255,255,.09)');
  inner.addColorStop(1,'rgba(255,255,255,.52)');
  path(2.4);ctx.lineWidth=1;ctx.strokeStyle=inner;ctx.stroke();
  // The small highlight is part of the static surface, not a live effect.
  ctx.save();path(2);ctx.clip();
  const sheen=ctx.createLinearGradient(0,pad+2,0,pad+19);
  sheen.addColorStop(0,'rgba(255,255,255,.60)');sheen.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=sheen;ctx.fillRect(pad+2,pad+2,w-4,17);ctx.restore();
  routeGlassSurface={sprite,w,h};
 }
 g.drawImage(routeGlassSurface.sprite,x-pad,y-pad);
}
// Retain static regions directly on the 1080p output canvas.
let panelKey=null,nextFrameAt=0;
const monitor=panel.querySelector('#vv2-monitor'),stats=panel.querySelector('#vv2-stats');
let sampleStart=0,frames=0,paintMs=0,tilesStarted=0,staticPaints=0;
monitor.onchange=()=>{
 stats.hidden=!monitor.checked;stats.textContent='Measuring…';
 sampleStart=performance.now();frames=paintMs=tilesStarted=staticPaints=0;
};
function paint(){
const d=state.data,m=state.metrics,n=d.navigation,navy='#102b43',muted='#547084',cyan='#0089a8',orange='#ed8726';
function txt(s,x,y,size,color=navy,w=530,weight=700){
 s=String(s??'');g.fillStyle=color;g.font=weight+' '+size+'px Arial';
 if(g.measureText(s).width>w){size=Math.max(11,Math.floor(size*w/g.measureText(s).width));g.font=weight+' '+size+'px Arial'}
 g.fillText(s,x,y,w);
}
function box(x,y,w,h,color,r=18){g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
function rule(x,y,w){g.fillStyle='#ccdde6';g.fillRect(x,y,w,1.5)}
function routeName(s){const parts=String(s||'—').split(',');return [parts[0].trim(),parts.slice(1).join(',').trim()]}
const bg=g.createLinearGradient(0,0,0,MAP_HEIGHT);bg.addColorStop(0,'#e7f5fc');bg.addColorStop(1,'#f4fbff');const key=JSON.stringify([d.vessel,d.dateLT,d.timeLT,d.from,d.to,d.manual.etaEnabled,d.manual.eta,n.sog,n.cog,d.position.lat,d.position.lon,m.sailed,m.toGo,m.total,m.progress,logoImage.naturalWidth,c.width,c.height]);
const rebuild=key!==panelKey;
g.save();g.beginPath();g.rect(590,0,1330,MAP_HEIGHT);g.clip();
g.fillStyle=bg;g.fillRect(590,0,1330,MAP_HEIGHT);
if(ready){
 g.drawImage(map.getCanvas(),590,0);
 drawGlobeAtmosphere();
 drawDepthLabels();
 const marker=vesselMarkerPose([d.position.lon,d.position.lat],(Number(n.cog)||0)*radians);
 drawSolstadFleet(marker);
 if(marker){
  const {x,y,length,angle}=marker;
  g.save();g.translate(x,y);
  // A subtle position ring at closer scales; the globe uses only the ship.
  if(length>=42){
   g.beginPath();g.arc(0,0,length*0.23,0,2*Math.PI);g.fillStyle='rgba(239,252,255,.42)';g.fill();
   g.strokeStyle='rgba(255,255,255,.95)';g.lineWidth=3;g.stroke();g.strokeStyle='#008ca9';g.lineWidth=1.2;g.stroke();
  }
  g.rotate(angle);
  if(maximusIcon.complete&&maximusIcon.naturalWidth){
   const s=prepareVesselSprite(),scale=length/s.height,sw=s.canvas.width*scale,sh=s.canvas.height*scale;
   g.drawImage(s.canvas,-sw/2,-sh/2,sw,sh);
  }else{
   const h=length/2,w=length*0.22;
   g.beginPath();g.moveTo(0,-h);g.lineTo(w,h*0.75);g.lineTo(0,h*0.45);g.lineTo(-w,h*0.75);g.closePath();g.strokeStyle='white';g.lineWidth=2;g.stroke();g.fillStyle='#be273a';g.fill();
  }
  g.restore();
 }
}
const fade=g.createLinearGradient(590,0,768,0);fade.addColorStop(0,'#ebf7fd');fade.addColorStop(1,'#ebf7fd00');g.fillStyle=fade;g.fillRect(590,0,178,MAP_HEIGHT);
if(msg){const y=MAP_HEIGHT-(ready?126:64);box(831,y,1056,43,'#ffffffed',8);txt(msg,852,y+28,22,muted,1010)}
if(ready){
 // Single-line route key. Map credits remain outside the artwork in the page controls.
 const x=1390,y=MAP_HEIGHT-65;drawRouteGlass(x,y,497,49);
 g.strokeStyle=orange;g.lineWidth=4;g.beginPath();g.moveTo(x+17,y+24);g.lineTo(x+45,y+24);g.stroke();
 txt('Sailed',x+55,y+30,17,'#23475b',90);
 g.strokeStyle='#087baf';g.setLineDash([6,5]);g.beginPath();g.moveTo(x+130,y+24);g.lineTo(x+158,y+24);g.stroke();g.setLineDash([]);
 txt('Remaining',x+170,y+30,17,'#23475b',106);
 txt('Depths in metres',x+304,y+30,17,'#416174',178,500);
}
g.restore();
if(rebuild){
g.fillStyle=bg;g.fillRect(0,0,590,MAP_HEIGHT);
if(logoImage.naturalWidth)g.drawImage(logoImage,45,22,78,78);
txt('VOYAGE',132,76,45);
g.font='700 45px Arial';const logoTextWidth=g.measureText('VOYAGE').width;
txt('VIEW',132+logoTextWidth,76,45,cyan);
txt(d.vessel,54,132,22,muted,510);
const report=new Date(d.dateLT+'T'+(d.timeLT||'00:00')+':00');
const updateDate=Number.isFinite(report.getTime())?report.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):d.dateLT;
txt('Updated '+d.timeLT+' LT  ·  '+updateDate,54,170,23,muted,525,500);
rule(54,192,509);
// Two connected ports take the place of the previous oversized ETA.
g.strokeStyle='#9cb7c8';g.lineWidth=3;g.setLineDash([6,7]);g.beginPath();g.moveTo(70,241);g.lineTo(70,357);g.stroke();g.setLineDash([]);
for(const [y,color] of [[242,orange],[357,cyan]]){g.beginPath();g.arc(70,y,10,0,Math.PI*2);g.fillStyle=color;g.fill();g.strokeStyle='white';g.lineWidth=3;g.stroke()}
const [from,fromDetail]=routeName(d.from),[to,toDetail]=routeName(d.to);
txt('DEPARTURE',104,232,21,muted,450);
txt(from,104,277,39,navy,454);
if(fromDetail)txt(fromDetail,104,304,22,muted,454,500);
txt('DESTINATION',104,348,21,muted,450);
txt(to,104,411,60,navy,460);
if(toDetail)txt(toDetail,104,441,23,muted,454,500);
rule(54,470,509);
// V2 estimates arrival using the one speed visible on this screen;
// preserve the original tab's planning average and the shared manual ETA.
const manual=Boolean(d.manual.etaEnabled&&d.manual.eta);
const eta=manual?d.manual.eta:(m.total>0?calcEta(d.dateLT,d.timeLT,m.toGo,Number(n.sog)).display:'—');
const [date,time]=eta.split(' ');
const etaDate=new Date(date+'T12:00');
const etaLabel=Number.isFinite(etaDate.getTime())?etaDate.toLocaleDateString('en-GB',{day:'numeric',month:'short'}):'—';
txt('ESTIMATED ARRIVAL',54,512,23,muted);
txt(etaLabel,50,594,75,navy,280);
if(time)txt(time+' LT',338,585,43,navy,225);
const etaAt=new Date(date+'T'+(time||'00:00')+':00');
const hours=(etaAt-report)/3600000;
if(Number.isFinite(hours)&&hours>=0)txt(Math.floor(hours/24)+'d '+Math.floor(hours%24)+'h to arrival',54,633,26,muted,510,500);
else txt(time?'ETA has passed':'ETA unavailable',54,633,26,muted,510,500);
txt(manual?'Manual ETA':'At current speed',54,663,20,muted,510,500);
txt('VOYAGE PROGRESS',54,718,21,muted);
g.textAlign='right';txt(Math.round(m.progress)+'%',563,724,34,cyan,120);g.textAlign='left';
box(54,746,509,14,'#d0e3ed',7);if(m.progress>0)box(54,746,509*clamp(m.progress/100,0,1),14,cyan,7);
g.fillStyle='#e4f0f7';g.fillRect(0,MAP_HEIGHT,1920,1080-MAP_HEIGHT);
const vals=[Number(n.sog).toFixed(1)+' kn',String(Math.round(n.cog)).padStart(3,'0')+'°',fmt(m.sailed)+' NM',fmt(m.toGo)+' NM',fmt(m.total)+' NM',fmtLat(d.position.lat)];
['SPEED','COURSE','DISTANCE SAILED','DISTANCE TO GO','TOTAL DISTANCE','CURRENT POSITION'].forEach((label,i)=>{
 let x=15+316*i;box(x,CARD_TOP,304,CARD_HEIGHT,'#ffffff');txt(label,x+20,CARD_TOP+47,23,muted,265);
 txt(vals[i],x+20,CARD_TOP+(i===5?104:135),i===5?34:49,navy,266);
 if(i===5)txt(fmtLon(d.position.lon),x+20,CARD_TOP+148,34,navy,266)
});
panelKey=key;staticPaints++;
}
drawAnimationProgress();
}
function drawAnimationProgress(){
 const progress=exporting?clamp(seconds/AUTO_DURATION,0,1):mode===4?(seconds%AUTO_DURATION)/AUTO_DURATION:mode===0?(seconds%GLOBE_PERIOD)/GLOBE_PERIOD:1;
 g.fillStyle='#e4f0f7';g.fillRect(0,MAP_HEIGHT,1920,6);g.fillStyle='#009cbb';g.fillRect(0,MAP_HEIGHT,1920*progress,6);
}
// Composite only after MapLibre renders the new camera pose. This prevents
// the vessel from appearing over the preceding globe frame during rotation.
function renderChartFrame(){
 if(!ready||panel.hidden||preparingMap)return;
 const now=performance.now();
 // GPU renders naturally on camera motion and new tile arrivals. Avoid full
 // canvas copies for extra fade frames, but never skip a requested camera frame.
 if(!needsPaint&&(now-lastPaint<32||now-lastCameraChange<30))return;
 needsPaint=false;lastPaint=now;paint();
 if(monitor.checked){frames++;paintMs+=performance.now()-now}
 if(exportRun?.end){
  const run=exportRun;exportRun=null;run.resolve();
 }
}
function tick(now){if(panel.hidden)return;
 // Carry refresh timing across frames without queuing catch-up renders.
 if(now+0.8>=nextFrameAt){
  const step=1000/30;
  if(!nextFrameAt||now-nextFrameAt>step)nextFrameAt=now;
  nextFrameAt+=step;
  if(monitor.checked&&now-sampleStart>=1000){
   const span=(now-sampleStart)/1000;
   stats.textContent=(frames/span).toFixed(1)+' FPS · Canvas '+(frames?(paintMs/frames).toFixed(1)+' ms':'—')+' · Tiles '+(ready?(map.areTilesLoaded()?'ready':'loading'):'waiting')+' · '+(tilesStarted/span).toFixed(1)+' requests/s · Panel redraws '+staticPaints;
   sampleStart=now;frames=paintMs=tilesStarted=staticPaints=0;
  }
  const realDt=Math.min(150,now-previous)/1000,dt=realDt*prefs.pace;
  if(exporting){
   if(exportRun){
    if(Date.now()<mapRateLimitUntil){const run=exportRun;exportRun=null;run.reject(Error('Map provider rate limit reached. Wait before exporting again.'));}
    else{
    const run=exportRun,elapsed=Math.max(0,(now-run.last)/1000);
    run.last=now;advanceGlobeClock(elapsed,run.pace,true);seconds=Math.min(AUTO_DURATION,seconds);camera();
    const progress=clamp(seconds/AUTO_DURATION,0,1);
    const width=Math.round(progress*100)+'%';
    if(run.width!==width)recordBar.style.width=run.width=width;
    const remaining=Math.max(0,Math.ceil((AUTO_DURATION-seconds)/run.pace))+'s max';
    if(run.remaining!==remaining)recordTime.textContent=run.remaining=remaining;
    run.end=progress>=1;
    }
   }
  }else if(!paused&&ready&&Date.now()>=mapRateLimitUntil){
   if(zoomTween){zoomTween.elapsed+=dt;const f=smoother(zoomTween.elapsed/zoomTween.duration);zoomEffective=zoomTween.from.map((value,i)=>value+(zoomTween.to[i]-value)*f);updateZoomViews();if(zoomTween.elapsed>=zoomTween.duration)zoomTween=null}
   if(manualFlight){
    manualFlight.elapsed+=dt;const t=clamp(manualFlight.elapsed/manualFlight.duration,0,1);
    jumpCamera(flightPose(manualFlight.from,manualFlight.to,t));if(t>=1){manualFlight=null;seconds=0}
   }else if(mode===0||mode===4){
    advanceGlobeClock(realDt,mode===0?prefs.globePace:prefs.pace,mode===4);
    if(mode===4&&autoPauseRound&&seconds>=autoPauseRound*AUTO_DURATION){
     // End of the last round: hold the closing globe and stop rendering.
     seconds=autoPauseRound*AUTO_DURATION;camera();paused=true;autoPaused=true;buttons();
    }else camera();
   }
  }
  if(!exporting&&routeRef!==state.data.route)refresh();
  if(ready){
   // During a stationary hold, do not force a full GPU redraw 30 times/sec.
   // Redraw when delayed depth labels are ready or the final export frame is due.
   const settled=now-lastCameraChange>=450;
   if(settled&&depthMoving)syncDepth(false);
   if(depthModeApplied!=="off"&&!preparingMap&&depthDirty&&settled&&map.getZoom()>=4&&now-depthLast>=1200&&(map.areTilesLoaded()||now-lastCameraChange>=2200)){needsPaint=true;map.triggerRepaint()}
   if(fleetClosingPainted!==closingGlobePhase()||exportRun?.end){needsPaint=true;map.triggerRepaint()}
   if(!preparingMap&&!needsPaint&&!paused&&(exporting||mode===4||mode===0))drawAnimationProgress();
  }else if(now-lastPaint>=150){lastPaint=now;paint()}
  previous=now;
 }
 raf=requestAnimationFrame(tick);
}
// Visit key camera views one at a time. This warms the
// normal MapLibre/browser caches without bulk fetching tiles or route corridors.
function waitForPreparedView(pose,timeoutMs=6500){
 const errorsAtStart=mapErrorSerial;
 return new Promise(resolve=>{
  let rendered=false,settledAt=0,poll=null,timeout=null,finished=false;
  const finish=complete=>{
   if(finished)return;finished=true;map.off('render',onRender);clearInterval(poll);clearTimeout(timeout);
   resolve({complete,rendered});
  };
  const check=()=>{
   if(Date.now()<mapRateLimitUntil){finish(false);return}
   if(rendered&&map.areTilesLoaded()){
    if(!settledAt)settledAt=performance.now();
    if(performance.now()-settledAt>=250)finish(mapErrorSerial===errorsAtStart);
   }else settledAt=0;
  };
  const onRender=()=>{rendered=true};
  map.on('render',onRender);
  poll=setInterval(check,120);timeout=setTimeout(()=>finish(false),timeoutMs);
  jumpCamera(pose);needsPaint=true;map.triggerRepaint();
 });
}
async function prepareExportMap(){
 const stages=[[0,'Globe'],[1,'Full route'],[2,'Current position'],[3,'Destination'],[0,'Opening globe']];
 for(const [to,label] of [[3,'Destination approach'],[2,'Position approach']]){
  if(views[to].zoom-views[1].zoom>=4)stages.splice(stages.findIndex(([id])=>id===to),0,[null,label,flightPose(views[1],views[to],.62)]);
  if(views[to].zoom-views[1].zoom>=6)stages.splice(stages.findIndex(([id])=>id===to),0,[null,label+' · close',flightPose(views[1],views[to],.76)]);
 }
 const incomplete=[];
 preparingMap=true;syncDepth(false);
 try{
  for(const [i,[view,label,approach]] of stages.entries()){
   if(Date.now()<mapRateLimitUntil)throw Error('Map provider rate limit reached. Wait before exporting again.');
   recordText.textContent='Preparing map · '+label;recordTime.textContent=(i+1)+' / '+stages.length;
   recordBar.style.width=Math.round(i/stages.length*100)+'%';
   const result=await waitForPreparedView(approach||views[view]);
   if(Date.now()<mapRateLimitUntil)throw Error('Map provider rate limit reached. Wait before exporting again.');
   if(!result.complete)incomplete.push(label);
   if(i===stages.length-1&&!result.rendered)throw Error('The opening globe could not render. Reopen the tab and try again.');
  }
 }finally{preparingMap=false}
 recordBar.style.width='100%';
 if(incomplete.length&&!confirm('Some chart views did not finish loading: '+incomplete.join(', ')+'. Record anyway?'))throw Error('Export cancelled · map preparation incomplete.');
 if(!incomplete.length)msg='';
 // Capture begins at the initial globe, not during the preparation visits.
 seconds=0;camera();flushTileUsage();
 // Read the non-preserved WebGL buffer only in renderChartFrame. This
 // listener runs after that compositor, even when the opening pose is unchanged.
 await new Promise((resolve,reject)=>{
  const finish=()=>{map.off('render',finish);clearTimeout(timer);resolve()};
  const timer=setTimeout(()=>{map.off('render',finish);reject(Error('Opening frame timed out. Please retry.'))},4000);
  map.on('render',finish);
  needsPaint=true;map.triggerRepaint();
 });
}
record.onclick=async()=>{
 if(exporting||state.isRecording||recording||busy||fleetBusy)return;
 if(!ready||!views)return alert('Wait for the map to load before exporting.');
 if(Date.now()<mapRateLimitUntil)return alert('Map provider rate limit reached. Wait before exporting again.');
 if(!c.captureStream||!window.MediaRecorder)return alert('This browser does not support canvas video export.');
 let stream=null,rec=null,locked=[];
 try{
  // Fail early if any map artwork has tainted the export canvas.
  g.getImageData(0,0,1,1);
  if(!applyForm())return alert("Check the position in Voyage Update Backup before exporting.");
  state.isRecording=true;exporting=true;
  fleetExportTime=Date.now();fleetExport=fleetPreview||!fleetRecord.checked?null:recentFleet(fleetSnapshot,fleetExportTime);
  fleetExportGlobe=fleetGlobe.checked;fleetExportSource=fleetSnapshot?.source||'';fleetExportCredits=fleetExportSource==='openwaters'&&fleetExport?.length?getFleetCredits(fleetExport):[];
  selectCameraTimeline();updateCameraControls();
  const pace=prefs.pace,duration=AUTO_DURATION/pace,mime=selectVideoMime(),ext=videoExtensionForMime(mime);
  locked=[...new Set([...panel.querySelectorAll('button,select,input'),...tabs.querySelectorAll('button')])].map(control=>[control,control.disabled]);
  locked.forEach(([control])=>control.disabled=true);
  record.textContent='Preparing…';recordProgress.classList.add('show');
  recordText.textContent='Preparing map…';recordTime.textContent='';recordBar.style.width='0%';
  // Always start at the beginning of Auto, regardless of the previous view or Pause.
  map.stop();mode=4;paused=false;seconds=0;manualFlight=null;zoomTween=null;resetAdaptiveSpin();zoomEffective=requestedZooms();refresh();buttons();camera();
  await prepareExportMap();
  record.textContent='Recording…';recordTime.textContent=Math.ceil(duration)+'s max';recordBar.style.width='0%';
  stream=c.captureStream(30);
  const chunks=[];
  rec=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:12000000}:{videoBitsPerSecond:12000000});
  const finished=new Promise((resolve,reject)=>{
   rec.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data)};
   rec.onstop=()=>resolve(new Blob(chunks,{type:rec.mimeType||mime||'video/webm'}));
   rec.onerror=e=>reject(e.error||Error('Video recording failed.'));
  });
  finished.catch(()=>{});
  recordText.textContent='Recording '+ext.toUpperCase()+' video…';
  rec.start(250);
  const recordingStarted=performance.now();
   previous=recordingStarted;nextFrameAt=recordingStarted+1000/30;
  const done=new Promise((resolve,reject)=>{exportRun={last:recordingStarted,pace,resolve,reject,end:false}});
  await Promise.race([done,finished.then(()=>{throw Error('Recording stopped early.')})]);
  // Hold the final rendered globe long enough for the canvas capture track to receive it.
  stream.getVideoTracks()[0]?.requestFrame?.();
  await new Promise(resolve=>setTimeout(resolve,120));
  if(rec.state==='recording')rec.stop();
  const blob=await finished;
  if(!blob.size)throw Error('The browser produced an empty video file.');
  const url=URL.createObjectURL(blob),a=document.createElement('a'),actualExt=videoExtensionForMime(blob.type||mime);
  a.href=url;
  const filenameBase='Voyage_View_2_'+safe(state.data.vessel)+'_'+state.data.dateLT+'_'+Math.round((performance.now()-recordingStarted)/1000)+'s';
  a.download=videoFilename(filenameBase,actualExt);
  document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},1500);
  recordText.textContent=actualExt==='mp4'?'MP4 export complete.':'WebM export complete · this browser does not support MP4 recording.';
  recordTime.textContent='';recordBar.style.width='100%';
 }catch(e){
  console.error(e);recordText.textContent=e.name==='SecurityError'?'Video export blocked by a map tile or image.':e.message||'Video export failed.';recordTime.textContent='';recordProgress.classList.add('show');recordBar.style.width='0%';
 }finally{
  exportRun=null;
  if(rec?.state==='recording')rec.stop();
  if(stream)stream.getTracks().forEach(track=>track.stop());
  exporting=false;fleetExport=null;selectCameraTimeline();updateCameraControls();state.isRecording=false;locked.forEach(([control,disabled])=>control.disabled=disabled);
  record.textContent='Export Video';refreshFleetUI();
  if(ready){mode=4;paused=Date.now()<mapRateLimitUntil;seconds=0;manualFlight=null;resetAdaptiveSpin();buttons();if(!paused)camera();needsPaint=true;map.triggerRepaint()}
  startAutoCountdown();
  previous=performance.now();
 }
};
function hide(){if(exporting)return;owAISController?.abort();cancelAnimationFrame(raf);map?.stop();manualFlight=null;panel.hidden=true;shell.classList.remove('vv2-fit-shell');tab.classList.remove('active');tab.setAttribute('aria-pressed','false')}
tab.onclick=()=>{if(!panel.hidden||state.isRecording||recording||busy)return;
switchTab(false);applyForm();header.classList.add('vw-hidden');voyage.classList.add('vw-hidden');$('voyage').classList.remove('active');$('voyage').setAttribute('aria-pressed','false');panel.hidden=false;shell.classList.add('vv2-fit-shell');window.scrollTo(0,0);refreshFleetUI();flushTileUsage();tab.classList.add('active');tab.setAttribute('aria-pressed','true');seconds=0;mode=4;paused=false;manualFlight=null;resetAdaptiveSpin();selectCameraTimeline();updateCameraControls();startAutoCountdown();zoomEffective=requestedZooms();zoomTween=null;buttons();init();refresh();if(ready)transitionToGlobe();previous=performance.now();raf=requestAnimationFrame(tick)};
for(const id of ['voyage','weather'])$(id).addEventListener('click',hide,true)
}
installV2();
switchTab(true);

})();
