# Hummify - Humming Based Music Recognition System

Hummify is a full-stack B.Tech final year project that identifies possible songs from a short humming sample.

## Tech Stack
- **Backend:** Flask + Librosa + Pandas + NumPy
- **Frontend:** HTML, CSS, Vanilla JavaScript (MediaRecorder API)
- **Matching Algorithm:** Dynamic Time Warping (DTW)
- **Feature Set:**
  - 20 MFCC
  - 12 Chroma
  - Spectral Centroid
  - Spectral Rolloff
  - Zero Crossing Rate

> No third-party music recognition API is used.

---

## Project Structure

```text
hummify/
│
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   └── dataset_features/
│       └── *.csv
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
└── README.md
```

---

## How It Works
1. User records a 5-10 second humming clip in the browser.
2. Frontend converts recorded audio to `.wav` and sends it to `POST /match`.
3. Backend extracts frame-wise features using Librosa.
4. Backend loads precomputed song feature CSV files from `backend/dataset_features/`.
5. Backend compares humming features with each song using DTW distance.
6. Backend returns Top-5 lowest-distance songs as JSON.

---

## Local Setup & Run

### 1) Backend setup

```bash
cd backend
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Backend runs at: `http://localhost:5000`

### 2) Frontend setup

Use a simple static server:

```bash
cd frontend
python -m http.server 5500
```

Frontend runs at: `http://localhost:5500`

---

## Dataset Feature CSV Format
Place precomputed CSV files in:

```text
backend/dataset_features/
```

Each CSV should represent one song's frame-wise features (37 features per frame).
The song title in response is inferred from filename.

Example files:
- `shape_of_you.csv`
- `tum_hi_ho.csv`
- `believer.csv`

---

## API Endpoint

### `POST /match`
- **Content-Type:** `multipart/form-data`
- **Field name:** `file`
- **Accepted format:** `.wav`

### Example curl request

```bash
curl -X POST http://localhost:5000/match \
  -F "file=@/path/to/humming.wav"
```

### Example JSON response

```json
[
  { "song": "shape_of_you", "score": 0.0 },
  { "song": "tum_hi_ho", "score": 0.213542 },
  { "song": "believer", "score": 0.337801 },
  { "song": "perfect", "score": 0.582311 },
  { "song": "kesariya", "score": 1.0 }
]
```

---

## Notes for Academic Viva
- Demonstrates practical **digital signal processing** pipeline.
- Uses interpretable, handcrafted audio features.
- Uses classic sequence matching (**DTW**) instead of deep learning.
- Efficient API design by reusing **precomputed song feature CSVs**.
