Place precomputed per-song feature CSV files in this directory.

Expected shape per CSV:
- Either (frames x 37) where columns are:
  20 MFCC + 12 Chroma + Spectral Centroid + Spectral Rolloff + Zero Crossing Rate
- Or (37 x frames) (the backend auto-transposes this format).

Example file names:
- song_a.csv
- song_b.csv

Song name returned by the API is inferred from filename stem.
