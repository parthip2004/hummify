import io
import os
from pathlib import Path

import librosa
import numpy as np
import pandas as pd
from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

DATASET_DIR = Path(__file__).resolve().parent / "dataset_features"
ALLOWED_EXTENSIONS = {"wav"}
TOP_K = 5


def allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def extract_feature_sequence_from_audio(audio_bytes: bytes) -> np.ndarray:
    """Extract frame-wise feature sequence for DTW matching.

    Features per frame:
    - 20 MFCC
    - 12 Chroma
    - Spectral centroid
    - Spectral rolloff
    - Zero crossing rate
    """
    # Load humming audio from in-memory WAV bytes.
    y, sr = librosa.load(io.BytesIO(audio_bytes), sr=22050, mono=True)

    if y.size == 0:
        raise ValueError("Uploaded audio is empty.")

    # Normalize signal for stable feature values.
    y = librosa.util.normalize(y)

    mfcc = librosa.feature.mfcc(y=y, sr=sr, n_mfcc=20)
    chroma = librosa.feature.chroma_stft(y=y, sr=sr, n_chroma=12)
    spectral_centroid = librosa.feature.spectral_centroid(y=y, sr=sr)
    spectral_rolloff = librosa.feature.spectral_rolloff(y=y, sr=sr)
    zcr = librosa.feature.zero_crossing_rate(y)

    feature_matrix = np.vstack([mfcc, chroma, spectral_centroid, spectral_rolloff, zcr])
    # Convert to (frames, features)
    return feature_matrix.T.astype(np.float32)


def load_song_feature_sequence(csv_path: Path) -> np.ndarray:
    """Load precomputed song features from CSV and return (frames, features)."""
    df = pd.read_csv(csv_path)

    # Keep only numeric columns in case a CSV contains labels/index columns.
    numeric_df = df.select_dtypes(include=[np.number])
    if numeric_df.empty:
        raise ValueError(f"No numeric feature data found in {csv_path.name}")

    features = numeric_df.to_numpy(dtype=np.float32)

    # Expected feature dimension is 37.
    # Accept either (frames, 37) or (37, frames).
    if features.ndim != 2:
        raise ValueError(f"Expected 2D feature matrix in {csv_path.name}")

    if features.shape[1] == 37:
        return features
    if features.shape[0] == 37:
        return features.T

    # Fallback: assume rows are frames, but keep file for debugging awareness.
    return features


def dtw_distance(query_seq: np.ndarray, song_seq: np.ndarray) -> float:
    """Compute DTW distance between two feature sequences."""
    # Librosa expects feature-major shape: (features, frames).
    D, _ = librosa.sequence.dtw(X=query_seq.T, Y=song_seq.T, metric="euclidean")
    return float(D[-1, -1])


def match_humming(query_features: np.ndarray) -> list[dict]:
    """Compare query features against all song feature CSVs and return top matches."""
    if not DATASET_DIR.exists():
        raise FileNotFoundError(f"Dataset directory does not exist: {DATASET_DIR}")

    csv_files = sorted(DATASET_DIR.glob("*.csv"))
    if not csv_files:
        raise FileNotFoundError("No CSV files found in dataset_features directory.")

    scores = []
    for csv_file in csv_files:
        song_name = csv_file.stem
        try:
            song_features = load_song_feature_sequence(csv_file)
            distance = dtw_distance(query_features, song_features)
            scores.append({"song": song_name, "score": distance})
        except Exception as exc:
            # Skip malformed files but keep server running for demo stability.
            app.logger.warning("Skipping %s due to error: %s", csv_file.name, exc)

    ranked = sorted(scores, key=lambda item: item["score"])[:TOP_K]

    # Optional normalization to make values easier to interpret in UI (0..1 range).
    if ranked:
        min_score = ranked[0]["score"]
        max_score = ranked[-1]["score"]
        for item in ranked:
            if max_score > min_score:
                item["score"] = round((item["score"] - min_score) / (max_score - min_score), 6)
            else:
                item["score"] = 0.0

    return ranked


@app.route("/match", methods=["POST"])
def match_endpoint():
    if "file" not in request.files:
        return jsonify({"error": "No file part in request. Use form-data key 'file'."}), 400

    file = request.files["file"]

    if file.filename == "":
        return jsonify({"error": "No selected file."}), 400

    if not allowed_file(file.filename):
        return jsonify({"error": "Invalid file type. Please upload a .wav file."}), 400

    try:
        audio_bytes = file.read()
        query_features = extract_feature_sequence_from_audio(audio_bytes)
        matches = match_humming(query_features)
        return jsonify(matches), 200
    except Exception as exc:
        app.logger.exception("Matching failed")
        return jsonify({"error": f"Failed to process audio: {exc}"}), 500


@app.route("/health", methods=["GET"])
def health_check():
    return jsonify({"status": "ok"}), 200


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    app.run(host="0.0.0.0", port=port, debug=True)
