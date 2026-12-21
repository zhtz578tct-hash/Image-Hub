const VENICE_BASE='https://api.venice.ai/api/v1';let chars=[],editIndex=-1,selectedChar=null,gallery=[],imgMode='sexy',generatedUrls=[];
  let currentStoryPlan = null;
  let storyVideoModelOptions = [];
let storyProductionQueue = [];
  let storyProductionRunning = false;
const STORY_QUEUE_STORAGE_KEY = "venice_story_production_queue";
  const STORY_VIDEO_DB_NAME = "venice_story_videos";
const STORY_VIDEO_STORE = "videos";

const STORY_CHARACTER_DB_NAME = "venice_story_characters";
const STORY_CHARACTER_STORE = "characters";

function openStoryVideoDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB is not supported."));
      return;
    }

    const request = indexedDB.open(
      STORY_VIDEO_DB_NAME,
      1
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORY_VIDEO_STORE)) {
        db.createObjectStore(
          STORY_VIDEO_STORE,
          { keyPath: "queueId" }
        );
      }
    };

    request.onsuccess = () => resolve(request.result);

    request.onerror = () => reject(request.error);
  });
}

function openStoryCharacterDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("IndexedDB is not supported."));
      return;
    }

    const request = indexedDB.open(
      STORY_CHARACTER_DB_NAME,
      1
    );

    request.onupgradeneeded = () => {
      const db = request.result;

      if (
        !db.objectStoreNames.contains(
          STORY_CHARACTER_STORE
        )
      ) {
        db.createObjectStore(
          STORY_CHARACTER_STORE,
          { keyPath: "characterId" }
        );
      }
    };

    request.onsuccess = () => resolve(request.result);

    request.onerror = () => reject(request.error);
  });
}
  async function saveStoryCharacterReferences(
  characterId,
  name,
  frontalPhoto,
  anglePhotos
) {
  const db = await openStoryCharacterDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORY_CHARACTER_STORE,
      "readwrite"
    );

    transaction.objectStore(
      STORY_CHARACTER_STORE
    ).put({
      characterId: characterId,
      name: name,
      frontalPhoto: frontalPhoto || null,
      anglePhotos: Array.from(anglePhotos || []).slice(0, 3),
      updatedAt: Date.now()
    });

    transaction.oncomplete = () => {
      db.close();
      resolve(true);
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error);
    };
  });
}
  async function deleteStoryCharacterReferences(characterId) {
  const db = await openStoryCharacterDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORY_CHARACTER_STORE,
      "readwrite"
    );

    transaction.objectStore(
      STORY_CHARACTER_STORE
    ).delete(characterId);

    transaction.oncomplete = () => {
      db.close();
      resolve(true);
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error);
    };
  });
}
  async function getAllStoryCharacterReferences() {
  const db = await openStoryCharacterDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORY_CHARACTER_STORE,
      "readonly"
    );

    const request = transaction
      .objectStore(STORY_CHARACTER_STORE)
      .getAll();

    request.onsuccess = () => {
      resolve(request.result || []);
    };

    request.onerror = () => {
      reject(request.error);
    };

    transaction.oncomplete = () => db.close();
    transaction.onerror = () => db.close();
  });
}
  async function saveStoryVideoBlob(queueId, blob) {
  const db = await openStoryVideoDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORY_VIDEO_STORE,
      "readwrite"
    );

    transaction.objectStore(STORY_VIDEO_STORE).put({
      queueId: queueId,
      blob: blob,
      savedAt: Date.now()
    });

    transaction.oncomplete = () => {
      db.close();
      resolve(true);
    };

    transaction.onerror = () => {
      db.close();
      reject(transaction.error);
    };

    transaction.onabort = () => {
      db.close();
      reject(transaction.error);
    };
  });
}

async function deleteStoryVideoBlob(queueId) {
  if (!queueId) return;
  const db = await openStoryVideoDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORY_VIDEO_STORE, "readwrite");
    transaction.objectStore(STORY_VIDEO_STORE).delete(queueId);
    transaction.oncomplete = () => { db.close(); resolve(true); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error); };
  });
}

async function getStoryVideoBlob(queueId) {
  const db = await openStoryVideoDB();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(
      STORY_VIDEO_STORE,
      "readonly"
    );

    const request = transaction
      .objectStore(STORY_VIDEO_STORE)
      .get(queueId);

    request.onsuccess = () => {
      const record = request.result;
      resolve(record ? record.blob : null);
    };

    request.onerror = () => reject(request.error);

    transaction.oncomplete = () => db.close();
    transaction.onerror = () => db.close();
  });
}
  async function restoreStoryVideoBlobs() {
  let restored = false;

  for (const item of storyProductionQueue) {
    if (
      item.status !== "completed" ||
      !item.video_storage_key
    ) {
      continue;
    }

    try {
      const blob = await getStoryVideoBlob(
        item.video_storage_key
      );

      if (!blob) continue;

      if (
        item.video_url &&
        item.video_url.startsWith("blob:")
      ) {
        URL.revokeObjectURL(item.video_url);
      }

      item.video_url = URL.createObjectURL(blob);
      restored = true;

    } catch (error) {
      console.error(
        "Story video restoration failed:",
        error
      );
    }
  }

  if (restored) {
    saveStoryProductionQueue();
    renderStoryProductionQueue();
  }
}
  function saveStoryProductionQueue() {
  try {
    localStorage.setItem(
      STORY_QUEUE_STORAGE_KEY,
      JSON.stringify(storyProductionQueue)
    );
    return true;
  } catch (error) {
    console.error("Story queue save failed:", error);
    return false;
  }
}

function loadStoryProductionQueue() {
  try {
    const saved = localStorage.getItem(
      STORY_QUEUE_STORAGE_KEY
    );

    storyProductionQueue = saved
      ? JSON.parse(saved)
      : [];

    if (!Array.isArray(storyProductionQueue)) {
      storyProductionQueue = [];
    }

  } catch (error) {
    console.error("Story queue loading failed:", error);
    storyProductionQueue = [];
  }
}
function openStorySceneEditor(scene, card, sceneHeading, addDetail) {
  const overlay = document.createElement("div");

  overlay.style.cssText =
    "position:fixed;inset:0;background:rgba(0,0,0,.85);" +
    "z-index:9999;display:flex;align-items:center;" +
    "justify-content:center;padding:14px;overflow-y:auto;";

  const panel = document.createElement("div");

  panel.style.cssText =
    "background:#15151d;border:1px solid #555;border-radius:14px;" +
    "padding:16px;width:100%;max-width:600px;max-height:90vh;" +
    "overflow-y:auto;color:#fff;";

  const heading = document.createElement("h3");
  heading.textContent = "✏️ Edit Scene " + scene.scene_number;
  panel.appendChild(heading);

  const fields = [
    {
      key: "location",
      label: "Scene location",
      value: scene.location || "",
      multiline: false
    },
    {
      key: "characters",
      label: "Characters (one name per line)",
      value: Array.isArray(scene.characters) ? scene.characters.join("\n") : (scene.characters || ""),
      multiline: true
    },
    {
      key: "actions",
      label: "Scene actions",
      value: Array.isArray(scene.actions) ? scene.actions.join("\n") : (scene.actions || ""),
      multiline: true
    },
    {
      key: "dialogue",
      label: "Dialogue",
      value: Array.isArray(scene.dialogue)
  ? scene.dialogue.join("\n")
  : (scene.dialogue || ""),
      multiline: true
    },
    {
      key: "camera_direction",
      label: "Camera direction",
      value: scene.camera_direction || "",
      multiline: true
    },
    {
      key: "visual_continuity",
      label: "Visual continuity",
      value: scene.visual_continuity || "",
      multiline: true
    },
    {
      key: "clip_duration",
      label: "Clip duration (seconds)",
      value: String(
        parseInt(scene.clip_duration, 10) || 10
      ),
      multiline: false
    },
    {
      key: "video_prompt",
      label: "Video Generation Prompt",
      value: scene.video_prompt || "",
      multiline: true
    }
  ];

  const inputs = {};

  fields.forEach(field => {
    const label = document.createElement("label");
    label.textContent = field.label;
    label.style.cssText =
      "display:block;margin-top:12px;font-weight:700;";

    const input = document.createElement(
      field.multiline ? "textarea" : "input"
    );

    input.value = field.value;
    input.style.cssText =
      "width:100%;padding:11px;margin-top:5px;" +
      "background:#1e1e2a;color:white;border:1px solid #555;" +
      "border-radius:8px;font:inherit;";

    if (field.multiline) {
      input.rows = 3;
    }

    if (field.key === "clip_duration") {
      input.type = "number";
      input.min = "1";
      input.max = "120";
    }

    inputs[field.key] = input;
    label.appendChild(input);
    panel.appendChild(label);
  });

  const buttons = document.createElement("div");
  buttons.style.cssText =
    "display:flex;gap:10px;margin-top:18px;";

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.textContent = "💾 Save Changes";
  saveButton.className = "btn btn-primary";
  saveButton.style.flex = "1";

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";
  cancelButton.className = "btn btn-ghost";
  cancelButton.style.flex = "1";

  cancelButton.addEventListener("click", () => {
    overlay.remove();
  });

  saveButton.addEventListener("click", () => {
    const duration = Number(
      inputs.clip_duration.value
    );

    if (!Number.isFinite(duration) || duration < 1) {
      alert("Please enter a valid clip duration.");
      return;
    }

    scene.location = inputs.location.value.trim();

    scene.characters = inputs.characters.value
      .split("\n").map(v => v.trim()).filter(Boolean);

    scene.actions = inputs.actions.value
      .split("\n").map(v => v.trim()).filter(Boolean);

    scene.dialogue = inputs.dialogue.value
      .split("\n").map(v => v.trim()).filter(Boolean);

    scene.camera_direction =
      inputs.camera_direction.value.trim();

    scene.visual_continuity =
      inputs.visual_continuity.value.trim();

    scene.clip_duration = duration + " seconds";
    scene.video_prompt = inputs.video_prompt.value.trim();

    // Editing changes the plan; require approval again before production.
    localStorage.removeItem("venice_approved_story_plan");
    const approveButton = document.getElementById("approveStoryBtn");
    approveButton.disabled = false;
    approveButton.textContent = "✅ Approve Updated Story Plan";

    sceneHeading.textContent =
      "🎬 Scene " + scene.scene_number +
      (scene.location ? " — " + scene.location : "");

    card.querySelectorAll("p").forEach(p => p.remove());

    addDetail("Characters", scene.characters);
    addDetail("Action", scene.actions);
    addDetail("Dialogue", scene.dialogue);
    addDetail("Camera", scene.camera_direction);
    addDetail("Continuity", scene.visual_continuity);
    addDetail("Duration", scene.clip_duration);
    addDetail("Video Prompt", scene.video_prompt);

    document.getElementById("storyStatus").textContent =
      "✏️ Scene " + scene.scene_number + " updated.";

    overlay.remove();
  });

  buttons.appendChild(saveButton);
  buttons.appendChild(cancelButton);
  panel.appendChild(buttons);
  overlay.appendChild(panel);
  document.body.appendChild(overlay);

}

  function restoreApprovedStoryPlan() {
  const saved = localStorage.getItem("venice_approved_story_plan");
  if (!saved) return;

  try {
    const approved = JSON.parse(saved);
    if (!approved.plan || !Array.isArray(approved.plan.scenes)) return;

    currentStoryPlan = approved.plan;

    document.getElementById("storyTitle").value =
      approved.title || "";

    const plan = document.getElementById("storyPlan");
    plan.innerHTML = "";

    currentStoryPlan.scenes.forEach(scene => {
      const card = document.createElement("div");
      card.className = "card";

      const heading = document.createElement("h3");
      heading.textContent =
        "🎬 Scene " + scene.scene_number +
        (scene.location ? " — " + scene.location : "");

      card.appendChild(heading);

      function addDetail(label, value) {
        if (!value || (Array.isArray(value) && !value.length)) return;
        const detail = document.createElement("p");
        detail.textContent = label + ": " +
          (Array.isArray(value) ? value.join("\n") : value);
        card.appendChild(detail);
      }

      addDetail("Characters", scene.characters);
      addDetail("Action", scene.actions);
      addDetail("Dialogue", scene.dialogue);
      addDetail("Camera", scene.camera_direction);
      addDetail("Continuity", scene.visual_continuity);
      addDetail("Duration", scene.clip_duration);
      addDetail("Video Prompt", scene.video_prompt);

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.textContent = "✏️ Edit Scene";
      editButton.className = "btn";
      editButton.addEventListener("click", () =>
        openStorySceneEditor(scene, card, heading, addDetail)
      );
      card.appendChild(editButton);
      plan.appendChild(card);
    });

    document.getElementById("storyStatus").textContent =
      "✅ Previously approved story plan restored.";

    const button = document.getElementById("approveStoryBtn");
    button.textContent = "✅ Story Plan Approved";
    button.disabled = true;

  } catch (error) {
    console.error("Could not restore story plan:", error);
  }
}
  
function initializeStoryProductionQueue() {
  if (!currentStoryPlan || !Array.isArray(currentStoryPlan.scenes)) return;

  const previousByScene = new Map(
    storyProductionQueue.map(item => [String(item.scene_number), item])
  );

  storyProductionQueue = currentStoryPlan.scenes.map(scene => {
    const previous = previousByScene.get(String(scene.scene_number));
    const unchanged = previous &&
      JSON.stringify(previous.scene) === JSON.stringify(scene);

    if (unchanged) return previous;

    if (previous?.video_url && previous.video_url.startsWith("blob:")) {
      URL.revokeObjectURL(previous.video_url);
    }
    if (previous?.video_storage_key) {
      deleteStoryVideoBlob(previous.video_storage_key).catch(error =>
        console.warn("Old scene video cleanup skipped:", error)
      );
    }

    return {
      scene_number: scene.scene_number,
      status: "pending",
      model: "",
      queue_id: "",
      download_url: "",
      video_url: "",
      video_storage_key: "",
      error: "",
      scene: JSON.parse(JSON.stringify(scene))
    };
  });

  saveStoryProductionQueue();
}

  function renderStoryProductionQueue() {
  const list = document.getElementById("storyQueueList");
  const status = document.getElementById("storyQueueStatus");

  list.innerHTML = "";

  if (!storyProductionQueue.length) {
    status.textContent =
      "Approve a story plan before starting production.";
    return;
  }

  const completed = storyProductionQueue.filter(
    item => item.status === "completed"
  ).length;

  const failed = storyProductionQueue.filter(
    item => item.status === "failed"
  ).length;

  status.textContent =
    "📋 " + storyProductionQueue.length +
    " scenes | ✅ " + completed +
    " completed | ❌ " + failed + " failed";
      const startButton =
    document.getElementById("startStoryProductionBtn");

  if (startButton) {
    startButton.disabled =
      !localStorage.getItem("venice_approved_story_plan") ||
            !storyProductionQueue.some(
        item =>
          item.status === "pending" ||
          (item.status === "failed" && !item.queue_id)
      );
  }
      const resumeButton =
    document.getElementById("resumeStoryProductionBtn");

  if (resumeButton) {
    resumeButton.disabled =
      !storyProductionQueue.some(
        item =>
          item.status === "generating" &&
          !!item.queue_id
      );
  }

  storyProductionQueue.forEach((item, index) => {
    const card = document.createElement("div");
    card.className = "card";

    const heading = document.createElement("h4");
    heading.textContent =
      "🎬 Scene " + (item.scene_number || index + 1);

    const sceneStatus = document.createElement("p");

    const statusIcons = {
      pending: "⏳ Pending",
      generating: "🔄 Generating",
      completed: "✅ Completed",
      failed: "❌ Failed"
    };

    sceneStatus.textContent =
      "Status: " +
      (statusIcons[item.status] || "❓ Unknown");

    card.appendChild(heading);
    card.appendChild(sceneStatus);
    if (item.status !== "completed") {
    const generateButton = document.createElement("button");

    generateButton.type = "button";
    generateButton.textContent =
        "🎬 Generate Scene " + item.scene_number;

    generateButton.className = "btn btn-primary";

    generateButton.addEventListener("click", () => {
        startStoryProduction(item.scene_number);
    });

    card.appendChild(generateButton);
}

    if (item.error) {
      const error = document.createElement("p");
      error.textContent = "Error: " + item.error;
      card.appendChild(error);
    }

    if (item.video_url) {
      const videoLink = document.createElement("a");
      videoLink.href = item.video_url;
      videoLink.target = "_blank";
      videoLink.rel = "noopener";
      videoLink.textContent = "▶️ Open Generated Video";
      card.appendChild(videoLink);

const saveButton = document.createElement("button");
saveButton.type = "button";
saveButton.textContent = "⬇️ Save Video";
saveButton.className = "btn";

saveButton.addEventListener("click", () => {
  const downloadLink = document.createElement("a");
  downloadLink.href = item.video_url;
  downloadLink.download =
    "Story-Scene-" + (item.scene_number || index + 1) + ".mp4";

  document.body.appendChild(downloadLink);
  downloadLink.click();
  downloadLink.remove();
});

card.appendChild(saveButton);
}

    list.appendChild(card);
  });
}

function getKey(){return document.getElementById('apiKey')?.value.trim()||localStorage.getItem('venice_api_key')||''}
function showTab(t){document.querySelectorAll('.tab').forEach(el=>el.classList.toggle('active',el.dataset.tab===t));document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));const target=document.getElementById('view-'+t);if(target)target.classList.add('active');window.scrollTo(0,0)}
document.addEventListener('DOMContentLoaded',()=>{
  restoreApprovedStoryPlan();
  loadStoryProductionQueue();
    if (!storyProductionQueue.length && currentStoryPlan) {
    initializeStoryProductionQueue();
  }
  restoreStoryVideoBlobs();
  renderStoryProductionQueue();

  document.getElementById('tabs').addEventListener('click',e=>{
    const tab=e.target.closest('.tab');
    if(tab?.dataset.tab)showTab(tab.dataset.tab);
  });

  init();
});
function init(){const k=localStorage.getItem('venice_api_key');if(k)document.getElementById('apiKey').value=k;loadChars();loadGallery();setMode('sexy');updatePreview();initVideoTools();loadStoryVideoModels();document.getElementById('imgPrompt').addEventListener('input',updatePreview)}
function randomSeed(){document.getElementById('charSeed').value=Math.floor(Math.random()*900000)+10000}
function cancelEdit(){editIndex=-1;['charName','charSeed','charFace','charBody'].forEach(id=>document.getElementById(id).value='');document.getElementById('charStatus').textContent='Edit cancelled'}
function clearChars(){if(!confirm('Clear all saved characters?'))return;chars=[];localStorage.setItem('venice_chars_ultra','[]');selectedChar=null;loadChars();document.getElementById('selectedInfo').textContent='No character selected'}
function saveChar(){const name=document.getElementById('charName').value.trim()||'Character '+(chars.length+1),seed=document.getElementById('charSeed').value.trim()||Math.floor(Math.random()*900000),face=document.getElementById('charFace').value.trim()||'Adult person, natural facial features',body=document.getElementById('charBody').value.trim()||'Natural proportions, realistic styling',obj={name,seed,face,body};if(editIndex>=0){chars[editIndex]=obj;editIndex=-1;document.getElementById('charStatus').textContent='Updated '+name}else{let ex=chars.findIndex(c=>c.name.toLowerCase()===name.toLowerCase());if(ex>=0)chars[ex]=obj;else chars.push(obj);document.getElementById('charStatus').textContent='Saved '+name}try{localStorage.setItem('venice_chars_ultra',JSON.stringify(chars))}catch(e){document.getElementById('charStatus').textContent='Storage error: '+e.message}['charName','charSeed','charFace','charBody'].forEach(id=>document.getElementById(id).value='');loadChars()}
function loadChars(){try{chars=JSON.parse(localStorage.getItem('venice_chars_ultra')||'[]')}catch(e){chars=[]}const list=document.getElementById('charList');list.innerHTML='';chars.forEach((c,i)=>{const div=document.createElement('div');div.className='char-card'+(selectedChar&&selectedChar.seed==c.seed?' active':'');div.innerHTML=`<div style="min-width:0"><div style="font-weight:800">${escapeHTML(c.name)} <span style="font-size:10px;color:#888">Seed ${escapeHTML(String(c.seed))}</span></div><div style="font-size:10px;color:#777">${escapeHTML((c.face||'').slice(0,40))}… ${escapeHTML(c.body||'')}</div></div><div style="display:flex;gap:4px;flex-shrink:0"><button class="btn btn-ghost" style="padding:4px 8px;font-size:10px" onclick="event.stopPropagation();editChar(${i})">✏️ Edit</button><button class="btn btn-ghost" style="padding:4px 8px;font-size:10px;background:#331a1a" onclick="event.stopPropagation();deleteChar(${i})">🗑️</button></div>`;div.onclick=()=>selectChar(i);list.appendChild(div)})}
function editChar(i){editIndex=i;const c=chars[i];document.getElementById('charName').value=c.name;document.getElementById('charSeed').value=c.seed;document.getElementById('charFace').value=c.face;document.getElementById('charBody').value=c.body;document.getElementById('charStatus').textContent='Editing '+c.name;window.scrollTo(0,0)}
function deleteChar(i){if(!confirm('Delete '+chars[i].name+'?'))return;if(selectedChar&&selectedChar.seed==chars[i].seed)selectNoLock();chars.splice(i,1);localStorage.setItem('venice_chars_ultra',JSON.stringify(chars));loadChars()}
function selectChar(i){selectedChar=chars[i];document.querySelectorAll('.char-card').forEach((el,j)=>el.classList.toggle('active',j===i));document.getElementById('selectedInfo').textContent='🔒 Selected: '+selectedChar.name+' · Seed '+selectedChar.seed;updatePreview()}
function selectNoLock(){selectedChar=null;document.querySelectorAll('.char-card').forEach(el=>el.classList.remove('active'));document.getElementById('selectedInfo').textContent='🔓 No character selected';updatePreview()}
function setMode(m){imgMode=m;['sexy','nude'].forEach(x=>{const b=document.getElementById(x==='sexy'?'btnSexy':'btnNude');b.style.background=x===m?'#ff3b5c':'transparent';b.style.color=x===m?'#fff':'#777'});updatePreview()}
function addP(t){const el=document.getElementById('imgPrompt');el.value=el.value?el.value+', '+t:t;const edit=document.getElementById('editPrompt');edit.value=edit.value?edit.value+'; '+t:t;updatePreview()}
function clearP(){document.getElementById('imgPrompt').value='';updatePreview()}
function updatePreview(){let p=document.getElementById('imgPrompt')?.value.trim()||'',f=p;if(selectedChar)f=`${selectedChar.face}, ${selectedChar.body}, ${p}`;f+=imgMode==='nude'?', nude, realistic texture':', stylish, sensual';f+=', high detail';const el=document.getElementById('preview');if(el)el.textContent=f.slice(0,500)||'Tap presets or enter a prompt…'}
function addEditP(t){const el=document.getElementById('editPrompt');el.value=el.value?el.value+'; '+t:t}

