// Пётр и Юлия · привязанный проект Apps Script для личной Google Таблицы.
// Токен и оба ID вводятся в окне владельца. В doGet и doPost их нет.
const WEDDING = {
  drinks: ['Белое вино','Красное вино','Шампанское','Водка','Виски','Коньяк','Безалкогольное'],
  mains: ['Мясо','Рыба'],
  fields: ['Дата и время, МСК','Гость','Придёт','Напитки','Горячее','Жених','Невеста','Ключ','Версия','Следующая попытка','Попытки','Сообщение'],
  sent: 'Отправлено', waiting: 'В очереди', active: 'Отправляется', failed: 'Проверить', limit: 5
};

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Свадьба')
    .addItem('Подключить Telegram','openWeddingSettings')
    .addItem('Подготовить лист анкет','prepareWedding')
    .addItem('Повторить неудачные отправки','retryFromMenu')
    .addToUi();
}

function ownerSheet_() {
  const book=SpreadsheetApp.getActiveSpreadsheet();
  if(!book)throw new Error('Откройте меню в личной таблице.');
  const owner=book.getOwner();
  const editor=Session.getActiveUser().getEmail();
  if(!owner||!editor||owner.getEmail().toLowerCase()!==editor.toLowerCase())throw new Error('Настройки доступны владельцу таблицы.');
  return book;
}

function prepareWedding(){
  const book=ownerSheet_();
  const props=PropertiesService.getScriptProperties();
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))throw new Error('Повторите попытку через минуту.');
  try{
    let sheet=book.getSheetByName('Анкеты');
    if(!sheet){
      const empty=book.getSheets();
      if(empty.length===1&&!empty[0].getLastRow())sheet=empty[0].setName('Анкеты');
      else sheet=book.insertSheet('Анкеты');
    }
    if(sheet.getLastRow()&&sheet.getRange(1,1,1,12).getValues()[0].join('|')!==WEDDING.fields.join('|'))throw new Error('На листе уже есть другие данные.');
    if(!sheet.getLastRow()){
      const header=sheet.getRange(1,1,1,12);
      header.setValues([WEDDING.fields]).setBackground('#254b98').setFontColor('#ffffff').setFontWeight('bold');
      sheet.setRowHeight(1,36);sheet.setFrozenRows(1);
      [170,200,90,255,125,145,145].forEach((width,i)=>sheet.setColumnWidth(i+1,width));
      sheet.hideColumns(8,5);
    }
    SpreadsheetApp.flush();
    props.setProperties({BOOK:book.getId(),TAB:String(sheet.getSheetId())},false);
  }finally{lock.releaseLock();}
}

function openWeddingSettings(){
  ownerSheet_();
  const html=HtmlService.createHtmlOutput(`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8">
  <style>
  body{font:15px/1.48 system-ui;color:#20365c;margin:16px}strong{color:#254b98}
  p{margin:8px 0 12px}label{font-weight:600;display:block}input,button{font:inherit;width:100%;box-sizing:border-box;border-radius:10px}
  input{padding:9px 12px;margin:4px 0 12px;border:1px solid #abbbce}button{background:#254b98;color:white;border:0;padding:11px;cursor:pointer}button:disabled{opacity:.65}
  #note{white-space:pre-line;font-size:14px}#note.error{color:#9b3924}
  </style></head><body>
  <p>Перед проверкой Пётр и Юлия должны открыть бота в Telegram и нажать «Старт».</p>
  <form id="settings" autocomplete="off" method="post">
  <label>Токен от @BotFather<input name="token" type="password" maxlength="120" autocomplete="new-password" required></label>
  <label>ID жениха<input name="first" inputmode="numeric" pattern="[1-9][0-9]{3,15}" required></label>
  <label>ID невесты<input name="second" inputmode="numeric" pattern="[1-9][0-9]{3,15}" required></label>
  <button id="go" type="submit">Проверить бота и оба чата</button></form>
  <p id="note" role="status">Проверка не отправляет сообщений. Не предоставляйте другим людям доступ на редактирование этой таблицы.</p>
  <script>
  const form=document.getElementById('settings'),go=document.getElementById('go'),note=document.getElementById('note');
  let verified='';
  form.oninput=()=>{verified='';go.textContent='Проверить бота и оба чата';note.textContent='';};
  form.onsubmit=e=>{
    e.preventDefault();
    const data=Object.fromEntries(new FormData(form));data.verified=verified;
    go.disabled=true;note.className='';note.textContent='Проверяем…';
    for(const input of form.querySelectorAll('input'))input.disabled=true;
    function finish(result){
      for(const input of form.querySelectorAll('input'))input.disabled=false;
      go.disabled=false;
      if(result&&result.saved){
        form.reset();form.hidden=true;note.textContent='Готово. Ответы сохранятся на листе «Анкеты», уведомления получат оба чата.';return;
      }
      if(!result||result.error){note.className='error';note.textContent=result&&result.error||'Проверьте права на таблицу и повторите попытку.';return;}
      verified=result.check;note.textContent=result.label;go.textContent='Подключить оба чата';
    }
    google.script.run.withSuccessHandler(finish).withFailureHandler(()=>finish(null)).configureWedding(data);
  };
  </script></body></html>`).setWidth(440).setHeight(520);
  SpreadsheetApp.getUi().showModalDialog(html,'Telegram для двоих');
}

function configureWedding(data){
  const book=ownerSheet_();
  const token=String(data.token||'').trim(), first=String(data.first||'').trim(), second=String(data.second||'').trim();
  if(!/^\d{5,14}:[\w-]{25,100}$/.test(token))return {error:'Проверьте токен от @BotFather.'};
  if(first===second||![first,second].every(v=>/^[1-9]\d{3,15}$/.test(v)))return {error:'Нужны два разных личных ID.'};
  const bot=tg_(token,'getMe',{});
  if(!bot.ok||!bot.value.is_bot||!bot.value.username)return {error:'Не удалось проверить бота. Проверьте токен и доступ к Telegram.'};
  const labels=[];
  for(const id of [first,second]){
    const chat=tg_(token,'getChat',{chat_id:id});
    if(!chat.ok||chat.value.type!=='private'||String(chat.value.id)!==id){
      return {error:'Бот @'+bot.value.username+' не видит чат '+(id===first?'жениха':'невесты')+'. Проверьте ID и нажмите «Старт» в этом боте.'};
    }
    labels.push(chat.value.username?'@'+chat.value.username:chat.value.first_name||'Личный чат');
  }
  const check=hash_([bot.value.id,first,second].join('/'));
  if(data.verified!==check)return {check:check,label:'Бот @'+bot.value.username+'\nЖених — '+labels[0]+'\nНевеста — '+labels[1]+'\nПроверьте получателей перед подключением.'};
  const props=PropertiesService.getScriptProperties();
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(10000))return {error:'Попробуйте снова через минуту.'};
  try{
    const existing=props.getProperties();
    if(existing.GROOM_ID&&(existing.GROOM_ID!==first||existing.BRIDE_ID!==second)){
      return {error:'В этой таблице уже настроены другие получатели. Проверьте ID, чтобы старые анкеты не попали в чужие чаты.'};
    }
    let sheet=book.getSheetByName('Анкеты');
    if(!sheet)sheet=book.insertSheet('Анкеты');
    if(sheet.getLastRow()&&sheet.getRange(1,1,1,12).getValues()[0].join('|')!==WEDDING.fields.join('|'))return {error:'На листе «Анкеты» есть другие данные. Переименуйте его и повторите попытку.'};
    if(!sheet.getLastRow()){
      const header=sheet.getRange(1,1,1,12);
      header.setValues([WEDDING.fields]).setBackground('#254b98').setFontColor('#ffffff').setFontWeight('bold');
      sheet.setFrozenRows(1);
      [166,195,90,270,126,138,138].forEach((width,i)=>sheet.setColumnWidth(i+1,width));
      sheet.hideColumns(8,5);
    }
    SpreadsheetApp.flush();
    if(!ScriptApp.getProjectTriggers().some(t=>t.getHandlerFunction()==='retryWedding_')){
      ScriptApp.newTrigger('retryWedding_').timeBased().everyMinutes(10).create();
    }
    props.setProperties({BOT_TOKEN:token,GROOM_ID:first,BRIDE_ID:second,BOOK:book.getId(),TAB:String(sheet.getSheetId())},false);
    return {saved:true};
  }finally{lock.releaseLock();}
}

function tg_(token,method,body){
  try{
    const response=UrlFetchApp.fetch('https://api.telegram.org/bot'+token+'/'+method,{
      method:'post',contentType:'application/json',payload:JSON.stringify(body),
      muteHttpExceptions:true,followRedirects:false,validateHttpsCertificates:true
    });
    const result=JSON.parse(response.getContentText());
    if(response.getResponseCode()===200&&result.ok===true&&result.result)return {ok:true,value:result.result};
    // Only an explicit API refusal is safe to retry automatically.
    return {ok:false,retry:result.ok===false};
  }catch(_){return {ok:false,retry:false};}
}

function hash_(text){
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,text,Utilities.Charset.UTF_8)
    .map(x=>('0'+((x+256)%256).toString(16)).slice(-2)).join('');
}
function output_(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return output_({service:'wedding-rsvp'});}
function sheet_(cfg){
  if(!cfg.BOOK||!cfg.TAB)return null;
  const sheet=SpreadsheetApp.openById(cfg.BOOK).getSheetById(Number(cfg.TAB));
  if(!sheet||sheet.getRange(1,1,1,12).getValues()[0].join('|')!==WEDDING.fields.join('|'))return null;
  return sheet;
}
function normalize_(data){
  if(typeof data.name!=='string'||typeof data.attending!=='boolean')return null;
  const name=data.name.trim().replace(/\s+/g,' ');
  if(name.length>100||!/^[\p{L}][\p{L}\p{M}’'.-]*(?: [\p{L}][\p{L}\p{M}’'.-]*)+$/u.test(name))return null;
  if(!data.attending)return {name:name,attending:false,drinks:[],main:''};
  if(!Array.isArray(data.drinks)||data.drinks.length>WEDDING.drinks.length||!data.drinks.length||
    !data.drinks.every(d=>WEDDING.drinks.indexOf(d)>=0)||WEDDING.mains.indexOf(data.main)<0)return null;
  return {name:name,attending:true,drinks:WEDDING.drinks.filter(d=>data.drinks.indexOf(d)>=0),main:data.main};
}
function rowFor_(sheet,id){
  const count=sheet.getLastRow()-1;
  if(count<1)return 0;
  const cell=sheet.getRange(2,8,count,1).createTextFinder(id).matchEntireCell(true).findNext();
  return cell?cell.getRow():0;
}
function answer_(row){
  return {name:String(row[1]),attending:row[2]==='Да',drinks:row[3]?String(row[3]).split(', '):[],main:String(row[4]||'')};
}
function time_(){return Utilities.formatDate(new Date(),'Europe/Moscow','dd.MM.yyyy HH:mm:ss');}
function validKey_(key){
  return typeof key==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key);
}
function doPost(e){
  let data;
  try{
    const raw=e.postData.contents;
    if(typeof raw!=='string'||raw.length>4096)return output_({code:'invalid'});
    data=JSON.parse(raw);
  }catch(_){return output_({code:'invalid'});}
  if(!data||!validKey_(data.key)||data.website||!['save','read'].includes(data.action))return output_({code:'invalid'});
  const value=data.action==='save'?normalize_(data):null;
  if(data.action==='save'&&!value)return output_({code:'invalid'});
  let saved=false;
  try{
    const cfg=PropertiesService.getScriptProperties().getProperties();
    const sheet=sheet_(cfg);
    if(!sheet)return output_({code:'setup'});
    const id=hash_(data.key),lock=LockService.getScriptLock();
    if(!lock.tryLock(10000))return output_({code:'busy'});
    let revision;
    try{
      const n=rowFor_(sheet,id);
      const old=n?sheet.getRange(n,1,1,12).getValues()[0]:null;
      if(data.action==='read')return output_({reply:old?answer_(old):null});
      if(old&&JSON.stringify(answer_(old))===JSON.stringify(value))return output_({saved:true});
      const cache=CacheService.getScriptCache();
      const bucket='save-'+Math.floor(Date.now()/60000),count=Number(cache.get(bucket)||0);
      const perKey='edit-'+id,edits=Number(cache.get(perKey)||0);
      if(count>=35||edits>=6)return output_({code:'busy'});
      cache.put(bucket,String(count+1),90);cache.put(perKey,String(edits+1),60);
      revision=Utilities.getUuid();
      const row=[time_(),value.name,value.attending?'Да':'Нет',value.drinks.join(', '),value.main,
        WEDDING.waiting,WEDDING.waiting,id,revision,0,0,old?'Гость изменил ответ':'Новый ответ'];
      if(n)sheet.getRange(n,1,1,12).setValues([row]);else sheet.appendRow(row);
      SpreadsheetApp.flush();saved=true;
    }finally{lock.releaseLock();}
    if(cfg.BOT_TOKEN&&cfg.GROOM_ID&&cfg.BRIDE_ID)deliver_(cfg,sheet,id,revision);
    return output_({saved:true});
  }catch(_){return output_(saved?{saved:true}:{code:'unavailable'});}
}

// Only short, local sheet operations hold the lock. A pending revision cannot be overwritten by an earlier notification.
function deliver_(cfg,sheet,id,revision){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(8000))return;
  let row,targets=[];
  try{
    const n=rowFor_(sheet,id);
    if(!n)return;
    const range=sheet.getRange(n,1,1,12);row=range.getValues()[0];
    if(row[8]!==revision||Number(row[9])>Date.now())return;
    for(let i=0;i<2;i++){
      if(row[5+i]===WEDDING.active)row[5+i]=WEDDING.failed;
      if(row[5+i]!==WEDDING.waiting)continue;
      targets.push(i);row[5+i]=WEDDING.active;
    }
    if(!targets.length){range.setValues([row]);SpreadsheetApp.flush();return;}
    row[10]=Number(row[10])+1;
    row[9]=Date.now()+15*60*1000;
    range.setValues([row]);SpreadsheetApp.flush();
  }finally{lock.releaseLock();}

  const lines=[row[11]+' · Пётр и Юлия',row[1],row[2]==='Да'?'Придёт':'Не сможет прийти'];
  if(row[2]==='Да')lines.push('Напитки — '+row[3],'Горячее — '+row[4]);
  lines.push(row[0]+' МСК');
  const states=targets.map(i=>{
    const result=tg_(cfg.BOT_TOKEN,'sendMessage',{
      chat_id:i===0?cfg.GROOM_ID:cfg.BRIDE_ID,text:lines.join('\n'),link_preview_options:{is_disabled:true}
    });
    return result.ok?WEDDING.sent:result.retry&&row[10]<WEDDING.limit?WEDDING.waiting:WEDDING.failed;
  });
  if(!lock.tryLock(10000))return;
  try{
    const n=rowFor_(sheet,id);
    if(!n)return;
    const range=sheet.getRange(n,1,1,12),current=range.getValues()[0];
    if(current[8]!==revision)return;
    targets.forEach((i,pos)=>{current[5+i]=states[pos];});
    current[9]=states.indexOf(WEDDING.waiting)>=0?Date.now()+Math.min(60,Math.pow(2,row[10]))*60000:0;
    range.setValues([current]);SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
}

function retryWedding_(){
  const cfg=PropertiesService.getScriptProperties().getProperties(),sheet=sheet_(cfg);
  if(!cfg.BOT_TOKEN||!cfg.GROOM_ID||!cfg.BRIDE_ID||!sheet||sheet.getLastRow()<2)return;
  const rows=sheet.getRange(2,6,sheet.getLastRow()-1,6).getValues();
  let count=0;
  for(const row of rows){
    if(count>=10)return;
    if(Number(row[4])>Date.now()||![row[0],row[1]].some(s=>[WEDDING.waiting,WEDDING.active].indexOf(s)>=0))continue;
    deliver_(cfg,sheet,row[2],row[3]);count++;
  }
}

function retryFromMenu(){
  const book=ownerSheet_(),ui=SpreadsheetApp.getUi();
  if(ui.alert('Повторить отправку?','Для чатов с пометкой «Проверить» убедитесь, что уведомление не пришло. Если Telegram не подтвердил доставку, возможен повтор.',ui.ButtonSet.YES_NO)!==ui.Button.YES)return;
  const cfg=PropertiesService.getScriptProperties().getProperties();
  if(cfg.BOOK!==book.getId())return;
  const sheet=sheet_(cfg),lock=LockService.getScriptLock();
  if(!sheet||!lock.tryLock(8000))return;
  try{
    if(sheet.getLastRow()<2)return;
    const rows=sheet.getRange(2,1,sheet.getLastRow()-1,12).getValues();
    rows.forEach((row,i)=>{
      if(![row[5],row[6]].includes(WEDDING.failed))return;
      for(const col of [5,6])if(row[col]===WEDDING.failed)row[col]=WEDDING.waiting;
      row[9]=0;row[10]=0;sheet.getRange(i+2,1,1,12).setValues([row]);
    });
    SpreadsheetApp.flush();
  }finally{lock.releaseLock();}
  retryWedding_();
}
