function updateVideoResolutions() {
  const modelId = document.getElementById("videoModel").value;
  const model = getVideoModelSpec(modelId);
  const constraints = getVideoConstraints(model);
  const durationSelect = document.getElementById("videoDuration");
  const resolutionSelect = document.getElementById("videoResolution");
  const durations = getConstraintList(constraints.durations);
  const resolutions = getConstraintList(constraints.resolutions);

  populateSelect(durationSelect, durations, "5s");
  if (!durations.length) {
    durationSelect.innerHTML = '<option value="5s">5 seconds (default)</option>';
  }
  populateSelect(resolutionSelect, resolutions, "Default resolution");
}

/* ==========================================
   VIDEO PRICE QUOTE
   ========================================== */

async function quoteVideo() {
  const mode = document.getElementById("videoMode").value;

if (mode === "image" && !videoImageData) {
  videoMessage("Select a source image first.");
  return;
}

  if (pendingVideoJob) {
    videoMessage(
      "A video job is already pending. Resume retrieval first."
    );
    return;
  }

  try {
    videoQuote = null;
    updateVideoButtons();

    videoMessage("Checking video generation price...");

    const params = getVideoParameters();

    const result = await videoAPI("/video/quote", params);

    if (result.quote === undefined) {
      throw new Error(
        "No price quote returned: " + JSON.stringify(result)
      );
    }

    videoQuote = result.quote;

    videoMessage(
      "Price quote: $" +
      Number(videoQuote).toFixed(4) +
      " USD\nYou can now generate the video."
    );

  } catch (error) {
    videoMessage("Quote failed: " + error.message);
  }

  updateVideoButtons();
}

/* ==========================================
   GENERATE VIDEO
   ========================================== */

async function generateVideo() {
  const prompt =
    document.getElementById("videoPrompt").value.trim();

  if (pendingVideoJob) {
    videoMessage(
      "A pending video job already exists. " +
      "Use Resume Retrieval instead."
    );
    return;
  }

  const mode = document.getElementById("videoMode").value;

if (mode === "image" && !videoImageData) {
  videoMessage("Select a source image first.");
  return;
}

  if (!prompt) {
    videoMessage("Describe the movement first.");
    return;
  }

  if (!videoQuote) {
    videoMessage("Check the price before generating.");
    return;
  }

  videoGenerating = true;
  updateVideoButtons();

  document.getElementById("videoGenerateBtn").textContent =
    "Submitting...";

  document.getElementById("videoResult").innerHTML =
    '<span class="small">Submitting video request...</span>';

  try {
    const params = getVideoParameters();

    const payload = {
      ...params,
      prompt: prompt,
      ...(mode === "image" ? { image_url: videoImageData } : {}),
      consents: {}
    };

    const result = await videoAPI("/video/queue", payload);

    const queueId =
      result.queue_id ||
      result.id ||
      result.data?.queue_id;

    if (!queueId) {
      throw new Error("Venice accepted the request but returned no queue ID. Check your Venice account before retrying to avoid duplicate charges.");
    }

    /* Save queue details immediately */

    savePendingVideoJob(
      queueId,
      params.model,
      result
    );

    videoMessage(
      "Video request submitted successfully.\n" +
      "Queue ID: " + queueId +
      "\nRetrieving video..."
    );

    await retrieveVideo(queueId, params.model, result);

  } catch (error) {
    if (error.terminal) {
      const failedQueueId = pendingVideoJob?.queueId || "unknown";
      clearPendingVideoJob();
      videoQuote = null;
      videoMessage("The Venice job failed permanently (Queue ID: " + failedQueueId + "). " + error.message + "\nCheck whether credits were refunded before submitting a new generation.");
      document.getElementById("videoResult").innerHTML = '<span class="small" style="color:#ff6b6b">The job failed. Review the error and check your Venice balance before generating again.</span>';
    } else if (pendingVideoJob) {
      videoMessage(
        "Video retrieval stopped: " + error.message +
        "\n\nYour pending job is saved." +
        "\nQueue ID: " + pendingVideoJob.queueId +
        "\nUse Resume Retrieval to continue."
      );

      document.getElementById("videoResult").innerHTML =
        '<span class="small">' +
        "Video is still pending. Resume retrieval when ready." +
        "</span>";

    } else {
      videoMessage(
        "Video generation failed: " + error.message
      );

      document.getElementById("videoResult").innerHTML =
        '<span class="small" style="color:#ff6b6b">' +
        "Generation failed. See error above." +
        "</span>";
    }

  } finally {
    videoGenerating = false;

    document.getElementById("videoGenerateBtn").textContent =
      "🎬 Generate Video";

    updateVideoButtons();
  }
}

/* ==========================================
   RESUME VIDEO RETRIEVAL
   ========================================== */

async function resumeVideoRetrieval() {
  if (!pendingVideoJob || videoGenerating) {
    return;
  }

  const job = { ...pendingVideoJob };

  videoGenerating = true;
  updateVideoButtons();

  videoResumeButton.textContent = "Resuming...";

  videoMessage(
    "Resuming retrieval of existing video job.\n" +
    "Queue ID: " + job.queueId +
    "\nNo new generation request will be submitted."
  );

  try {
    await retrieveVideo(
      job.queueId,
      job.model,
      {
        download_url: job.downloadURL
      }
    );

  } catch (error) {
    if (error.terminal) {
      clearPendingVideoJob();
      videoQuote = null;
      videoMessage("The saved Venice job has failed and cannot be resumed (Queue ID: " + job.queueId + "). " + error.message + "\nCheck your balance before starting another generation.");
    } else {
      videoMessage(
        "Retrieval could not be completed: " + error.message +
        "\n\nYour pending job is preserved.\nQueue ID: " + job.queueId +
        "\nYou can try Resume Retrieval again."
      );
    }

  } finally {
    videoGenerating = false;

    videoResumeButton.textContent =
      "🔄 Resume Retrieval";

    updateVideoButtons();
  }
}

/* ==========================================
   RETRIEVE VIDEO
   ========================================== */

async function retrieveVideo(queueId, model, queueResult) {
  const downloadURL = queueResult?.download_url || queueResult?.data?.download_url || pendingVideoJob?.downloadURL || "";

  for (let attempt = 1; attempt <= 90; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 5000));
    let response;
    try {
      response = await fetch(VENICE_BASE + "/video/retrieve", {
        method: "POST",
        headers: { "Authorization": "Bearer " + getKey(), "Content-Type": "application/json" },
        body: JSON.stringify({ model, queue_id: queueId, delete_media_on_completion: false })
      });
    } catch (error) {
      videoMessage("Network error during retrieval: " + error.message + "\nRetrying... " + attempt + "/90");
      continue;
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (response.ok && contentType.includes("video/mp4")) {
      const blob = await response.blob();
      if (!blob.size) throw new Error("Venice returned an empty MP4 file.");
      showGeneratedVideo(URL.createObjectURL(blob));
      try { await videoAPI("/video/complete", { model, queue_id: queueId }); } catch (cleanupError) { console.warn("Video queue cleanup skipped:", cleanupError); }
      clearPendingVideoJob();
      videoMessage("Video generation completed and the MP4 was received.");
      return;
    }

    const raw = await response.text();
    let data;
    try { data = JSON.parse(raw); } catch { data = { message: raw }; }

    if ([500, 502, 503].includes(response.status)) {
      videoMessage("Venice retrieval temporarily failed (HTTP " + response.status + "). Retrying... " + attempt + "/90\nQueue ID: " + queueId);
      await new Promise(resolve => setTimeout(resolve, 10000));
      continue;
    }
    if (!response.ok) {
      const detail = data?.error?.message || data?.error || data?.message || raw;
      const refunded = data?.credits_refunded;
      const terminalError = new Error("HTTP " + response.status + ": " + detail + (refunded !== undefined ? " (credits_refunded: " + refunded + ")." : ".") + " This queue job is not safe to poll again.");
      terminalError.terminal = [400, 413, 422].includes(response.status) || (response.status === 503 && refunded === true);
      throw terminalError;
    }

    const status = String(data?.status || data?.data?.status || data?.state || "").toUpperCase();
    if (["COMPLETED", "SUCCESS", "SUCCEEDED"].includes(status)) {
      const completedDownloadURL =
        data?.download_url || data?.data?.download_url ||
        data?.video_url || data?.data?.video_url ||
        data?.url || data?.data?.url || downloadURL;

      if (!completedDownloadURL) {
        throw new Error("Venice reported that the video is complete but did not provide a download URL.");
      }

      const fileResponse = await fetch(completedDownloadURL);
      if (!fileResponse.ok) throw new Error("Video is complete, but its download link returned HTTP " + fileResponse.status + ". The link may have expired; queue ID: " + queueId);
      const blob = await fileResponse.blob();
      if (!blob.size) throw new Error("Venice returned an empty video file.");
      showGeneratedVideo(URL.createObjectURL(blob));
      // Venice provides a dedicated completion endpoint to release stored media.
      // Do not send DELETE to the signed download URL.
      try { await videoAPI("/video/complete", { model, queue_id: queueId }); } catch (cleanupError) { console.warn("Video queue cleanup skipped:", cleanupError); }
      clearPendingVideoJob();
      videoMessage("Video completed and the MP4 was received.");
      return;
    }

    if (status && !["PROCESSING", "QUEUED", "PENDING", "IN_PROGRESS"].includes(status)) {
      throw new Error("Unexpected video status: " + status + "\n" + raw);
    }
    videoMessage("Video processing... " + attempt + "/90\nQueue ID: " + queueId);
  }
  throw new Error("Video retrieval timed out after 90 attempts.\nQueue ID: " + queueId);
}

/* ==========================================
   DISPLAY GENERATED VIDEO
   ========================================== */

function showGeneratedVideo(url) {
  const box = document.getElementById("videoResult");

  box.innerHTML = "";

  const video = document.createElement("video");

  video.src = url;
  video.controls = true;
  video.playsInline = true;
  video.preload = "metadata";
  video.style.maxWidth = "100%";
  video.style.maxHeight = "560px";

  box.appendChild(video);

  const saveButton = document.createElement("button");

saveButton.className = "btn btn-primary";
saveButton.textContent = "📁 Save Video to Files";

saveButton.onclick = async () => {
  try {
    saveButton.textContent = "Preparing video...";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Unable to download video.");
    }

    const blob = await response.blob();

    const file = new File(
      [blob],
      "Venice-Generated-Video.mp4",
      { type: "video/mp4" }
    );

    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "Generated Video" });
    } else {
      const objectURL = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectURL;
      link.download = "Venice-Generated-Video.mp4";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectURL), 60000);
    }

  } catch (error) {
    videoMessage(
      "Unable to open Save to Files: " + error.message
    );
  } finally {
    saveButton.textContent = "📁 Save Video to Files";
  }
};

box.appendChild(saveButton);
}
