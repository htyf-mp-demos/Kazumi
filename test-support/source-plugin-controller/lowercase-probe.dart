import 'dart:convert';
import 'dart:io';
void main(){final rows=<List<int>>[];for(var n=0;n<=0x10ffff;n++){if(n>=0xd800&&n<=0xdfff)continue;final c=String.fromCharCode(n),lower=c.toLowerCase();if(lower!=c){if(lower.runes.length!=1)throw StateError('Expansion at $n');if(('X'+c+'Σ').toLowerCase()!=('x'+lower+'σ'))throw StateError('Context at $n');rows.add([n,lower.runes.single]);}}stdout.write(jsonEncode(rows));}
