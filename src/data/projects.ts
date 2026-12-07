// Single source of truth for the projects shown on the site.
// - organs: which organs of the body light up for this project
// - signals: physiological signals the project uses
// - repo: GitHub URL (leave undefined while the project has no public repo)
// - status: "live" (done / demo available), "wip" (in development) or "idea" (no code yet)
// - category: "signals" (physiological signals) or "other"

export type OrganKey = "brain" | "eyes" | "muscles" | "heart" | "lungs";

export interface Project {
  slug: string;
  title: string;
  short: string;
  organs: OrganKey[];
  signals: string[];
  stack: string[];
  repo?: string;
  status: "live" | "wip" | "idea";
  category: "signals" | "other";
}

export const projects: Project[] = [
  {
    slug: "cross-dataset-sleep-staging",
    title: "Cross-Dataset Sleep Staging",
    short:
      "Benchmark of unsupervised domain adaptation for sleep staging from single-channel EEG across Sleep-EDF, ISRUC and HMC. Undergraduate thesis.",
    organs: ["brain"],
    signals: ["EEG"],
    stack: ["PyTorch", "MNE", "DANN", "TinySleepNet"],
    repo: "https://github.com/gabfarmarcondes/cross-dataset-sleep-staging",
    status: "wip",
    category: "signals",
  },
  {
    slug: "isruc-sleep-staging",
    title: "Sleep Staging on ISRUC-Sleep III",
    short:
      "Five-stage sleep classification from one EEG channel with 15 time and frequency features. Best: SVM, 71.8% macro-F1 leaving one subject out; a 20-member voting ensemble did not beat it.",
    organs: ["brain"],
    signals: ["EEG"],
    stack: ["scikit-learn", "SciPy", "MNE"],
    repo: "https://github.com/gabfarmarcondes/Automatic-Classification-Sleep-Stage-ISRUC-SLEEP_III",
    status: "live",
    category: "signals",
  },
  {
    slug: "motor-imagery-bci",
    title: "Motor Imagery BCI",
    short:
      "4-class motor imagery decoding on BCI Competition IV 2a (CSP+LDA and EEGNet), driving a 2D grid game with replayed EEG trials.",
    organs: ["brain"],
    signals: ["EEG"],
    stack: ["PyTorch", "MNE", "EEGNet", "PyGame"],
    repo: "https://github.com/gabfarmarcondes/Motor-Imagery-BCI",
    status: "live",
    category: "signals",
  },
  {
    slug: "burnout-eeg",
    title: "Detecting Burnout via EEG",
    short:
      "Subject-independent mental workload detection on the STEW dataset with few-shot learning and an explainability layer that renders a brain heatmap.",
    organs: ["brain"],
    signals: ["EEG"],
    stack: ["PyTorch", "FastAPI", "XAI"],
    repo: "https://github.com/gabfarmarcondes/Detecting-Burnout-via-EEG",
    status: "live",
    category: "signals",
  },
  {
    slug: "ecg-age",
    title: "ECG-age",
    short:
      "Deep learning estimate of electrocardiographic age from 12-lead ECG (PTB-XL), externally tested on CODE-15%. The age gap as a cardiovascular ageing marker.",
    organs: ["heart"],
    signals: ["ECG"],
    stack: ["PyTorch"],
    status: "idea",
    category: "signals",
  },
  {
    slug: "ecg-arrhythmia",
    title: "ECG Arrhythmia Classification",
    short:
      "Heartbeat classification into the 5 AAMI classes on MIT-BIH using pretrained CNN descriptors and an SVM, with Grad-CAM and t-SNE.",
    organs: ["heart"],
    signals: ["ECG"],
    stack: ["ResNet18", "scikit-learn"],
    status: "idea",
    category: "signals",
  },
  {
    slug: "polysomnography",
    title: "Polysomnography Pre-Report",
    short:
      "Multi-agent AI that reads a full polysomnography (EEG, EOG, EMG, ECG, respiration) and drafts a pre-report for technician review.",
    organs: ["brain", "eyes", "muscles", "heart", "lungs"],
    signals: ["EEG", "EOG", "EMG", "ECG", "Resp"],
    stack: ["PhysioNet 2018", "Agents"],
    status: "idea",
    category: "signals",
  },
  {
    slug: "coffee-roast",
    title: "Coffee Roast Classification",
    short:
      "What does a roast-level classifier actually learn from coffee bean images: the bean, or shortcuts like background and shape?",
    organs: [],
    signals: [],
    stack: ["PyTorch", "scikit-learn"],
    repo: "https://github.com/gabfarmarcondes/Classificacao-Torra-Cafe",
    status: "live",
    category: "other",
  },
  {
    slug: "wind-capacity-factor",
    title: "Wind Capacity Factor (ONS)",
    short:
      "Explaining and forecasting next-day wind capacity factor in Northeast Brazil with ONS data, against a persistence baseline.",
    organs: [],
    signals: [],
    stack: ["pandas", "DuckDB SQL", "scikit-learn", "LightGBM"],
    repo: "https://github.com/gabfarmarcondes/Fator-de-Capacidade-Eolico-ONS",
    status: "live",
    category: "other",
  },
];

export const statusLabel: Record<Project["status"], string> = { live: "ready", wip: "in progress", idea: "idea" };

export const organInfo: Record<OrganKey, { label: string; signal: string; color: string }> = {
  brain: { label: "Brain", signal: "EEG", color: "#ff8fb4" },
  eyes: { label: "Eyes", signal: "EOG", color: "#8fd3ff" },
  muscles: { label: "Muscles", signal: "EMG", color: "#e5654c" },
  heart: { label: "Heart", signal: "ECG", color: "#ff2d3f" },
  lungs: { label: "Lungs", signal: "Respiration", color: "#f5b08c" },
};
