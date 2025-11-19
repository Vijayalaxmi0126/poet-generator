// ===============================
//  Emotion-Based Poem Generator
//  Robust script.js (Webcam + Upload Image)
// ===============================

window.addEventListener("DOMContentLoaded", async () => {
  // ---- Element References ----
  const video = document.getElementById("video");
  const captureBtn = document.getElementById("captureBtn");
  const detectedEl = document.getElementById("detected");
  const poemEl = document.getElementById("poem");
  const topicInput = document.getElementById("topic");
  const fallbackSelect = document.getElementById("fallbackEmotion");

  const snapshotContainer = document.getElementById("snapshotContainer");
  const snapshotImg = document.getElementById("snapshot");

  // Upload elements
  const uploadInput = document.getElementById("uploadImage");
  const uploadedPreviewContainer = document.getElementById("uploadedPreviewContainer");
  const uploadedPreview = document.getElementById("uploadedPreview");

  // Disable capture/upload UI until models & camera ready
  captureBtn.disabled = true;
  if (uploadInput) uploadInput.disabled = true;

  // ===============================
  // 1. START CAMERA
  // ===============================
  async function startCamera() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false
      });
      video.srcObject = stream;
      await video.play();
      console.log("Camera started");
      return true;
    } catch (err) {
      console.error("Camera error:", err);
      detectedEl.textContent = "❌ Camera blocked or unavailable.";
      return false;
    }
  }

  const cameraStarted = await startCamera();

  // ===============================
  // 2. LOAD FACE-API MODELS
  // ===============================
  async function loadFaceModels() {
    const MODEL_URL = "https://cdn.jsdelivr.net/gh/vladmandic/face-api/model/";
    try {
      await faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL);
      await faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL);
      // optionally load landmarks if needed later
      // await faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL);
      console.log("Face-api models loaded");
      detectedEl.textContent = "✅ Face models loaded (ready)";
      return true;
    } catch (err) {
      console.error("Model loading error:", err);
      detectedEl.textContent = "⚠ Could not load face models.";
      return false;
    }
  }

  const modelsLoaded = await loadFaceModels();

  // Enable UI if either camera or upload or models are ready
  if (cameraStarted) captureBtn.disabled = false;
  if (uploadInput) uploadInput.disabled = !modelsLoaded; // upload needs models for immediate detection

  // ===============================
  // Utility: capture snapshot from video to canvas
  // ===============================
  function captureSnapshotToCanvas() {
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas;
  }

  // ===============================
  // Request poem from backend
  // ===============================
  async function requestPoem(topic, emotion) {
    poemEl.textContent = "✍️ Generating poem...";
    try {
      const res = await fetch("/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: topic || "this moment", emotion: emotion || "neutral" })
      });
      if (!res.ok) throw new Error("Network response not ok");
      const data = await res.json();
      poemEl.textContent = data.poem || "❌ No poem generated.";
    } catch (err) {
      console.error("Backend error:", err);
      poemEl.textContent = "❌ Error generating poem.";
    }
  }

  // ===============================
  // Robust detection: try multiple input sizes + fallback to detectAllFaces (largest face)
  // ===============================
  async function detectEmotionFromCanvasRobust(canvas) {
    if (!faceapi || !faceapi.nets || !faceapi.nets.tinyFaceDetector) {
      console.warn("face-api or models not loaded");
      return null;
    }

    function pickDominant(expressions) {
      let max = 0, dominant = "neutral";
      for (const [k, v] of Object.entries(expressions)) {
        if (v > max) { max = v; dominant = k; }
      }
      return dominant;
    }

    // Try several input sizes (larger inputSize improves detection for small faces)
    const inputSizes = [512, 416, 320];
    for (let size of inputSizes) {
      try {
        const options = new faceapi.TinyFaceDetectorOptions({ inputSize: size, scoreThreshold: 0.5 });
        const det = await faceapi.detectSingleFace(canvas, options).withFaceExpressions();
        if (det && det.expressions) {
          return pickDominant(det.expressions);
        }
      } catch (e) {
        console.warn("detectSingleFace attempt failed for inputSize", size, e);
      }
    }

    // Fallback: detect all faces and pick the largest one
    try {
      const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.5 });
      const results = await faceapi.detectAllFaces(canvas, options).withFaceExpressions();
      if (results && results.length > 0) {
        // pick the largest face by area
        let best = results[0];
        let bestArea = best.detection.box.width * best.detection.box.height;
        for (const r of results) {
          const area = r.detection.box.width * r.detection.box.height;
          if (area > bestArea) { best = r; bestArea = area; }
        }
        if (best && best.expressions) return pickDominant(best.expressions);
      }
    } catch (e) {
      console.warn("Fallback detectAllFaces failed:", e);
    }

    return null;
  }

  // Keep older detectEmotionFromCanvas for webcam (quick path) if desired
  async function detectEmotionFromCanvasQuick(canvas) {
    try {
      const det = await faceapi
        .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions())
        .withFaceExpressions();
      if (det && det.expressions) {
        let max = 0, dominant = "neutral";
        for (const [k, v] of Object.entries(det.expressions)) {
          if (v > max) { max = v; dominant = k; }
        }
        return dominant;
      }
    } catch (e) {
      console.warn("Quick detection error:", e);
    }
    return null;
  }

  // ===============================
  // 6. WEBCAM CAPTURE BUTTON
  // ===============================
  captureBtn.addEventListener("click", async () => {
    poemEl.textContent = "📸 Capturing...";
    // ensure camera is available
    if (!video || !video.srcObject) {
      detectedEl.textContent = "Camera not available — try upload or allow camera.";
      return;
    }

    const canvas = captureSnapshotToCanvas();
    snapshotContainer.style.display = "block";
    snapshotImg.src = canvas.toDataURL("image/png");

    detectedEl.textContent = "Analyzing...";

    // Prefer quick detection for speed, fall back to robust if needed
    let emotion = null;
    emotion = await detectEmotionFromCanvasQuick(canvas);
    if (!emotion) {
      emotion = await detectEmotionFromCanvasRobust(canvas);
    }

    if (!emotion) {
      emotion = fallbackSelect.value;
      detectedEl.textContent = `No face detected — using fallback: ${emotion}`;
    } else {
      detectedEl.textContent = `Detected (webcam): ${emotion}`;
    }

    await requestPoem(topicInput.value, emotion);
  });

  // ===============================
  // 7. UPLOAD IMAGE EMOTION DETECTION (robust)
  // ===============================
  uploadInput.addEventListener("change", async function () {
    const file = this.files[0];
    if (!file) return;

    // Show immediate preview using object URL
    const objectUrl = URL.createObjectURL(file);
    uploadedPreview.src = objectUrl;
    uploadedPreviewContainer.style.display = "block";
    poemEl.textContent = "Preparing uploaded image...";

    // Decode image reliably using createImageBitmap (supports AVIF in modern browsers)
    let bitmap = null;
    try {
      bitmap = await createImageBitmap(file);
    } catch (err) {
      console.warn("createImageBitmap failed, falling back to Image element:", err);
      // Fallback: use Image element
      bitmap = await new Promise((resolve) => {
        const tmp = new Image();
        tmp.onload = () => resolve(tmp);
        tmp.onerror = () => resolve(null);
        tmp.src = objectUrl;
      });
    }

    if (!bitmap) {
      detectedEl.textContent = "Could not load uploaded image.";
      URL.revokeObjectURL(objectUrl);
      return;
    }

    // Draw to canvas with controlled max size to improve detection reliability
    const MAX_DIM = 1024; // adjust if necessary
    let w = bitmap.width || bitmap.naturalWidth;
    let h = bitmap.height || bitmap.naturalHeight;
    const scale = Math.min(1, MAX_DIM / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    detectedEl.textContent = "Analyzing uploaded image...";

    // Use the robust detector
    let emotion = await detectEmotionFromCanvasRobust(canvas);

    if (!emotion) {
      emotion = fallbackSelect.value;
      detectedEl.textContent = `No face detected — using fallback: ${emotion}`;
    } else {
      detectedEl.textContent = `Detected (upload): ${emotion}`;
    }

    // Optionally show annotated debug canvas in preview (uncomment to enable)
    // try { drawDebugToPreview(canvas); } catch(_) {}

    await requestPoem(topicInput.value, emotion);

    // cleanup
    URL.revokeObjectURL(objectUrl);
  });

  // Optional: helper to draw debug box/label on canvas and show in uploadedPreview
  function drawDebugToPreview(canvas, detection) {
    try {
      const ctx = canvas.getContext("2d");
      if (detection && detection.detection && detection.expressions) {
        const box = detection.detection.box;
        ctx.strokeStyle = "#0f0";
        ctx.lineWidth = 3;
        ctx.strokeRect(box.x, box.y, box.width, box.height);
        const label = Object.entries(detection.expressions).sort((a,b)=>b[1]-a[1])[0][0];
        ctx.fillStyle = "rgba(0,0,0,0.5)";
        ctx.fillRect(box.x, box.y - 28, 120, 24);
        ctx.fillStyle = "#fff";
        ctx.font = "16px sans-serif";
        ctx.fillText(label, box.x + 6, box.y - 8);
      }
      uploadedPreview.src = canvas.toDataURL("image/png");
    } catch (e) {
      console.warn("drawDebugToPreview error:", e);
    }
  }

  // ===============================
  // Final: let user know if features are ready
  // ===============================
  if (!modelsLoaded) {
    console.warn("Face models not fully loaded — detection may fail.");
    detectedEl.textContent = "⚠ Face models not loaded; upload detection disabled.";
  } else {
    detectedEl.textContent = "Ready — use Capture or Upload to detect emotion.";
  }

});
