import { Component, signal, computed, HostListener, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { KeyBinding, NoteEvent } from './services/types';
import { StreamChartComponent } from './components/stream-chart.component';
import { BpmChartComponent, BpmPoint } from './components/bpm-chart.component';

type AppState = 'setup' | 'active';
type InputMode = 'physical' | 'touch';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, StreamChartComponent, BpmChartComponent],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnDestroy {
  // State
  appState = signal<AppState>('setup');
  setupStep = signal<'mode-select' | 'binding'>('mode-select');
  inputMode = signal<InputMode>('physical');

  bindingState = signal<0 | 1 | 2>(0); // 0 = none, 1 = binding key 1, 2 = binding key 2

  // Configuration
  key1 = signal<KeyBinding | null>(null);
  key2 = signal<KeyBinding | null>(null);

  // Live Status
  isKey1Pressed = signal(false);
  isKey2Pressed = signal(false);

  // Session Data
  events = signal<NoteEvent[]>([]);
  totalHits = computed(() => this.events().length);
  errors = computed(() => this.events().filter(e => e.isError).length);

  // Metrics
  startTime = 0;

  // BPM Calculation
  bpm = computed(() => {
    const evs = this.events();
    if (evs.length < 5) return 0;

    // Look at last 20 events
    const subset = evs.slice(-20);
    if (subset.length < 2) return 0;

    const start = subset[0].startTime;
    const end = subset[subset.length - 1].startTime;
    const durationSeconds = (end - start) / 1000;

    if (durationSeconds === 0) return 0;

    const hits = subset.length;
    // Standard stream is 1/4 notes.
    const rawBpm = (hits / 4) / (durationSeconds / 60);
    return Math.min(999, rawBpm);
  });

  peakBpm = signal(0);

  // BPM History for Chart
  bpmHistory = computed<BpmPoint[]>(() => {
    const evs = this.events();
    const history: BpmPoint[] = [];

    for (let i = 0; i < evs.length; i++) {
        // Window of max 20 events
        const subsetStart = Math.max(0, i - 19);
        const subset = evs.slice(subsetStart, i + 1);

        if (subset.length < 5) {
             history.push({ time: evs[i].startTime, bpm: 0 });
             continue;
        }

        const start = subset[0].startTime;
        const end = subset[subset.length - 1].startTime;
        const durationSec = (end - start) / 1000;

        if (durationSec <= 0) {
            history.push({ time: evs[i].startTime, bpm: 0 });
            continue;
        }

        const hits = subset.length;
        // 1/4 notes BPM
        const val = (hits / 4) / (durationSec / 60);
        history.push({ time: evs[i].startTime, bpm: Math.min(999, val) });
    }

    return history;
  });

  // Stability Stats
  avgGapLR = computed(() => {
    // Gap when transitioning from Left (1) to Right (2)
    const valid = this.events().filter((e, i, arr) =>
      e.keyId === 2 && i > 0 && arr[i-1].keyId === 1 && e.gapFromPrevious !== undefined
    );
    if (valid.length === 0) return 0;
    return valid.reduce((acc, curr) => acc + (curr.gapFromPrevious || 0), 0) / valid.length;
  });

  avgGapRL = computed(() => {
    // Gap when transitioning from Right (2) to Left (1)
    const valid = this.events().filter((e, i, arr) =>
      e.keyId === 1 && i > 0 && arr[i-1].keyId === 2 && e.gapFromPrevious !== undefined
    );
    if (valid.length === 0) return 0;
    return valid.reduce((acc, curr) => acc + (curr.gapFromPrevious || 0), 0) / valid.length;
  });

  // --- Input Handling (Physical) ---

  @HostListener('window:keydown', ['$event'])
  handleKeyDown(event: KeyboardEvent) {
    if (event.repeat) return;

    // Binding Mode
    if (this.appState() === 'setup' && this.setupStep() === 'binding') {
      this.handleBindingInput('keyboard', event.code, event.key);
      return;
    }

    // Active Mode (Physical only)
    if (this.appState() === 'active' && this.inputMode() === 'physical') {
      const k1 = this.key1();
      const k2 = this.key2();

      if (k1?.source === 'keyboard' && k1.code === event.code) {
        this.processInput(1);
        event.preventDefault();
      } else if (k2?.source === 'keyboard' && k2.code === event.code) {
        this.processInput(2);
        event.preventDefault();
      }
    }
  }

  @HostListener('window:keyup', ['$event'])
  handleKeyUp(event: KeyboardEvent) {
    if (this.appState() === 'active' && this.inputMode() === 'physical') {
      const k1 = this.key1();
      const k2 = this.key2();

      if (k1?.source === 'keyboard' && k1.code === event.code) {
        this.releaseInput(1);
      } else if (k2?.source === 'keyboard' && k2.code === event.code) {
        this.releaseInput(2);
      }
    }
  }

  @HostListener('window:mousedown', ['$event'])
  handleMouseDown(event: MouseEvent) {
    if (this.appState() === 'setup' && this.setupStep() === 'binding') {
      this.handleBindingInput('mouse', event.button, `Mouse ${event.button}`);
      if (event.button === 2) event.preventDefault();
      return;
    }

    if (this.appState() === 'active' && this.inputMode() === 'physical') {
       const k1 = this.key1();
       const k2 = this.key2();

       if (k1?.source === 'mouse' && k1.code === event.button) {
         this.processInput(1);
         if(event.button !== 0) event.preventDefault();
       } else if (k2?.source === 'mouse' && k2.code === event.button) {
         this.processInput(2);
         if(event.button !== 0) event.preventDefault();
       }
    }
  }

  @HostListener('window:mouseup', ['$event'])
  handleMouseUp(event: MouseEvent) {
    if (this.appState() === 'active' && this.inputMode() === 'physical') {
       const k1 = this.key1();
       const k2 = this.key2();
       if (k1?.source === 'mouse' && k1.code === event.button) {
         this.releaseInput(1);
       } else if (k2?.source === 'mouse' && k2.code === event.button) {
         this.releaseInput(2);
       }
    }
  }

  @HostListener('window:contextmenu', ['$event'])
  disableContext(event: Event) {
    // Disable context menu if we are in touch mode (using visualizers) or if Mouse Right is bound
    if (this.inputMode() === 'touch') {
      event.preventDefault();
      return;
    }
    const k1 = this.key1();
    const k2 = this.key2();
    if ((k1?.source === 'mouse' && k1.code === 2) || (k2?.source === 'mouse' && k2.code === 2)) {
      event.preventDefault();
    }
  }

  // --- Touch/Pointer Mode Handlers ---

  handlePointerDown(event: PointerEvent, keyId: 1 | 2) {
    if (this.appState() !== 'active' || this.inputMode() !== 'touch') return;

    // Prevent default to stop scrolling/mouse emulation
    event.preventDefault();

    // Capture pointer to ensure we get the up event even if finger moves off
    (event.target as HTMLElement).setPointerCapture(event.pointerId);

    this.processInput(keyId);
  }

  handlePointerUp(event: PointerEvent, keyId: 1 | 2) {
    if (this.appState() !== 'active' || this.inputMode() !== 'touch') return;

    event.preventDefault();
    (event.target as HTMLElement).releasePointerCapture(event.pointerId);

    this.releaseInput(keyId);
  }

  // --- Setup Logic ---

  chooseMode(mode: InputMode) {
    this.inputMode.set(mode);
    if (mode === 'physical') {
      this.setupStep.set('binding');
    } else {
      // Direct start for touch
      this.finishSetup();
    }
  }

  backToModeSelect() {
    this.setupStep.set('mode-select');
    this.inputMode.set('physical');
    this.key1.set(null);
    this.key2.set(null);
  }

  startBinding(keyId: 1 | 2) {
    this.bindingState.set(keyId);
  }

  preventKeyNav(e: KeyboardEvent) {
    if (this.bindingState() !== 0) {
      e.preventDefault();
    }
  }

  handleBindingInput(source: 'keyboard'|'mouse', code: string|number, display: string) {
    const state = this.bindingState();
    if (state === 0) return;

    const binding: KeyBinding = { source, code, display };

    if (state === 1) {
      this.key1.set(binding);
      if (!this.key2()) {
        setTimeout(() => this.bindingState.set(2), 200);
      } else {
        this.bindingState.set(0);
      }
    } else {
      this.key2.set(binding);
      this.bindingState.set(0);
    }
  }

  finishSetup() {
    this.appState.set('active');
    this.resetSession();
  }

  reconfigureKeys() {
    this.appState.set('setup');
    this.setupStep.set('mode-select');
    this.events.set([]);
  }

  // --- Core Game Logic ---

  private lastReleaseTime: number | null = null;
  private activeNotes: Map<1|2, number> = new Map();

  processInput(keyId: 1 | 2) {
    const now = Date.now();

    if (keyId === 1) this.isKey1Pressed.set(true);
    else this.isKey2Pressed.set(true);

    if (this.activeNotes.has(keyId)) return;
    this.activeNotes.set(keyId, now);

    const prevEvents = this.events();

    if (prevEvents.length === 0) {
      this.startTime = now;
      this.lastReleaseTime = null;
      this.events.update(evs => [...evs, {
        id: 0,
        keyId,
        startTime: now,
        isError: false,
        gapFromPrevious: 0
      }]);
      return;
    }

    const lastEvent = prevEvents[prevEvents.length - 1];
    const isError = lastEvent.keyId === keyId;

    this.events.update(evs => [...evs, {
      id: evs.length,
      keyId,
      startTime: now,
      isError,
      gapFromPrevious: this.lastReleaseTime ? (now - this.lastReleaseTime) : 0
    }]);

    const currentBpm = this.bpm();
    if (currentBpm > this.peakBpm()) {
      this.peakBpm.set(Math.round(currentBpm));
    }
  }

  releaseInput(keyId: 1 | 2) {
    const now = Date.now();

    if (keyId === 1) this.isKey1Pressed.set(false);
    else this.isKey2Pressed.set(false);

    this.activeNotes.delete(keyId);
    this.lastReleaseTime = now;

    this.events.update(evs => {
      const newEvs = [...evs];
      for (let i = newEvs.length - 1; i >= 0; i--) {
        if (newEvs[i].keyId === keyId && newEvs[i].endTime === undefined) {
          newEvs[i] = { ...newEvs[i], endTime: now };

          if (i + 1 < newEvs.length) {
            newEvs[i+1] = {
              ...newEvs[i+1],
              gapFromPrevious: newEvs[i+1].startTime - now
            };
          }
          break;
        }
      }
      return newEvs;
    });
  }

  resetSession() {
    this.events.set([]);
    this.peakBpm.set(0);
    this.lastReleaseTime = null;
    this.activeNotes.clear();
  }

  // --- Helpers ---

  getSlowerHand(): string {
    const lr = this.avgGapLR();
    const rl = this.avgGapRL();
    if (Math.abs(lr - rl) < 5) return 'Balanced';
    return lr > rl ? '右手 (Right)' : '左手 (Left)';
  }

  getBalanceDiff() {
    return Math.abs(this.avgGapLR() - this.avgGapRL());
  }

  getGapBarWidth(gap: number): string {
    const pct = Math.min(100, Math.max(0, (gap / 150) * 100));
    return `${pct}%`;
  }

  ngOnDestroy() {
    // Clean up if needed
  }
}
