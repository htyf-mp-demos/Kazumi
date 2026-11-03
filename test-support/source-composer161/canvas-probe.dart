import 'dart:convert';import 'dart:io';
List events=[];enum DanmakuItemType{scroll,top,bottom,special}class DanmakuContentItem<T>{final String text;final bool selfSend;final DanmakuItemType type;DanmakuContentItem(this.text,{this.selfSend=false,this.type=DanmakuItemType.scroll});}class SpecialDanmakuContentItem<T>extends DanmakuContentItem<T>{SpecialDanmakuContentItem(super.text);}
class DanmakuItem<T>{final DanmakuContentItem<T> content;double width,height,xPosition,yPosition;DanmakuItem({required this.content,required this.width,required this.height,this.xPosition=0,this.yPosition=0,Object? image});}
class Paragraph{double maxIntrinsicWidth=100,height=30;void dispose(){}}class DmUtils{static Paragraph generateParagraph({Object?content,Object?fontSize,Object?fontWeight,Object?fontFamily})=>Paragraph();static Object recordDanmakuImage({Object?contentParagraph,Object?content,Object?fontSize,Object?fontWeight,Object?strokeWidth,Object?devicePixelRatio,Object?fontFamily})=>Object();static Object recordSpecialDanmakuImg({Object?content,Object?fontWeight,Object?strokeWidth,Object?devicePixelRatio,Object?fontFamily})=>Object();}
class Options{bool hideScroll=false,hideTop=false,hideBottom=false,hideSpecial=false,safeArea=true,massiveMode=false;double fontSize=24,strokeWidth=2;int fontWeight=6;String?fontFamily;}
class Ticker{bool isActive=false;void start(){isActive=true;events.add('ticker-start');}}class Items<T>{final value=<DanmakuItem<T>>[];void add(DanmakuItem<T> v){value.add(v);events.add('static-notify');}}class Random{int nextInt(int max){events.add('random');return 0;}}

class Probe<T>{bool mounted=true,_running=true;final _option=Options(),_ticker=Ticker(),_staticDanmakuItems=Items<T>(),_random=Random();final _scrollDanmakuItems=<DanmakuItem<T>>[],_specialDanmakuItems=<DanmakuItem<T>>[];double _viewWidth=400,_danmakuHeight=40,devicePixelRatio=1;List<double> _trackYPositions=[];
  void _handleAddDanmaku(
    DanmakuContentItem<T> content,
    bool Function(double, double) canAdd,
  ) {
    bool added = false;

    final paragraph = DmUtils.generateParagraph(
      content: content,
      fontSize: _option.fontSize,
      fontWeight: _option.fontWeight,
      fontFamily: _option.fontFamily,
    );

    final danmakuWidth = (content.selfSend
            ? paragraph.maxIntrinsicWidth + 4
            : paragraph.maxIntrinsicWidth) +
        _option.strokeWidth;
    final danmakuHeight = paragraph.height + _option.strokeWidth;

    DanmakuItem<T> getItem(double yPos) => DanmakuItem<T>(
        yPosition: yPos,
        xPosition: _viewWidth,
        width: danmakuWidth,
        height: danmakuHeight,
        content: content,
        image: DmUtils.recordDanmakuImage(
          contentParagraph: paragraph,
          content: content,
          fontSize: _option.fontSize,
          fontWeight: _option.fontWeight,
          strokeWidth: _option.strokeWidth,
          devicePixelRatio: devicePixelRatio,
          fontFamily: _option.fontFamily,
        ));

    for (var i = 0; i < _trackYPositions.length; i++) {
      final yPosition = _trackYPositions[i];

      if (added = canAdd(yPosition, danmakuWidth)) {
        final item = getItem(yPosition);
        if (content.type == DanmakuItemType.scroll) {
          _scrollDanmakuItems.add(item);
        } else {
          if (_running) {
            _staticDanmakuItems.add(item);
          } else {
            _staticDanmakuItems.value.add(item);
          }
        }
        break;
      }

      if (content.type == DanmakuItemType.scroll &&
          i == _trackYPositions.length - 1) {
        if (content.selfSend) {
          added = true;
          _scrollDanmakuItems.add(getItem(_trackYPositions[0]));
          break;
        }

        if (_option.massiveMode) {
          added = true;
          _scrollDanmakuItems.add(getItem(
            _trackYPositions[_random.nextInt(_trackYPositions.length)],
          ));
          break;
        }
      }
    }

    paragraph.dispose();

    if (_running && added) {
      if (!_ticker.isActive) {
        _ticker.start();
      }
    }
  }
  void _addDanmaku(DanmakuContentItem<T> content) {
    if (!mounted) {
      return;
    }

    switch (content.type) {
      case DanmakuItemType.scroll:
        if (_option.hideScroll) return;
        _handleAddDanmaku(content, _scrollCanAddToTrack);
        break;
      case DanmakuItemType.top:
        if (_option.hideTop) return;
        _handleAddDanmaku(
          content,
          (yPosition, danmakuWidth) {
            return _topCanAddToTrack(yPosition);
          },
        );
        break;
      case DanmakuItemType.bottom:
        if (_option.hideBottom) return;
        _handleAddDanmaku(
          content,
          (yPosition, danmakuWidth) {
            if (_option.safeArea && yPosition <= _danmakuHeight) {
              return false;
            }
            return _bottomCanAddToTrack(yPosition);
          },
        );
        break;
      case DanmakuItemType.special:
        if (_option.hideSpecial) return;
        _specialDanmakuItems.add(
          DanmakuItem<T>(
              width: 0,
              height: 0,
              content: content,
              image: DmUtils.recordSpecialDanmakuImg(
                content: content as SpecialDanmakuContentItem,
                fontWeight: _option.fontWeight,
                strokeWidth: _option.strokeWidth,
                devicePixelRatio: devicePixelRatio,
                fontFamily: _option.fontFamily,
              )),
        );
        if (_running) {
          if (!_ticker.isActive) {
            _ticker.start();
          }
        }
        break;
    }
  }
  bool _scrollCanAddToTrack(double yPosition, double newDanmakuWidth) {
    for (DanmakuItem item in _scrollDanmakuItems) {
      if (item.yPosition == yPosition) {
        final existingEndPosition = item.xPosition + item.width;
        // 首先保证进入屏幕时不发生重叠，其次保证知道移出屏幕前不与速度慢的弹幕(弹幕宽度较小)发生重叠
        if (_viewWidth - existingEndPosition < 0) {
          return false;
        }
        if (item.width < newDanmakuWidth) {
          if ((1 -
                  ((_viewWidth - item.xPosition) / (item.width + _viewWidth))) >
              ((_viewWidth) / (_viewWidth + newDanmakuWidth))) {
            return false;
          }
        }
      }
    }
    return true;
  }
  bool _topCanAddToTrack(double yPosition) {
    for (DanmakuItem item in _staticDanmakuItems.value) {
      if (item.content.type == DanmakuItemType.top &&
          item.yPosition == yPosition) {
        return false;
      }
    }
    return true;
  }
  bool _bottomCanAddToTrack(double yPosition) {
    for (DanmakuItem item in _staticDanmakuItems.value) {
      if (item.content.type == DanmakuItemType.bottom &&
          item.yPosition == yPosition) {
        return false;
      }
    }
    return true;
  }
}
void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=[];for(final c in cases){events=[];final p=Probe()..mounted=c['mounted'].._running=c['running'].._trackYPositions=List.generate(c['rows'],(i)=>i*40.0);p._option..strokeWidth=(c['stroke']as num).toDouble()..massiveMode=c['massive']..safeArea=c['safe']..hideScroll=c['hide']..hideTop=c['hide']..hideBottom=c['hide'];if(c['full'])for(final y in p._trackYPositions){p._scrollDanmakuItems.add(DanmakuItem(content:DanmakuContentItem('old'),width:100,height:30,xPosition:400,yPosition:y));}p._addDanmaku(DanmakuContentItem('new',selfSend:c['selfSend'],type:DanmakuItemType.values.byName(c['type'])));final items=[...p._scrollDanmakuItems,...p._staticDanmakuItems.value].where((i)=>i.content.text=='new');out.add({'id':c['id'],'items':[for(final i in items){'row':i.yPosition/40,'width':i.width,'text':i.content.text}],'events':[...events]});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} complete original canvas add/track-check cases');}