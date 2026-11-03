import 'dart:convert';import 'dart:io';
abstract class Curve{const Curve();double transform(double t);}class Linear extends Curve{const Linear();double transform(double t)=>t;}class Curves{static const linear=Linear();}class Tolerance{double time=.001;}abstract class Simulation{final tolerance=Tolerance();double x(double t);double dx(double t);bool isDone(double t);}double clampDouble(double v,double min,double max)=>v.clamp(min,max);
class TickerFuture{TickerFuture.complete();}enum _AnimationDirection{forward,reverse}enum AnimationStatus{completed,dismissed}class Behavior{final bool _enableAnimations;Behavior(this._enableAnimations);}
class Probe{Probe(this._value,int ms,bool reduced,double target):duration=Duration(milliseconds:ms),animationBehavior=Behavior(!reduced),_direction=target>=_value?_AnimationDirection.forward:_AnimationDirection.reverse;final Behavior animationBehavior;final Duration? duration;Duration? reverseDuration;double lowerBound=0,upperBound=1;double _value;double get value=>_value;bool isAnimating=false;late AnimationStatus _status;final _AnimationDirection _direction;double milliseconds=0;void stop(){}void notifyListeners(){}void _checkStatusChanged(){}TickerFuture _startSimulation(_InterpolationSimulation s){milliseconds=s._durationInSeconds*1000;return TickerFuture.complete();}
  TickerFuture _animateToInternal(
    double target, {
    Duration? duration,
    Curve curve = Curves.linear,
  }) {
    // Ideally, the framework would be able to handle zero duration animations; however, the common
    // pattern of an eternally repeating animation might cause an endless loop if it weren't delayed
    // for at least one frame.
    // Instead, it's run at 5% of the normal duration to limit most animations to a single frame.
    final scale = animationBehavior._enableAnimations ? 1.0 : 0.05;
    var simulationDuration = duration;
    if (simulationDuration == null) {
      assert(!(this.duration == null && _direction == _AnimationDirection.forward));
      assert(
        !(this.duration == null &&
            _direction == _AnimationDirection.reverse &&
            reverseDuration == null),
      );
      final double range = upperBound - lowerBound;
      final double remainingFraction = range.isFinite ? (target - _value).abs() / range : 1.0;
      final Duration directionDuration =
          (_direction == _AnimationDirection.reverse && reverseDuration != null)
          ? reverseDuration!
          : this.duration!;
      simulationDuration = directionDuration * remainingFraction;
    } else if (target == value) {
      // Already at target, don't animate.
      simulationDuration = Duration.zero;
    }
    stop();
    if (simulationDuration == Duration.zero) {
      if (value != target) {
        _value = clampDouble(target, lowerBound, upperBound);
        notifyListeners();
      }
      _status = (_direction == _AnimationDirection.forward)
          ? AnimationStatus.completed
          : AnimationStatus.dismissed;
      _checkStatusChanged();
      return TickerFuture.complete();
    }
    assert(simulationDuration > Duration.zero);
    assert(!isAnimating);
    return _startSimulation(
      _InterpolationSimulation(_value, target, simulationDuration, curve, scale),
    );
  }

}
class _InterpolationSimulation extends Simulation {
  _InterpolationSimulation(this._begin, this._end, Duration duration, this._curve, double scale)
    : assert(duration.inMicroseconds > 0),
      _durationInSeconds = (duration.inMicroseconds * scale) / Duration.microsecondsPerSecond;

  final double _durationInSeconds;
  final double _begin;
  final double _end;
  final Curve _curve;

  @override
  double x(double timeInSeconds) {
    final double t = clampDouble(timeInSeconds / _durationInSeconds, 0.0, 1.0);
    return switch (t) {
      0.0 => _begin,
      1.0 => _end,
      _ => _begin + (_end - _begin) * _curve.transform(t),
    };
  }

  @override
  double dx(double timeInSeconds) {
    final double epsilon = tolerance.time;
    return (x(timeInSeconds + epsilon) - x(timeInSeconds - epsilon)) / (2 * epsilon);
  }

  @override
  bool isDone(double timeInSeconds) => timeInSeconds > _durationInSeconds;
}void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=<dynamic>[];for(final c in cases){final p=Probe((c['current']as num).toDouble(),c['milliseconds'],c['reduced'],(c['target']as num).toDouble());p._animateToInternal((c['target']as num).toDouble());out.add({'id':c['id'],'milliseconds':p.milliseconds});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} original complete controller/simulation duration cases');}