// Content of the "Detecting Burnout via EEG" page. Numbers from the
// repository: results/ablation_study/RESULTS.md (split study, 5 runs each)
// and results/SVM/RESULTS.MD (SVM comparison, a separate run).

// Emotiv EPOC channels, top view (nose up), unit-circle coordinates
export const channels: { name: string; x: number; y: number; area: string; beta: number }[] = [
  { name: "AF3", x: -0.26, y: 0.8, area: "Left anterior frontal", beta: 0.43 },
  { name: "AF4", x: 0.26, y: 0.8, area: "Right anterior frontal", beta: 0.45 },
  { name: "F7", x: -0.63, y: 0.55, area: "Left lateral frontal", beta: 0.42 },
  { name: "F8", x: 0.63, y: 0.55, area: "Right lateral frontal", beta: 0.5 },
  { name: "F3", x: -0.33, y: 0.5, area: "Left frontal", beta: 0.4 },
  { name: "F4", x: 0.33, y: 0.5, area: "Right frontal", beta: 0.47 },
  { name: "FC5", x: -0.66, y: 0.24, area: "Left fronto-central", beta: 0.37 },
  { name: "FC6", x: 0.66, y: 0.24, area: "Right fronto-central", beta: 0.45 },
  { name: "T7", x: -0.9, y: 0, area: "Left temporal", beta: 0.31 },
  { name: "T8", x: 0.9, y: 0, area: "Right temporal", beta: 0.43 },
  { name: "P7", x: -0.72, y: -0.52, area: "Left parietal", beta: 0.32 },
  { name: "P8", x: 0.72, y: -0.52, area: "Right parietal", beta: 0.42 },
  { name: "O1", x: -0.28, y: -0.86, area: "Left occipital", beta: 0.34 },
  { name: "O2", x: 0.28, y: -0.86, area: "Right occipital", beta: 0.4 },
];

// Time-averaged reading of the repository's Grad-CAM figure
// (results/figures/image-1.png), one value per 1 Hz bin from 0 to 32 Hz.
// Approximate: read from the colour scale, not from saved arrays.
export const attention = [
  0.85, 0.66, 0.5, 0.34, 0.26, 0.48, 0.5, 0.36, 0.2, 0.15, 0.14, 0.13, 0.12, 0.12, 0.11, 0.11, 0.1, 0.1, 0.09, 0.09,
  0.08, 0.08, 0.07, 0.05, 0.04, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03, 0.03,
];

export const splitStudy = [
  { name: "Subject isolation", how: "last 20% of the participants held out for testing", acc: 92.44, sd: 0.97, main: true },
  { name: "Random split", how: "windows shuffled; the same person can be in training and test", acc: 89.06, sd: 0.4 },
];

export const svmComparison = { svm: 75.95, fewshot: 89.4, svmF1: "≈ 0.76", fewF1: "≈ 0.89" };
// SVM confusion matrix on the test windows: rows true (rest, workload)
export const svmMatrix = [
  [257, 113],
  [58, 283],
];
