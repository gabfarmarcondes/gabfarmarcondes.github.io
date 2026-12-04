// Content of the thesis page (Cross-Dataset Sleep Staging).
// Numbers come from the repository README (Results, TCC 1).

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
      "Bipolar derivation along the midline, from the forehead to the top of the head. Being close to the eyes, it also picks up eye movements and frontal slow waves.",
  },
  {
    id: "c3-m2",
    name: "C3–M2",
    electrodes: ["C3", "M2"],
    color: "#f5c76b",
    datasets: [
      { name: "ISRUC-Sleep", detail: "Subgroup I · 200 Hz · C3–A2 or C3–M2" },
      { name: "HMC", detail: "256 Hz" },
    ],
    text:
      "Left central electrode referenced to the opposite mastoid. One of the central derivations of the AASM montage, where sleep spindles, a hallmark of N2, show up clearly.",
  },
];

export const electrodeInfo: Record<ElectrodeName, { place: string; channel: string }> = {
  Fpz: { place: "Frontal pole, on the midline, just above the nose.", channel: "fpz-cz" },
  Cz: { place: "Vertex, the top of the head.", channel: "fpz-cz" },
  C3: { place: "Left central region, over the sensorimotor cortex.", channel: "c3-m2" },
  M2: { place: "Right mastoid, the bone behind the ear (A2 is the earlobe next to it). A reference: it records little brain activity of its own.", channel: "c3-m2" },
};

// dataset → channel colour, used to tag datasets in the tables
export const datasetColor: Record<string, string> = {
  "Sleep-EDF": "#8fd3ff",
  ISRUC: "#f5c76b",
  HMC: "#f5c76b",
};

export const datasetsTable = [
  { name: "Sleep-EDF Expanded (SC)", short: "Sleep-EDF", source: "PhysioNet", channel: "Fpz–Cz", rate: "100 Hz", subjects: "20 subjects · 39 nights", labels: "R&K → AASM" },
  { name: "ISRUC-Sleep, Subgroup I", short: "ISRUC", source: "Univ. of Coimbra", channel: "C3–A2 / C3–M2", rate: "200 Hz", subjects: "20 subjects · 20 nights", labels: "AASM" },
  { name: "HMC", short: "HMC", source: "PhysioNet", channel: "C3–M2", rate: "256 Hz", subjects: "20 subjects · 20 nights", labels: "AASM" },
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
