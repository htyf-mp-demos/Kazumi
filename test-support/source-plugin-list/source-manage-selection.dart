part of 'probe.dart';
Map manageSelection(Map c){final _search=Search(c['query']);final _controller=Controller(c['items']);final all=_controller.pluginHTTPList;final _updatesOnly=c['updatesOnly'];final _selecting=c['selecting'];
                  final query = _search.text.trim().toLowerCase();
                  final visible = all
                      .where((p) =>
                          (p.name.toLowerCase().contains(query) ||
                              p.baseUrl.toLowerCase().contains(query)) &&
                          (!_updatesOnly ||
                              _controller.pluginUpdateStatus(p) ==
                                  PluginUpdateAvailability.updatable))
                      .toList();
                  final canReorder =
                      query.isEmpty && !_updatesOnly && !_selecting;
return {'ids':[for(final p in visible)p.id],'canReorder':canReorder};}
