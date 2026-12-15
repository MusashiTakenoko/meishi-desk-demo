'use strict';
window.assetUrl ||= path=>path;
const $ = s=>document.querySelector(s);
const modal = $('#modal'), drawer = $('#drawer'), viewer = $('#viewer'), pop = $('#pop');
const esc = value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const uidOf = id=>state.cards.find(c=>c.id===id);
const pad = n=>String(n).padStart(2,'0');
function dateInput(time){
  const d=new Date(time);
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}
const dateText = t=>dateInput(t).replaceAll('-','/');
const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-96)).replace(/[\s\-ー－]/g,'');
const job = c=>[c.dept,c.title].filter(Boolean).join('　');
const button = (action,ic,label,extra='',attr='')=>`<button type="button" class="icon-btn ${extra}" data-action="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${attr}>${icon(ic)}</button>`;
const favorite = c=>button('favorite','star',c.fav?'お気に入りから外す':'お気に入りに追加',`star ${c.fav?'favorite':''}`,`aria-pressed="${!!c.fav}"`);
const more = ()=>button('more','more','その他の操作','more');
const config = {all:['cards','すべての名刺'],fav:['star','お気に入り'],recent:['clock','最近追加した名刺'],companies:['building','会社一覧'],trash:['trash','ゴミ箱']};
const palette = [
  ['#4688ef','#e9f2ff','#2561b7'], ['#20b489','#e0f7ee','#097e5e'], ['#9972ea','#f0eaff','#7948c5'],
  ['#fa9e41','#fff1df','#ac560d'], ['#20afcb','#e2f7fc','#027b95'], ['#ee7283','#ffeaec','#bf394a'], ['#e6ba3f','#fff6d7','#946307']
];
let state, list=[], ui={nav:'all',tag:'',company:'',q:'',sort:'new',view:'grid',selected:null}, filters={};
let toastTimer, toastUndo, popId, editedTag, writing=false;
function tagStyle(tag){
  const n=state.profile.tagColors?.[tag]??state.tags.indexOf(tag);
  const [dot,bg,fg]=palette[n%palette.length]||palette[0];
  return `--spot:${dot};--pale:${bg};--ink:${fg}`;
}
function labels(tags,limit=Infinity){
  return `<div class="labels">${tags.slice(0,limit).map(t=>`<button data-action="tag" data-value="${esc(t)}" class="tag" style="${tagStyle(t)}"><span class="trim">${esc(t)}</span></button>`).join('')}${tags.length>limit?`<span class="tag" title="${esc(tags.slice(limit).join('、'))}">+${tags.length-limit}</span>`:''}</div>`;
}
function imageOf(c){
  return `<div class="photo">${c.img?`<img class="${c.img.startsWith('data:')?'personal':''}" src="${esc(assetUrl(c.img))}" alt="${esc(c.name||c.company)}の名刺" loading="lazy">`:icon('cards')}</div>`;
}
function toast(message,action){
  const t=$('#toast');
  toastUndo=action;
  clearTimeout(toastTimer);
  t.innerHTML=`${esc(message)}${action?'<button data-action="undo">元に戻す</button>':''}`;
  if(t.showPopover&&!t.matches(':popover-open'))t.showPopover();
  toastTimer=setTimeout(hideToast,action?6500:3400);
}
function hideToast(){const t=$('#toast');t.hidePopover?.();t.innerHTML='';toastUndo=null}
function showModal(html,className='standard'){
  modal.className=className;modal.innerHTML=html;if(!modal.open)modal.showModal();
}
function closeModal(){if(modal.open)modal.close()}
function panel(heading,body,confirm='保存',left='',style='primary'){
  showModal(`<form id="panelForm"><div class="dialog-head"><h2 id="modalHeading">${heading}</h2>${button('closeModal','close','閉じる','space')}</div><div class="panel-body">${body}</div><div class="dialog-foot">${left}<button type="button" class="btn" data-action="closeModal">キャンセル</button><button class="btn ${style}">${confirm}</button></div></form>`);
  return $('#panelForm');
}
function closeDrawer(){ui.selected=null;if(drawer.open)drawer.close()}
function closeNav(){document.body.classList.remove('nav-open')}
function jump(nav='all',value=''){
  ui.nav=nav;ui.tag=nav==='tag'?value:'';ui.company=nav==='company'?value:'';
  ui.q=$('#q').value='';filters={};
  closeNav();closeDrawer();render();window.scrollTo(0,0);
}
async function persist(next){
  if(writing)return false;
  writing=true;
  try{
    await meishiData.save(next);
    state=next;
    render();
    return true;
  } catch(e){
    toast('保存できませんでした。ブラウザの空き容量と保存設定をご確認ください。');
    return false;
  }finally{writing=false}
}
async function commitCard(card){
  const add=!uidOf(card.id);
  const cards=add?[card,...state.cards]:state.cards.map(c=>c.id===card.id?card:c);
  if(!await persist({...state,cards,tags:[...new Set([...state.tags,...card.tags])]}))return false;
  closeModal();
  if(add){ui.sort='new';jump();toast('名刺を登録しました')}
  else{if(drawer.open)detail(card.id);toast('名刺を更新しました')}
  return true;
}
const replaceCard = (c,fields)=>persist({...state,cards:state.cards.map(x=>x.id===c.id?{...x,...fields}:x)});
async function setTrash(c,trash){
  if(await replaceCard(c,{deletedAt:trash?Date.now():null})){
    closeDrawer();
    toast(trash?'ゴミ箱に移動しました':'名刺を復元しました',()=>replaceCard(c,{deletedAt:c.deletedAt}));
  }
}
function purge(c){
  panel('名刺を完全に削除しますか？',`<p>「${esc(c.name||c.company)}」の名刺とメモを削除します。この操作は取り消せません。</p>`,'完全に削除','','negative').onsubmit=async e=>{
    e.preventDefault();
    if(await persist({...state,cards:state.cards.filter(x=>x.id!==c.id)})){
      closeModal();closeDrawer();toast('名刺を完全に削除しました');
    }
  };
}
function grouped(cards){
  const map=new Map();
  for(const c of cards){const key=c.company||'';if(!map.has(key))map.set(key,[]);map.get(key).push(c)}
  return map;
}
function navItem(key,name,count,leading,active){
  return `<button data-action="nav" data-value="${key}" data-tag="${esc(name)}" class="nav-link ${active?'active':''}" ${active?'aria-current="page"':''}>${leading}<span class="trim">${esc(name)}</span><span class="nav-count">${count}</span></button>`;
}
function renderSide(active){
  const counts={all:active.length,fav:active.filter(c=>c.fav).length,recent:active.filter(isRecent).length,companies:grouped(active).size,trash:state.cards.length-active.length};
  function item(key){
    const [ic,name]=config[key];return navItem(key,name,counts[key],icon(ic),ui.nav===key||(ui.nav==='company'&&key==='companies'));
  }
  $('#navigation').innerHTML=['all','fav','recent','companies'].map(item).join('');
  $('#tags').innerHTML=state.tags.map(t=>`<div class="tag-nav">${navItem('tag',t,active.filter(c=>c.tags.includes(t)).length,`<i class="dot" style="${tagStyle(t)}"></i>`,ui.tag===t)}${button('editTag','more','タグを編集','','data-value="'+esc(t)+'"')}</div>`).join('');
  $('#trashNav').innerHTML=item('trash');
  $('#account').innerHTML=`<img class="avatar" alt="" src="${esc(assetUrl('cards/profile.webp'))}"><span class="trim">${esc(state.profile.name)}</span>${icon('down')}`;
}
const isRecent=c=>Date.now()-c.createdAt<7*864e5;
function filtered(){
  const query=ui.q.normalize('NFKC').trim().split(/\s+/).map(normalize);
  const cards=state.cards.filter(c=>{
    if(!!c.deletedAt!==(ui.nav==='trash'))return false;
    if((ui.nav==='fav'||filters.fav)&&!c.fav)return false;
    if(ui.nav==='recent'&&!isRecent(c))return false;
    if(ui.nav==='tag'&&!c.tags.includes(ui.tag))return false;
    if(ui.nav==='company'&&c.company!==ui.company)return false;
    if(filters.tags?.some(t=>!c.tags.includes(t)))return false;
    if(filters.from&&dateInput(c.createdAt)<filters.from)return false;
    if(filters.to&&dateInput(c.createdAt)>filters.to)return false;
    if(!ui.q)return true;
    const haystack=normalize([c.name,c.kana,c.company,c.dept,c.title,c.email,c.tel,c.address,c.memo,...c.tags].join('|'));
    return query.every(q=>haystack.includes(q));
  });
  const compare={
    new:(a,b)=>b.createdAt-a.createdAt,old:(a,b)=>a.createdAt-b.createdAt,
    name:(a,b)=>(a.kana||a.name).localeCompare(b.kana||b.name,'ja'),
    co:(a,b)=>a.company.replace(/株式会社/g,'').localeCompare(b.company.replace(/株式会社/g,''),'ja')
  };
  return cards.sort(compare[ui.sort]);
}
function controls(c){
  return `${c.deletedAt?button('restore','restore','復元'):favorite(c)}${more()}`;
}
function tile(c){
  return `<article class="tile" data-id="${esc(c.id)}" data-action="open">
    ${imageOf(c)}
    <div class="meta">
      <div class="meta-head"><button class="name" data-action="open">${esc(c.name||c.company)}</button>${controls(c)}</div>
      <div class="company-name trim">${esc(c.name?c.company:'')}</div>
      <div class="job trim">${esc(job(c))}</div>
      <div class="card-foot">${labels(c.tags,2)}<span class="date" title="登録日">${icon('calendar')}${dateText(c.createdAt)}</span></div>
    </div>
  </article>`;
}
function table(cards){
  return `<table class="table"><thead><tr><th class="employee">氏名</th><th>会社名・部署</th><th class="mail-col">メールアドレス</th><th class="label-col">タグ</th><th class="registered">登録日</th><th class="controls"></th></tr></thead><tbody>${cards.map(c=>`
    <tr data-id="${esc(c.id)}" data-action="open">
      <td class="employee"><div class="row who">${imageOf(c)}<button data-action="open" class="name">${esc(c.name||c.company)}</button></div></td>
      <td><div>${esc(c.company)}</div><div class="sub small">${esc(job(c))}</div></td>
      <td class="mail-col">${esc(c.email)}</td>
      <td class="label-col">${labels(c.tags)}</td>
      <td class="registered sub">${dateText(c.createdAt)}</td>
      <td class="controls"><div class="row">${controls(c)}</div></td>
    </tr>`).join('')}</tbody></table>`;
}
function renderResults(){
  list=filtered();
  const companies=ui.nav==='companies', groups=companies?grouped(list):null;
  $('#title').textContent=ui.nav==='tag'?ui.tag:ui.nav==='company'?(ui.company||'会社名なし'):config[ui.nav][1];
  $('#count').textContent=companies?`${groups.size} 社`:`${list.length} 件`;
  $('.segment').hidden=companies;
  $('#sort').value=ui.sort;$('#sortText').textContent=$('#sort').selectedOptions[0].text;
  document.querySelectorAll('.segment button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.action===ui.view));
  const conditions=[...(filters.tags||[]),filters.fav?'お気に入り':'',filters.from||filters.to?`${filters.from||''} 〜 ${filters.to||''}`:''].filter(Boolean);
  $('#filter').classList.toggle('on',!!conditions.length);
  $('#conditions').innerHTML=(ui.nav==='company'?'<button data-action="companies" class="link">‹ 会社一覧に戻る</button>':ui.nav==='recent'?'<span class="sub small">過去7日間に登録した名刺</span>':'')+
    (conditions.length?conditions.map(t=>`<span class="tag">${esc(t)}</span>`).join('')+'<button class="link" data-action="resetFilters">絞り込みを解除</button>':'');
  let contents;
  if(!list.length){
    const filtered=!!(conditions.length||ui.q);
    contents=`<div class="empty">${icon(filtered?'search':config[ui.nav]?.[0]||'cards')}<h2>${filtered?'該当する名刺がありません':ui.nav==='trash'?'ゴミ箱は空です':'名刺がありません'}</h2><button class="btn" data-action="${filtered?'resetSearch':'home'}">${filtered?'検索条件をクリア':'すべての名刺に戻る'}</button></div>`;
  }else if(companies){
    contents=`<div class="company-grid">${[...groups].map(([co,people])=>`<button class="company" data-action="company" data-value="${esc(co)}"><div class="row">${icon('building')}<h3>${esc(co||'会社名なし')}</h3><span class="sub">${people.length}名</span>${icon('next')}</div><p>${esc(people.map(c=>c.name).join('、'))}</p></button>`).join('')}</div>`;
  }else contents=ui.view==='grid'?`<div class="grid">${list.map(tile).join('')}</div>`:table(list);
  $('#content').innerHTML=contents;
  $('#content').setAttribute('aria-busy','false');
}
function render(){
  renderSide(state.cards.filter(c=>!c.deletedAt));
  renderResults();
}
function detail(id){
  const c=uidOf(id);
  if(!c)return;
  ui.selected=id;
  const i=list.findIndex(x=>x.id===id);
  const related=state.cards.filter(x=>!x.deletedAt&&c.company&&x.company===c.company&&x.id!==id);
  const contacts=[
    ['mail','メールアドレス',c.email,'mailto:'+encodeURIComponent(c.email).replace('%40','@')],
    ['phone','電話番号',c.tel,'tel:'+String(c.tel).replace(/[^\d+]/g,'')],
    ['pin','住所',c.address,'']
  ].filter(r=>r[2]);
  drawer.innerHTML=`<div class="dialog-head"><h2>名刺の詳細</h2><div class="space"></div>
    ${i>=0?button('prev','prev','前の名刺','',i===0?'disabled':'')+button('next','next','次の名刺','',i===list.length-1?'disabled':''):''}
    ${button('closeDrawer','close','閉じる')}</div>
    <div class="details">
      ${c.img?`<button class="preview" data-action="zoom" aria-label="名刺を拡大">${imageOf(c)}<span>${icon('zoom')}</span></button>`:''}
      <div class="row detail-name"><h2>${esc(c.name||c.company)}</h2>${c.deletedAt?'':favorite(c)}</div>
      ${c.kana?`<p class="sub small">${esc(c.kana)}</p>`:''}
      ${c.company?`<button data-action="company" class="link co-link" data-value="${esc(c.company)}">${esc(c.company)}</button>`:''}
      <div class="sub">${esc(job(c))}</div>
      ${labels(c.tags)}
      ${contacts.map(([ic,label,value,url])=>`<div class="detail-row">${icon(ic)}<div><div class="sub small">${label}</div>${url?`<a href="${url}">${esc(value)}</a>`:esc(value)}</div>${button('copy','copy',label+'をコピー','space',`data-value="${esc(value)}"`)}</div>`).join('')}
      <section class="memo"><div class="row"><h3>メモ</h3>${!c.deletedAt?button('memo','edit','メモを編集','space'):''}</div><p>${esc(c.memo||'メモはありません')}</p></section>
      ${related.length?`<h3>同じ会社の名刺</h3>${related.map(x=>`<button class="related row" data-action="open" data-id="${esc(x.id)}">${imageOf(x)}<div class="trim">${esc(x.name)}<div class="sub small trim">${esc(job(x))}</div></div><span class="space">${icon('next')}</span></button>`).join('')}`:''}
      <p class="sub small">登録日　${dateText(c.createdAt)}</p>
    </div>
    <div class="dialog-foot">${c.deletedAt?
    '<button class="btn danger" data-action="purge">完全に削除</button><button class="btn primary" data-action="restore">復元する</button>':
    `${button('trash','trash','ゴミ箱に移動','danger')}<button class="btn space" data-action="vcard">${icon('download')}連絡先を保存</button><button class="btn primary" data-action="edit">${icon('edit')}編集</button>`}</div>`;
  if(!drawer.open)drawer.showModal();
  $('.details').scrollTop=0;
}
function memoEditor(c){
  const form=panel('メモを編集',`<label class="field">${esc(c.name)}<textarea autofocus name="memo" rows="6" placeholder="商談の内容や次回の予定など">${esc(c.memo)}</textarea></label>`);
  form.onsubmit=async e=>{e.preventDefault();if(await replaceCard(c,{memo:form.elements.memo.value})){closeModal();detail(c.id);toast('メモを保存しました')}};
}
function openFilters(){
  const form=panel('絞り込み',`<h3>登録日</h3><div class="row date-range"><label class="field">開始日<input type="date" name="from" value="${filters.from||''}"></label><label class="field">終了日<input type="date" name="to" value="${filters.to||''}"></label></div>
    <label class="choice"><input type="checkbox" name="fav" ${filters.fav?'checked':''}>お気に入りのみ</label>
    <h3>タグ</h3><div class="small sub">選択したタグをすべて含む名刺を表示します。</div>
    <div class="choices">${state.tags.map(t=>`<label class="choice"><input type="checkbox" name="tags" value="${esc(t)}" ${filters.tags?.includes(t)?'checked':''}><i class="dot" style="${tagStyle(t)}"></i><span class="trim">${esc(t)}</span></label>`).join('')}</div>`,
    '適用','<button type="button" class="link" data-action="clearForm">リセット</button><div class="space"></div>');
  form.onsubmit=e=>{
    e.preventDefault();
    const fd=new FormData(form),from=fd.get('from'),to=fd.get('to');
    if(to&&from>to)return toast('終了日は開始日以降に設定してください');
    filters={tags:fd.getAll('tags'),fav:fd.has('fav'),from,to};closeModal();renderResults();window.scrollTo(0,0);
  };
}
function tagEditor(old=''){
  editedTag=old;
  const color=state.profile.tagColors?.[old]??(old?state.tags.indexOf(old):state.tags.length)%palette.length;
  const form=panel(old?'タグを編集':'タグを作成',`<label class="field">タグ名<input name="label" value="${esc(old)}" required maxlength="30" placeholder="例　新規提案" autofocus></label><h3>色</h3><div class="palette">${palette.map(([hex],i)=>`<label style="--spot:${hex}"><input name="color" type="radio" aria-label="${['青','緑','紫','オレンジ','水色','赤','黄'][i]}" value="${i}" ${i===color?'checked':''}>${icon('check')}</label>`).join('')}</div>`,
    old?'保存':'作成',old?'<button type="button" class="link danger" data-action="dropTag">タグを削除</button><div class="space"></div>':'');
  form.onsubmit=async e=>{
    e.preventDefault();
    const fd=new FormData(form),label=fd.get('label').trim();
    if(!label)return toast('タグ名を入力してください');
    if(label!==old&&state.tags.includes(label))return toast('同じ名前のタグがあります');
    await updateTag(old,label,Number(fd.get('color')));
  };
}
async function updateTag(old,label,color){
  const tags=old?state.tags.map(t=>t===old?label:t).filter(Boolean):[...state.tags,label];
  const cards=state.cards.map(c=>({...c,tags:c.tags.map(t=>t===old?label:t).filter(Boolean)}));
  const colors=Object.fromEntries(state.tags.map((t,i)=>[t,state.profile.tagColors?.[t]??i%palette.length]));
  if(old)delete colors[old];
  const profile={...state.profile,tagColors:label?{...colors,[label]:color}:colors};
  if(await persist({...state,cards,tags,profile})){
    closeModal();jump(label?'tag':'all',label);toast(!old?'タグを作成しました':label?'タグを変更しました':'タグを削除しました');
  }
}
function settings(){
  const active=state.cards.filter(c=>!c.deletedAt);
  const form=panel('設定',`<div class="row"><img class="avatar" src="${assetUrl('cards/profile.webp')}" alt=""><h3>プロフィール</h3></div>
    <label class="field">氏名<input name="person" required value="${esc(state.profile.name)}" maxlength="40"></label>
    <label class="field">部署<input name="dept" value="${esc(state.profile.dept)}" maxlength="60"></label>
    <h3>名刺データ</h3><p>登録済み ${active.length}件　今月の登録 ${active.filter(c=>dateInput(c.createdAt).slice(0,7)===dateInput(Date.now()).slice(0,7)).length}件</p>
    <p class="sub">名刺と写真はこのブラウザに保存されます。ブラウザのサイトデータを削除すると、追加・編集した内容も削除されます。</p>`);
  form.onsubmit=async e=>{
    e.preventDefault();const fd=new FormData(form);
    const name=fd.get('person').trim();if(!name)return toast('氏名を入力してください');
    if(await persist({...state,profile:{...state.profile,name,dept:fd.get('dept').trim()}})){closeModal();toast('設定を保存しました')}
  };
}
function download(text,type,name){
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name.replace(/[\\/:*?"<>|]/g,'_');a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function exportCSV(){
  const all=state.cards.filter(c=>!c.deletedAt);
  if(!all.length)return toast('出力する名刺がありません');
  const select=ui.nav!=='trash'&&list.length!==all.length&&list.length;
  const form=panel('CSVエクスポート',`<p>連絡先、タグ、メモ、登録日を書き出します。写真は含まれません。</p>
    <label class="choice"><input type="radio" name="range" value="all" ${select?'':'checked'}>すべての名刺（${all.length}件）</label>
    ${select?`<label class="choice"><input type="radio" name="range" value="view" checked>表示中の名刺（${list.length}件）</label>`:''}`,'ダウンロード');
  form.onsubmit=e=>{
    e.preventDefault();const chosen=new FormData(form).get('range')==='view'?list:all;
    const rows=[['氏名','ふりがな','会社名','部署','役職','メール','電話','住所','タグ','メモ','登録日'],...chosen.map(c=>[c.name,c.kana,c.company,c.dept,c.title,c.email,c.tel,c.address,c.tags.join(' / '),c.memo,dateText(c.createdAt)])];
    const cell=v=>'"'+String(v??'').replace(/^(?=\s*[=+\-@])/,"'").replaceAll('"','""')+'"';
    download('\ufeff'+rows.map(r=>r.map(cell).join(',')).join('\r\n'),'text/csv;charset=utf-8',`名刺一覧_${dateInput(Date.now())}.csv`);
    closeModal();toast(`${chosen.length}件をCSVに書き出しました`);
  };
}
function vcard(c){
  const safe=s=>String(s||'').replace(/[\\,;]/g,'\\$&').replace(/\r?\n/g,'\\n');
  const [last,...first]=(c.name||c.company).split(/\s+/);
  const values=['BEGIN:VCARD','VERSION:3.0',`N:${safe(last)};${safe(first.join(' '))};;;`,`FN:${safe(c.name||c.company)}`,`ORG:${safe(c.company)};${safe(c.dept)}`,`TITLE:${safe(c.title)}`,`TEL;TYPE=WORK:${safe(c.tel)}`,`EMAIL:${safe(c.email)}`,`ADR;TYPE=WORK:;;${safe(c.address)};;;;`,'END:VCARD',''];
  download(values.join('\r\n'),'text/vcard;charset=utf-8',(c.name||c.company)+'.vcf');
}
function popup(anchor,items,id){
  popId=id;
  pop.innerHTML=items.map(([action,ic,text])=>`<button class="pop-item ${['trash','purge'].includes(action)?'danger':''}" data-action="${action}">${icon(ic)}${esc(text)}</button>`).join('');
  pop.hidden=false;
  const r=anchor.getBoundingClientRect(),maxLeft=innerWidth-pop.offsetWidth-10;
  pop.style.left=Math.max(10,Math.min(maxLeft,r.right-pop.offsetWidth))+'px';
  pop.style.top=(r.bottom+6+pop.offsetHeight>innerHeight?Math.max(6,r.top-pop.offsetHeight-6):r.bottom+6)+'px';
  pop.querySelector('button')?.focus({preventScroll:true});
}
function cardMenu(anchor,c){
  const items=c.deletedAt?[['restore','restore','復元'],['purge','trash','完全に削除']]:
    [['edit','edit','名刺を編集'],...(c.email?[['copyMail','copy','メールをコピー']]:[]),['vcard','download','連絡先を保存'],['trash','trash','ゴミ箱に移動']];
  popup(anchor,items,c.id);
}
async function copyText(text){
  try{await navigator.clipboard.writeText(text);toast('コピーしました')}
  catch{showModal(`<div class="dialog-head"><h2 id="modalHeading">コピーする文字を選択</h2>${button('closeModal','close','閉じる','space')}</div><div class="panel-body"><label class="field"><input readonly value="${esc(text)}"></label></div>`);modal.querySelector('input').select()}
}
function step(delta){
  const target=list[list.findIndex(c=>c.id===ui.selected)+delta];
  if(target)detail(target.id);
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-action]');
  const openMenu=!pop.hidden;
  pop.hidden=true;
  if(!b||!state)return;
  const action=b.dataset.action,value=b.dataset.value;
  const id=b.closest('[data-id]')?.dataset.id??(pop.contains(b)?popId:ui.selected);
  const c=uidOf(id);
  const actions={
    menu:()=>document.body.classList.add('nav-open'),closeNav,home:()=>jump(),nav:()=>jump(value,b.dataset.tag),
    tag:()=>jump('tag',value),companies:()=>jump('companies'),company:()=>jump('company',value),
    grid:()=>setView('grid'),list:()=>setView('list'),
    profile:()=>{if(!openMenu)popup(b,[['settings','person','プロフィール設定'],['export','download','CSVエクスポート']])},
    settings,export:exportCSV,filters:openFilters,
    clearForm:()=>{modal.querySelectorAll('input').forEach(el=>{if(el.type==='date')el.value='';else el.checked=false})},
    resetFilters:()=>{filters={};renderResults()},resetSearch:()=>{filters={};clearQuery()},clearQuery,
    editTag:()=>tagEditor(value),newTag:()=>tagEditor(),
    dropTag:()=>{panel('タグを削除しますか？',`<p>すべての名刺から「${esc(editedTag)}」を外します。名刺は残ります。</p>`,'削除','','negative').onsubmit=ev=>{ev.preventDefault();updateTag(editedTag,'')}},
    open:()=>detail(id),closeDrawer,closeModal,more:()=>cardMenu(b,c),prev:()=>step(-1),next:()=>step(1),
    favorite:async()=>{if(await replaceCard(c,{fav:!c.fav})&&drawer.open)detail(id)},
    add:()=>openEditor(null),edit:()=>openEditor(c),memo:()=>memoEditor(c),
    trash:()=>setTrash(c,true),restore:()=>setTrash(c,false),purge:()=>purge(c),undo:()=>{toastUndo?.();hideToast()},
    vcard:()=>vcard(c),copyMail:()=>copyText(c.email),copy:()=>copyText(value),
    zoom:()=>{viewer.innerHTML=`<img src="${esc(assetUrl(c.img))}" alt="${esc(c.name)}の名刺">${button('closeZoom','close','閉じる')}`;viewer.showModal()},
    closeZoom:()=>viewer.close()
  };
  actions[action]?.();
});
function clearQuery(){ui.q=$('#q').value='';renderResults();$('#q').focus()}
function setView(view){ui.view=view;renderResults();preferences()}
function preferences(){try{localStorage.setItem('md-display',JSON.stringify({sort:ui.sort,view:ui.view}))}catch{}}
$('#q').oninput=e=>{ui.q=e.target.value;renderResults();window.scrollTo(0,0)};
$('#sort').onchange=e=>{ui.sort=e.target.value;renderResults();preferences()};
document.addEventListener('keydown',e=>{
  if(e.isComposing||!state||modal.open||viewer.open)return;
  if(drawer.open){
    if(e.key==='ArrowLeft')step(-1);
    if(e.key==='ArrowRight')step(1);
    return;
  }
  if(e.key==='Escape'){
    if(!pop.hidden)pop.hidden=true;
    else if(document.body.classList.contains('nav-open'))closeNav();
    else if(ui.q)clearQuery();
    return;
  }
  if(((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')||(e.key==='/'&&!e.target.matches('input,textarea,select'))){
    e.preventDefault();closeNav();pop.hidden=true;$('#q').focus();$('#q').select();
  }
});
for(const dialog of [modal,drawer,viewer]){
  dialog.addEventListener('click',e=>{
    if(e.target!==dialog)return;
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom){
      if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();
    }
  });
}
drawer.onclose=()=>{ui.selected=null};
window.addEventListener('scroll',()=>pop.hidden=true);
function fitSearch(){
  $('#q').placeholder = innerWidth<490?'氏名・会社名で検索':'氏名・会社名・タグなどで検索';
}
window.addEventListener('resize',()=>{pop.hidden=true;if(innerWidth>940)closeNav();fitSearch()});
async function start(){
  fitSearch();
  state=await meishiData.load();
  try{
    const pref=JSON.parse(localStorage.getItem('md-display'));
    if(['grid','list'].includes(pref?.view))ui.view=pref.view;
    if(['new','old','name','co'].includes(pref?.sort))ui.sort=pref.sort;
  }catch{}
  if(/Mac/.test(navigator.platform))$('kbd').textContent='⌘ K';
  render();
}
start().catch(err=>{console.error(err);toast('名刺を開けませんでした。ページを再読み込みしてください。')});
