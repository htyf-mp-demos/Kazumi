/** Generated pure Source/Dart URI code with private compiler caches/dispatch.
 * The integer port supplies native VM int64 values and original diagnostics. */
declare const createSourceUri: {
  (
    integerPort: (
      source: string,
    ) =>
      | { success: true; value: number | bigint }
      | {
          success: false;
          message: string;
          source: string | null;
          offset: number | null;
        },
  ): (input: string) => string;
  readonly thirdPartyNotices: string;
};
export = createSourceUri;
