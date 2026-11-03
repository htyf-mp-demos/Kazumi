import 'dart:io';import 'dart:convert';import 'dart:typed_data';
// Explicit RGBA construction/unused-style type adapters; copied source methods follow.
class Color{final double r,g,b,a;Color(this.r,this.g,this.b,this.a);
static int _floatToInt8(double x) {
    return (x * 255.0).round().clamp(0, 255);
  }
int toARGB32() {
    return _floatToInt8(a) << 24 |
        _floatToInt8(r) << 16 |
        _floatToInt8(g) << 8 |
        _floatToInt8(b) << 0;
  }
int get value => toARGB32();
}
class TextDecoration{final int _mask;TextDecoration(this._mask);}class TextDecorationStyle{final int index;TextDecorationStyle(this.index);}class FontWeight{final int value;FontWeight(this.value);}class FontStyle{final int index;FontStyle(this.index);}class TextBaseline{final int index;TextBaseline(this.index);}class Locale{}class Paint{}class Shadow{}class FontFeature{}class FontVariation{}
Int32List _encodeTextStyle(
  Color? color,
  TextDecoration? decoration,
  Color? decorationColor,
  TextDecorationStyle? decorationStyle,
  double? decorationThickness,
  FontWeight? fontWeight,
  FontStyle? fontStyle,
  TextBaseline? textBaseline,
  String? fontFamily,
  List<String>? fontFamilyFallback,
  double? fontSize,
  double? letterSpacing,
  double? wordSpacing,
  double? height,
  Locale? locale,
  Paint? background,
  Paint? foreground,
  List<Shadow>? shadows,
  List<FontFeature>? fontFeatures,
  List<FontVariation>? fontVariations,
) {
  final result = Int32List(9);
  // The 0th bit of result[0] is reserved for leadingDistribution.

  if (color != null) {
    result[0] |= 1 << 1;
    result[1] = color.value;
  }
  if (decoration != null) {
    result[0] |= 1 << 2;
    result[2] = decoration._mask;
  }
  if (decorationColor != null) {
    result[0] |= 1 << 3;
    result[3] = decorationColor.value;
  }
  if (decorationStyle != null) {
    result[0] |= 1 << 4;
    result[4] = decorationStyle.index;
  }
  if (fontWeight != null) {
    result[0] |= 1 << 5;
    result[5] = fontWeight.value;
  }
  if (fontStyle != null) {
    result[0] |= 1 << 6;
    result[6] = fontStyle.index;
  }
  if (textBaseline != null) {
    result[0] |= 1 << 7;
    result[7] = textBaseline.index;
  }
  if (decorationThickness != null) {
    result[0] |= 1 << 8;
  }
  if (fontFamily != null || (fontFamilyFallback != null && fontFamilyFallback.isNotEmpty)) {
    result[0] |= 1 << 9;
    // Passed separately to native.
  }
  if (fontSize != null) {
    result[0] |= 1 << 10;
    // Passed separately to native.
  }
  if (letterSpacing != null) {
    result[0] |= 1 << 11;
    // Passed separately to native.
  }
  if (wordSpacing != null) {
    result[0] |= 1 << 12;
    // Passed separately to native.
  }
  if (height != null) {
    result[0] |= 1 << 13;
    // Passed separately to native.
  }
  if (locale != null) {
    result[0] |= 1 << 14;
    // Passed separately to native.
  }
  if (background != null) {
    result[0] |= 1 << 15;
    // Passed separately to native.
  }
  if (foreground != null) {
    result[0] |= 1 << 16;
    // Passed separately to native.
  }
  if (shadows != null) {
    result[0] |= 1 << 17;
    // Passed separately to native.
  }
  if (fontFeatures != null) {
    result[0] |= 1 << 18;
    // Passed separately to native.
  }
  if (fontVariations != null) {
    result[0] |= 1 << 19;
    // Passed separately to native.
  }

  return result;
}
void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];for(final c in cases){final v=(c['rgba'] as List).map((n)=>(n as num).toDouble()).toList(),color=Color(v[0],v[1],v[2],v[3]);final encoded=_encodeTextStyle(color,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null);final argb=color.value;results.add({'id':c['id'],'group':c['group'],'rgba':v,'argb':argb,'encoded':encoded.toList(),'rgbaBytes':[(argb>>16)&255,(argb>>8)&255,argb&255,(argb>>24)&255]});}File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');}
