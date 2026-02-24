const API_BASE_URL = "http://localhost:5000";

const recordBtn = document.getElementById("recordBtn");
const stopBtn = document.getElementById("stopBtn");
const findBtn = document.getElementById("findBtn");
const statusEl = document.getElementById("status");
const playbackEl = document.getElementById("playback");
const resultsEl = document.getElementById("results");

let mediaRecorder;
let stream;
let audioChunks = [];
let recordedWavBlob = null;

function setStatus(message) {
  statusEl.textContent = `Status: ${message}`;
}

function clearResults() {
  resultsEl.innerHTML = "";
}

function renderResults(matches) {
  clearResults();

  if (!Array.isArray(matches) || matches.length === 0) {
    resultsEl.innerHTML = "<li class='result-item'>No matches found.</li>";
    return;
  }

  matches.forEach((match, index) => {
    const item = document.createElement("li");
    item.className = `result-item ${index === 0 ? "top" : ""}`;

    const label = index === 0 ? "🏆 Top Match" : `#${index + 1}`;
    item.innerHTML = `
      <span class="song-name">${label}: ${match.song}</span>
      <span class="score">Score: ${Number(match.score).toFixed(4)}</span>
    `;
    resultsEl.appendChild(item);
  });
}

async function blobToWav(blob) {
  const arrayBuffer = await blob.arrayBuffer();
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const audioBuffer = await audioContext.decodeAudioData(arrayBuffer.slice(0));
  const wavBuffer = encodeWav(audioBuffer);
  audioContext.close();
  return new Blob([wavBuffer], { type: "audio/wav" });
}

function encodeWav(audioBuffer) {
  const numChannels = 1;
  const sampleRate = audioBuffer.sampleRate;
  const channelData = audioBuffer.getChannelData(0);

  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = channelData.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < channelData.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, channelData[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return buffer;
}

function writeString(view, offset, text) {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

recordBtn.addEventListener("click", async () => {
  clearResults();
  recordedWavBlob = null;

  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    audioChunks = [];

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      const rawBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType });
      recordedWavBlob = await blobToWav(rawBlob);
      playbackEl.src = URL.createObjectURL(recordedWavBlob);
      findBtn.disabled = false;
      setStatus("Recording stopped. Ready to match.");

      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };

    mediaRecorder.start();
    setStatus("Recording... hum for 5-10 seconds.");
    recordBtn.disabled = true;
    stopBtn.disabled = false;
  } catch (error) {
    setStatus(`Microphone error: ${error.message}`);
  }
});

stopBtn.addEventListener("click", () => {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }

  recordBtn.disabled = false;
  stopBtn.disabled = true;
});

findBtn.addEventListener("click", async () => {
  if (!recordedWavBlob) {
    setStatus("Please record a humming sample first.");
    return;
  }

  setStatus("Matching your hum against song database...");
  findBtn.disabled = true;

  try {
    const formData = new FormData();
    formData.append("file", recordedWavBlob, "humming.wav");

    const response = await fetch(`${API_BASE_URL}/match`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const err = await response.json();
      throw new Error(err.error || "Matching request failed.");
    }

    const matches = await response.json();
    renderResults(matches);
    setStatus("Matching complete.");
  } catch (error) {
    setStatus(`Error: ${error.message}`);
  } finally {
    findBtn.disabled = false;
  }
});
