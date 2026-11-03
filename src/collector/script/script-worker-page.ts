/** Development-stage Worker page. The only host capability is an explicit
 * asynchronous request bridge. CSP is defense in depth, not a complete sandbox. */
const workerProgram = `
let source = null;
let queue = Promise.resolve();
let activeRequest = null, nextHostCall = 0;
const hostCalls = new Map();
function copyRequestArgs(args) {
  const body = args && args.options && args.options.body;
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) {
    const bytes = body instanceof ArrayBuffer ? new Uint8Array(body)
      : new Uint8Array(body.buffer, body.byteOffset, body.byteLength);
    if (bytes.length > 2 * 1024 * 1024) throw Error('二进制请求体过大');
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const chunks = []; let chunk = '';
    for (let i = 0; i < bytes.length; i += 3) {
      const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
      chunk += alphabet[a >> 2] + alphabet[((a & 3) << 4) | ((b || 0) >> 4)] +
        (b === undefined ? '=' : alphabet[((b & 15) << 2) | ((c || 0) >> 6)]) +
        (c === undefined ? '=' : alphabet[c & 63]);
      if (chunk.length >= 16384) { chunks.push(chunk); chunk = ''; }
    }
    chunks.push(chunk);
    args = { ...args, options:{ ...args.options, body:{ __kazumiBodyBytes:chunks.join('') } } };
  }
  const json = JSON.stringify(args);
  return json === undefined ? null : JSON.parse(json);
}
function hostRequest(op, args) {
  if (activeRequest === null) return Promise.reject(Error('No active source call'));
  const requestId = activeRequest, callId = ++nextHostCall;
  let copied;
  try { copied = copyRequestArgs(args); }
  catch (_) { return Promise.reject(Error('Invalid host request')); }
  const result = new Promise((resolve, reject) => {
    hostCalls.set(callId, { requestId, resolve, reject });
    self.postMessage({ type:'hostCall', requestId, callId, op, args:copied });
  });
  result.catch(() => {});
  return result;
}
Object.defineProperty(self, 'KazumiHost', {
  value: Object.freeze({ request: args => hostRequest('request', args), storage: args => hostRequest('store', args), module: args => hostRequest('module', args) }), writable:false, configurable:false
});
async function execute(request) {
  activeRequest = request.id;
  try {
    let value;
    if (request.op === 'load') {
      if (source !== null) throw Error('Source already loaded');
      if (typeof request.code !== 'string') throw Error('Invalid source');
      const url = URL.createObjectURL(new Blob([request.code], { type: 'text/javascript' }));
      try {
        const module = await import(url);
        if (!module.default || typeof module.default !== 'object')
          throw Error('Source must export a default object');
        source = module.default;
      } finally { URL.revokeObjectURL(url); }
      value = null;
    } else if (request.op === 'call') {
      if (source === null) throw Error('Source not loaded');
      if (typeof request.method !== 'string' || !Array.isArray(request.args) ||
          !Object.prototype.hasOwnProperty.call(source, request.method) ||
          typeof source[request.method] !== 'function')
        throw Error('Source method not found');
      value = await source[request.method].apply(source, request.args);
    } else throw Error('Unknown request');
    const serialized = JSON.stringify(value);
    self.postMessage({ id: request.id, ok: true,
      value: serialized === undefined ? null : JSON.parse(serialized) });
  } catch (error) {
    self.postMessage({ id: request.id, ok: false, error: String(error) });
  } finally {
    activeRequest = null;
    for (const [id, call] of hostCalls) {
      if (call.requestId === request.id) {
        hostCalls.delete(id);
        call.reject(Error('Source call finished'));
      }
    }
  }
}
self.onmessage = event => {
  const request = event.data;
  if (request && request.type === 'hostReply') {
    const call = hostCalls.get(request.callId);
    if (!call || call.requestId !== request.requestId) return;
    hostCalls.delete(request.callId);
    if (request.ok === true) {
      try {
        let value = request.value;
        if (request.packed === true) {
          if (typeof value !== 'string') throw Error('Invalid packed host response');
          const raw = atob(value), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          value = JSON.parse(new TextDecoder('utf-8').decode(bytes));
        }
        if (value && (value.__kazumiBytes === true || typeof value.__kazumiEncoding === 'string') && typeof value.content === 'string') {
          const raw = atob(value.content), bytes = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
          if (typeof value.__kazumiEncoding === 'string') {
            try { value.content = new TextDecoder(value.__kazumiEncoding).decode(bytes); }
            // The upstream drpy3 Node host falls back to Buffer.toString('utf8')
            // when the declared charset is unsupported. Preserve a UTF-8 BOM
            // here, as Buffer.toString does, rather than TextDecoder's default.
            catch (_) { value.content = new TextDecoder('utf-8', {ignoreBOM:true}).decode(bytes); }
            delete value.__kazumiEncoding;
          } else value.content = bytes;
          delete value.__kazumiBytes;
        }
        call.resolve(value);
      } catch (error) { call.reject(Error(String(error))); }
    } else call.reject(Error(typeof request.error === 'string' ? request.error : 'Host request failed'));
    return;
  }
  queue = queue.then(() => execute(request), () => execute(request));
};
`;
const escapedWorker = JSON.stringify(workerProgram).replace(/</g, '\\u003c');

export const scriptWorkerHtml = `<!doctype html><html><head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'">
</head><body><script>
(function () {
  let worker = null, url = null;
  function emit(value) { window.ReactNativeWebView.postMessage(JSON.stringify(value)); }
  window.__kazumiWorkerTerminate = function () {
    if (worker) { worker.terminate(); worker = null; }
    if (url) { URL.revokeObjectURL(url); url = null; }
  };
  window.__kazumiWorkerRequest = function (request) {
    if (worker) worker.postMessage(request);
  };
  window.__kazumiWorkerReply = function (reply) {
    if (worker) worker.postMessage({...reply, type:'hostReply'});
  };
  try {
    url = URL.createObjectURL(new Blob([${escapedWorker}], {type:'text/javascript'}));
    worker = new Worker(url);
    worker.onmessage = function (event) {
      const value = event.data;
      if (value && value.type === 'hostCall')
        emit({type:'hostCall', requestId:value.requestId, callId:value.callId, op:value.op, args:value.args});
      else if (value && typeof value.id === 'number' && typeof value.ok === 'boolean')
        emit({type:'result', id:value.id, ok:value.ok, value:value.value, error:value.error});
    };
    worker.onerror = function () { window.__kazumiWorkerTerminate(); emit({type:'fatal'}); };
    emit({type:'ready'});
  } catch (_) { window.__kazumiWorkerTerminate(); emit({type:'fatal'}); }
})();
</script></body></html>`;
