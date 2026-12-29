function showUploadPreview(input,id){const file=input.files?.[0];if(!file)return;const img=document.getElementById(id);if(img.dataset.objectUrl)URL.revokeObjectURL(img.dataset.objectUrl);img.dataset.objectUrl=URL.createObjectURL(file);img.src=img.dataset.objectUrl;img.style.display='block'}

function clearEditInputs() {
  document.getElementById('editSource').value = '';
  document.getElementById('editReference').value = '';
  document.getElementById('editPrompt').value = '';
  document.getElementById('ageRegressionTargetAge').value = '';
  document.getElementById('ageRegressionBodyAge').value = '';
  document.getElementById('editNegativePrompt').value = '';

  ['editSourcePreview', 'editReferencePreview'].forEach(id => {
    const im = document.getElementById(id);

    if (im.dataset.objectUrl) {
      URL.revokeObjectURL(im.dataset.objectUrl);
    }

    delete im.dataset.objectUrl;
    im.removeAttribute('src');
    im.style.display = 'none';
  });

  document.getElementById('editStatus').textContent = 'Cleared';

  document.getElementById('editResultBox').innerHTML =
    '<span class="small">Edited image will appear here</span>';
}

async function runImageEdit() {
  const key = getKey();
  const source = document.getElementById('editSource').files[0];
  const reference = document.getElementById('editReference').files[0];
  const prompt = document.getElementById('editPrompt').value.trim();
  const negativePrompt = document.getElementById('editNegativePrompt').value.trim();
  const model = document.getElementById('editModel').value;

  if (!key) {
    alert('Add Venice API key in Settings');
    showTab('settings');
    return;
  }

  if (!source) {
    alert('Upload a source image first');
    return;
  }

  if (!prompt) {
    alert('Enter edit instructions or tap a preset');
    return;
  }

  if (source.size > 24 * 1024 * 1024 ||
      (reference && reference.size > 24 * 1024 * 1024)) {
    alert('Each image must be under 24 MB');
    return;
  }

  const btn = document.getElementById('editBtn');
  btn.disabled = true;

  document.getElementById('editStatus').textContent =
    '⏳ Sending image to Venice edit model…';

  document.getElementById('editResultBox').innerHTML =
    '<span class="small">Processing…</span>';

  try {
    let endpoint;
    const form = new FormData();

const universalNegative = document.getElementById('universalNegativePrompt').value.trim();

const combinedNegative = [
  universalNegative,
  negativePrompt
].filter(Boolean).join(', ');

const finalPrompt = combinedNegative
  ? prompt + '\n\nAvoid the following in the result: ' + combinedNegative
  : prompt;

    form.append('prompt', finalPrompt);
    form.append('safe_mode', 'false');

    if (reference) {
      endpoint = VENICE_BASE + '/image/multi-edit';
      form.append('modelId', model);
      form.append('images', source, source.name);
      form.append('images', reference, reference.name);
    } else {
      endpoint = VENICE_BASE + '/image/edit';
      form.append('model', model);
      form.append('image', source, source.name);
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + key
      },
      body: form
    });

    if (!res.ok) {
      throw new Error(
        'HTTP ' + res.status + ': ' + (await res.text()).slice(0, 500)
      );
    }

    const blob = await res.blob();

    if (!blob.type.startsWith('image/')) {
      throw new Error('Unexpected response type: ' + blob.type);
    }

    const url = URL.createObjectURL(blob);
    const dataUrl = await blobToDataURL(blob);

    document.getElementById('editResultBox').innerHTML = `
      <img src="${url}" alt="Edited result">
      <div class="flex result-actions">
        <a class="btn btn-primary"
           href="${url}"
           download="venice-edit-${Date.now()}.png">
          💾 Download Edited Image
        </a>
        <button class="btn btn-ghost" onclick="copyEditPrompt()">
          Copy Prompt
        </button>
      </div>
    `;

    document.getElementById('editStatus').textContent =
      '✅ Edit completed. Download to save it.';

    try {
      gallery.unshift({
        url: dataUrl,
        time: Date.now(),
        edited: true
      });
      saveGallery();
      loadGallery();
    } catch (e) {
      document.getElementById('editStatus').textContent +=
        ' (Gallery save skipped: ' + e.message + ')';
    }

  } catch (e) {
    document.getElementById('editStatus').textContent = '❌ ' + e.message;

    document.getElementById('editResultBox').innerHTML =
      '<span class="small" style="color:#ff6b6b">Edit failed. See status above.</span>';

  } finally {
    btn.disabled = false;
  }
}


async function runHeadSwap() {
  const key = getKey();
  const source = document.getElementById('headSwapSource').files[0];
  const target = document.getElementById('headSwapTarget').files[0];
  const prompt = document.getElementById('headSwapPrompt').value.trim();
  const negativePrompt = document.getElementById('headSwapNegativePrompt').value.trim();

  const btn = document.getElementById('headSwapBtn');
  const status = document.getElementById('headSwapStatus');
  const resultBox = document.getElementById('headSwapResult');

  if (!key) {
    alert('Add Venice API key in Settings');
    showTab('settings');
    return;
  }

  if (!source || !target) {
    alert('Upload both the Source Head Image and Target Body Image.');
    return;
  }

  if (source.size > 24 * 1024 * 1024 ||
      target.size > 24 * 1024 * 1024) {
    alert('Each image must be under 24 MB.');
    return;
  }

  const instructions = prompt ||
    'Use the first image as the base photograph and the second image as the complete head identity reference. Replace the target person’s entire head with the source person’s entire head, including face, skull shape, hair, hairstyle, hairline and ears. Do not perform a face-only swap. Preserve the source person’s recognisable identity and natural head characteristics. IMPORTANT: Adapt the transferred head’s facial expression to match the original target expression, including smile, mouth shape, lip position, eye openness, gaze direction and eyebrow position. Match the target head orientation, tilt, viewing angle and position. Keep the target body, neck position, clothing, pose and background unchanged. Blend the complete transferred head naturally into the target neck and body with consistent lighting, scale, perspective, skin texture and realistic anatomy.';

  const universalNegative = document.getElementById('universalNegativePrompt').value.trim();

const combinedNegative = [
  universalNegative,
  negativePrompt
].filter(Boolean).join(', ');

const finalInstructions = combinedNegative
  ? instructions + '\n\nAvoid the following in the result: ' + combinedNegative
  : instructions;

  const form = new FormData();
  form.append('modelId', 'qwen-image-3-edit');
  form.append('prompt', finalInstructions);
  form.append('safe_mode', 'false');

  // Target image is the base; source head is the reference.
  form.append('images', target, target.name);
  form.append('images', source, source.name);

  btn.disabled = true;
  status.textContent = '⏳ Sending both images to Venice...';
  resultBox.innerHTML =
    '<span class="small">Processing Head Swap...</span>';

  try {
    const response = await fetch(
      VENICE_BASE + '/image/multi-edit',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key
        },
        body: form
      }
    );

    if (!response.ok) {
      throw new Error(
        'HTTP ' + response.status + ': ' +
        (await response.text()).slice(0, 500)
      );
    }

    const blob = await response.blob();

    if (!blob.type.startsWith('image/')) {
      throw new Error('Unexpected response type: ' + blob.type);
    }

    const url = URL.createObjectURL(blob);
    const dataUrl = await blobToDataURL(blob);
    headSwapGalleryData = dataUrl;

    resultBox.innerHTML = `
      <img src="${url}" alt="Head Swap Result"
        style="max-width:100%;max-height:600px;object-fit:contain;border-radius:10px">
      <div class="flex">
        <a class="btn btn-primary" href="${url}"
          download="head-swap-${Date.now()}.png">
          💾 Download Head Swap
        </a>
        <button class="btn btn-ghost"
          onclick="saveHeadSwapToPhotos('single')">
          🖼️ Save to Gallery
        </button>
      </div>
    `;

    status.textContent = '✅ Head Swap completed.';

  } catch (error) {
    status.textContent = '❌ ' + error.message;
    resultBox.innerHTML =
      '<span class="small">Head Swap failed. See the error above.</span>';

  } finally {
    btn.disabled = false;
  }
}


async function runDualHeadSwap() {
  const key = getKey();
  const male = document.getElementById('dualMaleSource').files[0];
  const female = document.getElementById('dualFemaleSource').files[0];
  const target = document.getElementById('dualTarget').files[0];

  const prompt = document.getElementById('dualHeadSwapPrompt').value.trim();
  const negativePrompt = document.getElementById('dualHeadSwapNegativePrompt').value.trim();

  const btn = document.getElementById('dualHeadSwapBtn');
  const status = document.getElementById('dualHeadSwapStatus');
  const resultBox = document.getElementById('dualHeadSwapResult');

  if (!key) {
    alert('Add Venice API key in Settings');
    showTab('settings');
    return;
  }

  if (!male || !female || !target) {
    alert('Upload both source images and the target couple image.');
    return;
  }

  if (male.size > 24 * 1024 * 1024 ||
      female.size > 24 * 1024 * 1024 ||
      target.size > 24 * 1024 * 1024) {
    alert('Each image must be under 24 MB.');
    return;
  }

  const instructions = prompt ||
    'Use the target couple photograph as the base image. ' +
    'Transfer the identity, face and hairstyle from the male source ' +
    'image to the male person in the target. Transfer the identity, ' +
    'face and hairstyle from the female source image to the female ' +
    'person in the target. Preserve both identities and keep the ' +
    'target bodies, clothing, poses and background unchanged. ' +
    'Maintain natural proportions, lighting and realistic blending.';

  const universalNegative = document.getElementById('universalNegativePrompt').value.trim();

const combinedNegative = [
  universalNegative,
  negativePrompt
].filter(Boolean).join(', ');

const finalInstructions = combinedNegative
  ? instructions + '\n\nAvoid the following in the result: ' + combinedNegative
  : instructions;

  const form = new FormData();
  form.append('modelId', 'qwen-image-3-edit');
  form.append('prompt', finalInstructions);
  form.append('safe_mode', 'false');

  // Target first, followed by male and female references.
  form.append('images', target, target.name);
  form.append('images', male, male.name);
  form.append('images', female, female.name);

  btn.disabled = true;
  status.textContent = '⏳ Sending three images to Venice...';
  resultBox.innerHTML =
    '<span class="small">Processing Dual Head Swap...</span>';

  try {
    const response = await fetch(
      VENICE_BASE + '/image/multi-edit',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key
        },
        body: form
      }
    );

    if (!response.ok) {
      throw new Error(
        'HTTP ' + response.status + ': ' +
        (await response.text()).slice(0, 500)
      );
    }

    const blob = await response.blob();

    if (!blob.type.startsWith('image/')) {
      throw new Error('Unexpected response type: ' + blob.type);
    }

    const url = URL.createObjectURL(blob);
    const dataUrl = await blobToDataURL(blob);
    dualHeadSwapGalleryData = dataUrl;

    resultBox.innerHTML = `
      <img src="${url}" alt="Dual Head Swap Result"
        style="max-width:100%;max-height:600px;object-fit:contain;border-radius:10px">
      <div class="flex">
        <a class="btn btn-primary" href="${url}"
          download="dual-head-swap-${Date.now()}.png">
          💾 Download Dual Head Swap
        </a>
        <button class="btn btn-ghost"
          onclick="saveHeadSwapToPhotos('dual')">
          🖼️ Save to Gallery
        </button>
      </div>
    `;

    status.textContent = '✅ Dual Head Swap completed.';

  } catch (error) {
    status.textContent = '❌ ' + error.message;
    resultBox.innerHTML =
      '<span class="small">Dual Head Swap failed. See the error above.</span>';

  } finally {
    btn.disabled = false;
  }
}

let headSwapGalleryData = null;
let dualHeadSwapGalleryData = null;

async function saveHeadSwapToPhotos(type){
  const data = type === 'dual'
    ? dualHeadSwapGalleryData
    : headSwapGalleryData;

  if(!data){
    alert('No generated image available.');
    return;
  }

  try{
    const response = await fetch(data);
    const blob = await response.blob();

    const file = new File(
      [blob],
      'Head-Swap-'+Date.now()+'.png',
      {type:'image/png'}
    );

    if(navigator.canShare &&
       navigator.canShare({files:[file]})){

      await navigator.share({
        files:[file],
        title:'Save Head Swap Image'
      });

    }else{
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      link.href = url;
      link.download = file.name;
      link.click();

      setTimeout(()=>{
        URL.revokeObjectURL(url);
      },2000);
    }

  }catch(error){
    if(error.name !== 'AbortError'){
      alert('Could not export image: '+error.message);
    }
  }
}

function clearHeadSwap(type) {
  const isDual = type === 'dual';

  const inputs = isDual
    ? ['dualMaleSource', 'dualFemaleSource', 'dualTarget']
    : ['headSwapSource', 'headSwapTarget'];

  const previews = isDual
    ? ['dualMalePreview', 'dualFemalePreview', 'dualTargetPreview']
    : ['headSwapSourcePreview', 'headSwapTargetPreview'];

  const promptId = isDual
    ? 'dualHeadSwapPrompt'
    : 'headSwapPrompt';

  const negativePromptId = isDual
    ? 'dualHeadSwapNegativePrompt'
    : 'headSwapNegativePrompt';

  const statusId = isDual
    ? 'dualHeadSwapStatus'
    : 'headSwapStatus';

  const resultId = isDual
    ? 'dualHeadSwapResult'
    : 'headSwapResult';

  // Clear uploaded files
  inputs.forEach(id => {
    document.getElementById(id).value = '';
  });

  // Clear image previews
  previews.forEach(id => {
    const img = document.getElementById(id);

    if (img.dataset.objectUrl) {
      URL.revokeObjectURL(img.dataset.objectUrl);
    }

    delete img.dataset.objectUrl;
    img.removeAttribute('src');
    img.style.display = 'none';
  });

  // Clear both prompts
  document.getElementById(promptId).value = '';
  document.getElementById(negativePromptId).value = '';

  // Clear status and result
  document.getElementById(statusId).textContent = '';
  document.getElementById(resultId).innerHTML = '';

  // Clear saved result reference
  if (isDual) {
    dualHeadSwapGalleryData = null;
  } else {
    headSwapGalleryData = null;
  }
}
function blobToDataURL(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)})}
const UNIVERSAL_NEGATIVE_KEY = 'venice_universal_negative_prompt';

function loadUniversalNegativePrompt() {
  const field = document.getElementById('universalNegativePrompt');
  if (!field) return;

  const saved = localStorage.getItem(UNIVERSAL_NEGATIVE_KEY);

  if (saved !== null) {
    field.value = saved;
  }

  field.addEventListener('input', () => {
    localStorage.setItem(UNIVERSAL_NEGATIVE_KEY, field.value);
  });
}
loadUniversalNegativePrompt();

function copyEditPrompt() {
  copyText(document.getElementById('editPrompt').value);
}
function applyAgeRegressionPreset() {
  const faceField = document.getElementById('ageRegressionTargetAge');
  const bodyField = document.getElementById('ageRegressionBodyAge');
  const promptField = document.getElementById('editPrompt');
  const model = document.getElementById('editModel').value;

  const faceAge = Number(faceField.value);
  const bodyAge = Number(bodyField.value);

  if (!Number.isInteger(faceAge) || faceAge < 18 || faceAge > 100) {
    alert('Enter a valid facial age between 18 and 100.');
    faceField.focus();
    return;
  }

  if (!Number.isInteger(bodyAge) || bodyAge < 18 || bodyAge > 100) {
    alert('Enter a valid body age between 18 and 100.');
    bodyField.focus();
    return;
  }

  const commonInstructions =
    `Transform the person's overall appearance in one consistent edit. ` +
    `Target facial age: ${faceAge} years. ` +
    `Target body appearance age: ${bodyAge} years. ` +
    `Apply natural adult age-related adjustments consistently across ` +
    `the face, neck, shoulders, arms, hands, torso, abdomen and legs. ` +
    `Preserve recognizable identity, facial structure, body silhouette, ` +
    `original proportions and natural anatomy. ` +
    `Preserve realistic skin texture, pores and natural matte appearance. ` +
    `Avoid artificial beautification, excessive smoothing, glossy skin, ` +
    `plastic appearance and unnecessary body reshaping.`;

  let modelInstructions = '';

  if (model === 'seedream-v5-pro-edit') {
    modelInstructions =
      `Prioritize balanced whole-person age transformation rather than ` +
      `beauty retouching. Apply the requested age characteristics to ` +
      `all visible areas with consistent photographic realism. ` +
      `Keep the original lighting, skin colour, body volume and composition. ` +
      `Do not introduce artificial highlights or cosmetic enhancements.`;
  } else if (model === 'qwen-edit-uncensored') {
    modelInstructions =
      `Preserve the original visual identity and composition carefully. ` +
      `Apply the requested adult age appearance consistently to all visible ` +
      `areas without unnecessary changes to facial or body structure.`;
  } else {
    modelInstructions =
      `Apply subtle, realistic age adjustments consistently throughout ` +
      `the visible person while preserving identity and anatomy.`;
  }

  promptField.value = commonInstructions + ' ' + modelInstructions;

  promptField.dispatchEvent(new Event('input', { bubbles: true }));

  document.getElementById('editStatus').textContent =
    `Age preset applied: Face ${faceAge}, Body ${bodyAge}. ` +
    `Model: ${model}`;
}
