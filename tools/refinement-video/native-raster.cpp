// tools/refinement-video/native-raster.cpp — Rasterize measured CPU skin geometry without claiming GPU appearance.
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <fstream>
#include <iostream>
#include <limits>
#include <stdexcept>
#include <string>
#include <vector>

struct V {double x,y,z;};
V operator+(V a,V b){return {a.x+b.x,a.y+b.y,a.z+b.z};}
V operator-(V a,V b){return {a.x-b.x,a.y-b.y,a.z-b.z};}
V operator*(V a,double n){return {a.x*n,a.y*n,a.z*n};}
double dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
V cross(V a,V b){return {a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
V unit(V v){double n=std::sqrt(dot(v,v));return n>1e-14?v*(1/n):V{0,1,0};}
template<class T>void read(std::istream &f,T *p,size_t n){
  if(n>std::numeric_limits<size_t>::max()/sizeof(T))throw std::runtime_error("Oversized geometry");
  if(!f.read(reinterpret_cast<char*>(p),n*sizeof(T)))throw std::runtime_error("Truncated geometry");
}
struct P{double x,y,z;};
class Raster {
 public:
  int w,h;std::vector<unsigned char> rgb;std::vector<double> z;
  V right,up,view,centre;double scale;
  Raster(int width,int height,const std::array<float,6> &b,double yaw,double pitch):w(width),h(height),rgb(w*h*3),z(w*h){
    right={std::cos(yaw),0,-std::sin(yaw)};
    view={std::sin(yaw)*std::cos(pitch),std::sin(pitch),std::cos(yaw)*std::cos(pitch)};
    up=cross(view,right);centre={(b[0]+b[3])/2.,(b[1]+b[4])/2.,(b[2]+b[5])/2.};
    double minx=1e30,maxx=-1e30,miny=1e30,maxy=-1e30;
    for(int i=0;i<8;i++){V q={b[(i&1)?3:0],b[(i&2)?4:1],b[(i&4)?5:2]};q=q-centre;
      minx=std::min(minx,dot(q,right));maxx=std::max(maxx,dot(q,right));miny=std::min(miny,dot(q,up));maxy=std::max(maxy,dot(q,up));}
    scale=std::min((w-70.)/std::max(.5,maxx-minx),(h-60.)/std::max(.5,maxy-miny));
  }
  P project(V q)const{q=q-centre;return {w/2.+scale*dot(q,right),h/2.-scale*dot(q,up),dot(q,view)};}
  void clear(){
    std::fill(z.begin(),z.end(),-1e30);
    for(int y=0;y<h;y++)for(int x=0;x<w;x++){size_t k=(y*w+x)*3;double t=double(y)/h;
      rgb[k]=uint8_t(14+5*t);rgb[k+1]=uint8_t(21+7*t);rgb[k+2]=uint8_t(31+9*t);}
  }
  static double edge(P a,P b,double x,double y){return (x-a.x)*(b.y-a.y)-(y-a.y)*(b.x-a.x);}
  void triangle(V a,V b,V c,V ca,V cb,V cc,bool light=true){
    P p=project(a),q=project(b),r=project(c);double area=edge(p,q,r.x,r.y);
    if(std::abs(area)<1e-10)return;
    int x0=std::max(0,int(std::floor(std::min({p.x,q.x,r.x})))),x1=std::min(w-1,int(std::ceil(std::max({p.x,q.x,r.x}))));
    int y0=std::max(0,int(std::floor(std::min({p.y,q.y,r.y})))),y1=std::min(h-1,int(std::ceil(std::max({p.y,q.y,r.y}))));
    double shade=light?.42+.58*std::abs(dot(unit(cross(b-a,c-a)),unit(V{-.4,.85,.6}))):1;
    for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){
      double wa=edge(q,r,x+.5,y+.5)/area,wb=edge(r,p,x+.5,y+.5)/area,wc=1-wa-wb;
      if(wa<0||wb<0||wc<0)continue;
      double depth=wa*p.z+wb*q.z+wc*r.z;size_t at=size_t(y)*w+x;if(depth<=z[at])continue;
      z[at]=depth;V color=(ca*wa+cb*wb+cc*wc)*shade;
      std::array<double,3> channels={color.x,color.y,color.z};
      for(int j=0;j<3;j++){double v=std::clamp(channels[j],0.,1.);v=v<=.0031308?12.92*v:1.055*std::pow(v,1/2.4)-.055;rgb[at*3+j]=uint8_t(std::clamp(std::round(v*255),0.,255.));}
    }
  }
  void line(V a,V b,std::array<unsigned char,3> c){
    P p=project(a),q=project(b);int n=std::max(1,int(std::ceil(std::max(std::abs(q.x-p.x),std::abs(q.y-p.y)))));
    for(int i=0;i<=n;i++){double t=double(i)/n;int x=int(std::round(p.x+(q.x-p.x)*t)),y=int(std::round(p.y+(q.y-p.y)*t));if(x<0||y<0||x>=w||y>=h)continue;
      size_t at=size_t(y)*w+x;double depth=p.z+(q.z-p.z)*t;if(depth<z[at]-.003)continue;z[at]=depth;for(int k=0;k<3;k++)rgb[at*3+k]=c[k];}
  }
  void floor(){
    V a{-7,0,-7},b{7,0,-7},c{7,0,7},d{-7,0,7},color{.032,.045,.065};
    triangle(a,b,c,color,color,color,false);triangle(a,c,d,color,color,color,false);
    for(int i=-7;i<=7;i++){auto col=i==0?std::array<unsigned char,3>{55,82,103}:std::array<unsigned char,3>{36,51,67};
      line({double(i),.001,-7},{double(i),.001,7},col);line({-7,.001,double(i)},{7,.001,double(i)},col);}
  }
};
int main(int argc,char **argv){
  try{
    if(argc<4||argc>6)throw std::runtime_error("Usage: native-raster GEOMETRY WIDTH HEIGHT [YAW_DEG PITCH_DEG]");
    int w=std::stoi(argv[2]),h=std::stoi(argv[3]);if(w<128||h<128||w>4096||h>4096)throw std::runtime_error("Invalid render size");
    double yaw=(argc>4?std::stod(argv[4]):32)*std::acos(-1)/180,pitch=(argc>5?std::stod(argv[5]):16)*std::acos(-1)/180;
    if(!std::isfinite(yaw)||!std::isfinite(pitch))throw std::runtime_error("Invalid camera");
    std::ifstream f(argv[1],std::ios::binary);char magic[8];read(f,magic,8);if(std::string(magic,8)!=std::string("FRWFPV1\0",8))throw std::runtime_error("Unknown geometry");
    uint32_t nv,nt,nf;read(f,&nv,1);read(f,&nt,1);read(f,&nf,1);if(!nv||nv>2000000||!nt||nt>4000000||!nf||nf>20000)throw std::runtime_error("Invalid geometry inventory");
    std::array<float,6> bounds;read(f,bounds.data(),6);for(float v:bounds)if(!std::isfinite(v)||std::abs(v)>10000)throw std::runtime_error("Invalid geometry bounds");
    for(int i=0;i<3;i++)if(bounds[i]>bounds[i+3])throw std::runtime_error("Inverted geometry bounds");
    std::vector<uint32_t> indices(size_t(nt)*3);read(f,indices.data(),indices.size());for(auto i:indices)if(i>=nv)throw std::runtime_error("Triangle outside vertex inventory");
    std::vector<float> colors(size_t(nv)*3),positions(size_t(nv)*3);read(f,colors.data(),colors.size());for(float v:colors)if(!std::isfinite(v))throw std::runtime_error("Nonfinite colour");
    Raster r(w,h,bounds,yaw,pitch);
    auto value=[](const std::vector<float>& a,uint32_t i){return V{a[i*3],a[i*3+1],a[i*3+2]};};
    uint32_t previous=0;
    for(uint32_t frame=0;frame<nf;frame++){
      uint32_t index;read(f,&index,1);if(frame&&index<=previous)throw std::runtime_error("Discontinuous frame order");previous=index;
      read(f,positions.data(),positions.size());for(float v:positions)if(!std::isfinite(v)||std::abs(v)>10000)throw std::runtime_error("Invalid world vertex");
      r.clear();r.floor();
      for(size_t t=0;t<indices.size();t+=3){uint32_t a=indices[t],b=indices[t+1],c=indices[t+2];r.triangle(value(positions,a),value(positions,b),value(positions,c),value(colors,a),value(colors,b),value(colors,c));}
      std::cout.write(reinterpret_cast<char*>(r.rgb.data()),r.rgb.size());if(!std::cout)throw std::runtime_error("Render consumer stopped");
    }
    if(f.peek()!=std::char_traits<char>::eof())throw std::runtime_error("Unrecorded geometry bytes");
  }catch(const std::exception& e){std::cerr<<"Native CPU raster: "<<e.what()<<"\n";return 1;}
}
