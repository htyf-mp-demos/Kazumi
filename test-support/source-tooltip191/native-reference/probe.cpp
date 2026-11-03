#include <array>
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
struct Rect {Point origin;Size size;Float getMaxX()const{return size.width>0?origin.x+size.width:origin.x;}Float getMaxY()const{return size.height>0?origin.y+size.height:origin.y;}static Rect boundingRect(const Point &a, const Point &b, const Point &c, const Point &d) noexcept
  {
    auto leftTopPoint = a;
    auto rightBottomPoint = a;

    leftTopPoint.x = std::min(leftTopPoint.x, b.x);
    leftTopPoint.x = std::min(leftTopPoint.x, c.x);
    leftTopPoint.x = std::min(leftTopPoint.x, d.x);

    leftTopPoint.y = std::min(leftTopPoint.y, b.y);
    leftTopPoint.y = std::min(leftTopPoint.y, c.y);
    leftTopPoint.y = std::min(leftTopPoint.y, d.y);

    rightBottomPoint.x = std::max(rightBottomPoint.x, b.x);
    rightBottomPoint.x = std::max(rightBottomPoint.x, c.x);
    rightBottomPoint.x = std::max(rightBottomPoint.x, d.x);

    rightBottomPoint.y = std::max(rightBottomPoint.y, b.y);
    rightBottomPoint.y = std::max(rightBottomPoint.y, c.y);
    rightBottomPoint.y = std::max(rightBottomPoint.y, d.y);

    return {
        .origin = leftTopPoint,
        .size = {.width = rightBottomPoint.x - leftTopPoint.x, .height = rightBottomPoint.y - leftTopPoint.y}};
  }};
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

Rect Transform::applyWithCenter(const Rect& rect, const Point& center) const {
  auto a = Point{.x = rect.origin.x, .y = rect.origin.y} - center;
  auto b = Point{.x = rect.getMaxX(), .y = rect.origin.y} - center;
  auto c = Point{.x = rect.getMaxX(), .y = rect.getMaxY()} - center;
  auto d = Point{.x = rect.origin.x, .y = rect.getMaxY()} - center;

  auto vectorA = *this * Vector{.x = a.x, .y = a.y, .z = 0, .w = 1};
  auto vectorB = *this * Vector{.x = b.x, .y = b.y, .z = 0, .w = 1};
  auto vectorC = *this * Vector{.x = c.x, .y = c.y, .z = 0, .w = 1};
  auto vectorD = *this * Vector{.x = d.x, .y = d.y, .z = 0, .w = 1};

  Point transformedA{.x = vectorA.x + center.x, .y = vectorA.y + center.y};
  Point transformedB{.x = vectorB.x + center.x, .y = vectorB.y + center.y};
  Point transformedC{.x = vectorC.x + center.x, .y = vectorC.y + center.y};
  Point transformedD{.x = vectorD.x + center.x, .y = vectorD.y + center.y};

  return Rect::boundingRect(
      transformedA, transformedB, transformedC, transformedD);
}

Vector operator*(const Transform& transform, const Vector& vector) {
  return {
      .x = vector.x * transform.at(0, 0) + vector.y * transform.at(1, 0) +
          vector.z * transform.at(2, 0) + vector.w * transform.at(3, 0),
      .y = vector.x * transform.at(0, 1) + vector.y * transform.at(1, 1) +
          vector.z * transform.at(2, 1) + vector.w * transform.at(3, 1),
      .z = vector.x * transform.at(0, 2) + vector.y * transform.at(1, 2) +
          vector.z * transform.at(2, 2) + vector.w * transform.at(3, 2),
      .w = vector.x * transform.at(0, 3) + vector.y * transform.at(1, 3) +
          vector.z * transform.at(2, 3) + vector.w * transform.at(3, 3),
  };
}

Transform Transform::operator*(const Transform& rhs) const {
  if (*this == Transform::Identity()) {
    return rhs;
  }

  const auto& lhs = *this;
  auto result = Transform{};
  for (const auto& op : this->operations) {
    if (op.type == TransformOperationType::Identity &&
        !result.operations.empty()) {
      continue;
    }
    result.operations.push_back(op);
  }
  for (const auto& op : rhs.operations) {
    if (op.type == TransformOperationType::Identity &&
        !result.operations.empty()) {
      continue;
    }
    result.operations.push_back(op);
  }

  auto lhs00 = lhs.matrix[0];
  auto lhs01 = lhs.matrix[1];
  auto lhs02 = lhs.matrix[2];
  auto lhs03 = lhs.matrix[3];
  auto lhs10 = lhs.matrix[4];
  auto lhs11 = lhs.matrix[5];
  auto lhs12 = lhs.matrix[6];
  auto lhs13 = lhs.matrix[7];
  auto lhs20 = lhs.matrix[8];
  auto lhs21 = lhs.matrix[9];
  auto lhs22 = lhs.matrix[10];
  auto lhs23 = lhs.matrix[11];
  auto lhs30 = lhs.matrix[12];
  auto lhs31 = lhs.matrix[13];
  auto lhs32 = lhs.matrix[14];
  auto lhs33 = lhs.matrix[15];

  auto rhs0 = rhs.matrix[0];
  auto rhs1 = rhs.matrix[1];
  auto rhs2 = rhs.matrix[2];
  auto rhs3 = rhs.matrix[3];
  result.matrix[0] = rhs0 * lhs00 + rhs1 * lhs10 + rhs2 * lhs20 + rhs3 * lhs30;
  result.matrix[1] = rhs0 * lhs01 + rhs1 * lhs11 + rhs2 * lhs21 + rhs3 * lhs31;
  result.matrix[2] = rhs0 * lhs02 + rhs1 * lhs12 + rhs2 * lhs22 + rhs3 * lhs32;
  result.matrix[3] = rhs0 * lhs03 + rhs1 * lhs13 + rhs2 * lhs23 + rhs3 * lhs33;

  rhs0 = rhs.matrix[4];
  rhs1 = rhs.matrix[5];
  rhs2 = rhs.matrix[6];
  rhs3 = rhs.matrix[7];
  result.matrix[4] = rhs0 * lhs00 + rhs1 * lhs10 + rhs2 * lhs20 + rhs3 * lhs30;
  result.matrix[5] = rhs0 * lhs01 + rhs1 * lhs11 + rhs2 * lhs21 + rhs3 * lhs31;
  result.matrix[6] = rhs0 * lhs02 + rhs1 * lhs12 + rhs2 * lhs22 + rhs3 * lhs32;
  result.matrix[7] = rhs0 * lhs03 + rhs1 * lhs13 + rhs2 * lhs23 + rhs3 * lhs33;

  rhs0 = rhs.matrix[8];
  rhs1 = rhs.matrix[9];
  rhs2 = rhs.matrix[10];
  rhs3 = rhs.matrix[11];
  result.matrix[8] = rhs0 * lhs00 + rhs1 * lhs10 + rhs2 * lhs20 + rhs3 * lhs30;
  result.matrix[9] = rhs0 * lhs01 + rhs1 * lhs11 + rhs2 * lhs21 + rhs3 * lhs31;
  result.matrix[10] = rhs0 * lhs02 + rhs1 * lhs12 + rhs2 * lhs22 + rhs3 * lhs32;
  result.matrix[11] = rhs0 * lhs03 + rhs1 * lhs13 + rhs2 * lhs23 + rhs3 * lhs33;

  rhs0 = rhs.matrix[12];
  rhs1 = rhs.matrix[13];
  rhs2 = rhs.matrix[14];
  rhs3 = rhs.matrix[15];
  result.matrix[12] = rhs0 * lhs00 + rhs1 * lhs10 + rhs2 * lhs20 + rhs3 * lhs30;
  result.matrix[13] = rhs0 * lhs01 + rhs1 * lhs11 + rhs2 * lhs21 + rhs3 * lhs31;
  result.matrix[14] = rhs0 * lhs02 + rhs1 * lhs12 + rhs2 * lhs22 + rhs3 * lhs32;
  result.matrix[15] = rhs0 * lhs03 + rhs1 * lhs13 + rhs2 * lhs23 + rhs3 * lhs33;

  return result;
}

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
 std::cout<<"{\"id\":\""<<id<<"\",\"floatBytes\":"<<sizeof(Float)<<",\"root\":[";
 std::array<Point,4>corners{{{0,0},{402,0},{402,800},{0,800}}};for(int i=0;i<4;i++){if(i)std::cout<<",";point(origin(overlay,nullptr,corners[i]));}
 std::cout<<"],\"anchor\":[";std::array<Point,3>anchors{{{24,24},{48,24},{24,48}}};for(int i=0;i<3;i++){if(i)std::cout<<",";point(origin(overlay,&child,anchors[i]));}
 std::cout<<"],\"overlayBounds\":";rectangle(bounds(overlay,nullptr));std::cout<<",\"anchorBounds\":";rectangle(bounds(overlay,&child));std::cout<<"}";
}
} // namespace facebook::react
int main(){using namespace facebook::react;std::cout<<std::setprecision(17)<<"[";
row("identity--translate",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("identity--rotate",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1}},Transform{{0.6819983600624985,0.7313537016191705,0,0,-0.7313537016191705,0.6819983600624985,0,0,0,0,1,0,120,80,0,1}});
std::cout<<",";
row("identity--scale-skew",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1}},Transform{{1.4,-0.3,0,0,0.2,0.7,0,0,0,0,1,0,200,500,0,1}});
std::cout<<",";
row("identity--perspective",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1}},Transform{{1,0.1,0,0.002,0.2,1,0,-0.001,0,0,1,0,100,180,0,1}});
std::cout<<",";
row("translate--translate",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,20,30,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("translate--rotate",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,20,30,0,1}},Transform{{0.6819983600624985,0.7313537016191705,0,0,-0.7313537016191705,0.6819983600624985,0,0,0,0,1,0,120,80,0,1}});
std::cout<<",";
row("translate--scale-skew",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,20,30,0,1}},Transform{{1.4,-0.3,0,0,0.2,0.7,0,0,0,0,1,0,200,500,0,1}});
std::cout<<",";
row("translate--perspective",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,20,30,0,1}},Transform{{1,0.1,0,0.002,0.2,1,0,-0.001,0,0,1,0,100,180,0,1}});
std::cout<<",";
row("scale--translate",Transform{{1.7,0,0,0,0,0.65,0,0,0,0,1,0,100,30,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("scale--rotate",Transform{{1.7,0,0,0,0,0.65,0,0,0,0,1,0,100,30,0,1}},Transform{{0.6819983600624985,0.7313537016191705,0,0,-0.7313537016191705,0.6819983600624985,0,0,0,0,1,0,120,80,0,1}});
std::cout<<",";
row("scale--scale-skew",Transform{{1.7,0,0,0,0,0.65,0,0,0,0,1,0,100,30,0,1}},Transform{{1.4,-0.3,0,0,0.2,0.7,0,0,0,0,1,0,200,500,0,1}});
std::cout<<",";
row("scale--perspective",Transform{{1.7,0,0,0,0,0.65,0,0,0,0,1,0,100,30,0,1}},Transform{{1,0.1,0,0.002,0.2,1,0,-0.001,0,0,1,0,100,180,0,1}});
std::cout<<",";
row("rotate--translate",Transform{{0.8290375725550417,0.5591929034707469,0,0,-0.5591929034707469,0.8290375725550417,0,0,0,0,1,0,300,20,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("rotate--rotate",Transform{{0.8290375725550417,0.5591929034707469,0,0,-0.5591929034707469,0.8290375725550417,0,0,0,0,1,0,300,20,0,1}},Transform{{0.6819983600624985,0.7313537016191705,0,0,-0.7313537016191705,0.6819983600624985,0,0,0,0,1,0,120,80,0,1}});
std::cout<<",";
row("rotate--scale-skew",Transform{{0.8290375725550417,0.5591929034707469,0,0,-0.5591929034707469,0.8290375725550417,0,0,0,0,1,0,300,20,0,1}},Transform{{1.4,-0.3,0,0,0.2,0.7,0,0,0,0,1,0,200,500,0,1}});
std::cout<<",";
row("rotate--perspective",Transform{{0.8290375725550417,0.5591929034707469,0,0,-0.5591929034707469,0.8290375725550417,0,0,0,0,1,0,300,20,0,1}},Transform{{1,0.1,0,0.002,0.2,1,0,-0.001,0,0,1,0,100,180,0,1}});
std::cout<<",";
row("skew--translate",Transform{{1,-0.2,0,0,0.35,1.4,0,0,0,0,1,0,30,80,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("skew--rotate",Transform{{1,-0.2,0,0,0.35,1.4,0,0,0,0,1,0,30,80,0,1}},Transform{{0.6819983600624985,0.7313537016191705,0,0,-0.7313537016191705,0.6819983600624985,0,0,0,0,1,0,120,80,0,1}});
std::cout<<",";
row("skew--scale-skew",Transform{{1,-0.2,0,0,0.35,1.4,0,0,0,0,1,0,30,80,0,1}},Transform{{1.4,-0.3,0,0,0.2,0.7,0,0,0,0,1,0,200,500,0,1}});
std::cout<<",";
row("skew--perspective",Transform{{1,-0.2,0,0,0.35,1.4,0,0,0,0,1,0,30,80,0,1}},Transform{{1,0.1,0,0.002,0.2,1,0,-0.001,0,0,1,0,100,180,0,1}});
std::cout<<",";
row("flip--translate",Transform{{-1.2,0,0,0,0,0.9,0,0,0,0,1,0,600,30,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("flip--rotate",Transform{{-1.2,0,0,0,0,0.9,0,0,0,0,1,0,600,30,0,1}},Transform{{0.6819983600624985,0.7313537016191705,0,0,-0.7313537016191705,0.6819983600624985,0,0,0,0,1,0,120,80,0,1}});
std::cout<<",";
row("flip--scale-skew",Transform{{-1.2,0,0,0,0,0.9,0,0,0,0,1,0,600,30,0,1}},Transform{{1.4,-0.3,0,0,0.2,0.7,0,0,0,0,1,0,200,500,0,1}});
std::cout<<",";
row("flip--perspective",Transform{{-1.2,0,0,0,0,0.9,0,0,0,0,1,0,600,30,0,1}},Transform{{1,0.1,0,0.002,0.2,1,0,-0.001,0,0,1,0,100,180,0,1}});
std::cout<<",";
row("perspective--translate",Transform{{1.1,-0.1,0,0.001,0.3,0.9,0,-0.0003,0,0,1,0,45,80,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("perspective--rotate",Transform{{1.1,-0.1,0,0.001,0.3,0.9,0,-0.0003,0,0,1,0,45,80,0,1}},Transform{{0.6819983600624985,0.7313537016191705,0,0,-0.7313537016191705,0.6819983600624985,0,0,0,0,1,0,120,80,0,1}});
std::cout<<",";
row("perspective--scale-skew",Transform{{1.1,-0.1,0,0.001,0.3,0.9,0,-0.0003,0,0,1,0,45,80,0,1}},Transform{{1.4,-0.3,0,0,0.2,0.7,0,0,0,0,1,0,200,500,0,1}});
std::cout<<",";
row("perspective--perspective",Transform{{1.1,-0.1,0,0.001,0.3,0.9,0,-0.0003,0,0,1,0,45,80,0,1}},Transform{{1,0.1,0,0.002,0.2,1,0,-0.001,0,0,1,0,100,180,0,1}});
std::cout<<",";
row("singular-child",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1}},Transform{{0,0,0,0,0,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("rotated-singular-child",Transform{{1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1}},Transform{{0,0,0,0,1,1,0,0,0,0,1,0,100,100,0,1}});
std::cout<<",";
row("noncoplanar-depth-open",Transform{{0.7071067811865476,0,-0.7071067811865475,0,0,1,0,0,0.7071067811865475,0,0.7071067811865476,-0.002,100,50,0,1}},Transform{{1,0,0,0,0,1,0,0,0,0,1,0,100,100,80,1}});
std::cout<<"]\n";}
