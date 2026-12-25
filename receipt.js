// Reads a receipt photo on this device (Tesseract OCR, files in ocr/) and turns the text into items.
// Turn a money string into cents; the last "." or "," before two digits is the decimal point
const toCents=s=>Math.round(+(s.replace(/[^\d]/g,''))||0);
const PRICE=/(-|−|–)?\s*(?:[$€£₹]|RM|S(?=\d))?\s*(-|−|–)?\s*(\d{1,3}(?:[ ,.]\d{3})+|\d{1,6})\s?[.,]\s?(\d{2})\s*(-|−|–)?\s*(?:[A-Za-z*]{1,3}|[^\w\s%]{1,2})?\s*$/;
function parseReceipt(raw){
  const sub=[],tot=[],tax=[],tips=[],extra=[],items=[];let prev='',need=null;
  for(let line of raw.split('\n')){
    line=line.replace(/[|_~“”"‘’`]+/g,' ').replace(/\s+/g,' ').trim();if(!line)continue;
    // OCR often reads 0 as O and 1 as l inside a price
    line=line.replace(/(\d|[.,])[Oo](?=[\dOo.,]|\b)/g,'$10').replace(/(\d|[.,])[lI](?=[\d.,]|\b)/g,'$11');
    line=line.replace(/(\d[.,]\d)[)\]DQ](?=\s|$)/,'$10');
    // "419F" / "L29F": a price before a tax letter that lost its dot or leading 1
    line=line.replace(/\s[lLI|](?=[.,]?\d{2}\s?[A-Z]?$)/,' 1').replace(/([a-z]{2}.*\s\d{1,3})(\d{2}\s?[FTNX])$/i,'$1.$2');
    const m=line.match(PRICE);
    if(!m){const words=/[a-z]{3}/i.test(line)&&!/\b(price|qty|desc|description|amount|date|time|table|server|cashier|invoice|order|guests?|tel|phone)\b/i.test(line);
      if(words&&need){need.n=line.slice(0,40);need=null;prev=''}else prev=words?line:'';continue}
    const neg=!!(m[1]||m[2]||m[5]),c=toCents(m[3]+m[4]);let n=line.slice(0,m.index).replace(/[\s.:$€£*-]+$/,'').trim();
    // "2 @ 3.50  7.00", a bare barcode or a lone price: the name is on the line above
    if((n.match(/[a-z]/gi)||[]).length<3&&prev)n=prev;
    const low=n.toLowerCase();prev='';need=null;if(!c)continue;
    if(/\bsub\s?-?\s?t\w/.test(low)){sub.push(c);continue}
    if(/\b(cash|change|visa|master\s?card|amex|debit|credit|card|tender(ed)?|payment|paid|auth|approv\w*|points|rounding|suggest\w*|balance b\/?f|you saved)\b/.test(low))continue;
    if(/\bt[o0]ta?l?\b.*\bexcl|\bsales? excl/.test(low))continue;
    if(/\bincl/.test(low)){tot.push(c);continue}
    if(/\b(tax|vat|gst|hst|pst|qst|sst|iva)\b/.test(low)){tax.push(c);continue}
    if(/\b(tip|gratuity)\b/.test(low)){tips.push({c,after:tot.length});continue}
    if(/\bt[o0]ta[l1i]\b|\b(amount|balance)( due)?$|\bnett?\b/.test(low)){tot.push(c);continue}
    if(/\b(service|surcharge|delivery|fee)\b/.test(low)){extra.push(c);continue}
    if(neg||/\b(discount|disc|coupon|promo|savings)\b/.test(low)){extra.push(-c);continue}
    if(tot.length||sub.length)continue; // items come before the totals
    n=n.replace(/\s*[$€£]?\s*\d+[.,]\d{2}.*$/,'').replace(/^[^\w]+|[^\w)%]+$/g,'').replace(/^(?:[A-Z]{1,3}\s)?\d{5,}[\s-]*(?:\d+-\s)?/,'');
    if((n.match(/[a-z]/gi)||[]).length<2)n='';
    items.push({n:n.slice(0,40),c});if(!n)need=items[items.length-1]}
  items.forEach((x,i)=>x.n||='Item '+(i+1));
  const add=a=>a.reduce((x,y)=>x+y,0),first=tot[0]||0;let got=add(items.map(i=>i.c));
  // A tip printed after the total only counts if a later total includes it; the rest are suggestions
  const tip=add(tips.filter(t=>!t.after||tot.slice(t.after).includes(tot[t.after-1]+t.c)).slice(0,1).map(t=>t.c));
  const total=tip&&tot.includes(first+tip)?first+tip:first;
  const taxes=add([...new Set(tax)].filter(t=>t<(total||sub[0]||Infinity)*.4));let fees=taxes+add(extra);
  // "$4.00" misread as "54.00": drop the 5 if that makes the items reach the total or the subtotal
  const cut=add(extra.filter(x=>x<0)),net=sub[0]?sub[0]-cut:0; // cut: discounts, which receipts take off before the subtotal
  for(const goal of[total&&total-fees-tip,sub[0],net]){const over=got-goal;if(!goal||over<=0)continue;
    const x=items.find(x=>String(x.c)[0]=='5'&&x.c-over==+String(x.c).slice(1));if(x){x.c-=over;got-=over;break}}
  // Items agree with the subtotal but the tax line was unreadable: it is whatever remains
  if(!taxes&&sub[0]&&(got==sub[0]||got==net)&&total-tip>sub[0]&&total-tip-got-fees<got*.4)fees=total-tip-got;
  // Prices that already include tax: the items alone reach the total
  if(total){const want=total-tip-got;if(want==add(extra)||want==0)fees=want}
  // Nothing itemised but a total was found: keep it as one line so it can still be split
  if(!items.length&&(total||sub[0])){if(total)fees=0;items.push({n:'Everything on the receipt',c:total?total-tip:sub[0]})}
  return{items,fees,tip,total,sub:sub[0]||0}}

let ocr=null;
function loadOcr(onProgress){loadOcr.cb=onProgress;return ocr||=(async()=>{
  if(!window.Tesseract)await new Promise((ok,no)=>{const s=document.createElement('script');s.src='ocr/tesseract.min.js';s.onload=ok;s.onerror=()=>{s.remove();no(new Error('load'))};document.head.append(s)});
  const at=f=>new URL('ocr/'+f,document.baseURI).href;
  const w=await Tesseract.createWorker('eng',1,{workerPath:at('worker.min.js'),corePath:at('tesseract-core-simd-lstm.wasm.js'),langPath:at('').replace(/\/$/,''),workerBlobURL:false,logger:m=>loadOcr.cb?.(m)});
  await w.setParameters({user_defined_dpi:'200'});return w})().catch(e=>{ocr=null;throw e})}
// Grey, evenly lit, high-contrast copy of the photo: each pixel is compared with the paper around it
async function prepare(file){
  const url=URL.createObjectURL(file),img=new Image();
  try{img.src=url;await img.decode();
    const long=Math.max(img.naturalWidth,img.naturalHeight),short=Math.min(img.naturalWidth,img.naturalHeight),z=Math.min(1300/short,3200/long,2.5);
    const w=Math.round(img.naturalWidth*z),h=Math.round(img.naturalHeight*z),cv=document.createElement('canvas');cv.width=w;cv.height=h;
    const g=cv.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,w,h);g.imageSmoothingQuality='high';g.drawImage(img,0,0,w,h);
    const d=g.getImageData(0,0,w,h),p=d.data,n=w*h,l=new Float32Array(n),W=w+1,I=new Float64Array(W*(h+1));
    for(let i=0;i<n;i++)l[i]=.3*p[4*i]+.59*p[4*i+1]+.11*p[4*i+2];
    for(let y=0;y<h;y++){let s=0;for(let x=0;x<w;x++){s+=l[y*w+x];I[(y+1)*W+x+1]=I[y*W+x+1]+s}}
    const r=Math.round(w/32);
    for(let y=0;y<h;y++){const a=Math.max(0,y-r),b=Math.min(h,y+r+1);for(let x=0;x<w;x++){const c=Math.max(0,x-r),e=Math.min(w,x+r+1),i=y*w+x;
      const mean=(I[b*W+e]-I[a*W+e]-I[b*W+c]+I[a*W+c])/((b-a)*(e-c)),v=Math.max(0,Math.min(255,(l[i]/(mean+1)-.55)/.35*255));p[4*i]=p[4*i+1]=p[4*i+2]=v}}
    g.putImageData(d,0,0);return cv}
  finally{URL.revokeObjectURL(url)}}
async function readReceipt(file,onProgress){
  const cv=await prepare(file).catch(()=>{throw new Error('image')});
  const w=await loadOcr(m=>onProgress(m.status=='recognizing text'?Math.round(m.progress*100):null));
  // Two page layouts fail on different photos (tilted ones lose the price column in the first), so
  // try the second when the first does not add up, and keep whichever is closest to the printed total
  const off=r=>{const t=r.items.reduce((x,y)=>x+y.c,0)+r.fees+r.tip;return!r.items.length?1/0:r.total?Math.abs(t-r.total)+(/^Everything/.test(r.items[0].n)?r.total:0):1e9-r.items.length};
  let best;for(const mode of['4','6']){await w.setParameters({tessedit_pageseg_mode:mode});const{data}=await w.recognize(cv),r=parseReceipt(data.text);r.off=off(r);r.text=data.text;
    if(!best||r.off<best.off)best=r;if(!best.off)break}
  return best}
