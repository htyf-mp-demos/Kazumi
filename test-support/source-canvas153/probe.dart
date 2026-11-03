import 'dart:convert';import 'dart:io';import 'danmaku_option.dart';
enum SettingsKeys {danmakuEnabledByDefault,danmakuBorder,danmakuOpacity,danmakuArea,danmakuTop,danmakuBottom,danmakuScroll,danmakuMassive,danmakuColor,danmakuDuration,danmakuLineHeight,danmakuBiliBiliSource,danmakuGamerSource,danmakuDanDanSource,danmakuFontWeight,useSystemFont,danmakuBorderSize,danmakuFontSize,danmakuFollowSpeed,danmakuTimeOffset,danmakuChConvert}
class GStorage{static Map<String,dynamic> values={};static final writes=<dynamic>[];static T getSetting<T>(SettingsKeys key,{dynamic context})=>values[key.name] as T;static void putSetting<T>(SettingsKeys key,T value){values[key.name]=value;writes.add({'key':key.name,'value':value});}}
class SettingContext{final bool compactLayout;SettingContext({required this.compactLayout});}class FakeSize{double get shortestSide=>400;}class MediaQuery{static FakeSize sizeOf(dynamic c)=>FakeSize();}const customAppFontFamily='SourceCustomFont';
class Canvas{late DanmakuOption option;void updateOption(DanmakuOption v){option=v;}}
class HostDanmaku{bool enabled=false;void setDanmakuEnabled(bool v){enabled=v;}}class Host{final danmaku=HostDanmaku();}
class Parent{final playerController=Host();late Canvas canvasController;dynamic context;late bool _border,_hideTop,_hideBottom,_hideScroll,_massiveMode,_danmakuColor,_danmakuBiliBiliSource,_danmakuGamerSource,_danmakuDanDanSource,_danmakuUseSystemFont;late double _opacity,_danmakuArea,_danmakuDuration,_danmakuLineHeight,_danmakuBorderSize;late int _danmakuFontWeight;
  double get _fontSize => GStorage.getSetting(
        SettingsKeys.danmakuFontSize,
        context: SettingContext(
          compactLayout: MediaQuery.sizeOf(context).shortestSide < 600,
        ),
      );
void init(){    playerController.danmaku.setDanmakuEnabled(
      GStorage.getSetting(SettingsKeys.danmakuEnabledByDefault),
    );
    _border = GStorage.getSetting(SettingsKeys.danmakuBorder);
    _opacity = GStorage.getSetting(SettingsKeys.danmakuOpacity);
    _danmakuArea = GStorage.getSetting(SettingsKeys.danmakuArea);
    _hideTop = !GStorage.getSetting(SettingsKeys.danmakuTop);
    _hideBottom = !GStorage.getSetting(SettingsKeys.danmakuBottom);
    _hideScroll = !GStorage.getSetting(SettingsKeys.danmakuScroll);
    _massiveMode = GStorage.getSetting(SettingsKeys.danmakuMassive);
    _danmakuColor = GStorage.getSetting(SettingsKeys.danmakuColor);
    _danmakuDuration = GStorage.getSetting(SettingsKeys.danmakuDuration);
    _danmakuLineHeight = GStorage.getSetting(SettingsKeys.danmakuLineHeight);
    _danmakuBiliBiliSource =
        GStorage.getSetting(SettingsKeys.danmakuBiliBiliSource);
    _danmakuGamerSource = GStorage.getSetting(SettingsKeys.danmakuGamerSource);
    _danmakuDanDanSource =
        GStorage.getSetting(SettingsKeys.danmakuDanDanSource);
    _danmakuFontWeight = GStorage.getSetting(SettingsKeys.danmakuFontWeight);
    _danmakuUseSystemFont = GStorage.getSetting(SettingsKeys.useSystemFont);
    _danmakuBorderSize = GStorage.getSetting(SettingsKeys.danmakuBorderSize);
canvasController=Canvas()..option=DanmakuOption(
                          hideTop: _hideTop,
                          hideScroll: _hideScroll,
                          hideBottom: _hideBottom,
                          area: _danmakuArea,
                          opacity: _opacity,
                          fontSize: _fontSize,
                          // Speed scaling is applied after canvas creation.
                          duration: _danmakuDuration,
                          lineHeight: _danmakuLineHeight,
                          strokeWidth: _border ? _danmakuBorderSize : 0.0,
                          fontWeight: _danmakuFontWeight,
                          massiveMode: _massiveMode,
                          fontFamily: _danmakuUseSystemFont
                              ? null
                              : customAppFontFamily,
                        );}
  void updateDanmakuSpeed(double playerSpeed) {
    final baseDuration = GStorage.getSetting(SettingsKeys.danmakuDuration);
    final followSpeed = GStorage.getSetting(SettingsKeys.danmakuFollowSpeed);

    final duration = followSpeed ? (baseDuration / playerSpeed) : baseDuration;
    canvasController
        .updateOption(canvasController.option.copyWith(duration: duration));
  }
Map<String,dynamic> cached()=>{'enabled':playerController.danmaku.enabled,'color':_danmakuColor,'bili':_danmakuBiliBiliSource,'gamer':_danmakuGamerSource,'dandan':_danmakuDanDanSource,'system':_danmakuUseSystemFont};}
class SheetWidget{final Canvas danmakuController;final void Function() onUpdateDanmakuSpeed;SheetWidget(this.danmakuController,this.onUpdateDanmakuSpeed);}class Sheet{final SheetWidget widget;late double _duration;Sheet(this.widget){_duration=GStorage.getSetting(SettingsKeys.danmakuDuration);}DanmakuOption get _option=>widget.danmakuController.option;void setState(void Function() f)=>f();
  void _applyOption(DanmakuOption option) {
    setState(() => widget.danmakuController.updateOption(option));
  }
void fontSize(double value){
                      final fontSize = value.floorToDouble();
                      _applyOption(_option.copyWith(fontSize: fontSize));
                      GStorage.putSetting<double>(
                          SettingsKeys.danmakuFontSize, fontSize);
                    }
void opacity(double value){
                      _applyOption(_option.copyWith(opacity: value));
                      GStorage.putSetting<double>(SettingsKeys.danmakuOpacity,
                          double.parse(value.toStringAsFixed(2)));
                    }
void area(double value){
                      _applyOption(_option.copyWith(area: value));
                      GStorage.putSetting<double>(
                          SettingsKeys.danmakuArea, value);
                    }
void lineHeight(double value){
                      final lineHeight = double.parse(value.toStringAsFixed(1));
                      _applyOption(_option.copyWith(lineHeight: lineHeight));
                      GStorage.putSetting<double>(
                          SettingsKeys.danmakuLineHeight, lineHeight);
                    }
void duration(double value){
                      final duration = value.roundToDouble();
                      setState(() => _duration = duration);
                      GStorage.putSetting<double>(
                          SettingsKeys.danmakuDuration, duration);
                      widget.onUpdateDanmakuSpeed();
                    }
void follow(bool? value){
                      bool followSpeed = value ??
                          !GStorage.getSetting<bool>(
                              SettingsKeys.danmakuFollowSpeed);
                      GStorage.putSetting<bool>(
                          SettingsKeys.danmakuFollowSpeed, followSpeed);
                      widget.onUpdateDanmakuSpeed();
                      setState(() {});
                    }
void scroll(bool show){
                      _applyOption(_option.copyWith(hideScroll: !show));
                      GStorage.putSetting<bool>(
                          SettingsKeys.danmakuScroll, show);
                    }
void top(bool show){
                      _applyOption(_option.copyWith(hideTop: !show));
                      GStorage.putSetting<bool>(SettingsKeys.danmakuTop, show);
                    }
void bottom(bool show){
                      _applyOption(_option.copyWith(hideBottom: !show));
                      GStorage.putSetting<bool>(
                          SettingsKeys.danmakuBottom, show);
                    }
void command(String name,dynamic value){switch(name){case 'fontSize':fontSize((value as num).toDouble());break;case 'opacity':opacity((value as num).toDouble());break;case 'area':area((value as num).toDouble());break;case 'lineHeight':lineHeight((value as num).toDouble());break;case 'duration':duration((value as num).toDouble());break;case 'follow':follow(value);break;case 'scroll':scroll(value);break;case 'top':top(value);break;case 'bottom':bottom(value);break;}}}
const double _minDanmakuTimeOffset = -180;
const double _maxDanmakuTimeOffset = 180;
const int _danmakuTimeOffsetDivisions = 36;

double normalizeDanmakuTimeOffset(double value) {
  return value
      .round()
      .clamp(_minDanmakuTimeOffset, _maxDanmakuTimeOffset)
      .toDouble();
}

String formatDanmakuTimeOffset(double value) {
  if (value == 0) {
    return '无偏移';
  }
  return '${value > 0 ? '延后' : '提前'} ${_formatDanmakuOffsetDuration(value)}';
}

String _formatDanmakuOffsetDuration(double value) {
  final totalSeconds = value.abs().round();
  final minutes = totalSeconds ~/ Duration.secondsPerMinute;
  final seconds = totalSeconds % Duration.secondsPerMinute;
  return '${minutes.toString().padLeft(2, '0')}:'
      '${seconds.toString().padLeft(2, '0')}';
}

class WidgetsBinding{static final instance=WidgetsBinding();final frames=<void Function(Duration)>[];void addPostFrameCallback(void Function(Duration) f){frames.add(f);}void flush(){for(final f in frames.toList())f(Duration.zero);frames.clear();}}
class OffsetWidget{final void Function()? onTimelineOffsetChanged;OffsetWidget(this.onTimelineOffsetChanged);}class OffsetBase{void initState(){}}class OffsetModel extends OffsetBase{final OffsetWidget widget;bool mounted=true;late double _offset;OffsetModel(this.widget);void setState(void Function() f)=>f();
  void initState() {
    super.initState();
    final storedOffset =
        GStorage.getSetting<double>(SettingsKeys.danmakuTimeOffset);
    _offset = normalizeDanmakuTimeOffset(storedOffset);
    if (_offset != storedOffset) {
      GStorage.putSetting<double>(SettingsKeys.danmakuTimeOffset, _offset);
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          widget.onTimelineOffsetChanged?.call();
        }
      });
    }
  }
  void _updateOffset(double value) {
    final offset = normalizeDanmakuTimeOffset(value);
    if (_offset == offset) {
      return;
    }
    setState(() {
      _offset = offset;
    });
    GStorage.putSetting<double>(SettingsKeys.danmakuTimeOffset, offset);
    widget.onTimelineOffsetChanged?.call();
  }
}
Map<String,dynamic> option(DanmakuOption v)=>{'fontSize':v.fontSize,'fontWeight':v.fontWeight,'fontFamily':v.fontFamily,'area':v.area,'duration':v.duration,'opacity':v.opacity,'lineHeight':v.lineHeight,'strokeWidth':v.strokeWidth,'massiveMode':v.massiveMode,'hideTop':v.hideTop,'hideBottom':v.hideBottom,'hideScroll':v.hideScroll,'safeArea':v.safeArea,'staticDuration':v.staticDuration};
void main(List<String> args){final input=jsonDecode(File(args[0]).readAsStringSync());final canvases=<dynamic>[],offsets=<dynamic>[];for(final c in input['canvas']){GStorage.values=Map<String,dynamic>.from(input['defaults']);GStorage.values.addAll(Map<String,dynamic>.from(c['settings']??{}));GStorage.writes.clear();double rate=(c['rate']??1).toDouble();final parent=Parent()..init();parent.updateDanmakuSpeed(rate);final sheet=Sheet(SheetWidget(parent.canvasController,()=>parent.updateDanmakuSpeed(rate)));final snapshots=<dynamic>[];void snap()=>snapshots.add({'cached':parent.cached(),'option':option(parent.canvasController.option),'stored':Map<String,dynamic>.from(GStorage.values),'sliderDuration':sheet._duration});snap();for(final op in c['ops']){if(op['global']!=null)GStorage.values.addAll(Map<String,dynamic>.from(op['global']));if(op['speed']!=null){rate=(op['speed'] as num).toDouble();parent.updateDanmakuSpeed(rate);}if(op['ui']!=null)sheet.command(op['ui'],op['value']);snap();}canvases.add({'id':c['id'],'snapshots':snapshots,'writes':GStorage.writes.toList()});}
for(final c in input['offset']){GStorage.values=Map<String,dynamic>.from(input['defaults']);GStorage.values['danmakuTimeOffset']=double.parse(c['stored']);GStorage.writes.clear();WidgetsBinding.instance.frames.clear();int clears=0;final model=OffsetModel(OffsetWidget(()=>clears++));final snapshots=<dynamic>[];void snap()=>snapshots.add({'value':model._offset,'stored':GStorage.values['danmakuTimeOffset'],'clears':clears,'label':formatDanmakuTimeOffset(model._offset),'duration':_formatDanmakuOffsetDuration(model._offset)});model.initState();snap();if(c['disposeBeforeFrame']==true)model.mounted=false;WidgetsBinding.instance.flush();snap();for(final value in c['updates']){model._updateOffset((value as num).toDouble());snap();}offsets.add({'id':c['id'],'snapshots':snapshots,'writes':GStorage.writes.toList()});}
File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert({'canvas':canvases,'offset':offsets})}\n');print('${canvases.length}canvas/${offsets.length}offset originalcases');}
