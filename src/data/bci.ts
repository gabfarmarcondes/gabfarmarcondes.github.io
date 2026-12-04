// Content of the Motor Imagery BCI page. Numbers from results/*.csv in the
// repository (same values as its README).

export type RegionKey = "eeg" | "eog" | "lhand" | "rhand" | "feet" | "tongue";

export const regionInfo: Record<RegionKey, { label: string; tag: string; color: string; text: string; arrow?: string }> = {
  eeg: {
    label: "EEG",
    tag: "22 channels · 250 Hz",
    color: "#ff8fb4",
    text: "Electrodes on the 10-20 system, concentrated around the motor cortex. Imagining a movement changes the mu and beta rhythms there; CSP and EEGNet learn spatial filters to pick that up.",
  },
  eog: {
    label: "EOG",
    tag: "3 channels · recorded, not used",
    color: "#8fd3ff",
    text: "Recorded with the EEG to track eye movements. The models ignore them: only the EEG channels are filtered and epoched, and trials the dataset marks as artifacts (code 1023) are dropped.",
  },
  lhand: {
    label: "Left hand",
    tag: "class 1 · moves left",
    color: "#f5c76b",
    arrow: "←",
    text: "The subject imagines moving the left hand. When the model decodes this class, the player moves one cell to the left.",
  },
  rhand: {
    label: "Right hand",
    tag: "class 2 · moves right",
    color: "#f5c76b",
    arrow: "→",
    text: "The subject imagines moving the right hand. Decoded, it moves the player one cell to the right.",
  },
  feet: {
    label: "Both feet",
    tag: "class 3 · moves down",
    color: "#f5c76b",
    arrow: "↓",
    text: "The subject imagines moving both feet. Decoded, it moves the player one cell down.",
  },
  tongue: {
    label: "Tongue",
    tag: "class 4 · moves up",
    color: "#f5c76b",
    arrow: "↑",
    text: "The subject imagines moving the tongue. Decoded, it moves the player one cell up.",
  },
};

export const perSubject = [
  { s: 1, csp: 69.8, cspSd: 4.5, eeg: 67.5, eegSd: 7.3, diff: -2.3, win: "", final: 71.1 },
  { s: 2, csp: 54.1, cspSd: 6.4, eeg: 49.5, eegSd: 8.2, diff: -4.5, win: "", final: 55.0 },
  { s: 3, csp: 66.3, cspSd: 5.3, eeg: 70.2, eegSd: 12.9, diff: 3.9, win: "", final: 68.1 },
  { s: 4, csp: 43.2, cspSd: 4.6, eeg: 47.3, eegSd: 5.9, diff: 4.1, win: "", final: 51.2 },
  { s: 5, csp: 33.6, cspSd: 4.3, eeg: 41.4, eegSd: 5.5, diff: 7.8, win: "EEGNet", final: 43.5 },
  { s: 6, csp: 38.2, cspSd: 10.1, eeg: 41.4, eegSd: 4.5, diff: 3.2, win: "", final: 55.2 },
  { s: 7, csp: 66.9, cspSd: 6.2, eeg: 45.1, eegSd: 7.3, diff: -21.8, win: "CSP+LDA", final: 58.3 },
  { s: 8, csp: 65.8, cspSd: 6.7, eeg: 69.1, eegSd: 11.9, diff: 3.3, win: "", final: 68.9 },
  { s: 9, csp: 59.0, cspSd: 5.5, eeg: 73.6, eegSd: 10.3, diff: 14.6, win: "EEGNet", final: 66.7 },
];
export const means = { csp: 55.2, eeg: 56.1, final: 59.8 };

// accuracy used by the background snake: subject 8's held-out run
export const SNAKE_ACCURACY = 0.689;
