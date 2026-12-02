// Procedural Web Audio API Sound Synthesizer for MotionParty
// Zero external audio files required.

export class ArcadeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isEnabled: boolean = false;

  // Engine oscillators
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  // Drift screech nodes
  private screechSource: AudioBufferSourceNode | null = null;
  private screechGain: GainNode | null = null;
  private screechFilter: BiquadFilterNode | null = null;

  public async init(): Promise<boolean> {
    return this.enable();
  }

  public async enable(): Promise<boolean> {
    if (this.isEnabled && this.ctx?.state === 'running') return true;

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }

      // Master gain & compressor limiter
      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, this.ctx.currentTime);
      compressor.knee.setValueAtTime(30, this.ctx.currentTime);
      compressor.ratio.setValueAtTime(12, this.ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, this.ctx.currentTime);
      compressor.release.setValueAtTime(0.25, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(0.35, this.ctx.currentTime);

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Start continuous engine synthesizer
      this.initEngineSynth();

      // Start continuous drift screech synthesizer (starts muted)
      this.initScreechSynth();

      this.isEnabled = true;
      return true;
    } catch (e) {
      console.warn('AudioContext init failed:', e);
      return false;
    }
  }

  private consoleTone(hz: number, delay: number, duration: number, level: number, wave: OscillatorType, endHz = hz, filter?: AudioNode) {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const start = this.ctx.currentTime + delay;
    const oscillator = this.ctx.createOscillator();
    const envelope = this.ctx.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(hz, start);
    oscillator.frequency.exponentialRampToValueAtTime(endHz, start + duration);
    envelope.gain.setValueAtTime(.0001, start);
    envelope.gain.exponentialRampToValueAtTime(level, start + .005);
    envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(envelope).connect(filter ?? this.masterGain);
    oscillator.start(start);
    oscillator.stop(start + duration);
    oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
  }

  public playConsoleBootChime() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    [261.6,329.6,392,523.2,659.2].forEach((hz,i) => {
      const delay = [0,.095,.21,.28,.45][i];
      this.consoleTone(hz,delay,.12,.34,'sine');
      this.consoleTone(hz*2,delay,.12,.09,'triangle');
    });
    const shimmer = this.ctx.createBiquadFilter();
    shimmer.frequency.setValueAtTime(350,this.ctx.currentTime+.56);
    shimmer.frequency.exponentialRampToValueAtTime(2200,this.ctx.currentTime+1.05);
    shimmer.connect(this.masterGain);
    for (const hz of [261.6,329.6,392,493.9,587.3]) this.consoleTone(hz,.56,.65,.11,'triangle',hz,shimmer);
  }

  private consoleNoise(duration: number, flutter: boolean) {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;
    const source = this.ctx.createBufferSource();
    const buffer = this.ctx.createBuffer(1,Math.ceil(duration*this.ctx.sampleRate),this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i=0;i<data.length;i++) {
      const phase = i/data.length;
      data[i] = (Math.random()*2-1)*(1-phase)*(flutter ? .4+.2*Math.sin(phase*duration*12*Math.PI) : .65);
    }
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = flutter ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(flutter ? 180 : 1800,t);
    if (flutter) {
      filter.frequency.exponentialRampToValueAtTime(850,t+.25);
      filter.frequency.exponentialRampToValueAtTime(220,t+duration);
    }
    source.connect(filter).connect(this.masterGain);
    source.start(t);
    source.onended = () => { source.disconnect(); filter.disconnect(); };
  }
  public playSnapSound() {
    this.consoleNoise(.015,false);
    this.consoleTone(140,.01,.045,.45,'sine',55);
    this.consoleTone(140,.01,.045,.07,'square',55);
  }
  public playParachuteDeploy() { this.consoleNoise(.6,true); }
  public playMenuHoverSound() { this.consoleTone(880,0,.045,.15,'sine'); }
  public playMenuSelectSound() {
    this.consoleTone(520,0,.08,.22,'sine');
    this.consoleTone(1040,.075,.11,.19,'sine');
  }

  private initEngineSynth() {
    if (!this.ctx || !this.masterGain) return;

    // Dual oscillator: saw + triangle for arcade go-kart buzz
    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.setValueAtTime(55, this.ctx.currentTime);

    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.setValueAtTime(110, this.ctx.currentTime);

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(350, this.ctx.currentTime);
    this.engineFilter.Q.setValueAtTime(3, this.ctx.currentTime);

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

    this.engineOsc1.connect(this.engineFilter);
    this.engineOsc2.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);

    this.engineOsc1.start();
    this.engineOsc2.start();
  }

  private initScreechSynth() {
    if (!this.ctx || !this.masterGain) return;

    // 2-second looped white noise buffer
    const bufferSize = this.ctx.sampleRate * 2;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }

    this.screechSource = this.ctx.createBufferSource();
    this.screechSource.buffer = noiseBuffer;
    this.screechSource.loop = true;

    this.screechFilter = this.ctx.createBiquadFilter();
    this.screechFilter.type = 'bandpass';
    this.screechFilter.frequency.setValueAtTime(1200, this.ctx.currentTime);
    this.screechFilter.Q.setValueAtTime(4.0, this.ctx.currentTime);

    this.screechGain = this.ctx.createGain();
    this.screechGain.gain.setValueAtTime(0.0001, this.ctx.currentTime); // silent initially

    this.screechSource.connect(this.screechFilter);
    this.screechFilter.connect(this.screechGain);
    this.screechGain.connect(this.masterGain);

    this.screechSource.start();
  }

  /**
   * Updates dynamic continuous sounds based on the primary/leader kart state.
   * @param speed normalized speed 0.0 to 1.0 (or higher with boost)
   * @param isDrifting boolean whether kart is actively drifting
   * @param driftCharge 0.0 to 1.0 drift charge
   */
  public updateAudio(speed: number, isDrifting: boolean, driftCharge: number) {
    if (!this.isEnabled || !this.ctx) return;
    const t = this.ctx.currentTime;

    this.engineGain?.gain.setTargetAtTime(.2, t, .06);
    // Modulate engine pitch and filter cutoff
    if (this.engineOsc1 && this.engineOsc2 && this.engineFilter) {
      const baseFreq = 50 + speed * 160;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, t, 0.05);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.5, t, 0.05);
      this.engineFilter.frequency.setTargetAtTime(250 + speed * 750, t, 0.08);
    }

    // Modulate drift screech
    if (this.screechGain && this.screechFilter) {
      if (isDrifting && speed > 0.15) {
        const targetGain = 0.18 + driftCharge * 0.12;
        this.screechGain.gain.setTargetAtTime(targetGain, t, 0.06);
        // Screech pitch rises as drift spark level charges up
        const targetFreq = 1000 + driftCharge * 600;
        this.screechFilter.frequency.setTargetAtTime(targetFreq, t, 0.06);
      } else {
        this.screechGain.gain.setTargetAtTime(0.0001, t, 0.08);
      }
    }
  }

  /**
   * Plays a turbo speed boost whoosh sound on drift release or boost pad
   */
  public playBoostSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(780, t + 0.35);

    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.42);
  }

  /**
   * Plays a synced arcade countdown tone (3, 2, 1, GO!)
   */
  public playCountdownTone(isGo: boolean) {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    if (!isGo) {
      // 3, 2, 1 tone: punchy low arcade square/triangle ping
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, t); // A4
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.18);

      gain.gain.setValueAtTime(0.28, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      osc.stop(t + 0.25);
    } else {
      // GO! tone: triumphant major chord burst
      const freqs = [587.33, 739.99, 880.0]; // D5, F#5, A5
      freqs.forEach((freq) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();

        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);

        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1800, t);

        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.masterGain!);

        osc.start(t);
        osc.stop(t + 0.7);
      });
    }
  }

  /**
   * Plays a cheerful chime on lap advance (or final lap alarm)
   */
  public playLapChime(isFinalLap: boolean) {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    if (isFinalLap) {
      // Dramatic rising final lap warning fanfare
      const freqs = [523.25, 659.25, 783.99, 1046.5];
      freqs.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + idx * 0.08);

        gain.gain.setValueAtTime(0.25, t + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.08 + 0.3);

        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.start(t + idx * 0.08);
        osc.stop(t + idx * 0.08 + 0.35);
      });
    } else {
      // Standard lap complete ping
      const freqs = [659.25, 880.0]; // E5 -> A5
      freqs.forEach((freq, idx) => {
        const osc = this.ctx!.createOscillator();
        const gain = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, t + idx * 0.1);

        gain.gain.setValueAtTime(0.25, t + idx * 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.1 + 0.3);

        osc.connect(gain);
        gain.connect(this.masterGain!);

        osc.start(t + idx * 0.1);
        osc.stop(t + idx * 0.1 + 0.35);
      });
    }
  }

  /**
   * Plays triumphant podium victory fanfare
   */
  public playPodiumFanfare() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    // Victory fanfare arpeggio: C5 -> E5 -> G5 -> C6 -> E6
    const freqs = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    freqs.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.12);

      gain.gain.setValueAtTime(0.24, t + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.12 + 0.5);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(t + idx * 0.12);
      osc.stop(t + idx * 0.12 + 0.55);
    });
  }

  /**
   * Plays a punchy arcade bump / collision thud
   */
  public playBumpSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.16);
  }

  /**
   * Plays a cheerful mystery item box pickup chime
   */
  public playItemPickupSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const freqs = [587.33, 739.99, 880.0, 1174.66]; // D5 -> F#5 -> A5 -> D6
    freqs.forEach((freq, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + idx * 0.05);

      gain.gain.setValueAtTime(0.2, t + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.05 + 0.2);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(t + idx * 0.05);
      osc.stop(t + idx * 0.05 + 0.22);
    });
  }

  /**
   * Plays the specific sound for using an item
   */
  public playItemUseSound(type: string | null) {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    if (type === 'mushroom') {
      this.playBoostSound();
    } else if (type === 'shockwave') {
      // Deep resonant shockwave blast
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, t);
      osc.frequency.exponentialRampToValueAtTime(60, t + 0.35);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, t);
      filter.frequency.exponentialRampToValueAtTime(150, t + 0.35);

      gain.gain.setValueAtTime(0.38, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      osc.stop(t + 0.42);
    } else if (type === 'banana') {
      // Comical cartoon drop squeak
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(650, t);
      osc.frequency.exponentialRampToValueAtTime(300, t + 0.15);

      gain.gain.setValueAtTime(0.25, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(t);
      osc.stop(t + 0.2);
    }
  }

  /**
   * Plays comical banana spin-out slip sound
   */
  public playSpinOutSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    // Slide-whistle / slip pitch glide
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(950, t);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.4);

    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.48);
  }

  /**
   * Plays an alert warning beep for wrong-way or stuck auto-recovery
   */
  public playAlertBeep() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(600, t);
    osc.frequency.setValueAtTime(800, t + 0.08);

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.2);
  }

  /**
   * Plays cheerful arcade countdown / join sound
   */
  public playJoinChime() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const freqs = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    freqs.forEach((freq, index) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + index * 0.06);

      gain.gain.setValueAtTime(0.2, t + index * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + index * 0.06 + 0.25);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(t + index * 0.06);
      osc.stop(t + index * 0.06 + 0.28);
    });
  }

  /**
   * Plaza spring trampoline bounce sound ("BOING!")
   */
  public playBoingSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, t);
    osc.frequency.exponentialRampToValueAtTime(650, t + 0.25);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.38);
  }

  /**
   * Plaza wave / emote cheerful 360-spin chirp
   */
  public playEmoteSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const freqs = [587.33, 739.99, 880.0, 1174.66]; // D5, F#5, A5, D6
    freqs.forEach((freq, index) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t + index * 0.045);

      gain.gain.setValueAtTime(0.25, t + index * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, t + index * 0.045 + 0.2);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(t + index * 0.045);
      osc.stop(t + index * 0.045 + 0.22);
    });
  }

  /**
   * Portal 3-second charge tone
   */
  public playPortalChargePing(step: number) {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const baseFreq = 440 + step * 160;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, t);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.28);
  }

  /**
   * Portal launch warp whoosh
   */
  public playPortalLaunchSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(880, t + 0.6);

    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.75);
  }

  /**
   * Plaza soft rubbery bump
   */
  public playPlazaBumpSound() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(180, t);
    osc.frequency.exponentialRampToValueAtTime(90, t + 0.12);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.18);
  }

  // =========================================================================
  // BASS DERBY (MOTION FISHING) SOUND SYNTHESIS
  // =========================================================================

  /**
   * Fishing rod whip cast whoosh
   */
  public playCastWhoosh() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    // Filtered noise swoosh
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.35);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.15);
    filter.frequency.exponentialRampToValueAtTime(400, t + 0.32);
    filter.Q.setValueAtTime(4.0, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, t);
    gain.gain.linearRampToValueAtTime(0.4, t + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    noise.start(t);
    noise.stop(t + 0.35);
  }

  /**
   * Bobber water landing plop
   */
  public playWaterPlop() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    // Liquid sine pitch drop
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(650, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.14);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.18);
  }

  /**
   * Urgent bite alarm beep (Fish strikes bobber!)
   */
  public playBiteAlarm() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    [0, 0.09, 0.18].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(1320, t + offset); // E6

      gain.gain.setValueAtTime(0.28, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.06);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(t + offset);
      osc.stop(t + offset + 0.07);
    });
  }

  /**
   * Rapid reel ratchet click tick
   */
  public playReelTick() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1800, t);
    osc.frequency.exponentialRampToValueAtTime(400, t + 0.025);

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.035);
  }

  /**
   * Fishing line snap twang
   */
  public playLineSnap() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(800, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.22);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + 0.28);
  }

  /**
   * Triumphant fish landing arcade fanfare
   */
  public playCatchFanfare() {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const notes = [
      { f: 523.25, d: 0.1 },  // C5
      { f: 659.25, d: 0.1 },  // E5
      { f: 783.99, d: 0.1 },  // G5
      { f: 1046.5, d: 0.35 }, // C6
    ];

    let curTime = t;
    notes.forEach((n) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(n.f, curTime);

      gain.gain.setValueAtTime(0.3, curTime);
      gain.gain.exponentialRampToValueAtTime(0.001, curTime + n.d);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(curTime);
      osc.stop(curTime + n.d + 0.05);

      curTime += n.d * 0.9;
    });
  }

  /**
   * Acoustic transducer haptic thump/rumble designed to excite mobile phone speaker voice coils
   * as a physical rumble motor (critical for iOS Safari which lacks navigator.vibrate).
   */
  public playTactileThump(intensity: 'light' | 'medium' | 'heavy' = 'medium') {
    if (!this.isEnabled || !this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;

    const baseFreq = intensity === 'heavy' ? 52 : intensity === 'medium' ? 62 : 78;
    const gainVal = intensity === 'heavy' ? 0.95 : intensity === 'medium' ? 0.65 : 0.4;
    const dur = intensity === 'heavy' ? 0.16 : intensity === 'medium' ? 0.11 : 0.07;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(32, t + dur);

    gain.gain.setValueAtTime(gainVal, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(t);
    osc.stop(t + dur + 0.02);

    // If heavy (e.g. fish bite), add a second resonant punch 80ms later
    if (intensity === 'heavy') {
      const t2 = t + 0.09;
      const osc2 = this.ctx.createOscillator();
      const gain2 = this.ctx.createGain();

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(65, t2);
      osc2.frequency.exponentialRampToValueAtTime(36, t2 + 0.12);

      gain2.gain.setValueAtTime(0.9, t2);
      gain2.gain.exponentialRampToValueAtTime(0.001, t2 + 0.12);

      osc2.connect(gain2);
      gain2.connect(this.masterGain);

      osc2.start(t2);
      osc2.stop(t2 + 0.14);
    }
  }

  // --- Sumo Island Audio Synthesis ---

  public playRamBoostSound() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    // Nitrous sweep oscillator
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, t);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.35);

    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.46);

    // Noise burst for nitrous jet hiss
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.3);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1200, t);
    filter.frequency.exponentialRampToValueAtTime(2800, t + 0.28);
    filter.Q.setValueAtTime(3, t);

    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.4, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(t);
  }

  public playMetalCrashSound() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    // Metallic ring tone 1
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'square';
    osc1.frequency.setValueAtTime(190, t);
    osc1.frequency.exponentialRampToValueAtTime(80, t + 0.25);

    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(340, t);
    osc2.frequency.exponentialRampToValueAtTime(110, t + 0.25);

    gain.gain.setValueAtTime(0.6, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.3);
    osc2.stop(t + 0.3);
  }

  public playWaterSplashSound() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.6);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, t);
    filter.frequency.exponentialRampToValueAtTime(220, t + 0.55);
    filter.Q.setValueAtTime(4.0, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.58);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(t);
  }

  public playHazardKlaxon() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    [0, 0.16].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(offset === 0 ? 780 : 620, t + offset);

      gain.gain.setValueAtTime(0.4, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.14);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t + offset);
      osc.stop(t + offset + 0.15);
    });
  }

  public playLureCastSound(power: number = 0.8) {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    const startFreq = 220 + power * 200;
    const peakFreq = 750 + power * 600;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(peakFreq, t + 0.12);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.35);

    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playLureSplashSound() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const bufferSize = Math.floor(this.ctx.sampleRate * 0.3);
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, t);
    filter.frequency.exponentialRampToValueAtTime(300, t + 0.25);
    filter.Q.setValueAtTime(3.0, t);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(t);
  }

  public playFishChasingAlert() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.setValueAtTime(1174, t + 0.08);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playTugOfWarStrain() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.linearRampToValueAtTime(180, t + 0.1);

    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.14);
  }

  public playDirectorSwitchChime() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(1318.51, t); // E6
    osc.frequency.setValueAtTime(1760.0, t + 0.05); // A6

    gain.gain.setValueAtTime(0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playPinballBounce() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(780, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(320, t + 0.22);

    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);
  }

  public playShockwaveBurst() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.35);

    gain.gain.setValueAtTime(0.4, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.4);
  }

  public playMegaMassPickup() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    [220, 277.18, 329.63, 440].forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t + idx * 0.06);

      gain.gain.setValueAtTime(0.25, t + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.06 + 0.35);

      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t + idx * 0.06);
      osc.stop(t + idx * 0.06 + 0.36);
    });
  }

  public playFishEscapeSound() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.exponentialRampToValueAtTime(160, t + 0.28);

    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  /**
   * Metallic grinding reel sound when cranking outside the sweet spot
   */
  public playTensionGrind() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.linearRampToValueAtTime(80, t + 0.08);

    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  /**
   * Harmonious arcade chime when rod tip locks into the green sweet spot
   */
  public playSweetSpotLock() {
    if (!this.ctx || !this.masterGain || !this.isEnabled) return;
    const t = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(587.33, t); // D5
    osc.frequency.setValueAtTime(880, t + 0.05); // A5

    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  public get active(): boolean {
    return this.isEnabled;
  }

  private bowlingSources = new Set<AudioBufferSourceNode>();
  public playArchery(kind:'draw'|'release'|'impact'|'bullseye') {
    if(!this.ctx||!this.masterGain||!this.isEnabled)return;
    if(kind==='bullseye'){this.playLapChime(true);return;}
    const now=this.ctx.currentTime,osc=this.ctx.createOscillator(),gain=this.ctx.createGain();
    const duration=kind==='draw'?.3:kind==='release'?.16:.12;
    osc.type=kind==='impact'?'triangle':'sine';
    osc.frequency.setValueAtTime(kind==='draw'?180:kind==='release'?900:120,now);
    osc.frequency.exponentialRampToValueAtTime(kind==='draw'?340:kind==='release'?160:45,now+duration);
    gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(.12,now+.01);gain.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(gain);gain.connect(this.masterGain);osc.start(now);osc.stop(now+duration+.01);osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }

  public playBowling(kind:'roll'|'pins'|'gutter'|'strike'|'spare') {
    if(!this.ctx||!this.masterGain||!this.isEnabled)return;
    if(kind==='strike'){this.playPodiumFanfare();return;}
    if(kind==='spare'){this.playLapChime(false);return;}
    const ctx=this.ctx,duration=kind==='roll'?2.8:kind==='pins'?.6:.35;
    const buffer=ctx.createBuffer(1,Math.ceil(ctx.sampleRate*duration),ctx.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<data.length;i++){
      const t=i/ctx.sampleRate;
      const envelope=kind==='pins'?Math.exp(-t*8)*(0.45+0.55*Math.pow(Math.cos(t*60),8)):Math.min(1,t*20)*Math.min(1,(duration-t)*8);
      data[i]=(Math.random()*2-1)*envelope;
    }
    const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=buffer;filter.type=kind==='pins'?'bandpass':'lowpass';filter.frequency.value=kind==='roll'?150:kind==='pins'?1600:230;filter.Q.value=.7;
    gain.gain.value=kind==='roll'?.16:.35;
    source.connect(filter);filter.connect(gain);gain.connect(this.masterGain);
    this.bowlingSources.add(source);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();this.bowlingSources.delete(source);};
    source.start();source.stop(ctx.currentTime+duration);
  }
  public stopBowlingSounds(){for(const source of this.bowlingSources){try{source.stop();}catch{}}}
  // A voiced source swept through three vowel resonances gives the umpire a small arcade PA voice.
  public playCourtCall(word:'out'|'fault'|'let'|'game') {
    if(!this.ctx||!this.masterGain||!this.isEnabled)return;
    const ctx=this.ctx, start=ctx.currentTime+.12, duration=word==='out'?.33:.28;
    const vowels={
      out:[[760,1220,2550],[315,870,2240]], fault:[[565,840,2410],[400,950,2350]],
      let:[[500,1680,2550],[550,1780,2600]], game:[[540,1700,2450],[320,2150,2780]],
    }[word];
    const voice=ctx.createOscillator(),envelope=ctx.createGain();voice.type='sawtooth';
    voice.frequency.setValueAtTime(164,start);voice.frequency.exponentialRampToValueAtTime(112,start+duration);
    envelope.gain.setValueAtTime(.001,start);envelope.gain.exponentialRampToValueAtTime(.32,start+.03);
    envelope.gain.exponentialRampToValueAtTime(.001,start+duration);envelope.connect(this.masterGain);
    const resonators=vowels[0].map((hz,i)=>{
      const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=5+i*2;
      filter.frequency.setValueAtTime(hz,start);filter.frequency.exponentialRampToValueAtTime(vowels[1][i],start+duration*.88);
      voice.connect(filter).connect(envelope);return filter;
    });
    voice.onended=()=>{voice.disconnect();envelope.disconnect();resonators.forEach(f=>f.disconnect());};
    voice.start(start);voice.stop(start+duration);
    if(word==='fault')this.consoleNoise(.075,false);
    if(word!=='game')this.consoleTone(1800,duration+.12,.015,.12,'triangle',650);
  }
  public playSmashCourt(kind:'hit'|'serve'|'bounce'|'net'|'whistle'|'cheer',power=.65){
    if(!this.ctx||!this.masterGain||!this.isEnabled)return;
    const impact=Math.max(0,Math.min(1,power));
    if(kind==='hit'||kind==='serve'){
      this.consoleTone(180+80*impact,0,.105,.3+impact*.15,'sine',70);
      this.consoleTone(1700+impact*750,0,.022,.13,'triangle',620);
      this.consoleNoise(.026,false);
    }else if(kind==='bounce')this.consoleTone(125,0,.105,.28,'sine',48);
    else if(kind==='net'){
      for(let i=0;i<4;i++)this.consoleTone(740+i*110,i*.028,.065,.09,'triangle',330);
    }else if(kind==='whistle'){
      for(const delay of [0,.16])this.consoleTone(1720,delay,.09,.13,'sine',2170);
    }else{
      this.consoleNoise(.85,true);
      for(let i=0;i<14;i++)this.consoleTone(520+(i%4)*190,i*.047,.035,.12,'triangle',190);
    }
  }
  private tiltRumble?: {source:AudioBufferSourceNode;gain:GainNode;filter:BiquadFilterNode};
  public playTiltGauntlet(kind:'roll'|'hop'|'bonk'|'bounce'|'checkpoint'|'win',param=0) {
    if(!this.ctx || !this.masterGain || !this.isEnabled)return;
    if(kind==='roll'){
      if(param<=.1){
        if(this.tiltRumble){
          const {source,gain,filter}=this.tiltRumble;
          source.stop();source.disconnect();filter.disconnect();gain.disconnect();this.tiltRumble=undefined;
        }
        return;
      }
      if(!this.tiltRumble){
        const source=this.ctx.createBufferSource(),gain=this.ctx.createGain(),filter=this.ctx.createBiquadFilter();
        const buffer=this.ctx.createBuffer(1,this.ctx.sampleRate,this.ctx.sampleRate),samples=buffer.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
        source.buffer=buffer;source.loop=true;filter.type='lowpass';gain.gain.value=0;
        source.connect(filter).connect(gain).connect(this.masterGain);source.start();
        this.tiltRumble={source,gain,filter};
      }
      this.tiltRumble.filter.frequency.setTargetAtTime(65+param*12,this.ctx.currentTime,.04);
      this.tiltRumble.gain.gain.setTargetAtTime(Math.min(.28,param*.017),this.ctx.currentTime,.05);
    }else if(kind==='checkpoint'){
      this.consoleTone(523,0,.14,.3,'triangle');this.consoleTone(659,.1,.22,.3,'triangle');
    }else if(kind==='win')this.playPodiumFanfare();
    else if(kind==='bonk')this.consoleTone(245,0,.16,.5,'sine',57);
    else if(kind==='bounce'){
      this.consoleTone(135,0,.12,.32,'triangle',640);this.consoleTone(640,.12,.22,.24,'sine',185);
    }else this.consoleTone(240,0,.11,.23,'sine',510);
  }
  public dispose() {
    this.playTiltGauntlet('roll',0);
    this.stopBowlingSounds();
    try {
      this.engineOsc1?.stop();
      this.engineOsc2?.stop();
      this.screechSource?.stop();
      this.ctx?.close();
    } catch {
      // Ignored
    }
    this.isEnabled = false;
    this.ctx = null;
  }
}

export const soundEngine = typeof window !== 'undefined' ? new ArcadeAudioEngine() : null;
