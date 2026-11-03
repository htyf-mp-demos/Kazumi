/** Source NetworkException.badResponse at the fetch adapter boundary. The raw
 * body/status/headers remain available for configured captcha detection.
 * Native connection/receive categories and stack identity remain open. */
export class HttpResponseError extends Error {
  readonly type = 'badResponse';
  readonly statusCode: number;
  readonly rawError: {
    kind: 'fetchBadResponse' | 'xhrBadResponse';
    url: string;
    response: { statusCode: number; data: string; headers: Headers };
  };
  constructor(
    readonly url: string,
    readonly status: number,
    readonly body: string,
    readonly headers: Headers,
    transport: 'fetch' | 'xhr' = 'fetch',
  ) {
    super('服务器异常，请稍后重试！');
    this.name = 'HttpResponseError';
    this.statusCode = status;
    this.rawError = {
      kind: transport === 'xhr' ? 'xhrBadResponse' : 'fetchBadResponse',
      url,
      response: { statusCode: status, data: body, headers },
    };
  }
  toString() {
    return `NetworkException.NetworkExceptionType.badResponse (${this.status}): ${this.message}`;
  }
}

/** Source PluginSiteClient maps caller cancellation to NetworkException.cancel
 * even when the caller/platform supplies a different reason. Retain that cause
 * at the explicit fetch-adapter boundary; it is not a native DioException. */
export class HttpCancellationError extends Error {
  readonly type = 'cancel';
  readonly statusCode = null;
  readonly rawError: {
    kind: 'fetchCancelled' | 'xhrCancelled';
    url: string;
    cause: unknown;
  };
  constructor(
    url: string,
    cause: unknown,
    transport: 'fetch' | 'xhr' = 'fetch',
  ) {
    super('请求已被取消，请重新请求');
    this.name = 'HttpCancellationError';
    this.rawError = {
      kind: transport === 'xhr' ? 'xhrCancelled' : 'fetchCancelled',
      url,
      cause,
    };
  }
  toString() {
    return `NetworkException.NetworkExceptionType.cancel: ${this.message}`;
  }
}

/** Proven response-phase timeout: headers have actually arrived. This is not
 * native Dio identity,only the Source public type/message/string contract. */
export class HttpReceiveTimeoutError extends Error {
  readonly type = 'receiveTimeout';
  readonly statusCode = null;
  readonly rawError: {
    kind: string;
    url: string;
    timeoutMs: number;
    phase: 'receive';
    nativePhaseAccepted: false;
  };
  constructor(url: string, transport: 'xhr' | 'fetch') {
    super('响应超时，请稍后重试！');
    this.name = 'HttpReceiveTimeoutError';
    this.rawError = {
      kind: `${transport}ReceiveTimeout`,
      url,
      timeoutMs: 12000,
      phase: 'receive',
      nativePhaseAccepted: false,
    };
  }
  toString() {
    return `NetworkException.NetworkExceptionType.receiveTimeout: ${this.message}`;
  }
}
/** Neither public XHR nor Fetch reports TCP-open. Never infer connected from
 * send/OPENED,or label an unobserved phase as Source connect/receive. */
export class HttpUnresolvedTimeoutError extends Error {
  readonly type = 'transportTimeout';
  readonly rawError: {
    kind: string;
    url: string;
    timeoutMs: number;
    phase: 'beforeHeaders' | 'bodyUnobservable';
    nativePhaseAccepted: false;
  };
  constructor(
    url: string,
    transport: 'xhr' | 'fetch',
    phase: 'beforeHeaders' | 'bodyUnobservable' = 'beforeHeaders',
  ) {
    super('网络请求超时，请稍后重试');
    this.name = 'HttpUnresolvedTimeoutError';
    this.rawError = {
      kind: `${transport}PhaseUnavailableTimeout`,
      url,
      timeoutMs: phase === 'beforeHeaders' ? 24000 : 12000,
      phase,
      nativePhaseAccepted: false,
    };
  }
}
