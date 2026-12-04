// Content of the ISRUC-Sleep III page. Numbers follow the project article
// (docs/artigo.pdf in the repository); the README has the same SVM and
// ensemble matrices.

export const STAGES = ["W", "N1", "N2", "N3", "REM"] as const;

// AASM descriptions of each stage (as summarised in the thesis, chapter 2.2)
export const stageText: Record<(typeof STAGES)[number], string> = {
  W: "Wake: alpha activity or low-amplitude, mixed-frequency EEG.",
  N1: "N1: low-amplitude activity, mostly between 4 and 7 Hz. The transition from wake to sleep.",
  N2: "N2: marked by sleep spindles and K-complexes.",
  N3: "N3: slow, high-amplitude waves in at least 20% of the epoch.",
  REM: "REM: EEG similar to N1, with rapid eye movements and muscle atonia.",
};

export const bands = [
  { key: "delta", symbol: "δ", name: "Delta", range: "0.3–4 Hz", text: "Predominates in deep sleep (N3)." },
  { key: "theta", symbol: "θ", name: "Theta", range: "4–8 Hz", text: "Drowsiness and light sleep." },
  { key: "alpha", symbol: "α", name: "Alpha", range: "8–12 Hz", text: "Relaxed wakefulness with the eyes closed." },
  { key: "sigma", symbol: "σ", name: "Sigma", range: "12–15 Hz", text: "Sleep spindles, the marker of N2." },
  { key: "beta", symbol: "β", name: "Beta", range: "15–30 Hz", text: "Active wakefulness." },
];

export const classDistribution = [
  { stage: "W", epochs: 1817, pct: 20.4 },
  { stage: "N1", epochs: 1248, pct: 14.0 },
  { stage: "N2", epochs: 2678, pct: 30.1 },
  { stage: "N3", epochs: 2035, pct: 22.9 },
  { stage: "REM", epochs: 1111, pct: 12.5 },
];

export const classifiers = [
  { name: "SVM (RBF kernel)", acc: 74.5, f1: 71.8, best: true },
  { name: "Random Forest (100 trees)", acc: 72.9, f1: 70.0 },
  { name: "MLP", acc: 71.7, f1: 70.2 },
  { name: "k-NN (k = 5)", acc: 69.8, f1: 67.6 },
  { name: "Decision Tree", acc: 62.3, f1: 59.8 },
];

export const ensemble = { acc: 71.0, f1: 68.3 };

// row-normalised confusion matrices, % of each true stage
export const svmMatrix = [
  [86.2, 8.5, 3.0, 0.9, 1.3],
  [14.8, 44.0, 22.9, 0.2, 18.0],
  [2.4, 5.2, 78.4, 8.8, 5.2],
  [0.7, 0.0, 18.1, 80.2, 1.0],
  [2.5, 16.6, 10.4, 0.8, 69.8],
];
export const ensembleMatrix = [
  [86.5, 7.8, 3.4, 0.9, 1.4],
  [16.5, 42.9, 22.8, 0.6, 17.2],
  [2.9, 5.2, 73.4, 12.8, 5.6],
  [0.6, 0.0, 21.3, 77.3, 0.7],
  [2.7, 21.2, 14.3, 1.5, 60.2],
];

export const featureSubsets = ["All 15 features", "Frequency only", "Time only", "Hjorth + band powers", "Compact (most discriminative)"];
