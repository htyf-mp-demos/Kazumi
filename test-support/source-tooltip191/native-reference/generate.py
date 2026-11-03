import pathlib,json,hashlib
root=pathlib.Path('/Users/dgz/code/github/Kazumi/htyf');out=pathlib.Path('/private/tmp/tooltip191-native-review')
t=root/'node_modules/react-native/ReactCommon/react/renderer/graphics/Transform.cpp';s=t.read_text()
def extract(s,signature):
 a=s.index(signature);b=s.index('{',a);i=b+1;depth=1
 while depth:
  depth+=(s[i]=='{')-(s[i]=='}');i+=1
 return s[a:i]
methods={sig:extract(s,sig) for sig in ['Rect Transform::applyWithCenter(', 'Vector operator*(const Transform& transform, const Vector& vector)', 'Transform Transform::operator*(']}
rect=(root/'node_modules/react-native/ReactCommon/react/renderer/graphics/Rect.h').read_text();bound=extract(rect,'static Rect boundingRect(')
header='''#include <array>
#include <vector>
#include <algorithm>
#include <iostream>
#include <iomanip>
#ifdef RN_FLOAT_ANDROID
#include "/Users/dgz/code/github/Kazumi/htyf/node_modules/react-native/ReactCommon/react/renderer/graphics/platform/android/react/renderer/graphics/Float.h"
#else
#include "/Users/dgz/code/github/Kazumi/htyf/node_modules/react-native/ReactCommon/react/renderer/graphics/platform/ios/react/renderer/graphics/Float.h"
#endif
namespace facebook::react {
// Explicit minimum type ports. Arithmetic below delegates to complete native methods.
struct Point {Float x=0,y=0; Point operator-(const Point&r)const{return{x-r.x,y-r.y};}};
struct Size {Float width=0,height=0;};
struct Rect {Point origin;Size size;Float getMaxX()const{return size.width>0?origin.x+size.width:origin.x;}Float getMaxY()const{return size.height>0?origin.y+size.height:origin.y;}'''
header+=bound+'''};
struct Vector {Float x=0,y=0,z=0,w=0;};
enum class TransformOperationType{Identity}; struct Operation {TransformOperationType type;};
struct Transform {
 std::array<Float,16>matrix{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1};std::vector<Operation>operations;
 static Transform Identity(){return {};};bool operator==(const Transform&r)const{return matrix==r.matrix;}
 const Float&at(int i,int j)const noexcept{return matrix[i*4+j];}
 Transform operator*(const Transform&rhs)const;
 Rect applyWithCenter(const Rect&rect,const Point&center)const;
};
Vector operator*(const Transform&transform,const Vector&vector);
'''
body='\n\n'.join(methods.values())
driver='''
// Explicit tree/transform-origin ports: fixtures are origin-zero matrices.
// RN transformOrigin=(0,0,0) resolves T(-center)*M*T(center); native metrics then
// applyWithCenter using that node center. Each ancestor discards output z/w.
Transform translation(Float x,Float y){Transform t;t.matrix[12]=x;t.matrix[13]=y;return t;}
Transform compensated(const Transform&m,Point c){return translation(-c.x,-c.y)*m*translation(c.x,c.y);}
Rect step(const Transform&m,Point c,Rect r){return compensated(m,c).applyWithCenter(r,c);}
Point origin(const Transform&overlay,const Transform*child,Point p){Rect r{p,{0,0}};if(child)r=step(*child,{24,24},r);return step(overlay,{201,400},r).origin;}
Rect bounds(const Transform&overlay,const Transform*child){Rect r{{0,0},child?Size{48,48}:Size{402,800}};if(child)r=step(*child,{24,24},r);return step(overlay,{201,400},r);}
void point(Point p){std::cout<<"["<<p.x<<","<<p.y<<"]";}
void rectangle(Rect r){std::cout<<"["<<r.origin.x<<","<<r.origin.y<<","<<r.size.width<<","<<r.size.height<<"]";}
void row(const char*id,Transform overlay,Transform child){
 std::cout<<"{\\"id\\":\\""<<id<<"\\",\\"floatBytes\\":"<<sizeof(Float)<<",\\"root\\":[";
 std::array<Point,4>corners{{{0,0},{402,0},{402,800},{0,800}}};for(int i=0;i<4;i++){if(i)std::cout<<",";point(origin(overlay,nullptr,corners[i]));}
 std::cout<<"],\\"anchor\\":[";std::array<Point,3>anchors{{{24,24},{48,24},{24,48}}};for(int i=0;i<3;i++){if(i)std::cout<<",";point(origin(overlay,&child,anchors[i]));}
 std::cout<<"],\\"overlayBounds\\":";rectangle(bounds(overlay,nullptr));std::cout<<",\\"anchorBounds\\":";rectangle(bounds(overlay,&child));std::cout<<"}";
}
} // namespace facebook::react
int main(){using namespace facebook::react;std::cout<<std::setprecision(17)<<"[";
'''
cases=json.loads((root/'test-support/source-tooltip191/cases.json').read_text())
for i,c in enumerate(cases):
 if i:driver+='std::cout<<",";\n'
 fmt=lambda m:'Transform{{'+','.join(str(v) for v in m)+'}}'
 driver+='row('+json.dumps(c['id'])+','+fmt(c['overlay'])+','+fmt(c['child'])+');\n'
driver+='std::cout<<"]\\n";}\n'
(out/'probe.cpp').write_text(header+'\n'+body+'\n'+driver)
records=[]
for sig,b in methods.items():records.append({'signature':sig,'source':str(t),'startLine':s[:s.index(b)].count('\n')+1,'sha256':hashlib.sha256(b.encode()).hexdigest(),'byteExactInProbe':b in (out/'probe.cpp').read_text()})
(out/'provenance.json').write_text(json.dumps({'methods':records,'sourceSha256':hashlib.sha256(t.read_bytes()).hexdigest(),'probeSha256':hashlib.sha256((out/'probe.cpp').read_bytes()).hexdigest(),'casesSha256':hashlib.sha256((root/'test-support/source-tooltip191/cases.json').read_bytes()).hexdigest(),'ports':['Minimum Point/Size/Rect/Transform declarations; actual iOS/Android Float header included','Rect::boundingRect copied complete byte exact','Matrix multiplication copied complete byte exact; empty operations lists and matrix equality port','Explicit tree chain child then overlay, roots pass overlay only; every step uses native applyWithCenter and discards z/w','transformOrigin=(0,0,0) compensation T(-center)*M*T(center) using native multiplication; child center24,24; overlay201,400','No layout origins (fixture matrices include translation); no scrolling/viewport/rounding/clipping/native UI/runtime']},indent=2)+'\n')
