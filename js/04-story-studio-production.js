async function analyzeStory() {
  const title = document.getElementById("storyTitle").value.trim();
  const script = document.getElementById("storyScript").value.trim();
  const status = document.getElementById("storyStatus");
  const plan = document.getElementById("storyPlan");
  const button = document.getElementById("analyzeStoryBtn");

  if (!script) {
    status.textContent = "Please paste your story first.";
    return;
  }

  button.disabled = true;
  status.textContent = "🧠 Analyzing your story...";
  plan.textContent = "";

  try {
    const response = await fetch(
      VENICE_BASE + "/chat/completions",
      {
        method: "POST",
        headers: {
          "Authorization": "Bearer " + getKey(),
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "venice-uncensored",
          temperature: 0.4,
          messages: [{
            role: "user",
            content:
              "Act as a professional film story director. " +
              "Analyze this story and divide it into chronological scenes. " +
              "Identify characters, locations, actions, dialogue, camera direction, " +
              "visual continuity, suitable clip durations. " +
              "For every scene, create a detailed standalone video_prompt " +
              "ready for direct use in a text-to-video model. Include " +
              "character appearance, setting, actions, camera movement, " +
              "lighting, atmosphere and exact dialogue where applicable. " +
              "Preserve the original story and dialogue. " +
              "Write all scene fields in English except dialogue. " +
              "Preserve dialogue in its original language without translating it. " +
              "For Hindi dialogue, use natural, idiomatic, native conversational Hindi in Devanagari, with authentic Indian Hindi phrasing, rhythm, intonation and pronunciation. " +
              "Avoid literal English-to-Hindi translations, unnatural sentence structures, and an English-speaking accent imitating Hindi. " +
              "Return a structured scene-by-scene plan in JSON. " +
              "Every scene MUST include these exact fields: scene_number, location, characters, actions, dialogue, camera_direction, visual_continuity, clip_duration, video_prompt. " +
              "The video_prompt field must contain a complete, detailed video-generation prompt and must never be omitted. " +
              "Do not generate images or videos.\n\n" +
              "TITLE: " + title + "\n\nSTORY:\n" + script
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error?.message || "API request failed");
    }

    const result = data.choices?.[0]?.message?.content;

    if (!result) {
      throw new Error("No story analysis returned.");
    }

    plan.innerHTML = "";

try {
  const cleanResult = result
  .trim()
  .replace(/^```(?:json)?\s*/i, "")
  .replace(/\s*```$/i, "")
  .trim();

  const parsedStory = JSON.parse(cleanResult);

const story = Array.isArray(parsedStory)
  ? { scenes: parsedStory }
  : parsedStory;

if (!Array.isArray(story.scenes) || story.scenes.length === 0) {
  throw new Error("The story plan contains no scenes.");
}
  if (story.scenes.some(scene =>
  !scene.video_prompt ||
  typeof scene.video_prompt !== "string" ||
  !scene.video_prompt.trim()
)) {
  throw new Error(
    "One or more scenes are missing their Video Generation Prompt. Please analyze the story again."
  );
}
  currentStoryPlan = story;

  (story.scenes || []).forEach(scene => {
    const card = document.createElement("div");
    card.className = "card";

    const heading = document.createElement("h3");
    heading.textContent = "🎬 Scene " + scene.scene_number +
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

} catch (error) {
  currentStoryPlan = null;
  document.getElementById("approveStoryBtn").disabled = true;
  status.textContent =
    "❌ Invalid story plan format. Please analyze again.";
  plan.textContent = result;
  return;
}
   document.getElementById("approveStoryBtn").disabled = false;
   document.getElementById("approveStoryBtn").textContent = "✅ Approve Story Plan";
    status.textContent = "✅ Story analysis completed. Review the scene plan.";

  } catch (error) {
    status.textContent = "❌ " + error.message;
  } finally {
    button.disabled = false;
  }
}
  document.getElementById("clearStoryBtn")
  .addEventListener("click", async () => {
    if (storyProductionRunning) {
      alert("Please wait until production stops.");
      return;
    }

    if (!confirm(
      "Clear the current story, scenes and production queue?"
    )) return;

    currentStoryPlan = null;
    storyProductionQueue = [];

    document.getElementById("storyTitle").value = "";
    document.getElementById("storyScript").value = "";
    document.getElementById("storyPlan").innerHTML = "";

    document.getElementById("storyStatus").textContent =
      "Enter a new story to begin.";

    document.getElementById("storyProductionStatus").textContent = "";

    const approveButton =
      document.getElementById("approveStoryBtn");

    approveButton.disabled = true;
    approveButton.textContent = "✅ Approve Story Plan";

    localStorage.removeItem("venice_approved_story_plan");
    saveStoryProductionQueue();

    const db = await openStoryVideoDB();

    const transaction = db.transaction(
      STORY_VIDEO_STORE,
      "readwrite"
    );

    transaction.objectStore(STORY_VIDEO_STORE).clear();

    transaction.oncomplete = () => {
      db.close();
      renderStoryProductionQueue();
    };

    transaction.onerror = () => {
      db.close();
      alert("Could not clear saved browser video data.");
    };
  });
  document.getElementById("analyzeStoryBtn").addEventListener("click", analyzeStory);
  document.getElementById("approveStoryBtn").addEventListener("click", () => {
  if (!currentStoryPlan || !currentStoryPlan.scenes?.length) {
    alert("Please analyze your story first.");
    return;
  }

  localStorage.setItem(
    "venice_approved_story_plan",
    JSON.stringify({
      title: document.getElementById("storyTitle").value.trim(),
      plan: currentStoryPlan,
      approvedAt: new Date().toISOString()
    })
  );
      initializeStoryProductionQueue();
      renderStoryProductionQueue();

  document.getElementById("storyStatus").textContent =
    "✅ Story plan approved and saved on this device. No video has been generated.";

  const button = document.getElementById("approveStoryBtn");
  button.textContent = "✅ Story Plan Approved";
  button.disabled = true;
});
  document.getElementById("startStoryProductionBtn")
  .addEventListener("click", startStoryProduction);
  document.getElementById("resumeStoryProductionBtn")
  .addEventListener("click", startStoryProduction);
/* ==========================================
   LOAD VIDEO MODELS
   ========================================== */

function getVideoModelId(model) {
  return String(model?.id || model?.model_id || "");
}

function getVideoModelSpec(modelId, catalog = videoModelCatalog) {
  return catalog.find(item => getVideoModelId(item) === modelId) || null;
}

function getVideoConstraints(model) {
  return model?.model_spec?.constraints || model?.modelSpec?.constraints || {};
}

function getConstraintList(value) {
  if (Array.isArray(value)) return value.map(v => String(v));
  if (value && Array.isArray(value.values)) return value.values.map(v => String(v));
  if (value && Array.isArray(value.options)) return value.options.map(v => String(v));
  if (value && Array.isArray(value.allowedValues)) return value.allowedValues.map(v => String(v));
  if (value && Array.isArray(value.allowed_values)) return value.allowed_values.map(v => String(v));
  return [];
}

function modelSupportsVideoMode(model, mode) {
  const id = getVideoModelId(model).toLowerCase();
  const spec = model?.model_spec || model?.modelSpec || {};
  const constraints = getVideoConstraints(model);
  const textMatch = /(?:text[-_ ]to[-_ ]video|\bt2v\b)/i.test(id);
  const imageMatch = /(?:image[-_ ]to[-_ ]video|\bi2v\b)/i.test(id);
  const declaredModes = [
    ...(Array.isArray(spec.modes) ? spec.modes : []),
    ...(Array.isArray(constraints.modes) ? constraints.modes : []),
    ...(Array.isArray(model?.modes) ? model.modes : []),
    spec.description || model?.description || "",
    JSON.stringify(spec.capabilities || {})
  ].join(" ").toLowerCase();
  const supportsText = textMatch || spec.capabilities?.supportsTextToVideo === true || /text[-_ ]to[-_ ]video|\bt2v\b/.test(declaredModes);
  const supportsImage = imageMatch || spec.capabilities?.supportsImageToVideo === true || /image[-_ ]to[-_ ]video|\bi2v\b/.test(declaredModes);

  // Some video model records do not publish their input mode in metadata.
  // Keep those candidates visible rather than silently hiding every model;
  // Venice's quote endpoint remains the authoritative parameter validator.
  const modeIsDeclared = supportsText || supportsImage;
  if (!modeIsDeclared) return true;
  return mode === "text" ? supportsText : supportsImage;
}

function populateSelect(select, values, fallbackLabel) {
  const previous = select.value;
  select.innerHTML = "";
  const options = values.length ? values : [{ value: "", label: fallbackLabel }];
  options.forEach(item => {
    const option = document.createElement("option");
    option.value = typeof item === "string" ? item : item.value;
    option.textContent = typeof item === "string" ? item : item.label;
    select.appendChild(option);
  });
  if (values.some(item => (typeof item === "string" ? item : item.value) === previous)) {
    select.value = previous;
  }
}

async function loadVideoModels() {
  const select = document.getElementById("videoModel");
  const previousModel = select.value;
  select.innerHTML = '<option value="">Loading models...</option>';
  videoModelsReady = false;
  videoModelCatalog = [];

  if (!getKey()) {
    select.innerHTML = '<option value="">Add API key in Settings</option>';
    videoMessage("Add your Venice API key to load available video models.");
    updateVideoButtons();
    return;
  }

  try {
    const response = await fetch(VENICE_BASE + "/models?type=video", {
      headers: { "Authorization": "Bearer " + getKey() }
    });
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error(raw || "Venice returned an unreadable model list."); }
    if (!response.ok) {
      throw new Error(data?.error?.message || data?.error || data?.message || "Model loading failed (HTTP " + response.status + ").");
    }

    const models = Array.isArray(data) ? data : (data.data || data.models || []);
    const mode = document.getElementById("videoMode").value;
    // The request already asks Venice for type=video. Do not require a
    // second exact `type` field: some model-list responses omit it.
    videoModelCatalog = models.filter(model =>
      getVideoModelId(model) && model.type !== "image" && model.type !== "text" &&
      !model.offline && model.model_spec?.offline !== true
    );
    const matching = videoModelCatalog.filter(model => modelSupportsVideoMode(model, mode));
    matching.sort((a, b) => {
      const aPreferred = /enhanced|uncensored/i.test(getVideoModelId(a)) ? 1 : 0;
      const bPreferred = /enhanced|uncensored/i.test(getVideoModelId(b)) ? 1 : 0;
      return bPreferred - aPreferred;
    });

    select.innerHTML = "";
    matching.forEach(model => {
      const id = getVideoModelId(model);
      const option = document.createElement("option");
      option.value = id;
      option.textContent = (model.model_spec?.name || model.name || id) + " (" + id + ")";
      select.appendChild(option);
    });
    if (!matching.length) {
      throw new Error("Venice returned no models identified for " + (mode === "image" ? "image-to-video" : "text-to-video") + ". Check the current model list and its mode metadata.");
    }
    if (matching.some(model => getVideoModelId(model) === previousModel)) select.value = previousModel;
    updateVideoResolutions();
    videoModelsReady = true;
    videoMessage(pendingVideoJob
      ? "Models loaded. A saved video job is available; use Resume Retrieval."
      : "Loaded " + matching.length + " compatible model(s). Settings are populated from Venice model constraints where available.");
  } catch (error) {
    select.innerHTML = '<option value="">Unable to load models</option>';
    videoMessage("Model loading error: " + error.message);
  }
  updateVideoButtons();
}

  async function loadStoryVideoModels() {
  const select = document.getElementById("storyVideoModel");
  const searchInput = document.getElementById("storyVideoModelSearch");
  storyVideoModelOptions = [];

  if (!getKey()) {
    select.innerHTML = '<option value="">Add API key in Settings</option>';
    return;
  }
  try {
    const response = await fetch(VENICE_BASE + "/models?type=video", {
      headers: { "Authorization": "Bearer " + getKey() }
    });
    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); }
    catch { throw new Error(raw || "Unreadable model response."); }
    if (!response.ok) throw new Error(data?.error?.message || data?.error || data?.message || "Model loading failed.");

    const models = Array.isArray(data) ? data : (data.data || data.models || []);
    models.forEach(model => {
      const id = getVideoModelId(model);
      if (!id || model.type === "image" || model.type === "text" || model.offline || model.model_spec?.offline === true || !modelSupportsVideoMode(model, "text")) return;
      storyVideoModelOptions.push({
        id,
        name: model.model_spec?.name || model.name || id,
        model
      });
    });
    storyVideoModelOptions.sort((a, b) => {
      const aPreferred = /enhanced|uncensored/i.test(a.id) ? 1 : 0;
      const bPreferred = /enhanced|uncensored/i.test(b.id) ? 1 : 0;
      return bPreferred - aPreferred;
    });

    const renderOptions = () => {
      const query = (searchInput?.value || "").trim().toLowerCase();
      const filtered = storyVideoModelOptions.filter(model =>
        model.name.toLowerCase().includes(query) || model.id.toLowerCase().includes(query)
      );
      const previous = select.value;
      select.innerHTML = "";
      filtered.forEach(model => {
        const option = document.createElement("option");
        option.value = model.id;
        option.textContent = model.name + " (" + model.id + ")";
        select.appendChild(option);
      });
      if (filtered.some(model => model.id === previous)) select.value = previous;
      if (!filtered.length) select.innerHTML = '<option value="">No matching text-to-video models</option>';
    };
    if (searchInput && !searchInput.dataset.listenerAttached) {
      searchInput.addEventListener("input", renderOptions);
      searchInput.dataset.listenerAttached = "yes";
    }
    renderOptions();
    if (!storyVideoModelOptions.length) select.innerHTML = '<option value="">No text-to-video models returned by Venice</option>';
  } catch (error) {
    select.innerHTML = '<option value="">Unable to load models</option>';
    console.error("Story video model loading failed:", error);
  }
}

let storyCharacterCount = 0;

async function restoreStoryCharacterReferenceCards() {
  const list = document.getElementById("storyCharacterReferenceList");
  if (!list) return;
  try {
    const records = await getAllStoryCharacterReferences();
    list.innerHTML = "";
    storyCharacterCount = records.length;
    records.forEach(record => {
      const card = document.createElement("div");
      card.style.cssText = "padding:10px;margin-top:10px;border:1px solid #444;border-radius:10px;";
      const title = document.createElement("strong");
      title.textContent = record.name || "Unnamed character";
      card.appendChild(title);
      const details = document.createElement("p");
      details.className = "small";
      const angleCount = Array.isArray(record.anglePhotos) ? record.anglePhotos.length : 0;
      details.textContent = "Saved locally · " + (record.frontalPhoto ? "1 frontal photo" : "no frontal photo") + " · " + angleCount + " additional angle photo(s).";
      card.appendChild(details);
      const preview = document.createElement("div");
      preview.className = "flex";
      [record.frontalPhoto, ...(record.anglePhotos || [])].filter(Boolean).forEach(file => {
        const image = document.createElement("img");
        image.src = URL.createObjectURL(file);
        image.alt = "Saved character reference";
        image.style.cssText = "width:64px;height:64px;object-fit:cover;border-radius:8px;";
        image.dataset.objectUrl = image.src;
        preview.appendChild(image);
      });
      card.appendChild(preview);
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn btn-ghost";
      remove.textContent = "Remove Character";
      remove.addEventListener("click", async () => {
        try {
          await deleteStoryCharacterReferences(record.characterId);
          card.querySelectorAll("img[data-object-url]").forEach(img => URL.revokeObjectURL(img.dataset.objectUrl));
          card.remove();
          storyCharacterCount = Math.max(0, storyCharacterCount - 1);
        } catch (error) {
          alert("Unable to remove saved character references: " + error.message);
        }
      });
      card.appendChild(remove);
      list.appendChild(card);
    });
  } catch (error) {
    console.error("Saved character references could not be restored:", error);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  restoreStoryCharacterReferenceCards();
  const addButton = document.getElementById(
    "addStoryCharacterReference"
  );

  const list = document.getElementById(
    "storyCharacterReferenceList"
  );

  if (!addButton || !list) return;

  addButton.addEventListener("click", () => {
    if (list.children.length >= 4) {
      alert("Maximum 4 characters allowed.");
      return;
    }

    storyCharacterCount++;

    const characterId = crypto.randomUUID();
    let frontalPhoto = null;
    let anglePhotos = [];
    
    const card = document.createElement("div");
    card.style.cssText =
      "padding:10px; margin-top:10px; border:1px solid var(--border); border-radius:10px;";

    const nameInput = document.createElement("input");
nameInput.type = "text";
nameInput.placeholder = "Character name (e.g. Aarav)";
nameInput.style.width = "100%";

const frontalLabel = document.createElement("p");
frontalLabel.textContent = "Frontal Reference Photo";
frontalLabel.style.marginTop = "12px";

const frontalInput = document.createElement("input");
frontalInput.type = "file";
frontalInput.accept = "image/*";
frontalInput.style.width = "100%";

const angleLabel = document.createElement("p");
angleLabel.textContent = "Additional Reference Angles (Maximum 3)";
angleLabel.style.marginTop = "12px";

const angleInput = document.createElement("input");
angleInput.type = "file";
angleInput.accept = "image/*";
angleInput.multiple = true;
angleInput.style.width = "100%";

angleInput.addEventListener("change", () => {
  if (angleInput.files.length > 3) {
    alert("Please select no more than 3 additional photos.");
    angleInput.value = "";
  }
});
    const saveCharacterReferences = async () => {
  try {
    await saveStoryCharacterReferences(
      characterId,
      nameInput.value.trim(),
      frontalPhoto,
      anglePhotos
    );
  } catch (error) {
    console.error("Character reference save failed:", error);
    alert("Unable to save character reference photos.");
  }
};

nameInput.addEventListener("change", saveCharacterReferences);

frontalInput.addEventListener("change", () => {
  frontalPhoto = frontalInput.files[0] || null;
  saveCharacterReferences();
});

angleInput.addEventListener("change", () => {
  if (angleInput.files.length > 3) {
    return;
  }

  anglePhotos = Array.from(angleInput.files);
  saveCharacterReferences();
});

const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.className = "btn btn-ghost";
    removeButton.textContent = "Remove Character";
    removeButton.style.marginTop = "8px";

    removeButton.addEventListener("click", async () => {
  try {
    await deleteStoryCharacterReferences(characterId);
    card.remove();
    storyCharacterCount = Math.max(0, storyCharacterCount - 1);
  } catch (error) {
    console.error("Character reference deletion failed:", error);
    alert("Unable to remove saved character references.");
  }
});

    card.appendChild(nameInput);
card.appendChild(frontalLabel);
card.appendChild(frontalInput);
card.appendChild(angleLabel);
card.appendChild(angleInput);
card.appendChild(removeButton);
    list.appendChild(card);
  });
});

/* =========================================
   VIDEO PARAMETERS
========================================= */

function getVideoParameters() {
  const modelId = document.getElementById("videoModel").value;
  const model = getVideoModelSpec(modelId);
  const constraints = getVideoConstraints(model);
  const params = { model: modelId };
  const duration = document.getElementById("videoDuration").value;
  const resolution = document.getElementById("videoResolution").value;
  if (duration) params.duration = duration;
  if (resolution) params.resolution = resolution;
  const ratios = getConstraintList(constraints.aspect_ratios || constraints.aspectRatios || constraints.aspect_ratio);
  if (ratios.length && ratios.includes("16:9")) params.aspect_ratio = "16:9";
  else if (ratios.length) params.aspect_ratio = ratios[0];
  return params;
}

function getStoryVideoParameters(scene) {
  const modelId = document.getElementById("storyVideoModel").value;
  const entry = storyVideoModelOptions.find(item => item.id === modelId)?.model || getVideoModelSpec(modelId);
  const constraints = getVideoConstraints(entry);
  const durations = getConstraintList(constraints.durations);
  const resolutions = getConstraintList(constraints.resolutions);
  const requestedSeconds = parseInt(scene.clip_duration, 10) || 10;
  const duration = durations.length
    ? (durations.find(value => parseInt(value, 10) >= requestedSeconds) || durations[durations.length - 1])
    : "5s";
  const params = { model: modelId, duration };
  if (resolutions.length) params.resolution = resolutions[0];
  const ratios = getConstraintList(constraints.aspect_ratios || constraints.aspectRatios || constraints.aspect_ratio);
  if (ratios.length) params.aspect_ratio = ratios.includes("16:9") ? "16:9" : ratios[0];
  return params;
}

  async function quoteStoryScene(scene) {
  const params = getStoryVideoParameters(scene);

  const result = await videoAPI(
    "/video/quote",
    params
  );

  if (result.quote === undefined) {
    throw new Error(
      "No price quote returned for Scene " +
      scene.scene_number
    );
  }

  return {
    params: params,
    quote: result.quote
  };
}
  async function generateStoryScene(sceneRecord) {
  const scene = sceneRecord.scene;
  const status = document.getElementById(
    "storyProductionStatus"
  );

  if (!scene.video_prompt || !scene.video_prompt.trim()) {
    throw new Error(
      "Scene " + sceneRecord.scene_number +
      " has no valid video prompt."
    );
  }

  status.textContent =
    "💰 Checking price for Scene " +
    sceneRecord.scene_number + "...";

  const quoteResult = await quoteStoryScene(scene);

  status.textContent =
    "🎬 Submitting Scene " +
    sceneRecord.scene_number +
    " | Estimated price: $" +
    Number(quoteResult.quote).toFixed(4) + " USD";

  const result = await videoAPI(
    "/video/queue",
    {
      ...quoteResult.params,
      prompt: scene.video_prompt,
      consents: {}
    }
  );

  const queueId =
    result.queue_id ||
    result.id ||
    result.data?.queue_id;

  if (!queueId) {
    throw new Error(
      "Venice did not return a queue ID for Scene " +
      sceneRecord.scene_number
    );
  }

  sceneRecord.model = quoteResult.params.model;
  sceneRecord.queue_id = queueId;
  sceneRecord.download_url =
    result.download_url ||
    result.data?.download_url ||
    "";

  sceneRecord.status = "generating";
  sceneRecord.error = "";

  saveStoryProductionQueue();
  renderStoryProductionQueue();

  status.textContent =
    "⏳ Scene " + sceneRecord.scene_number +
    " submitted. Queue ID: " + queueId;

  return result;
}
  async function retrieveStoryScene(sceneRecord) {
  const statusElement = document.getElementById(
    "storyProductionStatus"
  );

  const queueId = sceneRecord.queue_id;
  const model = sceneRecord.model;

  if (!queueId || !model) {
    throw new Error(
      "Missing queue ID or model for Scene " +
      sceneRecord.scene_number
    );
  }

  for (let attempt = 1; attempt <= 90; attempt++) {
    await new Promise(resolve =>
      setTimeout(resolve, 5000)
    );

    let response;

    try {
      response = await fetch(
        VENICE_BASE + "/video/retrieve",
        {
          method: "POST",
          headers: {
            "Authorization": "Bearer " + getKey(),
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model: model,
            queue_id: queueId,
            delete_media_on_completion: false
          })
        }
      );

    } catch (error) {
      statusElement.textContent =
        "Network error retrieving Scene " +
        sceneRecord.scene_number +
        ". Retrying " + attempt + "/90.";

      continue;
    }

    const contentType =
      (response.headers.get("content-type") || "")
        .toLowerCase();

    if (
      response.ok &&
      contentType.includes("video/mp4")
    ) {
            const blob = await response.blob();

      await saveStoryVideoBlob(
        sceneRecord.queue_id,
        blob
      );

      sceneRecord.video_storage_key =
        sceneRecord.queue_id;

      sceneRecord.video_url =
        URL.createObjectURL(blob);

      sceneRecord.status = "completed";
      sceneRecord.error = "";
      try { await videoAPI("/video/complete", { model, queue_id: queueId }); } catch (cleanupError) { console.warn("Video queue cleanup skipped:", cleanupError); }

      saveStoryProductionQueue();
      renderStoryProductionQueue();

      statusElement.textContent =
        "✅ Scene " + sceneRecord.scene_number +
        " completed.";

      return;
    }

    const raw = await response.text();

    let data = {};

    try {
      data = JSON.parse(raw);
    } catch {
      data = { message: raw };
    }

    if ([500, 502, 503].includes(response.status)) {
      statusElement.textContent =
        "Venice temporarily unavailable. Retrying Scene " +
        sceneRecord.scene_number + "...";

      await new Promise(resolve =>
        setTimeout(resolve, 10000)
      );

      continue;
    }

    if (!response.ok) {
      const error = new Error("HTTP " + response.status + ": " + (data.error?.message || data.error || data.message || raw) +
        (data.credits_refunded !== undefined ? " (credits_refunded: " + data.credits_refunded + ")" : ""));
      error.terminal = [400, 413, 422].includes(response.status) || (response.status === 503 && data.credits_refunded === true);
      throw error;
    }

    const videoStatus =
      String(data.status || data.data?.status || data.state || "").toUpperCase();

    if (["COMPLETED", "SUCCESS", "SUCCEEDED"].includes(videoStatus)) {
      const downloadURL = sceneRecord.download_url ||
        data.download_url || data.data?.download_url ||
        data.video_url || data.data?.video_url || data.url || data.data?.url;

      if (!downloadURL) {
        throw new Error("Scene completed but Venice returned neither an MP4 response nor a saved download URL.");
      }

      const fileResponse = await fetch(downloadURL);
      if (!fileResponse.ok) throw new Error("Scene completed, but video download failed (HTTP " + fileResponse.status + "). Retry retrieval while the private link is valid.");
      const blob = await fileResponse.blob();
      if (!blob.size) throw new Error("Venice returned an empty video file.");
      await saveStoryVideoBlob(sceneRecord.queue_id, blob);
      sceneRecord.video_storage_key = sceneRecord.queue_id;
      sceneRecord.video_url = URL.createObjectURL(blob);
      sceneRecord.status = "completed";
      sceneRecord.error = "";
      saveStoryProductionQueue();
      renderStoryProductionQueue();
      try { await videoAPI("/video/complete", { model, queue_id: queueId }); } catch (cleanupError) { console.warn("Video queue cleanup skipped:", cleanupError); }
      statusElement.textContent = "✅ Scene " + sceneRecord.scene_number + " completed and saved in this browser.";
      return;
    }

    if (videoStatus && !["PROCESSING", "QUEUED", "PENDING", "IN_PROGRESS"].includes(videoStatus)) {
      throw new Error(
        "Unexpected Venice status: " + videoStatus
      );
    }

    statusElement.textContent =
      "⏳ Scene " + sceneRecord.scene_number +
      " processing... " + attempt + "/90";
  }

  throw new Error(
    "Scene " + sceneRecord.scene_number +
    " retrieval timed out. Queue ID: " + queueId
  );
}
  async function startStoryProduction(sceneNumber = null) {
  if (storyProductionRunning) return;
    if (
    typeof sceneNumber !== "number" &&
    typeof sceneNumber !== "string"
) {
    sceneNumber = null;
}

  if (!storyProductionQueue.length) {
    alert("No production queue available.");
    return;
  }

  if (!localStorage.getItem("venice_approved_story_plan")) {
    alert("Please approve the current story plan before generating scenes.");
    return;
  }

  if (!getKey()) {
    alert("Please add your Venice API key in Settings.");
    showTab("settings");
    return;
  }

  if (!document.getElementById("storyVideoModel").value) {
    alert("Please select a Story Video Generation Model.");
    return;
  }

  storyProductionRunning = true;

  const button = document.getElementById(
    "startStoryProductionBtn"
  );

  button.disabled = true;

  try {
    for (const sceneRecord of storyProductionQueue) {
          if (
        sceneNumber !== null &&
        Number(sceneRecord.scene_number) !== Number(sceneNumber)
    ) {
        continue;
    }
            if (sceneRecord.status === "completed") {
        continue;
      }

      if (
        sceneRecord.status === "generating" &&
        !sceneRecord.queue_id
      ) {
        sceneRecord.status = "pending";
        saveStoryProductionQueue();
      }

      try {
        sceneRecord.status = "generating";
        sceneRecord.error = "";

        saveStoryProductionQueue();
        renderStoryProductionQueue();

        if (!sceneRecord.queue_id) {
          await generateStoryScene(sceneRecord);
        }

        await retrieveStoryScene(sceneRecord);
        break;

      } catch (error) {
        if (error.terminal) {
          sceneRecord.last_queue_id = sceneRecord.queue_id || "";
          sceneRecord.queue_id = "";
          sceneRecord.download_url = "";
          sceneRecord.status = "failed";
        } else {
          sceneRecord.status = sceneRecord.queue_id ? "generating" : "failed";
        }
        sceneRecord.error = error.message;

        saveStoryProductionQueue();
        renderStoryProductionQueue();

        document.getElementById(
          "storyProductionStatus"
        ).textContent =
          "❌ Scene " + sceneRecord.scene_number +
          " failed: " + error.message;

        break;
      }
    }

    const pending = storyProductionQueue.some(
      item =>
        item.status === "pending" ||
        item.status === "failed" ||
        item.status === "generating"
    );

    document.getElementById(
      "storyProductionStatus"
    ).textContent = pending
      ? "⚠️ Production paused. You can resume unfinished scenes."
      : "🎉 All story scenes completed successfully.";

  } finally {
    storyProductionRunning = false;
    renderStoryProductionQueue();
  }
}
