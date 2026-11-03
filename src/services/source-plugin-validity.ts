/** Source PluginValidityTracker: exact names, monotonic within this app
 * session. Rule deletion/update/failure never clears a prior success. This is
 * deliberately separate from persisted rule configuration. */
export class SourcePluginValidityTracker {
  private searchValidPlugins = new Set<string>();
  markSearchValid(pluginName: string) {
    this.searchValidPlugins.add(pluginName);
  }
  isSearchValid(pluginName: string) {
    return this.searchValidPlugins.has(pluginName);
  }
}
export const sourcePluginValidity = new SourcePluginValidityTracker();
