// Complete installed static StackView method and original helper functions.
// Explicit Platform adapter only; no native renderer or full navigator execution.
const Platform={OS:'ios'};
const isArrayEqual = (a, b) => a.length === b.length && a.every((it, index) => Object.is(it, b[index]));
function getDefaultAnimation(animation) {
  // Disable screen transition animation by default on web, windows and macos to match the native behavior
  const excludedPlatforms = Platform.OS !== 'web' && Platform.OS !== 'windows' && Platform.OS !== 'macos';
  return animation ?? (excludedPlatforms ? 'default' : 'none');
}
function getAnimationEnabled(animation) {
  return getDefaultAnimation(animation) !== 'none';
}
function installedStackState(props, state) {
  const allRoutes = [...props.state.routes, ...props.state.preloadedRoutes];
  const previousRoutes = state.previousState ? [...state.previousState.routes, ...state.previousState.preloadedRoutes] : [];

  // If there was no change in routes, we don't need to compute anything
  if (isArrayEqual(allRoutes.map(r => r.key), previousRoutes.map(r => r.key)) && state.routes.length) {
    // If there were any routes being closed or replaced,
    // We need to make sure they are preserved in the new state from props.state
    // So first we get all such routes from the previous state (that included the animating routes)
    // Then we add them back to the new state if they don't already exist

    const closingRoutes = state.routes.filter(r => state.closingRouteKeys.includes(r.key) && !props.state.routes.some(pr => pr.key === r.key));
    const replacingRoutes = state.routes.filter(r => state.replacingRouteKeys.includes(r.key) && !props.state.routes.some(pr => pr.key === r.key));
    let routes = props.state.routes.slice();

    // Replacing routes go before the focused route (they're being covered)
    if (replacingRoutes.length) {
      routes.splice(routes.length - 1, 0, ...replacingRoutes);
    }

    // Closing routes go at the end (they're animating out on top)
    if (closingRoutes.length) {
      routes.push(...closingRoutes);
    }
    if (!isArrayEqual(allRoutes, previousRoutes)) {
      // if any route objects have changed, we should update them
      const map = allRoutes.reduce((acc, route) => {
        acc[route.key] = route;
        return acc;
      }, {});
      routes = routes.map(route => map[route.key] || route);
    }
    const descriptors = [...routes, ...props.state.preloadedRoutes].reduce((acc, route) => {
      acc[route.key] = props.descriptors[route.key] || state.descriptors[route.key];
      return acc;
    }, {});
    return {
      routes,
      previousState: props.state,
      descriptors
    };
  }

  // Here we determine which routes were added or removed to animate them
  // We keep a copy of the route being removed in local state to be able to animate it

  let routes = props.state.index < props.state.routes.length - 1 ?
  // Remove any extra routes from the state
  // The last visible route should be the focused route, i.e. at current index
  props.state.routes.slice(0, props.state.index + 1) : props.state.routes;
  let {
    openingRouteKeys,
    closingRouteKeys,
    replacingRouteKeys
  } = state;

  // If a route that was closing or being replaced is now back in the routes,
  // it was added back before the animation finished, so stop tracking it
  closingRouteKeys = closingRouteKeys.filter(key => !routes.some(r => r.key === key));
  replacingRouteKeys = replacingRouteKeys.filter(key => !routes.some(r => r.key === key));

  // Get previous focused route from previousState (actual focused route, not last in previousRoutes
  // which can be a preloaded route that was never focused)
  const previousFocusedRoute = state.previousState ? state.previousState.routes[state.previousState.index] : undefined;
  const nextFocusedRoute = routes[routes.length - 1];
  const isAnimationEnabled = key => {
    const descriptor = props.descriptors[key] || state.descriptors[key];
    return getAnimationEnabled(descriptor?.options.animation);
  };
  const getAnimationTypeForReplace = key => {
    const descriptor = props.descriptors[key] || state.descriptors[key];
    return descriptor.options.animationTypeForReplace ?? 'push';
  };
  if (previousFocusedRoute && previousFocusedRoute.key !== nextFocusedRoute.key) {
    // We only need to animate routes if the focused route changed
    // Animating previous routes won't be visible coz the focused route is on top of everything

    if (previousRoutes.some(r => r.key === nextFocusedRoute.key) && !routes.some(r => r.key === previousFocusedRoute.key)) {
      // The previously focused route was removed, and the new focused route was already present
      // We treat this as a pop

      if (isAnimationEnabled(previousFocusedRoute.key) && !closingRouteKeys.includes(previousFocusedRoute.key)) {
        closingRouteKeys = [...closingRouteKeys, previousFocusedRoute.key];

        // Sometimes a route can be closed before the opening animation finishes
        // So we also need to remove it from the opening list
        openingRouteKeys = openingRouteKeys.filter(key => key !== previousFocusedRoute.key);
        replacingRouteKeys = replacingRouteKeys.filter(key => key !== previousFocusedRoute.key);

        // Keep a copy of route being removed in the state to be able to animate it
        routes = [...routes, previousFocusedRoute];
      }
    } else {
      // A route has come to the focus, we treat this as a push
      // A replace or rearranging can also trigger this
      // The animation should look like push

      if (isAnimationEnabled(nextFocusedRoute.key) && !openingRouteKeys.includes(nextFocusedRoute.key)) {
        // In this case, we need to animate pushing the focused route
        // We don't care about animating any other added routes because they won't be visible
        openingRouteKeys = [...openingRouteKeys, nextFocusedRoute.key];
        closingRouteKeys = closingRouteKeys.filter(key => key !== nextFocusedRoute.key);
        replacingRouteKeys = replacingRouteKeys.filter(key => key !== nextFocusedRoute.key);
        if (!routes.some(r => r.key === previousFocusedRoute.key)) {
          // The previous focused route isn't present in state, we treat this as a replace

          openingRouteKeys = openingRouteKeys.filter(key => key !== previousFocusedRoute.key);
          if (getAnimationTypeForReplace(nextFocusedRoute.key) === 'pop') {
            closingRouteKeys = [...closingRouteKeys, previousFocusedRoute.key];

            // By default, new routes have a push animation, so we add it to `openingRouteKeys` before
            // But since user configured it to animate the old screen like a pop, we need to add this without animation
            // So remove it from `openingRouteKeys` which will remove the animation
            openingRouteKeys = openingRouteKeys.filter(key => key !== nextFocusedRoute.key);

            // Keep the route being removed at the end to animate it out
            routes = [...routes, previousFocusedRoute];
          } else {
            replacingRouteKeys = [...replacingRouteKeys, previousFocusedRoute.key];
            closingRouteKeys = closingRouteKeys.filter(key => key !== previousFocusedRoute.key);

            // Keep the old route in the state because it's visible under the new route, and removing it will feel abrupt
            // We need to insert it just before the focused one (the route being pushed)
            // After the push animation is completed, routes being replaced will be removed completely
            routes = routes.slice();
            routes.splice(routes.length - 1, 0, previousFocusedRoute);

            // Preserve any other routes still being replaced from previous transitions
            const previousReplacingRoutes = state.routes.filter(r => replacingRouteKeys.includes(r.key) && !routes.some(existing => existing.key === r.key));
            if (previousReplacingRoutes.length) {
              // Insert before the route we just added (previousFocusedRoute)
              routes.splice(routes.length - 2, 0, ...previousReplacingRoutes);
            }
          }
        }
      }
    }
  } else if (replacingRouteKeys.length || closingRouteKeys.length) {
    // Keep the routes we are closing or replacing if animation is enabled for them
    routes = routes.slice();
    routes.splice(routes.length - 1, 0, ...state.routes.filter(({
      key
    }) => isAnimationEnabled(key) ? replacingRouteKeys.includes(key) || closingRouteKeys.includes(key) : false));
  }
  if (!routes.length) {
    throw new Error('There should always be at least one route in the navigation state.');
  }
  const descriptors = [...routes, ...props.state.preloadedRoutes].reduce((acc, route) => {
    acc[route.key] = props.descriptors[route.key] || state.descriptors[route.key];
    return acc;
  }, {});
  return {
    routes,
    previousState: props.state,
    openingRouteKeys,
    closingRouteKeys,
    replacingRouteKeys,
    descriptors
  };
}
module.exports={installedStackState};
