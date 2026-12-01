/**
 * Sakura Cosmetics Google Sheets backend
 * Setup: create a Google Sheet, Extensions > Apps Script, paste this file.
 * Run setupSakura() once, then set ADMIN_KEY in Script Properties.
 * Deploy as Web App: Execute as Me, access Anyone.
 * WARNING: Anyone can call public read and order endpoints. Admin writes require ADMIN_KEY.
 */
const SHEETS = { PRODUCTS:'Products', ORDERS:'Orders', ITEMS:'OrderItems', MOVES:'InventoryMovements', EXPENSES:'Expenses', HISTORY:'OrderStatusHistory' };
function setupSakura(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();
 const schemas={
  Products:['id','name','base_name','size_label','price','stock','image_url','description','active','store_visible','sort_order','updated_at'],
  Orders:['id','created_at','status','customer_name','phone','governorate','address','notes','subtotal','shipping','total','client_reference'],
  OrderItems:['id','order_id','product_id','name_snapshot','size_snapshot','price_snapshot','quantity','line_total'],
  InventoryMovements:['id','created_at','product_id','product_name','size_label','movement_type','quantity','before_stock','after_stock','reason','order_id'],
  Expenses:['id','expense_date','category','description','amount','notes']
 };
 Object.keys(schemas).forEach(name=>{let sh=ss.getSheetByName(name)||ss.insertSheet(name);if(sh.getLastRow()===0)sh.appendRow(schemas[name]);});
 PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID',ss.getId());
 return 'Sakura sheets initialized: '+ss.getUrl();
}
function doGet(e){
 const action=(e.parameter.action||'products').toLowerCase();
 if(action==='products')return json({ok:true,products:readRows_(SHEETS.PRODUCTS).filter(p=>String(p.active)!=='false'&&String(p.store_visible)!=='false')});
 if(action==='health')return json({ok:true,service:'Sakura Google backend'});
 return json({ok:false,error:'Unknown GET action'});
}
function doPost(e){
 try{
  const body=JSON.parse(e.postData.contents||'{}'), action=String(body.action||'');
  if(action==='createOrder')return json(createOrder_(body));
  requireAdmin_(body.adminKey);
  if(action==='saveProduct')return json(saveProduct_(body.product||{}));
  if(action==='deleteProduct')return json(deleteProduct_(body.id));
  if(action==='adjustStock')return json(adjustStock_(body));
  if(action==='saveExpense')return json(saveExpense_(body.expense||{}));\n  if(action==='updateOrderStatus')return json(updateOrderStatus_(body));
  return json({ok:false,error:'Unknown action'});
 }catch(err){return json({ok:false,error:String(err.message||err)});}
}
function createOrder_(b){
 const products=readRows_(SHEETS.PRODUCTS), items=Array.isArray(b.items)?b.items:[];
 if(!items.length)throw new Error('السلة فارغة');
 let subtotal=0, lines=[];
 items.forEach(i=>{const p=products.find(x=>String(x.id)===String(i.product_id));const q=Number(i.quantity);if(!p||String(p.active)==='false'||String(p.store_visible)==='false')throw new Error('منتج غير متاح');if(!Number.isInteger(q)||q<1)throw new Error('كمية غير صحيحة');if(q>Number(p.stock||0))throw new Error('المخزون غير كافٍ: '+p.name);const price=Number(p.price||0),total=price*q;subtotal+=total;lines.push({id:Utilities.getUuid(),product_id:p.id,name_snapshot:p.name,size_snapshot:p.size_label||'',price_snapshot:price,quantity:q,line_total:total});});
 const id='SK-'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyMMdd')+'-'+Math.floor(1000+Math.random()*9000);
 const sh=sheet_(SHEETS.ORDERS);sh.appendRow([id,new Date(),'new',b.customer_name||'',b.phone||'',b.governorate||'',b.address||'',b.notes||'',subtotal,Number(b.shipping||0),subtotal+Number(b.shipping||0),b.client_reference||'']);
 const itemSh=sheet_(SHEETS.ITEMS);lines.forEach(x=>itemSh.appendRow([x.id,id,x.product_id,x.name_snapshot,x.size_snapshot,x.price_snapshot,x.quantity,x.line_total]));
 return {ok:true,order_id:id,subtotal,shipping:Number(b.shipping||0),total:subtotal+Number(b.shipping||0)};
}
function saveProduct_(p){
 const sh=sheet_(SHEETS.PRODUCTS), rows=readRows_(SHEETS.PRODUCTS), id=p.id||Utilities.getUuid(), idx=rows.findIndex(x=>String(x.id)===String(id));
 const row=[id,p.name||'',p.base_name||p.name||'',p.size_label||'10ml',Number(p.price||0),Number(p.stock||0),p.image_url||'',p.description||'',p.active!==false,p.store_visible!==false,Number(p.sort_order||0),new Date()];
 if(idx<0)sh.appendRow(row);else sh.getRange(idx+2,1,row.length).setValues([row]);
 return {ok:true,id};
}
function deleteProduct_(id){const sh=sheet_(SHEETS.PRODUCTS),rows=readRows_(SHEETS.PRODUCTS),idx=rows.findIndex(x=>String(x.id)===String(id));if(idx<0)throw new Error('Product not found');sh.deleteRow(idx+2);return {ok:true};}
function adjustStock_(b){const lock=LockService.getScriptLock();lock.waitLock(15000);try{const id=String(b.id),rows=readRows_(SHEETS.PRODUCTS),idx=rows.findIndex(x=>String(x.id)===id);if(idx<0)throw new Error('Product not found');const p=rows[idx],before=Number(p.stock||0),q=Number(b.quantity),next=b.mode==='set'?q:b.mode==='remove'?before-q:before+q;if(q<0||next<0)throw new Error('Invalid quantity');const sh=sheet_(SHEETS.PRODUCTS);sh.getRange(idx+2,6).setValue(next);sheet_(SHEETS.MOVES).appendRow([Utilities.getUuid(),new Date(),id,p.name,p.size_label,b.mode||'adjust',Math.abs(next-before),before,next,b.reason||'',b.order_id||'']);return {ok:true,stock:next};}
function saveExpense_(x){sheet_(SHEETS.EXPENSES).appendRow([Utilities.getUuid(),x.expense_date||new Date(),x.category||'',x.description||'',Number(x.amount||0),x.notes||'']);return {ok:true};}
function requireAdmin_(key){const expected=PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');if(!expected||!key||key!==expected)throw new Error('Admin authorization failed');}
function readRows_(name){const sh=sheet_(name),values=sh.getDataRange().getValues();if(values.length<2)return [];const h=values.shift();return values.filter(r=>r.some(v=>v!==''&&v!==null)).map(r=>{const o={};h.forEach((k,i)=>o[k]=r[i]);return o;});}
function sheet_(name){const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw new Error('Run setupSakura() first');const ss=SpreadsheetApp.openById(id);const sh=ss.getSheetByName(name);if(!sh)throw new Error('Missing sheet '+name);return sh;}
function json(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
