// Content of the thesis page (Cross-Dataset Sleep Staging).
// Numbers and wording follow the TCC 1 text and the repository README.

export type ElectrodeName = "Fpz" | "Cz" | "C3" | "M2";

export interface Channel {
  id: string;
  name: string;
  electrodes: [ElectrodeName, ElectrodeName];
  color: string;
  datasets: { name: string; detail: string }[];
  text: string;
}

export const channels: Channel[] = [
  {
    id: "fpz-cz",
    name: "Fpz–Cz",
    electrodes: ["Fpz", "Cz"],
    color: "#8fd3ff",
    datasets: [{ name: "Sleep-EDF Expanded", detail: "Sleep Cassette · 100 Hz" }],
    text:
      "Sleep-EDF has no central lead and its hypnograms were scored from Fpz–Cz and Pz–Oz, so this channel is imposed by the data. A frontal position, where the AASM looks for K-complexes; it carries more power below 2 Hz than C3.",
  },
  {
    id: "c3-m2",
    name: "C3–M2",
    electrodes: ["C3", "M2"],
    color: "#f5c76b",
    datasets: [
      { name: "ISRUC-Sleep", detail: "Subgroup I · 200 Hz · as C3–A2" },
      { name: "HMC", detail: "256 Hz" },
    ],
    text:
      "Left central electrode against a reference on the opposite side. The AASM recommends a central electrode to detect sleep spindles, the marker of N2. In ISRUC, 7 of the 20 recordings are labelled C3–M2.",
  },
];

export const electrodeInfo: Record<ElectrodeName, { place: string; channel: string }> = {
  Fpz: { place: "Frontal pole, on the midline, just above the nose.", channel: "fpz-cz" },
  Cz: { place: "Vertex, the top of the head.", channel: "fpz-cz" },
  C3: { place: "Left central region.", channel: "c3-m2" },
  M2: { place: "Right mastoid (M2) or earlobe (A2): a quiet reference with little brain activity. The two give very similar signals.", channel: "c3-m2" },
};

// dataset → channel colour, used to tag datasets in the tables
export const datasetColor: Record<string, string> = {
  "Sleep-EDF": "#8fd3ff",
  ISRUC: "#f5c76b",
  HMC: "#f5c76b",
};

export const datasetsTable = [
  { name: "Sleep-EDF Expanded (SC)", short: "Sleep-EDF", source: "Netherlands · 1987–1991", population: "Healthy", channel: "Fpz–Cz", rate: "100 Hz", subjects: "20 subjects · 39 nights", labels: "R&K → AASM · 1 scorer" },
  { name: "ISRUC-Sleep, Subgroup I", short: "ISRUC", source: "Portugal · 2009–2013", population: "Clinical", channel: "C3–A2", rate: "200 Hz", subjects: "20 subjects · 20 nights", labels: "AASM · 2 scorers" },
  { name: "HMC", short: "HMC", source: "Netherlands · 2018", population: "Clinical", channel: "C3–M2", rate: "256 Hz", subjects: "20 subjects · 20 nights", labels: "AASM · 1 scorer" },
];

// Experiment A: TinySleepNet within Sleep-EDF-20
export const expA = [
  { model: "CNN", acc: "80.9", f1: "74.0", sd: "0.4", kappa: "0.738" },
  { model: "CNN + LSTM", acc: "83.8", f1: "78.4", sd: "0.7", kappa: "0.777", best: true },
  { model: "CNN + LSTM, no data augmentation", acc: "83.5", f1: "78.2", sd: "0.5", kappa: "0.774" },
  { model: "TinySleepNet (paper)", acc: "85.4", f1: "80.5", sd: "", kappa: "0.80", reference: true },
];

// Experiment B: cross-dataset without adaptation (macro-F1)
export const expB = [
  { from: "Sleep-EDF", to: "ISRUC", ref: "68.7", refSd: "2.2", cross: "62.8", crossSd: "0.8", diff: -5.9 },
  { from: "Sleep-EDF", to: "HMC", ref: "69.8", refSd: "6.9", cross: "61.9", crossSd: "1.3", diff: -7.9 },
  { from: "ISRUC", to: "Sleep-EDF", ref: "77.9", refSd: "0.5", cross: "64.0", crossSd: "1.2", diff: -13.9 },
  { from: "HMC", to: "Sleep-EDF", ref: "77.9", refSd: "0.5", cross: "59.5", crossSd: "1.8", diff: -18.4 },
  { from: "ISRUC", to: "HMC", ref: "69.8", refSd: "6.9", cross: "73.7", crossSd: "0.1", diff: 3.9 },
  { from: "HMC", to: "ISRUC", ref: "68.7", refSd: "2.2", cross: "69.0", crossSd: "2.4", diff: 0.3 },
];

// Experiment C: band-pass filter ablation (macro-F1)
export const expC = [
  { scenario: "Sleep-EDF, within", from: "Sleep-EDF", to: "", filtered: "78.4", fSd: "0.7", raw: "77.8", rSd: "0.2", diff: 0.6, diffSd: "" },
  { scenario: "Sleep-EDF → ISRUC", from: "Sleep-EDF", to: "ISRUC", filtered: "62.8", fSd: "0.8", raw: "58.9", rSd: "4.2", diff: 3.9, diffSd: "4.9" },
  { scenario: "Sleep-EDF → HMC", from: "Sleep-EDF", to: "HMC", filtered: "61.9", fSd: "1.3", raw: "53.4", rSd: "6.2", diff: 8.5, diffSd: "6.3" },
];

// Experiment B confusion matrices (row-normalised, % of the true stage).
// Rows of the grid: training dataset; columns: test dataset.
export const STAGES = ["W", "N1", "N2", "N3", "REM"];
export const confusionGrid: { from: string; to: string; f1: string; m: number[][] }[][] = [
  [
    { from: "Sleep-EDF", to: "Sleep-EDF", f1: "77.9", m: [[83, 11, 3, 1, 2], [14, 48, 26, 0, 13], [0, 2, 90, 4, 3], [0, 0, 14, 86, 0], [1, 6, 13, 0, 80]] },
    { from: "Sleep-EDF", to: "ISRUC", f1: "62.8", m: [[90, 3, 6, 0, 1], [44, 20, 30, 0, 6], [14, 7, 71, 2, 6], [8, 0, 26, 64, 1], [6, 10, 20, 0, 63]] },
    { from: "Sleep-EDF", to: "HMC", f1: "61.9", m: [[88, 10, 2, 0, 0], [48, 32, 16, 1, 3], [17, 5, 73, 3, 2], [17, 0, 33, 50, 0], [3, 15, 18, 0, 64]] },
  ],
  [
    { from: "ISRUC", to: "Sleep-EDF", f1: "64.0", m: [[51, 13, 8, 11, 17], [14, 37, 12, 2, 36], [1, 5, 69, 19, 7], [0, 0, 1, 99, 0], [0, 6, 7, 0, 86]] },
    { from: "ISRUC", to: "ISRUC", f1: "68.7", m: [[86, 6, 3, 0, 4], [21, 44, 19, 1, 15], [4, 8, 62, 5, 21], [0, 0, 18, 79, 2], [4, 5, 13, 0, 77]] },
    { from: "ISRUC", to: "HMC", f1: "73.7", m: [[94, 6, 0, 0, 0], [29, 49, 14, 1, 7], [2, 14, 70, 9, 5], [0, 0, 17, 82, 0], [1, 11, 6, 0, 81]] },
  ],
  [
    { from: "HMC", to: "Sleep-EDF", f1: "59.5", m: [[30, 20, 30, 14, 7], [11, 39, 25, 1, 23], [0, 3, 68, 20, 9], [0, 0, 1, 99, 0], [0, 3, 9, 0, 88]] },
    { from: "HMC", to: "ISRUC", f1: "69.0", m: [[73, 21, 6, 0, 1], [13, 39, 36, 0, 12], [4, 4, 74, 5, 13], [0, 0, 15, 84, 1], [1, 6, 15, 0, 79]] },
    { from: "HMC", to: "HMC", f1: "69.8", m: [[79, 17, 2, 0, 2], [19, 42, 28, 0, 12], [2, 11, 75, 4, 9], [1, 0, 27, 71, 0], [1, 12, 6, 0, 82]] },
  ],
];
