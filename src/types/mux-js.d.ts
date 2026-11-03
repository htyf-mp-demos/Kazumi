declare module 'mux.js' {
  export const mp4: {
    Transmuxer: new (options?: {
      remux?: boolean;
      keepOriginalTimestamps?: boolean;
      baseMediaDecodeTime?: number;
    }) => {
      on(
        event: 'data',
        callback: (segment: {
          type: 'combined' | 'video' | 'audio';
          initSegment: Uint8Array;
          data: Uint8Array;
        }) => void,
      ): void;
      push(data: Uint8Array): void;
      flush(): void;
      dispose(): void;
      setBaseMediaDecodeTime(time: number): void;
    };
  };
}
