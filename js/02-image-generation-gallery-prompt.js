async function genImg(){const key=getKey(),prompt=document.getElementById('imgPrompt').value.trim();if(!key){alert('Add Venice API key in Settings');showTab('settings');return}if(!prompt){alert('Enter a prompt first');return}const size=document.getElementById('imgSize').value.split('x').map(Number),count=Number(document.getElementById('batchCount').value),model=document.getElementById('imgModel').value;let finalPrompt=prompt;if(selectedChar)finalPrompt=`${selectedChar.face}, ${selectedChar.body}, ${prompt}`;finalPrompt+=imgMode==='nude'?', nude, natural skin texture':', sensual styling';const btn=document.getElementById('genBtn');btn.disabled=true;document.getElementById('imgStatus').textContent='Generating '+count+' image(s)…';document.getElementById('imgError').textContent='';document.getElementById('imgSuccess').textContent='';document.getElementById('imgBox').innerHTML='<span class="small">Generating…</span>';generatedUrls=[];try{for(let i=0;i<count;i++){const res=await fetch(VENICE_BASE+'/image/generate',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model,prompt:finalPrompt,width:size[0],height:size[1],seed:selectedChar?Number(selectedChar.seed)||-1:-1,safe_mode:false})});if(!res.ok)throw new Error('HTTP '+res.status+': '+(await res.text()).slice(0,500));const data=await res.json();let image =
  (typeof data?.images?.[0] === 'string'
    ? `data:image/png;base64,${data.images[0]}`
    : null) ||
  data?.images?.[0]?.url ||
  (data?.images?.[0]?.b64
    ? `data:image/png;base64,${data.images[0].b64}`
    : null) ||
  data?.data?.[0]?.url ||
  (data?.data?.[0]?.b64_json
    ? `data:image/png;base64,${data.data[0].b64_json}`
    : null) ||
  data?.image ||
  null;if(!image)throw new Error('Venice response did not contain a recognizable image.');generatedUrls.push(image);gallery.unshift({url:image,time:Date.now(),edited:false,prompt:finalPrompt});saveGallery();document.getElementById('imgBox').innerHTML=generatedUrls.map((u,j)=>`<img src="${u}" alt="Generated image ${j+1}">`).join('');loadGallery()}document.getElementById('imgStatus').textContent='Generation finished.';document.getElementById('imgSuccess').textContent='Saved generated result(s) to gallery when storage permits.'}catch(e){document.getElementById('imgStatus').textContent='';document.getElementById('imgError').textContent='❌ '+e.message}finally{btn.disabled=false;updateStats()}}
function saveGallery(){
  if(gallery.length === 0){
    localStorage.setItem('venice_gallery','[]');
    return;
  }

  let keep = Math.min(gallery.length,30);

  while(keep > 0){
    try{
      localStorage.setItem(
        'venice_gallery',
        JSON.stringify(gallery.slice(0,keep))
      );
      return;
    }catch(error){
      keep--;
    }
  }

  localStorage.setItem('venice_gallery','[]');
  throw new Error('Storage full. Please remove old gallery images.');
}
function loadGallery(){try{gallery=JSON.parse(localStorage.getItem('venice_gallery')||'[]')}catch(e){gallery=[]}const el=document.getElementById('gallery');if(!el)return;el.innerHTML='';gallery.forEach((g,i)=>{const d=document.createElement('div');d.className='gitem';d.innerHTML=`<img src="${g.url}" alt="Gallery image" onclick="openGalleryImage(${i})"><button class="del" onclick="deleteGalleryItem(${i})" title="Delete">×</button>`;el.appendChild(d)});updateStats()}
function openGalleryImage(i){const g=gallery[i];if(!g)return;const w=window.open('','_blank');if(w){w.document.write(`<title>Image preview</title><body style="margin:0;background:#111;display:grid;place-items:center"><img style="max-width:100%;max-height:100vh;object-fit:contain" src="${g.url}"></body>`);w.document.close()}}
function deleteGalleryItem(i){gallery.splice(i,1);saveGallery();loadGallery()}
function clearGallery(){if(!confirm('Clear gallery saved images?'))return;gallery=[];saveGallery();loadGallery()}
function clearGenerated(){generatedUrls=[];document.getElementById('imgBox').innerHTML='<span class="small">Generated images cleared from preview</span>';document.getElementById('imgStatus').textContent='';document.getElementById('imgError').textContent='';document.getElementById('imgSuccess').textContent=''}
function updateStats(){const c=document.getElementById('imgCount');if(c)c.textContent=`Gallery: ${gallery.length} image(s)`}
function genPrompts(){const key=getKey();if(!key){alert('Add Venice API key in Settings');showTab('settings');return}const char=document.getElementById('labChar').value.trim(),style=document.getElementById('labStyle').value.trim(),extra=document.getElementById('labExtra').value.trim();const prompt=`Create exactly 3 distinct detailed image-generation prompts. Return them numbered 1, 2, 3, with each prompt on its own paragraph and no extra commentary. Character: ${char||'none specified'}. Style: ${style||'photorealistic'}. Additional details: ${extra||'invent distinct scenes'}.`;const status=document.getElementById('labStatus'),results=document.getElementById('labResults');status.textContent='Generating prompts…';results.innerHTML='';fetch(VENICE_BASE+'/chat/completions',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({model:'venice-uncensored',messages:[{role:'user',content:prompt}],temperature:0.9})}).then(async r=>{if(!r.ok)throw new Error('HTTP '+r.status+': '+(await r.text()).slice(0,400));return r.json()}).then(d=>{const text=d?.choices?.[0]?.message?.content||'No text returned';status.textContent='Done';text.split(/\n\s*\n/).filter(Boolean).forEach((p,i)=>{const div=document.createElement('div');div.className='prompt-result';div.innerHTML=`<b>Prompt ${i+1}</b><p></p><button class="btn btn-ghost" onclick="copyTextFromNode(this)">Copy</button><button class="btn btn-primary" onclick="useLabPrompt(this)">Use in Studio</button>`;div.querySelector('p').textContent=p.replace(/^\s*\d+[.)-]\s*/,'');results.appendChild(div)})}).catch(e=>status.textContent='Error: '+e.message)}
function copyTextFromNode(btn){copyText(btn.parentElement.querySelector('p').textContent)}function useLabPrompt(btn){const p=btn.parentElement.querySelector('p').textContent;document.getElementById('imgPrompt').value=p;updatePreview();showTab('studio')}
function saveKey(){const k=document.getElementById('apiKey').value.trim();if(!k){document.getElementById('keyStatus').textContent='Please enter a key.';return}localStorage.setItem('venice_api_key',k);document.getElementById('keyStatus').textContent='API key saved locally.';if(typeof loadVideoModels==='function')loadVideoModels();if(typeof loadStoryVideoModels==='function')loadStoryVideoModels()}
function toggleKey(){const el=document.getElementById('apiKey');el.type=el.type==='password'?'text':'password'}function clearKey(){if(!confirm('Remove saved API key?'))return;localStorage.removeItem('venice_api_key');document.getElementById('apiKey').value='';document.getElementById('keyStatus').textContent='Key removed'}function testKey(){document.getElementById('keyStatus').textContent=getKey()?'Key is present ('+getKey().length+' characters). This does not validate it with Venice.':'No API key entered.'}
function clearAllData(){if(!confirm('Clear API key, saved characters and gallery from this browser?'))return;['venice_api_key','venice_chars_ultra','venice_gallery'].forEach(k=>localStorage.removeItem(k));chars=[];selectedChar=null;gallery=[];document.getElementById('apiKey').value='';loadChars();loadGallery();document.getElementById('selectedInfo').textContent='No character selected';document.getElementById('keyStatus').textContent='Local data cleared'}
function openHF(which){const urls={face:'https://huggingface.co/spaces',roop:'https://huggingface.co/spaces?search=FaceFusion',inswap:'https://huggingface.co/spaces?search=InSwapper',video:'https://huggingface.co/spaces?search=video%20face%20swap',deepfake:'https://huggingface.co/spaces?search=video%20face%20swap'};window.open(urls[which]||urls.face,'_blank','noopener')}
function copyText(t){if(navigator.clipboard?.writeText)navigator.clipboard.writeText(t).then(()=>{}).catch(()=>fallbackCopy(t));else fallbackCopy(t)}function fallbackCopy(t){const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove()}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  

/* ==========================================
   VENICE IMAGE TO VIDEO
   ========================================== */

let videoImageData = "";
let videoQuote = null;
let videoModelsReady = false;
let videoModelCatalog = [];
let videoGenerating = false;
let videoResumeButton = null;

let pendingVideoJob = null;

const VIDEO_PENDING_JOB_KEY = "venice_pending_video_job";

/* ==========================================
   PENDING JOB STORAGE
   ========================================== */
