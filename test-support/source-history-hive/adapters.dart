part of 'probe.dart';
// Only logger, unused HiveList and sorted in-memory keystore are adapters.
class Logger {static bool bigIntWarning=false,crcRecomputeWarning=false;static void w(Object? o){}static void d(Object?o){}}
class HiveWarning {static const bigInt='',crcRecomputeNeeded='';}
abstract class HiveList implements List<dynamic>{}
class HiveListImpl extends ListBase<dynamic> implements HiveList {HiveListImpl.lazy(this.boxName,this.data);final String boxName;final List data;int get length=>data.length;set length(int v)=>data.length=v;dynamic operator[](int i)=>data[i];void operator[]=(int i,dynamic v)=>data[i]=v;}
class Keystore {final Map<Object,Frame> frames={};void insert(Frame frame,{bool notify=false}){if(frame.deleted){frames.remove(frame.key);}else{frames[frame.key]=frame;}}List<Frame>get sorted=>frames.values.toList()..sort((a,b)=>defaultKeyComparator(a.key,b.key));}
class BangumiTag {
  final String name;
  final int count;
  final int totalCount;

  BangumiTag({
    required this.name,
    required this.count,
    required this.totalCount,
  });

  factory BangumiTag.fromJson(Map<String, dynamic> json) {
    return BangumiTag(
      name: json['name'] ?? '',
      count: json['count'] ?? 0,
      totalCount: json['total_cont'] ?? 0,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'name': name,
      'count': count,
      'total_cont': totalCount,
    };
  }
}

class BangumiItem {BangumiItem({required this.id,required this.type,required this.name,required this.nameCn,required this.summary,required this.airDate,required this.airWeekday,required this.rank,required this.images,required this.tags,required this.alias,required this.ratingScore,required this.votes,required this.votesCount,required this.info});final int id,type,airWeekday,rank,votes;final String name,nameCn,summary,airDate,info;final Map<String,String>images;final List<BangumiTag>tags;final List<String>alias;final double ratingScore;final List<int>votesCount;}
class CollectedBangumi{CollectedBangumi(this.bangumiItem,this.time,this.type);final BangumiItem bangumiItem;final DateTime time;final int type;}
class BangumiCollection{BangumiCollection(this.bangumiId,this.type,this.updatedAt,this.item);final int bangumiId;final BangumiCollectionType type;final DateTime updatedAt;final BangumiItem item;BangumiItem toBangumiItem()=>item;}
class CollectedBangumiChange{CollectedBangumiChange(this.id,this.bangumiID,this.action,this.type,this.timestamp);final int id,bangumiID,action,type,timestamp;}
