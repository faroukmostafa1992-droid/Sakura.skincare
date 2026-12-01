/**
 * Sakura Cosmetics Egypt - Google Sheets / Apps Script backend
 * This file is source only; not deployed/connected to the storefront yet.
 * Admin writes require ADMIN_KEY stored in Script Properties (never put in storefront JS).
 */
const SHEETS={PRODUCTS:'Products',ORDERS:'Orders',ITEMS:'OrderItems',MOVES:'InventoryMovements',EXPENSES:'Expenses',HISTORY:'OrderStatusHistory'};
function setupSakura(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();
 const schemas={
  Products:['id','name','base_name','size_label','price','stock','image_url','description','active','store_visible','sort_order','updated_at'],
  Orders:['id','created_at','status','customer_name','phone','governorate','address','notes','subtotal','shipping','total','client_reference'],
  OrderItems:['id','order_id','product_id','name_snapshot','size_snapshot','price_snapshot','quantity','line_total'],
  InventoryMovements:['id','created_at','product_id','product_name','size_label','movement_type','quantity','before_stock','after_stock','reason','order_id'],
  Expenses:['id','expense_date','category','description','amount','notes'],
  OrderStatusHistory:['id','created_at','order_id','from_status','to_status','note','inventory_action']
 };
 Object.keys(schemas).forEach(n=>{const sh=ss.getSheetByName(n)||ss.insertSheet(n);if(sh.getLastRow()===0)sh.appendRow(schemas[n]);});
 PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID',ss.getId());
 return 'Sheets initialized: '+ss.getUrl();
}
function doGet(e){
 const action=String(e&&e.parameter&&e.parameter.action||'products').toLowerCase();
 if(action==='products')return json({ok:true,products:readRows_(SHEETS.PRODUCTS).filter(p=>truthy_(p.active)&&truthy_(p.store_visible))});
 if(action==='health')return json({ok:true,service:'Sakura Google backend'});
 return json({ok:false,error:'Unknown GET action'});
}
function doPost(e){
 try{
  const b=JSON.parse(e&&e.postData&&e.postData.contents||'{}'),a=String(b.action||'');
  if(a==='createOrder')return json(createOrder_(b));
  requireAdmin_(b.adminKey);
  if(a==='getAdminProducts')return json({ok:true,products:readRows_(SHEETS.PRODUCTS)});\n  if(a==='getAdminOrders')return json({ok:true,orders:readRows_(SHEETS.ORDERS),items:readRows_(SHEETS.ITEMS),history:readRows_(SHEETS.HISTORY)});\n  if(a==='getExpenses')return json({ok:true,expenses:readRows_(SHEETS.EXPENSES)});\n  if(a==='getDeliveredReport')return json(deliveredReport_());\n  if(a==='saveProduct')return json(saveProduct_(b.product||{}));
  if(a==='deleteProduct')return json(deleteProduct_(b.id));
  if(a==='adjustStock')return json(adjustStock_(b));
  if(a==='saveExpense')return json(saveExpense_(b.expense||{}));
  if(a==='updateOrderStatus')return json(updateOrderStatus_(b));
  return json({ok:false,error:'Unknown action'});
 }catch(err){return json({ok:false,error:String(err&&err.message||err)});}
}
function createOrder_(b){
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{
  const products=readRows_(SHEETS.PRODUCTS),items=Array.isArray(b.items)?b.items:[];
  if(!items.length)throw new Error('السلة فارغة');
  let subtotal=0,lines=[];
  items.forEach(i=>{
   const p=products.find(x=>String(x.id)===String(i.product_id)),q=Number(i.quantity);
   if(!p||!truthy_(p.active)||!truthy_(p.store_visible))throw new Error('منتج غير متاح');
   if(!Number.isInteger(q)||q<1)throw new Error('كمية غير صحيحة');
   if(q>Number(p.stock||0))throw new Error('المخزون غير كافٍ: '+p.name);
   const price=Number(p.price||0),line=price*q;subtotal+=line;
   lines.push({id:Utilities.getUuid(),product_id:p.id,name_snapshot:p.name,size_snapshot:p.size_label||'',price_snapshot:price,quantity:q,line_total:line});
  });
  const id='SK-'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyMMdd')+'-'+Utilities.getUuid().slice(0,6).toUpperCase(),shipping=Number(b.shipping||0);
  if(shipping<0)throw new Error('قيمة شحن غير صحيحة');
  sheet_(SHEETS.ORDERS).appendRow([id,new Date(),'new',b.customer_name||'',b.phone||'',b.governorate||'',b.address||'',b.notes||'',subtotal,shipping,subtotal+shipping,b.client_reference||'']);
  lines.forEach(x=>sheet_(SHEETS.ITEMS).appendRow([x.id,id,x.product_id,x.name_snapshot,x.size_snapshot,x.price_snapshot,x.quantity,x.line_total]));
  sheet_(SHEETS.HISTORY).appendRow([Utilities.getUuid(),new Date(),id,'','new','Order created','']);
  return {ok:true,order_id:id,subtotal,shipping,total:subtotal+shipping};
 }finally{lock.releaseLock();}
}
function saveProduct_(p){
 const size=String(p.size_label||'10ml'),isMini=/mini/i.test(size);
 if(/5\s*ml/i.test(size))throw new Error('5ml is prohibited; Mini size is 10ml only');
 if(isMini&&! /10\s*ml/i.test(size))throw new Error('Mini must be 10ml');
 const rows=readRows_(SHEETS.PRODUCTS),id=p.id||Utilities.getUuid(),idx=rows.findIndex(x=>String(x.id)===String(id));
 const stock=idx<0?0:Number(rows[idx].stock||0);
 const row=[id,p.name||'',p.base_name||p.name||'',size,Number(p.price||0),stock,p.image_url||'',p.description||'',p.active!==false,p.store_visible!==false,Number(p.sort_order||0),new Date()];
 const sh=sheet_(SHEETS.PRODUCTS);if(idx<0)sh.appendRow(row);else sh.getRange(idx+2,1,1,row.length).setValues([row]);
 return {ok:true,id,stock};
}
function deleteProduct_(id){
 const sh=sheet_(SHEETS.PRODUCTS),rows=readRows_(SHEETS.PRODUCTS),idx=rows.findIndex(x=>String(x.id)===String(id));
 if(idx<0)throw new Error('Product not found');
 if(readRows_(SHEETS.ITEMS).some(x=>String(x.product_id)===String(id)))throw new Error('Cannot delete product with order history; hide it instead');
 sh.deleteRow(idx+2);return {ok:true};
}
function adjustStock_(b){
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{
  const id=String(b.id),rows=readRows_(SHEETS.PRODUCTS),idx=rows.findIndex(x=>String(x.id)===id);if(idx<0)throw new Error('Product not found');
  const p=rows[idx],before=Number(p.stock||0),q=Number(b.quantity),next=b.mode==='set'?q:b.mode==='remove'?before-q:before+q;
  if(!Number.isFinite(q)||q<0||next<0)throw new Error('Invalid quantity');
  const sh=sheet_(SHEETS.PRODUCTS);sh.getRange(idx+2,6).setValue(next);
  if(next!==before)sheet_(SHEETS.MOVES).appendRow([Utilities.getUuid(),new Date(),id,p.name,p.size_label,b.mode||'adjust',Math.abs(next-before),before,next,b.reason||'',b.order_id||'']);
  return {ok:true,stock:next};
 }finally{lock.releaseLock();}
}
function updateOrderStatus_(b){
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{
  const id=String(b.order_id||''),to=String(b.status||'').toLowerCase(),rows=readRows_(SHEETS.ORDERS),idx=rows.findIndex(o=>String(o.id)===id);
  if(idx<0)throw new Error('Order not found');
  const order=rows[idx],from=String(order.status||'new').toLowerCase();
  const allowed={new:['confirmed','cancelled'],confirmed:['preparing','cancelled'],preparing:['out_for_delivery','cancelled'],out_for_delivery:['delivered','cancelled'],delivered:[],cancelled:[]};
  if(from===to)return {ok:true,status:to,unchanged:true};
  if(!(allowed[from]||[]).includes(to))throw new Error('Invalid transition '+from+' -> '+to);
  let inventoryAction='';
  if(to==='confirmed'){deductOrderStock_(id);inventoryAction='deducted';}
  if(to==='cancelled'&&orderStockWasDeducted_(id)){restoreOrderStock_(id);inventoryAction='restored';}
  sheet_(SHEETS.ORDERS).getRange(idx+2,3).setValue(to);
  sheet_(SHEETS.HISTORY).appendRow([Utilities.getUuid(),new Date(),id,from,to,b.note||'',inventoryAction]);
  return {ok:true,status:to,inventory_action:inventoryAction};
 }finally{lock.releaseLock();}
}
function orderStockWasDeducted_(id){return readRows_(SHEETS.HISTORY).some(h=>String(h.order_id)===id&&String(h.inventory_action)==='deducted');}
function deductOrderStock_(id){
 const items=readRows_(SHEETS.ITEMS).filter(i=>String(i.order_id)===id),products=readRows_(SHEETS.PRODUCTS);
 if(!items.length)throw new Error('Order has no items');
 items.forEach(i=>{const p=products.find(x=>String(x.id)===String(i.product_id));if(!p)throw new Error('Product missing: '+i.product_id);if(Number(p.stock||0)<Number(i.quantity||0))throw new Error('Insufficient stock: '+p.name);});
 items.forEach(i=>{const rows=readRows_(SHEETS.PRODUCTS),idx=rows.findIndex(p=>String(p.id)===String(i.product_id)),p=rows[idx],before=Number(p.stock||0),q=Number(i.quantity||0),next=before-q;
 sheet_(SHEETS.PRODUCTS).getRange(idx+2,6).setValue(next);
 sheet_(SHEETS.MOVES).appendRow([Utilities.getUuid(),new Date(),p.id,p.name,p.size_label,'order_deduct',q,before,next,'Order confirmed',id]);
 });
}
function restoreOrderStock_(id){
 const items=readRows_(SHEETS.ITEMS).filter(i=>String(i.order_id)===id);
 items.forEach(i=>{const rows=readRows_(SHEETS.PRODUCTS),idx=rows.findIndex(p=>String(p.id)===String(i.product_id));if(idx<0)throw new Error('Product missing during restore: '+i.product_id);const p=rows[idx],before=Number(p.stock||0),q=Number(i.quantity||0),next=before+q;
 sheet_(SHEETS.PRODUCTS).getRange(idx+2,6).setValue(next);
 sheet_(SHEETS.MOVES).appendRow([Utilities.getUuid(),new Date(),p.id,p.name,p.size_label,'order_restore',q,before,next,'Order cancelled',id]);
 });
}
function deliveredReport_(){const orders=readRows_(SHEETS.ORDERS).filter(o=>String(o.status).toLowerCase()==='delivered'),items=readRows_(SHEETS.ITEMS);let productSales=0,qty=0;const byProduct={};orders.forEach(o=>items.filter(i=>String(i.order_id)===String(o.id)).forEach(i=>{const amount=Number(i.line_total||0);productSales+=amount;qty+=Number(i.quantity||0);const k=String(i.product_id);byProduct[k]||={name:i.name_snapshot,quantity:0,sales:0};byProduct[k].quantity+=Number(i.quantity||0);byProduct[k].sales+=amount;}));return {ok:true,deliveredOrders:orders.length,productSales,quantity:qty,byProduct};}\nfunction saveExpense_(x){sheet_(SHEETS.EXPENSES).appendRow([Utilities.getUuid(),x.expense_date||new Date(),x.category||'',x.description||'',Number(x.amount||0),x.notes||'']);return {ok:true};}
function requireAdmin_(key){const expected=PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');if(!expected||!key||key!==expected)throw new Error('Admin authorization failed');}
function readRows_(name){const sh=sheet_(name),values=sh.getDataRange().getValues();if(values.length<2)return [];const h=values.shift();return values.filter(r=>r.some(v=>v!==''&&v!==null)).map(r=>{const o={};h.forEach((k,i)=>o[k]=r[i]);return o;});}
function sheet_(name){const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw new Error('Run setupSakura() first');const ss=SpreadsheetApp.openById(id),sh=ss.getSheetByName(name);if(!sh)throw new Error('Missing sheet '+name);return sh;}
function truthy_(v){return v===true||String(v).toLowerCase()==='true'||String(v)!=='false'&&String(v)!=='0'&&String(v)!=='';}
function json(obj){return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);}
