// Normalize quiet conversational speech cleanly before sending to Whisper so
// normal or soft speaking volume transcribes accurately without amplifying silence.
function normalizePcm16(data) {
  let peak = 0;
  for (let i = 0; i < data.length; i += 2) {
    const abs = Math.abs(data.readInt16LE(i));
    if (abs > peak) peak = abs;
  }
  if (peak < 260 || peak >= 16000) return data;
  const gain = Math.min(4.0, 20000 / peak);
  const out = Buffer.allocUnsafe(data.length);
  for (let i = 0; i < data.length; i += 2) {
    const sample = Math.round(data.readInt16LE(i) * gain);
    out.writeInt16LE(Math.max(-32768, Math.min(32767, sample)), i);
  }
  return out;
}

// The renderer sends 20 ms mono PCM16 blocks at the provider’s native rate.
function wave(data, rate = 24000) {
  const pcm = normalizePcm16(data);
  const h = Buffer.alloc(44);
  h.write("RIFF");
  h.writeUInt32LE(pcm.length + 36, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return "data:audio/wav;base64," + Buffer.concat([h, pcm]).toString("base64");
}
function blockRms(data) {
  if (!data.length) return 0;
  let power = 0;
  for (let i = 0; i < data.length; i += 2) power += data.readInt16LE(i) ** 2;
  return Math.sqrt(power / (data.length / 2));
}
function isLoud(data, threshold = 145) {
  return blockRms(data) > threshold;
}
function noTranscript(client) {
  // Clear any provisional words so they don't look like an accepted command.
  client.partial?.("");
  if (client.missed) return client.missed();
  const message = "Whisper didn’t recognize a command. Try again or type it.";
  client.done(client.tr?.(message) ?? message);
}
class Speech {
  constructor(start, submit, prepare, rate = 24000) {
    this.rate = rate;
    this.pauseBlocks = 18;
    this.prepare = prepare;
    this.start = start;
    this.submit = submit;
    this.reset();
  }
  useLocalTranscription(recognize, onPartial) {
    // 14 blocks = 280ms trailing silence -> ultra-fast command execution right after speaking!
    this.pauseBlocks = 14;
    this.recognize = recognize;
    this.onPartial = onPartial;
  }
  discardTranscript() {
    this.pending?.controller.abort();
    this.pending = null;
  }
  discardPartial() {
    this.partialRequest?.controller.abort();
    this.partialRequest = null;
  }
  startPartial() {
    if (!this.onPartial || this.parts.length < 12 || this.parts.length > 150)
      return;
    const controller = new AbortController();
    const request = { controller };
    this.partialRequest = request;
    this.recognize(
      wave(Buffer.concat(this.parts), this.rate),
      controller.signal,
    )
      .then((text) => {
        if (this.partialRequest === request && text && text.trim())
          this.onPartial(text.trim());
      })
      .catch(() => {})
      .finally(() => {
        if (this.partialRequest === request) this.partialRequest = null;
      });
  }
  async transcript(audio, signal, pending) {
    if (pending) {
      const text = await pending.result;
      signal.throwIfAborted();
      if (pending.timeout) throw pending.timeout;
      if (text) return text;
    }
    return this.recognize(audio, signal);
  }
  reset() {
    this.discardTranscript();
    this.discardPartial();
    this.partialBlocks = 0;
    this.attempts = 0;
    this.parts = [];
    this.loud = 0;
    this.quiet = 0;
    this.active = false;
    this.speechPeak = 0;
    this.noiseFloor ??= 65;
  }
  push(bytes) {
    const data = Buffer.from(bytes);
    if (data.length !== this.rate / 25) return;
    const rms = blockRms(data);
    // Adaptive onset vs end-of-speech hysteresis:
    // - Onset catches normal/soft speech cleanly above ambient noise floor.
    // - Once speaking, dropping below 22% of speechPeak (or floor*2.1) triggers
    //   end-of-speech IMMEDIATELY even if ambient room noise is present!
    const onsetThreshold = Math.min(480, Math.max(150, this.noiseFloor * 2.3));
    const holdThreshold = Math.min(
      520,
      Math.max(175, this.noiseFloor * 2.1, this.speechPeak * 0.22),
    );
    const loud = this.active ? rms > holdThreshold : rms > onsetThreshold;
    if (!this.active && !loud) {
      this.noiseFloor = this.noiseFloor * 0.94 + rms * 0.06;
    }
    this.parts.push(data);
    if (!this.active) {
      if (this.parts.length > 16) this.parts.shift();
      this.loud = loud ? this.loud + 1 : 0;
      if (this.loud >= 3) {
        const prefix = this.parts;
        this.start();
        this.parts = prefix;
        this.active = true;
        this.speechPeak = rms;
        this.partialBlocks = 0;
      }
    } else {
      if (rms > this.speechPeak) this.speechPeak = rms;
      if (loud && this.pending) this.discardTranscript();
      if (!loud) this.discardPartial();
      if (loud && !this.partialRequest) {
        this.partialBlocks++;
        if (this.partialBlocks >= 15) {
          this.partialBlocks = 0;
          this.startPartial();
        }
      }
      this.quiet = loud ? 0 : this.quiet + 1;
      // Start speculative Whisper transcription at 140ms of trailing silence so
      // the transcript is ALREADY ready the moment the 280ms boundary completes!
      const earlyAt = Math.max(4, this.pauseBlocks - 7);
      if (this.quiet === earlyAt) {
        this.prepare?.();
        if (this.recognize && this.parts.length <= 150 && this.attempts < 2) {
          this.attempts++;
          const controller = new AbortController();
          const clip = wave(Buffer.concat(this.parts), this.rate);
          const pending = { controller };
          pending.result = this.recognize(clip, controller.signal).catch(
            (error) => {
              if (error?.cause?.name === "TimeoutError")
                pending.timeout = error;
            },
          );
          this.pending = pending;
        }
      }
      if (this.quiet >= this.pauseBlocks || this.parts.length >= 1500) {
        // Ignore ultra-short non-speech clicks/thumps (< 120ms of speech before pause)
        const speechBlocks = this.parts.length - this.quiet;
        if (this.recognize && speechBlocks < 6) {
          this.reset();
          return;
        }
        const pending = this.pending;
        this.pending = null;
        const audio = wave(Buffer.concat(this.parts), this.rate);
        this.reset();
        this.submit(audio, pending);
      }
    }
  }
}
module.exports = { Speech, wave, isLoud, blockRms, normalizePcm16, noTranscript };
