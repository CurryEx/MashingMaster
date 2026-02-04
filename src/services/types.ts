export type InputSource = 'keyboard' | 'mouse';

export interface KeyBinding {
  source: InputSource;
  code: string | number; // Key code string or Mouse button index
  display: string;
}

export interface NoteEvent {
  id: number;
  keyId: 1 | 2; // 1 = Left/Key1, 2 = Right/Key2
  startTime: number;
  endTime?: number;
  gapFromPrevious?: number; // Time since previous release
  isError: boolean; // True if alternating order failed
}

export interface StreamStats {
  totalHits: number;
  errors: number;
  maxCombo: number;
  currentCombo: number;
  bpm: number;
  avgGapLR: number; // Left -> Right gap
  avgGapRL: number; // Right -> Left gap
  unstableRate: number; // Standard deviation of gaps
}