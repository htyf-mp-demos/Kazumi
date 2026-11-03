// Fragment shader write adapter: retain Dart doubles before backendFloat32.
class FragmentShader{final values=List<double>.filled(28,0);void setFloat(int index,double value){values[index]=value;}void dispose(){} }
class FragmentProgram{FragmentShader fragmentShader()=>FragmentShader();}
