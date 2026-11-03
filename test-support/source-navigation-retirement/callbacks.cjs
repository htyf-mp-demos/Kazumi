// Complete unchanged installed callbacks. Factory.call(host) supplies only React instance state/navigation seams.
const {CommonActions,StackActions}=require('../source-navigation-stack/router-actions.cjs');
function installedOpenFor() {
  return ({
    route
  }) => {
    const {
      state,
      navigation
    } = this.props;
    const {
      closingRouteKeys,
      replacingRouteKeys
    } = this.state;
    if (closingRouteKeys.some(key => key === route.key) && replacingRouteKeys.every(key => key !== route.key) && state.routeNames.includes(route.name) && !state.routes.some(r => r.key === route.key)) {
      // If route isn't present in current state, but was closing, assume that a close animation was cancelled
      // So we need to add this route back to the state
      navigation.dispatch(state => {
        const routes = [...state.routes.filter(r => r.key !== route.key), route];
        return CommonActions.reset({
          ...state,
          routes,
          index: routes.length - 1
        });
      });
    } else {
      this.setState(state => {
        const routeIndex = state.routes.findIndex(r => r.key === route.key);

        // Remove replacing routes that were before the route that just opened
        // Those were replaced by this or earlier routes and should be cleaned up
        const replacingRoutesToRemove = new Set(state.routes.slice(0, routeIndex).filter(r => state.replacingRouteKeys.includes(r.key)).map(r => r.key));
        const newRoutes = state.routes.filter(r => !replacingRoutesToRemove.has(r.key));
        return {
          routes: newRoutes,
          openingRouteKeys: state.openingRouteKeys.filter(key => key !== route.key),
          closingRouteKeys: state.closingRouteKeys.filter(key => key !== route.key),
          replacingRouteKeys: state.replacingRouteKeys.filter(key => !replacingRoutesToRemove.has(key))
        };
      });
    }
  };
}
function installedCloseFor() {
  return ({
    route
  }) => {
    const {
      state,
      navigation
    } = this.props;
    if (state.routes.some(r => r.key === route.key)) {
      // If a route exists in state, trigger a pop
      // This will happen in when the route was closed from the card component
      // e.g. When the close animation triggered from a gesture ends
      navigation.dispatch({
        ...StackActions.pop(),
        source: route.key,
        target: state.key
      });
    } else {
      // We need to clean up any state tracking the route and pop it immediately
      this.setState(state => ({
        routes: state.routes.filter(r => r.key !== route.key),
        openingRouteKeys: state.openingRouteKeys.filter(key => key !== route.key),
        closingRouteKeys: state.closingRouteKeys.filter(key => key !== route.key)
      }));
    }
  };
}
module.exports={installedOpenFor,installedCloseFor};
