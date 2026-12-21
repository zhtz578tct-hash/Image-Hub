function loadPendingVideoJob() {
  try {
    let saved = localStorage.getItem(VIDEO_PENDING_JOB_KEY);

    // Recover jobs saved by the earlier legacy migration without deleting them.
    if (!saved) {
      saved = localStorage.getItem("venice_previous_video_job");
      if (saved) {
        localStorage.setItem(VIDEO_PENDING_JOB_KEY, saved);
      }
    }

    if (!saved) {
      pendingVideoJob = null;
      return;
    }

    const job = JSON.parse(saved);
    const queueId = job.queueId || job.queue_id || job.id;
    const model = job.model || job.modelId;

    if (!queueId || !model) {
      pendingVideoJob = null;
      videoMessage("A saved video job was found, but its queue ID or model is missing. It cannot be resumed.");
      return;
    }

    pendingVideoJob = {
      queueId: String(queueId),
      model: String(model),
      downloadURL: job.downloadURL || job.download_url || job.downloadUrl || ""
    };

    videoMessage(
      "A pending video job was restored.\\n" +
      "Queue ID: " + pendingVideoJob.queueId +
      "\\nUse Resume Retrieval to continue. No new generation will be submitted."
    );
  } catch (error) {
    console.error("Pending video job loading failed:", error);
    videoMessage("Could not restore the saved video job: " + error.message);
  }
}

function savePendingVideoJob(queueId, model, queueResult) {
  if (!queueId || !model) {
    throw new Error("Venice did not return both a queue ID and model. The job cannot be safely resumed.");
  }

  const downloadURL = queueResult?.download_url || queueResult?.data?.download_url || "";

  pendingVideoJob = {
    queueId: queueId,
    model: model,
    downloadURL: downloadURL
  };

  try {
    localStorage.setItem(
      VIDEO_PENDING_JOB_KEY,
      JSON.stringify(pendingVideoJob)
    );
  } catch (error) {
    videoMessage(
      "Warning: Could not save pending job locally: " +
      error.message
    );
  }

  updateVideoButtons();
}

function clearPendingVideoJob() {
  pendingVideoJob = null;

  try {
    localStorage.removeItem(VIDEO_PENDING_JOB_KEY);
  } catch (error) {
    console.error("Pending job cleanup failed:", error);
  }

  updateVideoButtons();
}

/* ==========================================
   INITIALIZE VIDEO TOOLS
   ========================================== */

function initVideoTools() {
  const source = document.getElementById("videoSource");
  const modelSelect = document.getElementById("videoModel");

modelSelect.addEventListener("change", () => {
  updateVideoResolutions();
  videoQuote = null;
  updateVideoButtons();
});
  const modeSelect = document.getElementById("videoMode");
const imageGroup = document.getElementById("videoImageInputGroup");

modeSelect.addEventListener("change", () => {
  imageGroup.style.display =
    modeSelect.value === "image" ? "block" : "none";

  document.getElementById("videoPromptLabel").textContent =
    modeSelect.value === "image" ? "Describe the movement" : "Describe the video scene";

  videoQuote = null;
  loadVideoModels();
  updateVideoButtons();
});

imageGroup.style.display =
  modeSelect.value === "image" ? "block" : "none";

  source.addEventListener("change", async () => {
    const file = source.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      videoMessage("Please select an image.");
      return;
    }

    if (file.size > 20 * 1024 * 1024) {
      videoMessage("Image must be smaller than 20 MB.");
      return;
    }

    videoImageData = await blobToDataURL(file);

    const preview = document.getElementById("videoSourcePreview");
    preview.innerHTML = "";

    const img = document.createElement("img");
    img.src = videoImageData;
    img.alt = "Source image";
    preview.appendChild(img);

    videoQuote = null;
    videoMessage("Source image ready.");
    updateVideoButtons();
  });

  ["videoDuration", "videoResolution"].forEach(id => {
    document.getElementById(id).addEventListener("change", () => {
      videoQuote = null;
      updateVideoButtons();
    });
  });

  document.getElementById("videoQuoteBtn")
    .addEventListener("click", quoteVideo);

  document.getElementById("videoGenerateBtn")
    .addEventListener("click", generateVideo);

  /* Create Resume Retrieval button */

  const generateBtn = document.getElementById("videoGenerateBtn");

  videoResumeButton = document.getElementById("resumeVideoBtn");

  if (!videoResumeButton) {
    videoResumeButton = document.createElement("button");

    videoResumeButton.id = "resumeVideoBtn";
    videoResumeButton.className = generateBtn.className;
    videoResumeButton.textContent = "🔄 Resume Retrieval";
    videoResumeButton.disabled = true;

    generateBtn.insertAdjacentElement(
      "afterend",
      videoResumeButton
    );
  }

  videoResumeButton.addEventListener(
    "click",
    resumeVideoRetrieval
  );

  /* Restore pending job after page reload */

  // Keep the active pending-job record intact so Resume Retrieval
  // remains available after every reload.
  loadPendingVideoJob();

  loadVideoModels();
  updateVideoButtons();
}

/* ==========================================
   STATUS MESSAGE
   ========================================== */

function videoMessage(message) {
  document.getElementById("videoStatus").textContent = message;
}

/* ==========================================
   UPDATE BUTTONS
   ========================================== */

function updateVideoButtons() {
  const ready =
    !!getKey() &&
    (document.getElementById("videoMode").value === "text" || !!videoImageData) &&
    !!document.getElementById("videoModel").value &&
    videoModelsReady &&
    !videoGenerating &&
    !pendingVideoJob;

  document.getElementById("videoQuoteBtn").disabled = !ready;

  document.getElementById("videoGenerateBtn").disabled =
    !ready || !videoQuote;

  if (videoResumeButton) {
    videoResumeButton.disabled =
      !pendingVideoJob || videoGenerating;
  }
}

/* ==========================================
   VENICE API REQUEST
   ========================================== */

async function videoAPI(endpoint, payload) {
  const response = await fetch(VENICE_BASE + endpoint, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + getKey(),
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const text = await response.text();

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    data = { message: text };
  }

  if (!response.ok) {
    throw new Error(
      "HTTP " + response.status + ": " +
      (
        data?.error?.message ||
        data?.message ||
        text
      ).slice(0, 600)
    );
  }

  return data;
}
  
/* =================================
   AI STORY DIRECTOR
================================= */
