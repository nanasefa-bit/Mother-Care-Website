const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = n => 'GH₵ ' + Number(n || 0).toFixed(2);
const icons = {
 search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-5 3-8 8-8s8 3 8 8"/>',
 bag:'<path d="M4 8h16l-1 13H5L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
 menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
 heart:'<path d="M12 21 4 13C-2 6 7 1 12 8c5-7 14-2 8 5Z"/>',
 phone:'<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M10 17h4"/>',
 chat:'<path d="M21 11a9 9 0 0 1-9 9H5l1-4a9 9 0 1 1 15-5Z"/>',
 arrow:'<path d="M3 12h17m-6-6 6 6-6 6"/>'
};
const icon = name => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${icons[name] || ''}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const photoFiles = ['maternity','clothing','feeding','skincare','diapers','nursery','wrap','bath','dress-1','dress-2','dress-3','antique-1','antique-2'];
const art = i => '/photos/' + photoFiles[i] + '.jpg';
const wa = 'https://wa.me/233200529301';
const articles = [
 ['pregnancy','Pregnancy','Preparing for your baby','Start with a short list of the things you use every day. Plan comfortable clothes, a place for baby essentials and transport for appointments. Ask your midwife about preparing for birth.'],
 ['newborn','Newborn care','Getting to know your newborn','Newborns communicate through movements, sounds and expressions. Talk softly and take time to learn your baby’s cues. Ask your healthcare team about safe sleep and feeding.'],
 ['feeding','Breastfeeding','Finding feeding support','Feeding can take practice. A trained midwife or lactation professional can help with positioning and answer questions. Seek qualified help if feeding is painful or you are concerned about your baby’s intake.'],
 ['parenting','Parenting','Parenting together','Share everyday care tasks and make time for each caregiver to rest. Reading, singing and responding to your baby’s sounds are simple ways to connect. Ask trusted family for practical help when needed.']
];
let state = {products:[], categories:[], reviews:[], user:null, bag:[]};
let admin = null, adminTab = 'Products', edit = null, trackResult = null, toastTimer;
async function call(action, data={}) {
 const response = await fetch('/api/action',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...data})});
 const result = await response.json();
 if (!response.ok) throw Error(result.error || 'Request failed.');
 return result;
}
async function refresh() {
 const response = await fetch('/api/bootstrap');
 if (!response.ok) throw Error('The store could not be loaded.');
 const data = await response.json();
 Object.assign(state,data);
}
function saveBag(){localStorage.setItem('mothercare-bag',JSON.stringify(state.bag)); $('#bag-count').textContent=state.bag.reduce((n,l)=>n+l.quantity,0);}
function toast(message){const el=$('#toast');el.textContent=message;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3000);}
function route(){return new URL(location.hash.slice(1) || '/', location.origin);}
function go(path){closeOverlay();if(location.hash==='#'+path) render();else location.hash=path;}
function closeOverlay(){$('#overlay').hidden=true;$('#overlay').innerHTML='';}
function overlay(html){const el=$('#overlay');el.innerHTML=html;el.hidden=false;el.querySelector('input,button')?.focus();}
function add(id){const p=state.products.find(p=>p.id===id);if(!p||!p.stock)return;const l=state.bag.find(l=>l.id===id);if(l){l.quantity=Math.min(l.quantity+1,p.stock,20);}else state.bag.push({id,quantity:1});saveBag();bagDrawer();}
function bagDrawer(){
 let total=0;
 const lines=state.bag.map(l=>{const p=state.products.find(p=>p.id===l.id);if(!p)return '';total+=p.price*l.quantity;return `<div class="bag-line"><img src="${art(p.image)}" alt=""><div><strong>${esc(p.name)}</strong><p>${money(p.price*l.quantity)}</p><div class="quantity"><button data-action="qty" data-id="${p.id}" data-delta="-1">−</button>${l.quantity}<button data-action="qty" data-id="${p.id}" data-delta="1">+</button><button data-action="remove" data-id="${p.id}">Remove</button></div></div></div>`}).join('');
 overlay(`<aside class="drawer" role="dialog" aria-modal="true" aria-label="Shopping bag"><div class="between"><h2>Your bag</h2><button class="close" data-action="close" aria-label="Close">×</button></div>${lines || '<div class="empty">Your bag is empty.</div>'}${lines?`<div class="summary"><strong>Subtotal</strong><strong>${money(total)}</strong></div><a class="primary" href="#/checkout">Proceed to checkout ${icon('arrow')}</a>`:''}</aside>`);
}
function head(title,sub='',eyebrow=''){return `<div class="intro">${eyebrow?`<div class="eyebrow">${esc(eyebrow)}</div>`:''}<h1>${esc(title)}</h1>${sub?`<p>${esc(sub)}</p>`:''}</div>`;}
function heading(title,kicker,link,linkText){return `<div class="section-head"><div><div class="eyebrow">${kicker}</div><h2>${title}</h2></div>${link?`<a class="text-link" href="#${link}">${linkText} →</a>`:''}</div>`;}
function product(p){return `<article class="product"><a href="#/product/${p.id}"><img loading="lazy" src="${art(p.image)}" alt="${esc(p.name)}"></a><div class="info"><span class="tag">${esc(p.category)}</span><a class="product-name" href="#/product/${p.id}">${esc(p.name)}</a><div class="between"><strong>${money(p.price)}</strong><button class="add" data-action="add" data-id="${p.id}" ${p.stock?'':'disabled'}>${p.stock?'Add to bag':'Sold out'}</button></div></div></article>`;}
function categories(){const images=[0,1,2,3,4,5,7,8,11];return `<div class="category-grid">${state.categories.map((c,i)=>`<a class="category" href="#/shop?category=${encodeURIComponent(c)}"><img src="${art(images[i])}" alt=""><span>${esc(c)} ${icon('arrow')}</span></a>`).join('')}</div>`;}
function articleGrid(){return `<div class="article-grid">${articles.map((a,i)=>`<a class="article" href="#/journal/${a[0]}"><img src="/photos/mother-${i+1}.jpg" alt=""><div class="info"><span class="tag">${a[1]}</span><h3>${a[2]}</h3><span class="text-link">Read article →</span></div></a>`).join('')}</div>`;}
function home(){return `
 <section class="hero"><div class="hero-copy"><div class="eyebrow">Mother &amp; baby boutique</div><h1>Care for every<br>little beginning.</h1><p>Thoughtfully chosen essentials for pregnancy, newborn days and the beautiful journey of parenting.</p><div class="hero-actions"><a class="primary" href="#/shop">Shop the collection ${icon('arrow')}</a><a class="text-link" href="#/categories">Explore categories</a></div></div><div class="hero-photos"><img src="/photos/mother-4.jpg" alt="Mother holding her baby"><img src="/photos/mother-3.jpg" alt="Mother sharing a quiet moment with her baby"></div></section>
 <div class="benefits">${[['heart','Mother & baby essentials','Carefully selected for your family'],['phone','Ghanaian payments','Mobile Money and card checkout'],['chat','Here to help','Connect with us on WhatsApp']].map(a=>`<div><span class="benefit-icon">${icon(a[0])}</span><span><strong>${a[1]}</strong><small>${a[2]}</small></span></div>`).join('')}</div>
 <section class="section" id="categories">${heading('Shop by category','Explore the shop','/shop','View all products')}${categories()}</section>
 <section class="section border-section">${heading('Dresses & vintage finds','The collection','/shop','Shop all')}<div class="product-grid">${state.products.filter(p=>[9,10,12,13].includes(p.id)).map(product).join('')}</div><p class="muted">Photos illustrate sample listings. Confirm availability with the vendor.</p></section>
 <section class="section border-section">${heading('Guidance for the journey','Mother Care journal','/journal','Read the journal')}${articleGrid()}</section>`;}
function shop(url){
 const cat=url.searchParams.get('category')||'', q=url.searchParams.get('q')||'', sort=url.searchParams.get('sort')||'';
 let list=state.products.filter(p=>(!cat||p.category===cat)&&[p.name,p.category,p.description].join(' ').toLowerCase().includes(q.toLowerCase()));
 if(sort)list.sort((a,b)=>sort==='low'?a.price-b.price:b.price-a.price);
 return `<section class="page">${head('Shop the collection','Find thoughtful essentials for every stage.','Mother Care shop')}
 <form class="filters" id="filters"><label>Search<input name="q" value="${esc(q)}" placeholder="Search products"></label><label>Category<select name="category"><option value="">All categories</option>${state.categories.map(c=>`<option ${c===cat?'selected':''}>${esc(c)}</option>`).join('')}</select></label><label>Sort<select name="sort"><option value="">Featured</option><option value="low" ${sort==='low'?'selected':''}>Price: low to high</option><option value="high" ${sort==='high'?'selected':''}>Price: high to low</option></select></label><button class="primary">Apply filters</button></form>
 <p class="muted">${list.length} products</p><div class="product-grid">${list.map(product).join('')||'<div class="empty">No matching products.</div>'}</div></section>`;
}
const field=(label,name,type='text',value='',required=true)=>`<label>${label}<input type="${type}" name="${name}" value="${esc(value)}" ${required?'required':''}></label>`;
const form=(id,fields,label)=>`<form id="${id}">${fields}<button class="primary">${label}</button><p class="form-message" role="status"></p></form>`;
function detail(id){
 const p=state.products.find(p=>p.id===id);if(!p)return '<div class="empty">Product not found.</div>';
 const reviews=state.reviews.filter(r=>r.product_id===id);
 return `<section class="page"><a class="text-link" href="#/shop">← Back to shop</a><div class="detail"><img src="${art(p.image)}" alt="${esc(p.name)}"><div><div class="eyebrow">${esc(p.category)}</div><h1>${esc(p.name)}</h1><p class="price">${money(p.price)}</p><p>${esc(p.description)}</p><p class="muted">${p.stock} available</p><button class="primary" data-action="add" data-id="${p.id}" ${p.stock?'':'disabled'}>Add to bag</button></div></div>
 <div class="section"><h2>Customer reviews</h2>${reviews.map(r=>`<div class="panel"><strong>${'★'.repeat(r.rating)} · ${esc(r.name)}</strong><p>${esc(r.body)}</p></div>`).join('')||'<p class="muted">No reviews yet.</p>'}
 ${state.user?.role==='customer'?form('review',`<input type="hidden" name="product_id" value="${id}"><label>Rating<select name="rating">${[5,4,3,2,1].map(n=>`<option>${n}</option>`).join('')}</select></label><label>Your review<textarea name="body" required maxlength="2000"></textarea></label>`,'Save review'):'<a class="text-link" href="#/account">Sign in to write a review</a>'}</div></section>`;
}
function contact(){return `<section class="page">${head('Contact Mother Care','Send an enquiry or chat with us directly.')}<div class="two-col"><div class="panel"><h2>Send an enquiry</h2>${form('enquiry',field('Your name','name')+field('Email','email','email')+'<label>Message<textarea name="message" required maxlength="3000"></textarea></label>','Send enquiry')}</div><div class="panel"><h2>WhatsApp support</h2><p>Ask about products or orders.</p><a class="primary" href="${wa}" target="_blank" rel="noreferrer">Chat on WhatsApp</a><p>0200529301</p></div></div></section>`;}
function account(register=false){
 if(state.user?.role==='customer')return `<section class="page">${head('My account','Welcome, '+state.user.name)}<button class="secondary" data-action="logout">Sign out</button><div class="section"><h2>Order history</h2><div id="orders">Loading orders...</div></div></section>`;
 return `<section class="page narrow">${head(register?'Create an account':'Welcome back','Manage your orders and reviews.')}<div class="panel">${form(register?'register':'login',(register?field('Full name','name'):'')+field('Email','email','email')+field('Password','password','password'),register?'Create account':'Sign in')}<button class="text-link" data-action="account-toggle" data-register="${register?'0':'1'}">${register?'Already have an account? Sign in':'New here? Create an account'}</button></div></section>`;
}
function orderCards(orders,adminMode=false){return orders.length?`<div class="stack">${orders.map(o=>`<div class="panel"><div class="between"><strong>${esc(o.id)}</strong><span class="status">${esc(o.status)}</span></div><p>${o.items.map(l=>l.quantity+' × '+esc(l.name)).join(', ')}</p><strong>${money(o.total/100)}</strong><p>${adminMode?esc(o.name+' · '+o.email):new Date(o.created*1000).toLocaleDateString()}</p>${adminMode?`<button class="secondary" data-action="verify" data-ref="${esc(o.reference)}">Verify payment</button> ${({paid:'processing',processing:'shipped',shipped:'delivered'})[o.status]?`<button class="secondary" data-action="order-status" data-id="${esc(o.id)}" data-status="${({paid:'processing',processing:'shipped',shipped:'delivered'})[o.status]}">Update status</button>`:''}`:`<a class="text-link" href="#/track?ref=${esc(o.reference)}">Track order →</a>`}</div>`).join('')}</div>`:'<div class="empty">No orders yet.</div>';}
function checkout(){
 if(!state.bag.length)return '<section class="page"><h1>Checkout</h1><div class="empty">Your bag is empty. <a class="text-link" href="#/shop">Shop now</a></div></section>';
 const total=state.bag.reduce((n,l)=>n+(state.products.find(p=>p.id===l.id)?.price||0)*l.quantity,0);
 return `<section class="page">${head('Checkout','Complete your delivery details and continue to Paystack.')}<div class="two-col"><div class="panel"><h2>Delivery details</h2>${state.user?.role==='customer'?form('checkout',field('Phone number','phone','tel')+field('Delivery address','address')+field('Town or city','city'),'Continue to payment'):'<p>Please sign in to continue.</p><a class="primary" href="#/account?next=checkout">Sign in or register</a>'}</div><div class="panel"><h2>Order summary</h2>${state.bag.map(l=>{const p=state.products.find(p=>p.id===l.id);return `<div class="summary"><span>${l.quantity} × ${esc(p?.name||'Unavailable')}</span><strong>${money((p?.price||0)*l.quantity)}</strong></div>`}).join('')}<div class="summary"><strong>Total</strong><strong>${money(total)}</strong></div></div></div></section>`;
}
function tracking(url){return `<section class="page narrow">${head('Track your order','Check payment and delivery progress.')}${state.user?`<div class="panel">${form('track',field('Payment reference','reference','text',url.searchParams.get('ref')||new URLSearchParams(location.search).get('reference')||''),'Check order')}${trackResult?`<div class="summary"><strong>${esc(trackResult.id)}</strong><span class="status">${esc(trackResult.status)}</span></div>`:''}</div>`:'<a class="primary" href="#/account">Sign in</a>'}</section>`;}
function journal(slug){
 const a=articles.find(a=>a[0]===slug);
 return a?`<section class="page article-body"><a class="text-link" href="#/journal">← Back to journal</a>${head(a[2],'',a[1])}<img class="journal-photo" src="/photos/mother-${articles.indexOf(a)+1}.jpg" alt="Mother and child"><p>${esc(a[3])}</p><p>Further reading: <a class="text-link" href="https://www.unicef.org/parenting" target="_blank" rel="noreferrer">UNICEF Parenting</a>. This is general information. Consult your healthcare provider for personal advice.</p></section>`:`<section class="page">${head('Mother Care Journal','Helpful reading for pregnancy, newborn care and parenting.')}${articleGrid()}</section>`;
}
function adminPage(){
 if(state.user?.role!=='admin')return `<section class="page narrow">${head('Vendor dashboard','Sign in with your administrator credentials.')}<div class="panel">${form('admin_login',field('Administrator password','password','password'),'Sign in')}</div></section>`;
 if(!admin)return '<div class="empty">Loading dashboard...</div>';
 const paid=admin.orders.filter(o=>['paid','processing','shipped','delivered'].includes(o.status));
 let content='';
 if(adminTab==='Products'){
  const p=edit || {name:'',category:state.categories[0],price:'',stock:0,image:0,description:'',active:1};
  content=edit!==null?`<div class="panel"><h2>${edit.id?'Edit product':'Add product'}</h2>${form('admin_product',`<input type="hidden" name="id" value="${p.id||''}">`+field('Name','name','text',p.name)+`<label>Category<select name="category">${state.categories.map(c=>`<option ${c===p.category?'selected':''}>${esc(c)}</option>`).join('')}</select></label>`+field('Price in GH₵','price','number',p.price)+field('Stock','stock','number',p.stock)+`<label>Description<textarea name="description" required>${esc(p.description)}</textarea></label><label>Image<select name="image">${Array.from({length:13},(_,i)=>`<option value="${i}" ${i===p.image?'selected':''}>Photo ${i+1}</option>`).join('')}</select></label><label>Visibility<select name="active"><option value="1" ${p.active?'selected':''}>Visible</option><option value="0" ${p.active?'':'selected'}>Hidden</option></select></label>`,'Save product')}<button class="text-link" data-action="cancel-edit">Cancel</button></div>`:
  `<button class="primary" data-action="new-product">Add product</button>${admin.products.map(p=>`<div class="admin-row"><img src="${art(p.image)}" alt=""><span><strong>${esc(p.name)}</strong><br><small>${p.stock} in stock · ${money(p.price)}</small></span><button class="secondary" data-action="edit-product" data-id="${p.id}">Edit</button></div>`).join('')}`;
 } else if(adminTab==='Orders'||adminTab==='Payments')content=orderCards(admin.orders,true);
 else if(adminTab==='Enquiries')content=admin.enquiries.map(e=>`<div class="panel"><strong>${esc(e.name)}</strong><p>${esc(e.email)}</p><p>${esc(e.message)}</p><button class="secondary" data-action="enquiry-status" data-id="${e.id}" data-status="${e.status==='new'?'resolved':'new'}">${e.status==='new'?'Resolve':'Reopen'}</button></div>`).join('')||'<div class="empty">No enquiries.</div>';
 else content=`<div class="panel"><h2>Sales summary</h2><p>Paid orders: ${paid.length}</p><p>Revenue: ${money(paid.reduce((n,o)=>n+o.total,0)/100)}</p></div>`;
 return `<section class="page">${head('Vendor dashboard','Manage your Mother Care store.')}<button class="secondary" data-action="logout">Sign out</button><div class="tabs">${['Products','Orders','Payments','Enquiries','Sales reports'].map(t=>`<button class="${t===adminTab?'selected':''}" data-action="admin-tab" data-tab="${t}">${t}</button>`).join('')}</div>${content}</section>`;
}
function render(){
 const url=route(), path=url.pathname.replace(/\/$/,'')||'/';
 let html;
 if(path==='/')html=home();
 else if(path==='/shop')html=shop(url);
 else if(path==='/categories')html=`<section class="page">${head('Shop by category')}${categories()}</section>`;
 else if(path.startsWith('/product/'))html=detail(Number(path.split('/')[2]));
 else if(path==='/contact')html=contact();
 else if(path==='/account')html=account(url.searchParams.get('register')==='1');
 else if(path==='/checkout')html=checkout();
 else if(path==='/track')html=tracking(url);
 else if(path==='/journal'||path.startsWith('/journal/'))html=journal(path.split('/')[2]);
 else if(path==='/admin')html=adminPage();
 else html='<div class="empty">Page not found. <a class="text-link" href="#/">Home</a></div>';
 $('#main').innerHTML=html;
 $('#nav').classList.remove('open');closeOverlay();
 if(path==='/account'&&state.user?.role==='customer')call('orders').then(r=>{if($('#orders'))$('#orders').innerHTML=orderCards(r.orders);}).catch(e=>toast(e.message));
 if(path==='/admin'&&state.user?.role==='admin'&&!admin)loadAdmin();
 if(path==='/track'){const ref=url.searchParams.get('ref')||new URLSearchParams(location.search).get('reference');if(ref&&state.user)verify(ref);}
}
async function loadAdmin(){try{admin=await call('admin_data');if(route().pathname==='/admin')render();}catch(e){toast(e.message);}}
async function verify(ref){try{const r=await call('verify',{reference:ref});trackResult=r.order;if(['paid','processing','shipped','delivered'].includes(r.order.status)&&state.user?.role==='customer'){state.bag=[];saveBag();}if(route().pathname==='/track')renderTrackResult();else {await loadAdmin();toast('Payment status checked.');}}catch(e){toast(e.message);}}
function renderTrackResult(){const el=$('#main form');if(el&&trackResult){let box=$('#tracking-result');if(!box){box=document.createElement('div');box.id='tracking-result';el.after(box);}box.className='summary';box.innerHTML=`<strong>${esc(trackResult.id)}</strong><span class="status">${esc(trackResult.status)}</span>`;}}
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-action]');if(!el){if(e.target===$('#overlay'))closeOverlay();return;}
 const a=el.dataset.action,id=Number(el.dataset.id);
 try{
 if(a==='search')overlay(`<div class="search-panel"><div class="between"><h2>Search</h2><button data-action="close">×</button></div>${form('search',field('Product search','q'),'Search')}</div>`);
 if(a==='bag')bagDrawer();
 if(a==='close')closeOverlay();
 if(a==='menu')$('#nav').classList.toggle('open');
 if(a==='add')add(id);
 if(a==='qty'||a==='remove'){const l=state.bag.find(l=>l.id===id);if(l){l.quantity=a==='remove'?0:Math.min(20,state.products.find(p=>p.id===id)?.stock||1,l.quantity+Number(el.dataset.delta));state.bag=state.bag.filter(l=>l.quantity>0);saveBag();bagDrawer();}}
 if(a==='logout'){await call('logout');state.user=null;admin=null;await refresh();go('/');}
 if(a==='account-toggle'){const next=route().searchParams.get('next');go('/account?register='+el.dataset.register+(next?'&next='+next:''));}
 if(a==='admin-tab'){adminTab=el.dataset.tab;edit=null;render();}
 if(a==='new-product'){edit={};render();}
 if(a==='edit-product'){edit=admin.products.find(p=>p.id===id);render();}
 if(a==='cancel-edit'){edit=null;render();}
 if(a==='verify')await verify(el.dataset.ref);
 if(a==='order-status'){await call('admin_order',{id:el.dataset.id,status:el.dataset.status});await loadAdmin();toast('Order updated.');}
 if(a==='enquiry-status'){await call('admin_enquiry',{id,status:el.dataset.status});await loadAdmin();toast('Enquiry updated.');}
 }catch(err){toast(err.message);}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();const f=e.target, d=Object.fromEntries(new FormData(f)), msg=f.querySelector('.form-message'), btn=f.querySelector('button.primary');
 if(f.id==='filters'){go('/shop?'+new URLSearchParams(d));return;}
 if(f.id==='search'){go('/shop?q='+encodeURIComponent(d.q));return;}
 if(btn)btn.disabled=true;if(msg)msg.textContent='';
 try{
 if(f.id==='login'||f.id==='register'||f.id==='admin_login'){
  await call(f.id,d);await refresh();admin=null;
  if(f.id==='admin_login')go('/admin');else go(route().searchParams.get('next')==='checkout'?'/checkout':'/account');
 }else if(f.id==='checkout'){const r=await call('checkout',{...d,items:state.bag});location.assign(r.url);}
 else if(f.id==='track'){await verify(d.reference);}
 else if(f.id==='admin_product'){
  const p={...d,id:d.id?Number(d.id):undefined,price:Number(d.price),stock:Number(d.stock),image:Number(d.image),active:d.active==='1'};
  await call('admin_product',{product:p});edit=null;await refresh();await loadAdmin();toast('Product saved.');
 }else if(f.id==='review'){await call('review',{...d,product_id:Number(d.product_id),rating:Number(d.rating)});await refresh();render();toast('Review saved.');}
 else if(f.id==='enquiry'){await call('enquiry',d);f.reset();if(msg)msg.textContent='Your enquiry has been sent.';}
 }catch(err){if(msg){msg.className='form-message error';msg.textContent=err.message;}else toast(err.message);}
 finally{if(btn)btn.disabled=false;}
});
window.addEventListener('hashchange',()=>{trackResult=null;render();window.scrollTo(0,0);});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeOverlay();});
(async()=>{try{const b=JSON.parse(localStorage.getItem('mothercare-bag')||'[]');state.bag=Array.isArray(b)?b.filter(l=>Number.isInteger(l.id)&&Number.isInteger(l.quantity)&&l.quantity>0&&l.quantity<=20):[];await refresh();saveBag();if(new URLSearchParams(location.search).has('reference'))location.hash='/track?ref='+encodeURIComponent(new URLSearchParams(location.search).get('reference'));render();}catch(e){$('#main').innerHTML='<div class="error">Unable to load the store. Check the local server and refresh.</div>';}})();

