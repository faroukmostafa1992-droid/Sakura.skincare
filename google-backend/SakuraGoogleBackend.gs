/**
 * Sakura Cosmetics Egypt - Google Apps Script backend (single-file replacement)
 * Deploy as Web App. Public: products/health + createOrder only.
 * Admin operations require ADMIN_KEY in Script Properties; never expose it in frontend.
 */
const SK_TABS={
 Products:['id','name','base_name','size_label','price','stock','image_url','description','active','store_visible','sort_order','updated_at'],
 Orders:['id','created_at','status','customer_name','phone','governorate','address','notes','subtotal','shipping','total','client_reference'],
 OrderItems:['id','order_id','product_id','name_snapshot','size_snapshot','price_snapshot','quantity','line_total'],
 InventoryMovements:['id','created_at','product_id','product_name','size_label','movement_type','quantity','before_stock','after_stock','reason','order_id'],
 Expenses:['id','expense_date','category','description','amount','notes'],
 OrderStatusHistory:['id','created_at','order_id','from_status','to_status','note','inventory_action'],
 Routines:['id','name','description','image_url','price','active','store_visible','updated_at'],
 RoutineItems:['id','routine_id','product_id','quantity','name_snapshot','size_snapshot','price_snapshot'],
 Settings:['key','value','updated_at']
};
const SK_SALES_STATES=['delivered'];
function setupSakuraGoogle(){
 const ss=SpreadsheetApp.getActiveSpreadsheet();
 Object.entries(SK_TABS).forEach(([name,headers])=>{
  const sh=ss.getSheetByName(name)||ss.insertSheet(name);
  if(sh.getLastRow()===0)sh.appendRow(headers);
  sh.setFrozenRows(1);
 });
 PropertiesService.getScriptProperties().setProperty('SPREADSHEET_ID',ss.getId());
 return 'Sakura tabs ready: '+ss.getUrl();
}
function skJson_(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function skDb_(){const id=PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');if(!id)throw Error('Run setupSakuraGoogle() first');return SpreadsheetApp.openById(id);}
function skTab_(n){const sh=skDb_().getSheetByName(n);if(!sh)throw Error('Missing sheet '+n+'; run setup');return sh;}
function skRows_(n){const sh=skTab_(n),v=sh.getDataRange().getValues();if(v.length<2)return[];const h=v[0].map(String);return v.slice(1).filter(r=>r.some(x=>x!==''&&x!==null)).map(r=>Object.fromEntries(h.map((k,i)=>[k,r[i]])));}
function skAppend_(n,row){skTab_(n).appendRow(row);}
function skId_(){return Utilities.getUuid();}
function skNow_(){return new Date();}
function skTruthy_(v){return v===true||String(v).toLowerCase()==='true'||v===1||String(v)==='1';}
function skAdmin_(key){const saved=PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');if(!saved||!key||key!==saved)throw Error('Unauthorized admin action');}
function doGet(e){
 try{const action=String(e?.parameter?.action||'products').toLowerCase();
  if(action==='health')return skJson_({ok:true,backend:'sakura-google',timestamp:new Date().toISOString()});
  if(action==='products')return skJson({ok:true,products:skRows_('Products').filter(p=>skTruthy_(p.active)&&skTruthy_(p.store_visible))});
  if(action==='routines')return skJson({ok:true,routines:skRows_('Routines').filter(r=>skTruthy_(r.active)&&skTruthy_(r.store_visible)),items:skRows_('RoutineItems')});
  return skJson({ok:false,error:'Unknown GET action'});
 }catch(err){return skJson({ok:false,error:String(err.message||err)});}
}
function doPost(e){
 const lock=LockService.getScriptLock();
 try{
  const b=JSON.parse(e?.postData?.contents||'{}'),a=String(b.action||'');
  if(a==='createOrder')return skJson(skCreateOrder_(b));
  skAdmin_(b.adminKey);
  switch(a){
   case 'getAdminProducts':return skJson({ok:true,products:skRows_('Products')});
   case 'getAdminOrders':return skJson({ok:true,orders:skRows_('Orders'),items:skRows_('OrderItems'),history:skRows_('OrderStatusHistory'),movements:skRows_('InventoryMovements')});
   case 'getExpenses':return skJson({ok:true,expenses:skRows_('Expenses')});
   case 'getRoutines':return skJson({ok:true,routines:skRows_('Routines'),items:skRows_('RoutineItems')});
   case 'getSettings':return skJson({ok:true,settings:skRows_('Settings')});
   case 'saveProduct':return skJson(skSaveProduct_(b.product||{}));
   case 'deleteProduct':return skJson(skDeleteProduct_(b.id));
   case 'adjustStock':return skJson(skAdjustStock_(b));
   case 'saveExpense':return skJson(skSaveExpense_(b.expense||{}));
   case 'updateOrderStatus':return skJson(skUpdateStatus_(b));
   case 'saveRoutine':return skJson(skSaveRoutine_(b.routine||{}));
   case 'deleteRoutine':return skJson(skDeleteRoutine_(b.id));
   case 'saveSettings':return skJson(skSaveSettings_(b.settings||{}));
   case 'getDeliveredReport':return skJson(skDeliveredReport_());
   default:return skJson({ok:false,error:'Unknown action'});
  }
 }catch(err){return skJson({ok:false,error:String(err.message||err)});}
}
function skCreateOrder_(b){
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{
  const products=skRows_('Products'),items=Array.isArray(b.items)?b.items:[];if(!items.length)throw Error('Cart is empty');
  let subtotal=0,lines=[];
  items.forEach(i=>{const p=products.find(x=>String(x.id)===String(i.product_id));const q=Number(i.quantity);
   if(!p||!skTruthy_(p.active)||!skTruthy_(p.store_visible))throw Error('Product unavailable');
   if(!Number.isInteger(q)||q<1)throw Error('Invalid quantity');if(q>Number(p.stock||0))throw Error('Insufficient stock: '+p.name);
   const price=Number(p.price||0),line=price*q;subtotal+=line;lines.push([skId_(),null,p.id,p.name,p.size_label||'',price,q,line]);
  });
  const shipping=Number(b.shipping||0);if(!Number.isFinite(shipping)||shipping<0)throw Error('Invalid shipping');
  const id='SK-'+Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyMMdd')+'-'+Utilities.getUuid().slice(0,6).toUpperCase();
  skAppend_('Orders',[id,new Date(),'new',b.customer_name||'',b.phone||'',b.governorate||'',b.address||'',b.notes||'',subtotal,shipping,subtotal+shipping,b.client_reference||'']);
  lines.forEach(x=>{x[1]=id;skAppend_('OrderItems',x);});
  skAppend_('OrderStatusHistory',[skId_(),new Date(),id,'','new','Order created','']);
  return {ok:true,order_id:id,subtotal,shipping,total:subtotal+shipping};
 }finally{lock.releaseLock();}
}
function skSaveProduct_(p){
 const size=String(p.size_label||'Full size'),isMini=/mini/i.test(size);
 if(/5\s*ml/i.test(size))throw Error('5ml is prohibited; Mini must be 10ml');
 if(isMini&&! /10\s*ml/i.test(size))throw Error('Mini must be 10ml');
 const rows=skRows_('Products'),id=p.id||skId_(),ix=rows.findIndex(x=>String(x.id)===String(id)),stock=ix<0?0:Number(rows[ix].stock||0);
 const row=[id,p.name||'',p.base_name||p.name||'',size,Number(p.price||0),stock,p.image_url||'',p.description||'',p.active!==false,p.store_visible!==false,Number(p.sort_order||0),new Date()];
 const sh=skTab_('Products');if(ix<0)sh.appendRow(row);else sh.getRange(ix+2,1,1,row.length).setValues([row]);return{ok:true,id,stock};
}
function skDeleteProduct_(id){const rows=skRows_('Products'),ix=rows.findIndex(x=>String(x.id)===String(id));if(ix<0)throw Error('Product not found');if(skRows_('OrderItems').some(i=>String(i.product_id)===String(id)))throw Error('Product has order history; hide it instead');skTab_('Products').deleteRow(ix+2);return{ok:true};}
function skAdjustStock_(b){const rows=skRows_('Products'),ix=rows.findIndex(p=>String(p.id)===String(b.id));if(ix<0)throw Error('Product not found');const p=rows[ix],before=Number(p.stock||0),q=Number(b.quantity),next=b.mode==='set'?q:b.mode==='remove'?before-q:before+q;if(!Number.isFinite(q)||q<0||next<0)throw Error('Invalid stock quantity');skTab_('Products').getRange(ix+2,6).setValue(next);if(next!==before)skAppend_('InventoryMovements',[skId_(),new Date(),p.id,p.name,p.size_label,b.mode||'adjust',Math.abs(next-before),before,next,b.reason||'',b.order_id||'']);return{ok:true,stock:next};}
function skOrderDeducted_(id){return skRows_('OrderStatusHistory').some(h=>String(h.order_id)===String(id)&&String(h.inventory_action)==='deducted');}
function skOrderItems_(id){return skRows_('OrderItems').filter(i=>String(i.order_id)===String(id));}
function skStockTxn_(id,restore){
 const items=skOrderItems_(id),products=skRows_('Products');if(!items.length)throw Error('Order has no line items');
 const deltas=items.map(i=>{const p=products.find(x=>String(x.id)===String(i.product_id));if(!p)throw Error('Missing product '+i.product_id);const before=Number(p.stock||0),q=Number(i.quantity);if(!restore)return{p,before,next:before-q,q};return{p,before,next:before+q,q};});
 if(!restore&&deltas.some(x=>x.next<0))throw Error('Insufficient stock for confirmation');
 deltas.forEach(x=>{const rr=skRows_('Products'),ix=rr.findIndex(p=>String(p.id)===String(x.p.id));skTab_('Products').getRange(ix+2,6).setValue(x.next);skAppend_('InventoryMovements',[skId_(),new Date(),x.p.id,x.p.name,x.p.size_label,restore?'order_cancel_restore':'order_confirm_deduct',x.q,x.before,x.next,restore?'Cancelled order restore':'Order confirmed',id]);});
}
function skUpdateStatus_(b){
 const lock=LockService.getScriptLock();lock.waitLock(15000);
 try{const id=String(b.order_id||''),to=String(b.status||'').toLowerCase(),rows=skRows_('Orders'),ix=rows.findIndex(o=>String(o.id)===id);if(ix<0)throw Error('Order not found');const order=rows[ix],from=String(order.status||'new').toLowerCase(),allowed={new:['confirmed','cancelled'],confirmed:['preparing','cancelled'],preparing:['out_for_delivery','cancelled'],out_for_delivery:['delivered','cancelled'],delivered:[],cancelled:[]};if(from===to)return{ok:true,status:to,unchanged:true};if(!(allowed[from]||[]).includes(to))throw Error('Invalid transition');let action='';if(to==='confirmed'&&!skOrderDeducted_(id)){skStockTxn_(id,false);action='deducted';}if(to==='cancelled'&&skOrderDeducted_(id)){skStockTxn_(id,true);action='restored';}skTab_('Orders').getRange(ix+2,3).setValue(to);skAppend_('OrderStatusHistory',[skId_(),new Date(),id,from,to,b.note||'',action]);return{ok:true,status:to,inventory_action:action};}finally{lock.releaseLock();}
}
function skSaveExpense_(e){const amount=Number(e.amount);if(!Number.isFinite(amount)||amount<0)throw Error('Invalid expense amount');skAppend_('Expenses',[e.id||skId_(),e.expense_date||new Date(),e.category||'',e.description||'',amount,e.notes||'']);return{ok:true};}
function skSaveRoutine_(r){
 const id=r.id||skId_(),rows=skRows_('Routines'),ix=rows.findIndex(x=>String(x.id)===String(id)),price=Number(r.price||0);
 const row=[id,r.name||'',r.description||'',r.image_url||'',price,r.active!==false,r.store_visible!==false,new Date()],sh=skTab_('Routines');
 if(ix<0)sh.appendRow(row);else sh.getRange(ix+2,1,1,row.length).setValues([row]);
 const old=skRows_('RoutineItems').filter(x=>String(x.routine_id)===String(id));const itemsh=skTab_('RoutineItems');old.forEach(x=>{const ir=skRows_('RoutineItems').findIndex(y=>String(y.id)===String(x.id));if(ir>=0)itemsh.deleteRow(ir+2);});
 (r.items||[]).forEach(i=>{const p=skRows_('Products').find(x=>String(x.id)===String(i.product_id));if(!p)throw Error('Routine references unknown product');itemsh.appendRow([skId_(),id,p.id,Number(i.quantity||1),p.name,p.size_label,Number(i.price_snapshot||p.price||0)]);});
 return{ok:true,id};
}
function skDeleteRoutine_(id){const rows=skRows_('Routines'),ix=rows.findIndex(x=>String(x.id)===String(id));if(ix<0)throw Error('Routine not found');skTab_('Routines').deleteRow(ix+2);skRows_('RoutineItems').filter(x=>String(x.routine_id)===String(id)).forEach(x=>{const all=skRows_('RoutineItems'),ix=all.findIndex(y=>String(y.id)===String(x.id));if(ix>=0)skTab_('RoutineItems').deleteRow(ix+2);});return{ok:true};}
function skSaveSettings_(settings){const sh=skTab_('Settings');Object.entries(settings).forEach(([key,value])=>{const rows=skRows_('Settings'),ix=rows.findIndex(x=>String(x.key)===String(key)),row=[key,JSON.stringify(value),new Date()];if(ix<0)sh.appendRow(row);else sh.getRange(ix+2,1,1,3).setValues([row]);});return{ok:true};}
function skDeliveredReport_(){const orders=skRows_('Orders').filter(o=>String(o.status).toLowerCase()==='delivered'),items=skRows_('OrderItems'),products=skRows_('Products');let productSales=0,qty=0;const byProduct={};orders.forEach(o=>items.filter(i=>String(i.order_id)===String(o.id)).forEach(i=>{const total=Number(i.line_total||0);productSales+=total;qty+=Number(i.quantity||0);const k=String(i.product_id);byProduct[k]||={name:i.name_snapshot,quantity:0,sales:0};byProduct[k].quantity+=Number(i.quantity||0);byProduct[k].sales+=total;}));const expenses=skRows_('Expenses').reduce((s,e)=>s+Number(e.amount||0),0);const inventory=products.reduce((s,p)=>s+Number(p.stock||0)*Number(p.price||0),0);return{ok:true,deliveredOrders:orders.length,productSales,quantity:qty,byProduct,expenses,netProfit:productSales-expenses,inventoryValuation:inventory,lowStock:products.filter(p=>Number(p.stock||0)<=5)};}
