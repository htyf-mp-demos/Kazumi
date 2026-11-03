import 'dart:async';
import 'dart:convert';
// Explicit Flutter notifier/context/route/render boundaries. Controller, task
// and handle classes below are extracted unchanged from the pinned app source.
typedef VoidCallback = void Function();
typedef WidgetBuilder = Widget Function(BuildContext context);
List<String> events = [];
class BuildContext { bool mounted = true; }
class Widget { const Widget(); }
class _LoadingDialog extends Widget {
  const _LoadingDialog({this.message});
  final String? message;
}
class Choice extends Widget { const Choice(); }
class ChangeNotifier {
  final listeners = <VoidCallback>[];
  void addListener(VoidCallback listener) => listeners.add(listener);
  void removeListener(VoidCallback listener) => listeners.remove(listener);
  void notifyListeners() { for (final listener in List<VoidCallback>.of(listeners)) { listener(); } }
  void dispose() => listeners.clear();
}
void debugPrint(String message) { events.add('cleanup-error'); }
class Route<T> {
  bool isActive = true;
  final result = Completer<T?>();
}
class KazumiDialog {
  static final routes = <Route<dynamic>>[];
  static bool failShow = false;
  static final context = BuildContext();
  static Future<T?> show<T>({BuildContext? context, KazumiDialogHandle<T>? handle,
      bool clickMaskDismiss = true, required WidgetBuilder builder}) async {
    final dialog = handle ?? KazumiDialogHandle<T>();
    try {
      if (failShow || dialog._dismissed || !(context?.mounted ?? true)) return null;
      final route = Route<T>(); dialog._attach(route); routes.add(route);
      final widget = builder(context ?? KazumiDialog.context);
      events.add(widget is _LoadingDialog ? 'loading:${widget.message ?? 'Loading...'}' : 'choice');
      return await route.result.future;
    } finally { dialog._finish(); await Future<void>.value(); }
  }
  static void _dismissRoute<T>(Route<T> route, T? result) {
    if (!route.isActive) return;
    route.isActive = false; routes.remove(route); events.add('dismiss'); route.result.complete(result);
  }
  static void close([dynamic value]) => _dismissRoute(routes.last, value);
  static void showToast({required String message}) { events.add('toast:$message'); }
}
Future<void> pump() async { for (var i=0;i<24;i++) { await Future<void>.value(); } }

class KazumiDialogHandle<T> {
  Route<T>? _route;
  bool _used = false;
  bool _dismissed = false;

  bool get isActive => !_dismissed && (_route?.isActive ?? false);

  void dismiss({T? popWith}) {
    if (_dismissed) return;
    _dismissed = true;
    final route = _route;
    if (route != null) KazumiDialog._dismissRoute(route, popWith);
  }

  void _attach(Route<T> route) {
    _used = true;
    _route = route;
  }

  void _finish() {
    _dismissed = true;
    _route = null;
  }
}


class KazumiDialogController extends ChangeNotifier {
  KazumiDialogController({BuildContext Function()? context})
      : _context = context;

  final BuildContext Function()? _context;
  KazumiDialogTask? _current;
  bool _disposed = false;

  bool get isRunning => _current?._isActive ?? false;

  /// Await steps through the task to stop on cancellation. Replacing or disposing
  /// the owner skips [onCancelled]; user cancellation calls it after cleanup.
  Future<void> run(
    Future<void> Function(KazumiDialogTask task) action, {
    String? errorMessage,
    void Function(Object error, StackTrace stackTrace)? onError,
    VoidCallback? onCancelled,
  }) async {
    if (_disposed || !(_context?.call().mounted ?? true)) return;
    cancel();
    final task = _current = KazumiDialogTask._(this);
    notifyListeners();
    try {
      await action(task);
    } on _DialogTaskCancelled {
      if (!_disposed && identical(_current, task)) onCancelled?.call();
    } catch (error, stackTrace) {
      if (!task._isActive) return;
      if (onError != null) {
        onError(error, stackTrace);
      } else if (errorMessage != null) {
        KazumiDialog.showToast(message: errorMessage);
      } else {
        rethrow;
      }
    } finally {
      task._dialog?.dismiss();
      if (identical(_current, task)) {
        _current = null;
        if (!_disposed) notifyListeners();
      }
    }
  }

  void cancel() {
    _current?.cancel();
  }

  void _notifyCancellation() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    cancel();
    super.dispose();
  }
}

class KazumiDialogTask {
  KazumiDialogTask._(this._owner);

  final KazumiDialogController _owner;
  final _cancelled = Completer<void>();
  KazumiDialogHandle<dynamic>? _dialog;
  FutureOr<void> Function()? _onCancel;
  Future<void>? _cancelCleanup;

  bool get _isActive =>
      !_cancelled.isCompleted &&
      !_owner._disposed &&
      identical(_owner._current, this) &&
      (_owner._context?.call().mounted ?? true);

  void withContext(void Function(BuildContext context) action) {
    _checkActive();
    final context = _owner._context?.call();
    if (context == null) {
      throw StateError('This dialog task has no widget owner.');
    }
    action(context);
  }

  void _checkActive() {
    if (!_isActive) throw const _DialogTaskCancelled();
  }

  void cancel() {
    if (_cancelled.isCompleted) return;
    _cancelled.complete();
    _owner._notifyCancellation();
    _dialog?.dismiss();
    final onCancel = _onCancel;
    if (onCancel != null) {
      _cancelCleanup = Future<void>.sync(onCancel).catchError((Object error) {
        debugPrint('Kazumi Dialog Error: Task cancellation failed: $error');
      });
    }
  }

  /// Stops waiting, not the operation itself; late errors are still consumed.
  Future<T> wait<T>(Future<T> future) async {
    final result = await Future.any<T>([
      future,
      _cancelled.future.then<T>((_) => throw const _DialogTaskCancelled()),
    ]);
    _checkActive();
    return result;
  }

  Future<T> loading<T>({
    required Future<T> Function() action,
    String? message,
    bool barrierDismissible = false,
    FutureOr<void> Function()? onCancel,
    WidgetBuilder? builder,
  }) async {
    _checkActive();
    final dialog = KazumiDialogHandle<void>();
    _dialog = dialog;
    _onCancel = onCancel;
    final closed = KazumiDialog.show<void>(
      context: _owner._context?.call(),
      handle: dialog,
      clickMaskDismiss: barrierDismissible,
      builder: builder ?? (_) => _LoadingDialog(message: message),
    );
    unawaited(closed.then((_) {
      if (identical(_dialog, dialog)) cancel();
    }));
    late T result;
    try {
      if (!dialog.isActive) cancel();
      _checkActive();
      result = await wait(action());
    } finally {
      // A system pop can precede completion of the dialog's Future.
      if (!dialog.isActive) cancel();
      _dialog = null;
      _onCancel = null;
      dialog.dismiss();
      await _cancelCleanup;
      _checkActive();
    }
    return result;
  }

  /// A dismissed choice cancels the workflow; an explicit false remains a result.
  Future<T> show<T extends Object>({
    required WidgetBuilder builder,
    bool clickMaskDismiss = true,
  }) async {
    _checkActive();
    final dialog = KazumiDialogHandle<T>();
    _dialog = dialog;
    try {
      final result = await wait(KazumiDialog.show<T>(
        context: _owner._context?.call(),
        handle: dialog,
        clickMaskDismiss: clickMaskDismiss,
        builder: builder,
      ));
      if (result == null) {
        cancel();
        throw const _DialogTaskCancelled();
      }
      return result;
    } finally {
      _dialog = null;
      dialog.dismiss();
    }
  }
}

class _DialogTaskCancelled implements Exception {
  const _DialogTaskCancelled();
}


Future<List<String>> scenario(String id) async {
  events = []; KazumiDialog.routes.clear(); KazumiDialog.failShow = id == 'show_failure';
  final context = BuildContext();
  final controller = KazumiDialogController(context: id == 'no_context' ? null : () => context);
  controller.addListener(() => events.add('running:${controller.isRunning}'));
  if (id == 'success_loading') {
    final operation = Completer<int>();
    final run = controller.run((task) async {
      final value = await task.loading(message:'work', action:()=>operation.future,
        onCancel:(){events.add('unexpected-cleanup');});
      events.add('value:$value'); task.withContext((_){events.add('context');});
    });
    operation.complete(7); await run;
  } else if (id == 'user_cancel_cleanup') {
    final operation=Completer<int>(), cleanup=Completer<void>();
    final run=controller.run((task) async {
      await task.loading(message:'work', action:()=>operation.future, onCancel:(){
        events.add('cleanup:start'); return cleanup.future.then((_){events.add('cleanup:end');});
      }); events.add('unexpected-result');
    },onCancelled:(){events.add('cancelled');});
    controller.cancel(); await pump(); events.add('waiting'); cleanup.complete(); await run;
    operation.completeError(Exception('late')); await pump();
  } else if (id == 'route_cancel') {
    final operation=Completer<int>();
    final run=controller.run((task) async {
      await task.loading(action:()=>operation.future,onCancel:(){events.add('cleanup');});
      events.add('unexpected-result');
    },onCancelled:(){events.add('cancelled');});
    KazumiDialog.close(); await run; operation.completeError(Exception('late')); await pump();
  } else if (id == 'replacement') {
    final first=Completer<int>(), second=Completer<int>();
    final old=controller.run((task) async {await task.wait(first.future);events.add('unexpected-old');},
      onCancelled:(){events.add('unexpected-old-cancelled');});
    final next=controller.run((task) async {await task.wait(second.future);events.add('new');});
    await old; second.complete(2); await next; first.completeError(Exception('late')); await pump();
  } else if (id == 'dispose') {
    final operation=Completer<int>();
    final run=controller.run((task) async {
      await task.loading(action:()=>operation.future,onCancel:(){events.add('cleanup');});
      events.add('unexpected-result');
    },onCancelled:(){events.add('unexpected-cancelled');});
    controller.dispose(); events.add('disposed'); await run;
    operation.completeError(Exception('late')); await pump();
    await controller.run((_)async{events.add('unexpected-after-dispose');});
  } else if (id == 'choice_false' || id == 'choice_null') {
    final run=controller.run((task) async {
      final result=await task.show<bool>(builder:(_)=>const Choice()); events.add('choice:$result');
    },onCancelled:(){events.add('cancelled');});
    KazumiDialog.close(id=='choice_false'?false:null); await run;
  } else if (id == 'no_context') {
    await controller.run((task)async{task.withContext((_){events.add('unexpected-context');});},
      onError:(error,stack){events.add(error.toString().contains('no widget owner')?'no-context':'wrong-error');});
  } else if (id == 'unmounted_start') {
    context.mounted=false; await controller.run((_)async{events.add('unexpected-start');});
  } else if (id == 'owner_lost_after_wait') {
    final operation=Completer<int>();
    final run=controller.run((task)async{await task.wait(operation.future);events.add('unexpected-result');},
      onCancelled:(){events.add('cancelled');});
    context.mounted=false;operation.complete(1);await run;
  } else if (id == 'error_modes') {
    await controller.run((_)async{throw Exception('handled');},onError:(_,__){events.add('handled');});
    await controller.run((_)async{throw Exception('toast');},errorMessage:'failed');
    try {await controller.run((_)async{throw Exception('rethrow');});}catch(_){events.add('rethrow');}
  } else if (id == 'show_failure') {
    await controller.run((task)async{
      await task.loading(action:()async{events.add('unexpected-action');return 1;},onCancel:(){events.add('cleanup');});
    },onCancelled:(){events.add('cancelled');});
  } else if (id == 'cleanup_failure') {
    final operation=Completer<int>();
    final run=controller.run((task)async{
      await task.loading(action:()=>operation.future,onCancel:(){events.add('cleanup');throw Exception('cleanup');});
    },onCancelled:(){events.add('cancelled');});
    controller.cancel();await run;operation.completeError(Exception('late'));await pump();
  } else {throw StateError('Unknown scenario $id');}
  await pump();return List<String>.of(events);
}
Future<void> main()async{
 final ids=['success_loading','user_cancel_cleanup','route_cancel','replacement','dispose','choice_false','choice_null','no_context','unmounted_start','owner_lost_after_wait','error_modes','show_failure','cleanup_failure'];
 final result=<Map<String,dynamic>>[];
 for(final id in ids){result.add({'id':id,'events':await scenario(id)});}
 print(jsonEncode(result));
}
