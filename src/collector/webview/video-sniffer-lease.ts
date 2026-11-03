import type { VideoSniffer } from './video-sniffer-types';

/** Several player routes share one native host. Only the route that started
 * its current request may cancel it when it switches episodes or unmounts. */
export class VideoSnifferLeaseGroup {
  private current?: { owner: symbol; sniffer: VideoSniffer };

  lease(sniffer: VideoSniffer): VideoSniffer {
    const owner = Symbol('video-sniffer-owner');
    return {
      resolve: async (url, options) => {
        const request = { owner, sniffer };
        this.current = request;
        try {
          return await sniffer.resolve(url, options);
        } finally {
          if (this.current === request) this.current = undefined;
        }
      },
      cancel: () => {
        if (this.current?.owner !== owner) return;
        const active = this.current;
        this.current = undefined;
        active.sniffer.cancel();
      },
    };
  }
}
