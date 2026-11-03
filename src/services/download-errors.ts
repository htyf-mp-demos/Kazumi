/** Preserve HTTP status independently of the user-visible error message. */
export class DownloadHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}
