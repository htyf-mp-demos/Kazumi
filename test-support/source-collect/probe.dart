import 'dart:convert';
import 'dart:io';
part 'source-query.dart';part 'source-type.dart';part 'source-poster.dart';part 'source-layout.dart';
// Explicit DTO/linear text-scaler/viewport adapters; no Hive/widgets/engine.
class BangumiItem {BangumiItem(this.id,this.name,this.nameCn,this.alias,this.ratingScore,this.airDate);final int id;final String name,nameCn,airDate;final List<String>alias;final double ratingScore;}
class CollectedBangumi {CollectedBangumi(this.bangumiItem,this.time,this.type);final BangumiItem bangumiItem;final DateTime time;final int type;}
class TextScaler {TextScaler(this.factor);final double factor;double scale(num n)=>n*factor;}
class Size {Size(this.width,this.height);final double width,height;}
class Constraints {Constraints(this.maxWidth,this.maxHeight);final double maxWidth,maxHeight;}
enum Orientation {portrait,landscape}
class Context {Context(this.window,this.scaler);final Size window;final TextScaler scaler;}
class MediaQuery {static Orientation orientationOf(Context c)=>c.window.height>c.window.width?Orientation.portrait:Orientation.landscape;static TextScaler textScalerOf(Context c)=>c.scaler;}
double number(dynamic v)=>v is String?double.parse(v):(v as num).toDouble();
void main(List<String>args){final rows=jsonDecode(File(args.single).readAsStringSync())as List;final output=rows.map((dynamic raw){final r=raw as Map<String,dynamic>;
 if(r['kind']=='query'){final items=(r['items']as List).map((dynamic row)=>CollectedBangumi(BangumiItem(row['id'],row['name'],row['nameCn'],(row['aliases']as List).cast<String>(),number(row['score']),row['date']),DateTime.fromMillisecondsSinceEpoch(row['time']),row['type']));final q=CollectLibraryQuery(items,r['query']);final type=r['type']==null?null:CollectType.fromValue(r['type']);final sort=CollectSort.values.byName(r['sort']);return{'name':r['name'],'counts':[for(final t in [null,...CollectType.values.where((t)=>t.isCollected)])q.count(t)],'ids':[for(final e in q.results(type,sort))e.bangumiItem.id],'titles':[for(final e in q.results(type,sort))CollectLibraryQuery.titleOf(e)]};}
 if(r['kind']=='date'){final d=DateTime.tryParse(r['date']);return{'name':r['name'],'value':d==null?null:{'micros':d.microsecondsSinceEpoch.toString(),'year':d.year}};}
 if(r['kind']=='layout'){final context=Context(Size(number(r['windowWidth']),number(r['windowHeight'])),TextScaler(number(r['scale'])));return{'name':r['name'],...SourceLayout.compute(Constraints(number(r['width']),number(r['height'])),context,r['mobile'])};}
 if(r['kind']=='poster'){final width=number(r['width']),scaler=TextScaler(number(r['scale']));return{'name':r['name'],'compact':SourcePoster._isCompact(width),'titleHeight':SourcePoster._titleHeight(scaler,compact:SourcePoster._isCompact(width)),'detailsHeight':SourcePoster._detailsHeight(scaler),'statusHeight':SourcePoster._statusHeight(scaler),'stacked':SourcePoster._stackCompactActions(width,scaler,showRating:r['rating'],showStatus:r['status']),'actionsHeight':SourcePoster._compactActionsHeight(width,scaler,showRating:r['rating'],showStatus:r['status']),'height':SourcePoster.extent(width,scaler,showRating:r['rating'],showStatus:r['status'])};}
 throw StateError('Unknown case');}).toList();stdout.write(jsonEncode(output));}
