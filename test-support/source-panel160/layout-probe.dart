import 'dart:convert';import 'dart:io';
class BuildContext{}class Widget{const Widget({this.key});final Object? key;}abstract class StatelessWidget extends Widget{const StatelessWidget({super.key});Widget build(BuildContext context);}
class Node extends Widget{final String type;final Map<String,dynamic> props;final List<Widget> children;Node(this.type,{this.props=const{},this.children=const[]});}
class BoxConstraints{final double maxWidth,maxHeight;BoxConstraints(this.maxWidth,this.maxHeight);}late BoxConstraints current;
class LayoutBuilder extends Widget{final Widget Function(BuildContext,BoxConstraints) builder;LayoutBuilder({required this.builder});}class Builder extends Widget{final Widget Function(BuildContext) builder;Builder({required this.builder});}
class SafeArea extends Node{SafeArea({bool top=true,bool bottom=true,bool left=true,bool right=true,required Widget child}):super('SafeArea',props:{'top':top,'bottom':bottom,'left':left,'right':right},children:[child]);}
class Alignment{static const centerRight='centerRight';}class Stack extends Node{Stack({Object? alignment,required List<Widget> children}):super('Stack',props:{'alignment':alignment},children:children);}class Column extends Node{Column({required List<Widget> children}):super('Column',children:children);}
class Flexible extends Node{Flexible({int flex=1,required Widget child}):super('Flexible',props:{'flex':flex},children:[child]);}class Expanded extends Node{Expanded({required Widget child}):super('Expanded',children:[child]);}
class SizedBox extends Node{SizedBox({double? height,double? width,Widget? child}):super('SizedBox',props:{'height':height?.isInfinite==true?'Infinity':height,'width':width?.isInfinite==true?'Infinity':width},children:child==null?[]:[child]);}class AspectRatio extends Node{AspectRatio({required double aspectRatio,required Widget child}):super('AspectRatio',props:{'aspectRatio':aspectRatio},children:[child]);}
dynamic serialize(Widget w){if(w is StatelessWidget)return serialize(w.build(BuildContext()));if(w is LayoutBuilder)return serialize(w.builder(BuildContext(),current));if(w is Builder)return serialize(w.builder(BuildContext()));final n=w as Node;return {'type':n.type,'props':n.props,'children':[for(final c in n.children)serialize(c)]};}

typedef VideoPlayerLayout = ({bool fillsWindow, bool hasSidePanel});

/// Fullscreen fills the available window; rotation belongs to the OS.
class VideoPageLayout extends StatelessWidget {
  const VideoPageLayout({
    super.key,
    required this.fullscreen,
    required this.isPip,
    required this.playerBuilder,
    required this.tabs,
    this.sidePanel,
  });

  final bool fullscreen;
  final bool isPip;
  final Widget Function(BuildContext context, VideoPlayerLayout layout)
      playerBuilder;
  final Widget tabs;
  final Widget? sidePanel;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, constraints) {
      final fillsWindow =
          fullscreen || isPip || constraints.maxWidth > constraints.maxHeight;
      final hasSidePanel = fillsWindow && !isPip && sidePanel != null;
      return SafeArea(
        top: !fillsWindow,
        bottom: !fillsWindow,
        left: !fillsWindow,
        right: !fillsWindow,
        child: Stack(
          alignment: Alignment.centerRight,
          children: [
            Column(
              children: [
                Flexible(
                  flex: fillsWindow ? 1 : 0,
                  child: SizedBox(
                    height: fillsWindow ? double.infinity : null,
                    width: double.infinity,
                    child: AspectRatio(
                      aspectRatio: 16 / 9,
                      child: Builder(
                          builder: (context) => playerBuilder(context, (
                                fillsWindow: fillsWindow,
                                hasSidePanel: hasSidePanel
                              ))),
                    ),
                  ),
                ),
                if (!fillsWindow) Expanded(child: tabs),
              ],
            ),
            if (hasSidePanel) sidePanel!,
          ],
        ),
      );
    });
  }
}

void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final output=<dynamic>[];for(final c in cases){current=BoxConstraints((c['width'] as num).toDouble(),(c['height'] as num).toDouble());final widget=VideoPageLayout(fullscreen:c['fullscreen'],isPip:c['pip'],playerBuilder:(context,layout)=>Node('player',props:{'fillsWindow':layout.fillsWindow,'hasSidePanel':layout.hasSidePanel}),tabs:Node('tabs'),sidePanel:c['side']?Node('side'):null);output.add({'id':c['id'],'tree':serialize(widget)});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(output)}\n');print('${output.length} actual original page layout cases');}