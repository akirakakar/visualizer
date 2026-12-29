const $=id=>document.getElementById(id);
const frame=$('viewer'), decoder=new TextDecoder(), encoder=new TextEncoder();
const paths=['3d','album','site','compare'];
let token='',urls=[],controller;
const valid=s=>/^[\w-]{43}$/.test(s);
function home(){location.hash=token}
function openPage(page,view=''){
 if(!paths.includes(page)||!/^[a-z0-9-]*$/i.test(view))return;
 location.hash=token+'/'+page+(view?'/'+view:'')
}
for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>openPage(b.dataset.open);
$('cancel').onclick=$('back').onclick=home;
$('lock').onsubmit=e=>{
 e.preventDefault();
 const v=$('address').value.trim().split('#').pop().split('/')[0];
 $('address').value='';
 if(valid(v))location.hash=v;else $('msg').textContent='URLの末尾までコピーしてください。'
};
addEventListener('message',e=>{
 if(e.source===frame.contentWindow&&e.origin===location.origin&&e.data?.type==='navigate75')openPage(e.data.page,e.data.view)
});
const linkHandler=`<script>
document.addEventListener('click',event=>{
 const a=event.target.closest?.('a');
 const route=a?.getAttribute('href')?.match(/^viewer75-([a-z0-9]+)(?:#([a-z0-9-]+))?$/i);
 if(route){event.preventDefault();parent.postMessage({type:'navigate75',page:route[1],view:route[2]||''},parent.location.origin)}
},true)
<\/script>`;
async function readPart(name,index,bytes,key){
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:encoder.encode(name+'-'+index)},key,bytes.subarray(12));
 const data=new Uint8Array(await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 let k=data.indexOf(10)+1;
 const items=JSON.parse(decoder.decode(data.subarray(0,k)));
 return items.map(([type,n])=>{const blob=new Blob([data.subarray(k,k+n)],{type});k+=n;return blob})
}
async function load(){
 controller?.abort();controller=new AbortController();
 const {signal}=controller;
 frame.hidden=true;frame.onload=null;frame.srcdoc='';document.body.classList.remove('show');
 urls.forEach(u=>URL.revokeObjectURL(u));urls=[];
 let [raw,name,view='']=location.hash.slice(1).split('/');
 token=valid(raw)?raw:'';
 const start=token&&paths.includes(name);
 $('menu').hidden=false;$('back').hidden=true;$('lock').hidden=!!token;
 $('choices').hidden=!token||!!start;$('progress').hidden=$('cancel').hidden=!start;
 $('msg').textContent=token?'このURLを知っている人は、両方のパースを閲覧できます。':'';
 if(!start)return;
 try{
  $('progress').value=0;$('msg').textContent='読み込んでいます…';
  const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(token.replaceAll('-','+').replaceAll('_','/')+'='),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
  const list=(await (await fetch('./bundles.json',{signal,cache:'no-cache'})).json())[name];
  const total=list.reduce((n,x)=>n+x[1],0),parts=[];let bytes=0,next=0;
  async function worker(){
   while(next<list.length){
    const i=next++,[url,length]=list[i],res=await fetch(url,{signal});
    if(!res.ok)throw Error('HTTP '+res.status);
    const data=new Uint8Array(await res.arrayBuffer());
    parts[i]=await readPart(name,i,data,key);
    if(signal.aborted)return;
    bytes+=length;$('progress').value=bytes/total;
    $('msg').textContent='読み込み中　'+(bytes/1e6).toFixed(1)+' / '+(total/1e6).toFixed(1)+' MB'
   }
  }
  await Promise.all([worker(),worker(),worker()]);
  const items=parts.flat(),source=await items.pop().text();
  if(signal.aborted)return;
  urls=items.map(blob=>URL.createObjectURL(blob));
  const doc=source.replace(/__IMAGE75_(\d+)__/g,(_,i)=>urls[+i]).replace(/<!doctype html>/i,m=>m+'<meta name="referrer" content="no-referrer">'+linkHandler);
  const fragment=view&&/^[a-z0-9-]+$/i.test(view)?'#'+view:'';
  const content=doc.replaceAll('window.location?.hash',"(window.location.hash||"+JSON.stringify(fragment)+")");
  frame.onload=()=>{if(!signal.aborted)frame.contentWindow.focus()};
  frame.srcdoc=content;frame.hidden=false;
  $('menu').hidden=true;$('back').hidden=false;document.body.classList.add('show')
 }catch(e){
  if(signal.aborted)return;
  $('progress').hidden=true;
  $('msg').textContent=e.name==='OperationError'?'閲覧用URLを確認してください。':'読み込みに失敗しました。最新のSafariまたはChromeで再読み込みしてください。';
  $('lock').hidden=false
 }
}
addEventListener('hashchange',load);load()
