function showUploadPreview(input, id) {
  const file = input.files?.[0];
  if (!file) return;

  const img = document.getElementById(id);

  if (img.dataset.objectUrl) {
    URL.revokeObjectURL(img.dataset.objectUrl);
  }

  img.dataset.objectUrl = URL.createObjectURL(file);
  img.src = img.dataset.objectUrl;
  img.style.display = 'block';
}

function clearEditInputs() {
  document.getElementById('editSource').value = '';
  document.getElementById('editReference').value = '';
  document.getElementById('editPrompt').value = '';

  ['editSourcePreview', 'editReferencePreview'].forEach(id => {
    const img = document.getElementById(id);

    if (img.dataset.objectUrl) {
      URL.revokeObjectURL(img.dataset.objectUrl);
    }

    delete img.dataset.objectUrl;
    img.removeAttribute('src');
    img.style.display = 'none';
  });

  document.getElementById('editStatus').textContent = 'Cleared';

  document.getElementById('editResultBox').innerHTML =
    '<span class="small">Edited image will appear here</span>';
}

async function saveEditToPhotos(blob) {
  const file = new File(
    [blob],
    `venice-edit-${Date.now()}.png`,
    { type: blob.type || 'image/png' }
  );

  if (!navigator.share || !navigator.canShare) {
    throw new Error('Photo sharing is not supported here.');
  }

  if (!navigator.canShare({ files: [file] })) {
    throw new Error('Image sharing is not supported here.');
  }

  await navigator.share({
    files: [file],
    title: 'Edited Image'
  });
}

async function runImageEdit() {
  const key = getKey();

  const source =
    document.getElementById('editSource').files[0];

  const reference =
    document.getElementById('editReference').files[0];

  const prompt =
    document.getElementById('editPrompt').value.trim();

  const model =
    document.getElementById('editModel').value;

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

  if (
    source.size > 24 * 1024 * 1024 ||
    (reference && reference.size > 24 * 1024 * 1024)
  ) {
    alert('Each image must be under 24 MB');
    return;
  }

  const preserve =
    "Preserve the person's exact facial identity, apparent age,";

  const preserve2 =
    'natural skin tone, body shape, proportions and';

  const preserve3 =
    'original photographic realism. Do not beautify,';

  const preserve4 =
    'rejuvenate, reshape or alter the person’s anatomy.';

  const finalPrompt = [
    prompt,
    preserve,
    preserve2,
    preserve3,
    preserve4
  ].join(' ');

  const btn = document.getElementById('editBtn');
  const status = document.getElementById('editStatus');
  const resultBox = document.getElementById('editResultBox');

  btn.disabled = true;
  status.textContent = '⏳ Sending image to Venice edit model…';

  resultBox.innerHTML =
    '<span class="small">Processing…</span>';

  try {
    let endpoint;
    const form = new FormData();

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
      const errorText = await res.text();

      throw new Error(
        'HTTP ' + res.status + ': ' +
        errorText.slice(0, 500)
      );
    }

    const blob = await res.blob();

    if (!blob.type.startsWith('image/')) {
      throw new Error(
        'Unexpected response type: ' + blob.type
      );
    }

    const url = URL.createObjectURL(blob);
    const dataUrl = await blobToDataURL(blob);
    const filename = `venice-edit-${Date.now()}.png`;

    resultBox.innerHTML = `
      <img
        src="${url}"
        alt="Edited result"
      >

      <div class="flex result-actions">
        <button
          class="btn btn-primary"
          id="savePhotosBtn"
        >
          📸 Save to Photos
        </button>

        <a
          class="btn btn-ghost"
          href="${url}"
          download="${filename}"
        >
          💾 Download Image
        </a>

        <button
          class="btn btn-ghost"
          onclick="copyEditPrompt()"
        >
          Copy Prompt
        </button>
      </div>
    `;

    const photosBtn =
      document.getElementById('savePhotosBtn');

    photosBtn.addEventListener('click', async () => {
      try {
        await saveEditToPhotos(blob);
      } catch (error) {
        if (error.name !== 'AbortError') {
          alert(error.message);
        }
      }
    });

    status.textContent =
      '✅ Edit completed.';

    try {
      gallery.unshift({
        url: dataUrl,
        time: Date.now(),
        edited: true
      });

      saveGallery();
      loadGallery();

    } catch (error) {
      status.textContent +=
        ' (Gallery save skipped: ' + error.message + ')';
    }

  } catch (error) {
    status.textContent =
  '❌ ' + (error?.message || String(error));

    resultBox.innerHTML =
      '<span class="small" style="color:#ff6b6b">' +
      'Edit failed. See status above.</span>';

  } finally {
    btn.disabled = false;
  }
}

async function runHeadSwap() {
  const key = getKey();

  const source =
    document.getElementById('headSwapSource').files[0];

  const target =
    document.getElementById('headSwapTarget').files[0];

  const prompt =
    document.getElementById('headSwapPrompt').value.trim();

  const btn = document.getElementById('headSwapBtn');
  const status = document.getElementById('headSwapStatus');

  const resultBox =
    document.getElementById('headSwapResult');

  if (!key) {
    alert('Add Venice API key in Settings');
    showTab('settings');
    return;
  }

  if (!source || !target) {
    alert(
      'Upload both the Source Head Image and Target Body Image.'
    );
    return;
  }

  if (
    source.size > 24 * 1024 * 1024 ||
    target.size > 24 * 1024 * 1024
  ) {
    alert('Each image must be under 24 MB.');
    return;
  }

  const instructions = prompt ||
    'Transfer the complete head, including face and hair, ' +
    'from the second reference image onto the person in ' +
    'the first base image. Preserve the source person’s ' +
    'facial identity, hairstyle and natural skin tone. ' +
    'Keep the target body, clothing, pose and background ' +
    'unchanged. Blend naturally with matching lighting, ' +
    'scale and perspective.';

  const form = new FormData();

  form.append('modelId', 'qwen-image-3-edit');
  form.append('prompt', instructions);
  form.append('safe_mode', 'false');

  // Target image is the base.
  // Source head is the reference.

  form.append('images', target, target.name);
  form.append('images', source, source.name);

  btn.disabled = true;

  status.textContent =
    '⏳ Sending both images to Venice...';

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
      const errorText = await response.text();

      throw new Error(
        'HTTP ' + response.status + ': ' +
        errorText.slice(0, 500)
      );
    }

    const contentType =
  response.headers.get('content-type') || '';

if (!contentType.startsWith('image/')) {
  const errorText = await response.text();

  throw new Error(
    'Venice response (' +
    response.status +
    '): ' +
    errorText.slice(0, 500)
  );
}

const blob = await response.blob();

    const url = URL.createObjectURL(blob);

    resultBox.innerHTML = `
      <img
        src="${url}"
        alt="Head Swap Result"
        style="
          max-width:100%;
          max-height:600px;
          object-fit:contain;
          border-radius:10px;
        "
      >

      <div class="flex">
        <a
          class="btn btn-primary"
          href="${url}"
          download="head-swap-${Date.now()}.png"
        >
          💾 Download Head Swap
        </a>
      </div>
    `;

    status.textContent =
      '✅ Head Swap completed.';

  } catch (error) {
    const errorMessage =
  error?.message || String(error) || 'Unknown error';

status.textContent = '❌ ' + errorMessage;
alert('Head Swap error: ' + errorMessage);

    resultBox.innerHTML =
      '<span class="small">' +
      'Head Swap failed. See the error above.' +
      '</span>';

  } finally {
    btn.disabled = false;
  }
}


async function runDualHeadSwap() {
  const key = getKey();

  const male =
    document.getElementById('dualMaleSource').files[0];

  const female =
    document.getElementById('dualFemaleSource').files[0];

  const target =
    document.getElementById('dualTarget').files[0];

  const prompt =
    document.getElementById('dualHeadSwapPrompt')
      .value.trim();

  const btn =
    document.getElementById('dualHeadSwapBtn');

  const status =
    document.getElementById('dualHeadSwapStatus');

  const resultBox =
    document.getElementById('dualHeadSwapResult');

  if (!key) {
    alert('Add Venice API key in Settings');
    showTab('settings');
    return;
  }

  if (!male || !female || !target) {
    alert('Upload both source images and the target couple photo.');
    return;
  }

  if (
    male.size > 24 * 1024 * 1024 ||
    female.size > 24 * 1024 * 1024 ||
    target.size > 24 * 1024 * 1024
  ) {
    alert('Each image must be under 24 MB.');
    return;
  }

  const instructions = prompt ||
    'Replace the male person's head in the target ' +
    'with the male source identity, and replace the ' +
    'female person's head with the female source identity. ' +
    'Preserve both identities, hairstyles and natural ' +
    'skin tones. Keep the target bodies, clothing, poses ' +
    'and background unchanged. Match lighting, scale ' +
    'and perspective naturally.';

  const form = new FormData();

  form.append('modelId', 'qwen-image-3-edit');
  form.append('prompt', instructions);
  form.append('safe_mode', 'false');

  // Target first, then male and female references.

  form.append('images', target, target.name);
  form.append('images', male, male.name);
  form.append('images', female, female.name);

  btn.disabled = true;

  status.textContent =
    '⏳ Sending three images to Venice...';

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
      const errorText = await response.text();

      throw new Error(
        'HTTP ' + response.status + ': ' +
        errorText.slice(0, 500)
      );
    }

    const blob = await response.blob();

    if (!blob.type.startsWith('image/')) {
      throw new Error(
        'Unexpected response type: ' + blob.type
      );
    }

    const url = URL.createObjectURL(blob);
    const filename =
      `dual-head-swap-${Date.now()}.png`;

    resultBox.innerHTML = `
      <img
        src="${url}"
        alt="Dual Head Swap Result"
        style="
          max-width:100%;
          max-height:600px;
          object-fit:contain;
          border-radius:10px;
        "
      >

      <div class="flex">
        <a
          class="btn btn-primary"
          href="${url}"
          download="${filename}"
        >
          💾 Download Dual Swap
        </a>
      </div>
    `;

    status.textContent =
      '✅ Dual Head Swap completed.';

  } catch (error) {
    status.textContent = '❌ ' + error.message;

    resultBox.innerHTML =
      '<span class="small">' +
      'Dual Head Swap failed. See the error above.' +
      '</span>';

  } finally {
    btn.disabled = false;
  }
}

function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;

    reader.readAsDataURL(blob);
  });
}

function copyEditPrompt() {
  copyText(
    document.getElementById('editPrompt').value
  );
}
window.runImageEdit = runImageEdit;
window.runHeadSwap = runHeadSwap;
window.runDualHeadSwap = runDualHeadSwap;
window.showUploadPreview = showUploadPreview;
window.clearEditInputs = clearEditInputs;
window.copyEditPrompt = copyEditPrompt;
