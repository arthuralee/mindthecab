// Development only. Invokes the official release assembly; no train algorithms copied here.
using System;
using System.IO;
using System.Reflection;
using System.Runtime.Serialization;
using System.Globalization;
class Probe {
 static Assembly assembly;
 static Type T(string name){return assembly.GetType(name,true);}
 static object U(string name){return FormatterServices.GetUninitializedObject(T(name));}
 static object N(string name,params object[] args){return Activator.CreateInstance(T(name),args);}
 static void S(object instance,string field,object value){
  Type type=instance.GetType();FieldInfo f=null;while(type!=null&&f==null){f=type.GetField(field,BindingFlags.Instance|BindingFlags.Public|BindingFlags.NonPublic|BindingFlags.DeclaredOnly);type=type.BaseType;}
  if(f==null)throw new Exception("Field missing "+field);if(f.FieldType.IsEnum)value=Enum.ToObject(f.FieldType,value);f.SetValue(instance,value);
 }
 static double D(object instance,string field){return Convert.ToDouble(instance.GetType().GetField(field).GetValue(instance));}
 static void Row(string kind,string name,int tick,double speed,double value){Console.WriteLine(kind+","+name+","+tick+","+speed.ToString("R",CultureInfo.InvariantCulture)+","+value.ToString("R",CultureInfo.InvariantCulture));}
 static void Brake(string name,bool emergency,double speed,int notch) {
  object train=U("TrainManager.Trains.TrainBase"), car=U("TrainManager.Car.CarBase");S(car,"baseTrain",train);
  object handles=Activator.CreateInstance(T("TrainManager.Handles.CabHandles"));
  object eb=N("TrainManager.Handles.EmergencyHandle",train);S(eb,"Actual",emergency);S(handles,"EmergencyBrake",eb);
  object reverser=N("TrainManager.Handles.ReverserHandle",train);S(reverser,"Actual",1);S(handles,"Reverser",reverser);
  object handle=N("TrainManager.Handles.BrakeHandle",3,eb,train);S(handle,"Actual",notch);S(handles,"Brake",handle);S(train,"Handles",handles);
  Array curves=Array.CreateInstance(T("TrainManager.Power.AccelerationCurve"),1);curves.SetValue(N("TrainManager.Power.BveDecelerationCurve",4/3.6),0);
  object traction=N("TrainManager.Motor.BVEMotorCar",car,curves);S(car,"TractionModel",traction);
  object brake=N("TrainManager.BrakeSystems.ElectricCommandBrake",Enum.ToObject(T("TrainManager.BrakeSystems.EletropneumaticBrakeType"),2),car,2/3.6,Math.Sqrt((4.8/3.6)*(4/3.6)),0.0,0.0,curves);
  S(brake,"MainReservoir",N("TrainManager.BrakeSystems.MainReservoir",700000.0,780000.0,.01,.075/8));
  object mr=brake.GetType().GetField("MainReservoir").GetValue(brake);S(mr,"CurrentPressure",740000.0);
  S(brake,"AuxiliaryReservoir",N("TrainManager.BrakeSystems.AuxiliaryReservoir",597187.5,200000.0,.5,.1));
  S(brake,"EqualizingReservoir",N("TrainManager.BrakeSystems.EqualizingReservoir",50000.0,250000.0,200000.0));
  object eq=brake.GetType().GetField("EqualizingReservoir").GetValue(brake);S(eq,"NormalPressure",615562.5);S(eq,"CurrentPressure",615562.5);
  S(brake,"StraightAirPipe",N("TrainManager.BrakeSystems.StraightAirPipe",300000.0,400000.0,200000.0));
  object bc=N("TrainManager.BrakeSystems.BrakeCylinder",320000.0,350000.0,90000.0,300000.0,300000.0);S(bc,"CurrentPressure",0.0);S(brake,"BrakeCylinder",bc);
  for(int tick=1;tick<=300;tick++){
   if(tick==121&&!emergency)S(handle,"Actual",0);
   object[] args={1/60.0,speed,handle,0.0};brake.GetType().GetMethod("Update").Invoke(brake,args);
   if(tick==1||tick==30||tick==60||tick==120||tick==121||tick==180||tick==300)Row("pressure",name,tick,speed,D(bc,"CurrentPressure"));
  }
 }
 static void Main(string[] args){
  string dir=Path.GetFullPath(args[0]);AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>Assembly.LoadFrom(Path.Combine(dir,new AssemblyName(e.Name).Name+".dll"));assembly=Assembly.LoadFrom(Path.Combine(dir,"TrainManager.dll"));
  Console.WriteLine("kind,case,tick,speedMps,value");
  for(int notch=1;notch<=3;notch++){
   double a=1.6*notch/3.6,v=(notch==3?65:55)/3.6;object c=N("TrainManager.Power.BveAccelerationCurve",a,a,v,v,4.0,1.0);
   foreach(double speed in new[]{0.0,5.0,10.0,20.0,30.0})Row("acceleration","notch"+notch,0,speed,Convert.ToDouble(c.GetType().GetMethod("GetAccelerationOutput").Invoke(c,new object[]{speed})));
  }
  Brake("service-low-speed",false,.3,3);Brake("service-high-speed",false,10,3);Brake("emergency",true,10,3);
 }
}
