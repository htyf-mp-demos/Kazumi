import { abortableRequest } from '../http/abortable-request';
import type { ScriptWorkerSession } from './script-worker-session';
import {
  adaptDrpyDetail,
  adaptDrpyPlay,
  adaptDrpySearch,
  decodeDrpyResult,
  type DrpyRoad,
} from './drpy-result-adapter';

/** Already-loaded drpy3 source interface. Loading, isolation and cancellation
 * of the script itself belong to the future runtime, not this mapper. */
export type DrpySource = {
  search(word: string, quick: boolean, page: number, signal?: AbortSignal): Promise<unknown>;
  detail(id: string, signal?: AbortSignal): Promise<unknown>;
  play(flag: string, id: string, flags: string[], signal?: AbortSignal): Promise<unknown>;
  proxy?(params: Record<string, string>, signal?: AbortSignal): Promise<unknown>;
};

/** Pass cancellation to the actual Worker request, not only to its caller's
 * waiting promise. Cancelling an active request terminates that Worker; a
 * queued request can be removed without affecting the active one. */
export function drpySourceFromWorker(session: Pick<ScriptWorkerSession, 'call'>): DrpySource {
  return {
    search: (word, quick, page, signal) => session.call('search', [word, quick, page], signal),
    detail: (id, signal) => session.call('detail', [id], signal),
    play: (flag, id, flags, signal) => session.call('play', [flag, id, flags], signal),
    proxy: (params, signal) => session.call('proxy', [params], signal),
  };
}

export class DrpySourceDriver {
  constructor(
    private readonly name: string,
    private readonly source: DrpySource,
  ) {}
  private run(work: () => Promise<unknown>, signal?: AbortSignal) {
    return signal ? abortableRequest(work, signal) : work();
  }
  get supportsProxy() { return typeof this.source.proxy === 'function'; }
  async proxy(params: Record<string, string>, signal?: AbortSignal) {
    if (!this.source.proxy) throw Error('规则代理不可用');
    return decodeDrpyResult(await this.run(() => signal ? this.source.proxy!(params, signal) : this.source.proxy!(params), signal), 'proxy');
  }
  async search(word: string, signal?: AbortSignal) {
    return (await this.traceSearch(word, signal)).response;
  }
  async traceSearch(word: string, signal?: AbortSignal) {
    const result = await this.run(() => signal
      ? this.source.search(word, false, 1, signal)
      : this.source.search(word, false, 1), signal);
    return { raw: typeof result === 'string' ? result : JSON.stringify(result) ?? '', response: adaptDrpySearch(this.name, result), fragments: [], diagnostics: [] };
  }
  async fetchRoads(id: string, signal?: AbortSignal) {
    return (await this.traceRoads(id, signal)).roads;
  }
  async traceRoads(id: string, signal?: AbortSignal) {
    const result = await this.run(() => signal ? this.source.detail(id, signal) : this.source.detail(id), signal);
    return { raw: typeof result === 'string' ? result : JSON.stringify(result) ?? '', roads: adaptDrpyDetail(result), diagnostics: [] };
  }
  async play(
    roads: readonly DrpyRoad[],
    roadIndex: number,
    episodeIndex: number,
    signal?: AbortSignal,
  ) {
    if (!Number.isInteger(roadIndex) || !Number.isInteger(episodeIndex))
      throw Error('Invalid episode selection');
    const road = roads[roadIndex], id = road?.data[episodeIndex];
    if (!road || !id) throw Error('Invalid episode selection');
    const result = await this.run(
      () => signal
        ? this.source.play(road.playFlag, id, roads.map(value => value.playFlag), signal)
        : this.source.play(road.playFlag, id, roads.map(value => value.playFlag)),
      signal,
    );
    return adaptDrpyPlay(result);
  }
}
