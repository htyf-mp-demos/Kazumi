part of 'probe.dart';
class SourceLayout {
static Map<String,dynamic> compute(Constraints constraints,Context context,bool mobile){
final window=context.window;
          final compact = constraints.maxWidth < 600;
          final paged = mobile &&
              MediaQuery.orientationOf(context) == Orientation.portrait &&
              constraints.maxHeight > 320;
          final width = constraints.maxWidth.clamp(0.0, 1560.0);
          final inset =
              (constraints.maxWidth - width) / 2 + (compact ? 16.0 : 32.0);

final contentWidth=constraints.maxWidth-inset*2;
final l=list(contentWidth,context);final g=grid(contentWidth,context);return{'compact':compact,'paged':paged,'inset':inset,'contentWidth':contentWidth,...l,...g};}
static Map<String,dynamic> list(double contentWidth,Context context){
    const spacing = 12.0;
    final textScale = (MediaQuery.textScalerOf(context).scale(14) / 14)
        .clamp(1.0, double.infinity);
    final minWidth = 300 + 160 * (textScale - 1);
    final preferredWidth = 400 + 160 * (textScale - 1);
    final maxColumns =
        ((contentWidth + spacing) / (minWidth + spacing)).floor().clamp(1, 12);
    final columns = ((contentWidth + spacing) / (preferredWidth + spacing))
        .ceil()
        .clamp(1, maxColumns);

return {'listColumns':columns,'listSpacing':spacing};}
static Map<String,dynamic> grid(double contentWidth,Context context){
    final portrait = MediaQuery.orientationOf(context) == Orientation.portrait;
    final spacing = portrait ? (contentWidth < 600 ? 8.0 : 12.0) : 16.0;
    final scaler = MediaQuery.textScalerOf(context);
    final textScale = (scaler.scale(14) / 14).clamp(1.0, double.infinity);
    final minWidth =
        (contentWidth < 600 ? 136.0 : 172.0) + 32 * (textScale - 1);
    final columns = portrait
        ? 3
        : ((contentWidth + spacing) / (minWidth + spacing)).floor().clamp(1, 6);
    final width = (contentWidth - spacing * (columns - 1)) / columns;

return {'gridColumns':columns,'gridSpacing':spacing,'gridRowSpacing':portrait?12:spacing,'posterWidth':width};}
}
