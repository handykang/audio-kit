import type { Pcm } from "../core/pcm.js";

/** Collects blocks of samples per channel and joins them once at the end. */
export interface ChunkCollector {
  push(block: Float32Array[]): void;
  /** Samples collected so far, per channel. */
  readonly length: number;
  toPcm(sampleRate: number): Pcm;
  clear(): void;
}

export function createChunkCollector(numberOfChannels: number): ChunkCollector {
  let blocks: Float32Array[][] = [];
  let length = 0;
  return {
    push(block) {
      if (block.length === 0) return;
      // A device can drop to mono mid-stream; repeat the first channel then.
      const normalized = Array.from({ length: numberOfChannels }, (_, c) => block[c] ?? block[0]);
      blocks.push(normalized);
      length += normalized[0].length;
    },
    get length() {
      return length;
    },
    toPcm(sampleRate) {
      const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
      let offset = 0;
      for (const block of blocks) {
        for (let c = 0; c < numberOfChannels; c++) channels[c].set(block[c], offset);
        offset += block[0].length;
      }
      return { sampleRate, channels };
    },
    clear() {
      blocks = [];
      length = 0;
    },
  };
}
