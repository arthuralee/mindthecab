// Reference-only integration driver. Train parsing, delayed handles, brake systems,
// axle forces, jerk and couplers execute the unmodified official assemblies.
using System;
using System.IO;
using System.Reflection;
using System.Runtime.Serialization;
using System.Globalization;
using Path=System.IO.Path;
using System.Collections.Generic;
using OpenBveApi;
using OpenBveApi.Hosts;
using OpenBveApi.Interface;
class ProbeOptions : BaseOptions { public override void Save(string path){} }
class ProbeHost : HostInterface {
 public ProbeHost():base(HostApplication.OpenBve){}
 public override OpenBveApi.Trains.AbstractTrain ParseTrackFollowingObject(string path,string file){return null;}
 public double Time;
 public override Dictionary<int,OpenBveApi.Routes.Track> Tracks {get;set;}
 public override double InGameTime {get{return Time;}}
 public override void AddMessage(MessageType type,bool missing,string message){Console.Error.WriteLine(type+": "+message);}
}
class TrajectoryProbe {
 static string dir;static List<Assembly> assemblies=new List<Assembly>();
 static Type T(string name){foreach(var a in assemblies){var t=a.GetType(name);if(t!=null)return t;}throw new Exception("Type missing "+name);}
 static FieldInfo Field(Type type,string name){while(type!=null){var f=type.GetField(name,BindingFlags.Instance|BindingFlags.Static|BindingFlags.Public|BindingFlags.NonPublic|BindingFlags.DeclaredOnly);if(f!=null)return f;type=type.BaseType;}throw new Exception("Field missing "+name);}
 static object G(object o,string name){return Field(o.GetType(),name).GetValue(o);}
 static void S(object o,string name,object v){var f=Field(o.GetType(),name);if(f.FieldType.IsEnum)v=Enum.ToObject(f.FieldType,v);f.SetValue(o,v);}
 static void SS(string type,string name,object v){Field(T(type),name).SetValue(null,v);}
 static object N(string name,params object[] args){return Activator.CreateInstance(T(name),args);}
 static double D(object o,string name){return Convert.ToDouble(G(o,name));}
 static object V(double x,double y,double z){return Activator.CreateInstance(T("OpenBveApi.Math.Vector3"),new object[]{x,y,z});}
 static double Grade(double p,string profile){return profile=="transition"&&p>=100&&p<200?.03:0;}
 static void Followers(object car,double center,string profile){
  foreach(string axle in new[]{"FrontAxle","RearAxle"}){
   object a=G(car,axle),f=G(a,"Follower");double position=center+D(a,"Position"),grade=Grade(position,profile);
   S(f,"TrackPosition",position);S(f,"WorldDirection",V(0,grade/Math.Sqrt(1+grade*grade),1/Math.Sqrt(1+grade*grade)));S(f,"WorldUp",V(0,1,0));S(f,"WorldPosition",V(0,0,position));S(f,"AdhesionMultiplier",1.5);
  }
 }
 static void Run(string trainFile,string profile,bool emergency,bool normalized){
  ProbeHost host=new ProbeHost();ProbeOptions options=new ProbeOptions();options.TrainStart=OpenBveApi.Trains.TrainStartMode.ServiceBrakesAts;
  object renderer=FormatterServices.GetUninitializedObject(T("OpenBve.Graphics.NewRenderer"));S(renderer,"Camera",FormatterServices.GetUninitializedObject(T("LibRender2.Cameras.CameraProperties")));S(renderer,"Lighting",FormatterServices.GetUninitializedObject(T("LibRender2.Lightings.Lighting")));SS("TrainManager.TrainManagerBase","Renderer",renderer);
  object route=N("RouteManager2.CurrentRoute",host,null);host.Tracks=(Dictionary<int,OpenBveApi.Routes.Track>)G(route,"Tracks");host.Tracks[0].Elements=new[]{new OpenBveApi.Routes.TrackElement(-10000)};SS("TrainManager.TrainManagerBase","currentHost",host);SS("TrainManager.TrainManagerBase","CurrentOptions",options);SS("TrainManager.TrainManagerBase","CurrentRoute",route);
  Type pluginType=T("Train.OpenBve.Plugin");Field(pluginType,"CurrentHost").SetValue(null,host);Field(pluginType,"CurrentOptions").SetValue(null,options);
  object plugin=N("Train.OpenBve.Plugin"),parser=G(plugin,"TrainDatParser");
  object train=N("TrainManager.Trains.TrainBase",Enum.ToObject(T("OpenBveApi.Trains.TrainState"),1),Enum.ToObject(T("OpenBveApi.Trains.TrainType"),0));
  if(normalized){
   var lines=File.ReadAllLines(trainFile);for(int line=0;line<lines.Length;line++)if(lines[line].Trim().Equals("#CAR",StringComparison.OrdinalIgnoreCase)){lines[line+6]="1";break;}
   string file=Path.Combine(Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location),"reference-a246-normalized.dat");File.WriteAllLines(file,lines);trainFile=file;
  }
  parser.GetType().GetMethod("Parse",BindingFlags.NonPublic|BindingFlags.Instance).Invoke(parser,new object[]{trainFile,System.Text.Encoding.UTF8,train});
  Array cars=(Array)G(train,"Cars");Console.Error.WriteLine("PARSED "+G(cars.GetValue(0),"CarBrake").GetType()+" control="+G(G(cars.GetValue(0),"CarBrake"),"electropneumaticBrakeType")+" motors="+G(G(cars.GetValue(0),"CarBrake"),"motorDeceleration")+" speed="+G(G(cars.GetValue(0),"CarBrake"),"BrakeControlSpeed"));object handles=G(train,"Handles"),power=G(handles,"Power"),brake=G(handles,"Brake"),eb=G(handles,"EmergencyBrake");
  S(power,"Driver",0);S(power,"safetyState",0);S(power,"Actual",0);S(brake,"Driver",0);S(brake,"safetyState",0);S(brake,"Actual",0);Console.Error.WriteLine("REVERSE="+G(G(handles,"Reverser"),"Actual")+" POWER="+G(G(cars.GetValue(0),"TractionModel"),"ProvidesPower"));S(eb,"Actual",false);S(eb,"Driver",false);S(eb,"Safety",false);
  double[] centers=new double[cars.Length];
  for(int i=0;i<cars.Length;i++){
   object car=cars.GetValue(i);centers[i]=-9-18.3*i;S(car,"CargoMass",0.0);Followers(car,centers[i],profile);
   Console.Error.WriteLine("CAR "+i+" mass="+D(car,"EmptyMass")+" powered="+G(G(car,"TractionModel"),"ProvidesPower")+" jerk="+G(G(car,"Specs"),"JerkPowerUp"));object cb=G(car,"CarBrake");S(G(cb,"BrakeCylinder"),"CurrentPressure",0.0);S(G(cb,"MainReservoir"),"CurrentPressure",740000.0);
   // Remove stochastic startup reservoir state; match the declared test initial state.
  }
  var speedMethod=train.GetType().GetMethod("UpdateSpeeds",BindingFlags.Instance|BindingFlags.NonPublic);
  double front=0;
  for(int tick=0;tick<3600;tick++){
   host.Time=tick/60.0;S(route,"SecondsSinceMidnight",host.Time);
   int p=tick<1200?3:0,b=tick>=1800?3:0;S(power,"safetyState",p);S(power,"Driver",p);S(brake,"safetyState",b);S(brake,"Driver",b);S(eb,"Actual",emergency&&tick>=1800);
   power.GetType().GetMethod("Update").Invoke(power,new object[]{1/60.0});brake.GetType().GetMethod("Update").Invoke(brake,new object[]{1/60.0});
   for(int i=0;i<cars.Length;i++){object car=cars.GetValue(i);centers[i]+=D(car,"CurrentSpeed")/60;Followers(car,centers[i],profile);}
   speedMethod.Invoke(train,new object[]{1/60.0});
   // Read any coupler position corrections made by official UpdateSpeeds.
   double average=0;
   for(int i=0;i<cars.Length;i++){object car=cars.GetValue(i),axle=G(car,"FrontAxle");centers[i]=D(G(axle,"Follower"),"TrackPosition")-D(axle,"Position");average+=D(car,"CurrentSpeed");}
   front=centers[0]+9;
   if(tick==5||tick==15||tick==60)Console.Error.WriteLine("TICK "+tick+" actualPower="+G(power,"Actual")+" a="+G(G(cars.GetValue(1),"TractionModel"),"CurrentAcceleration"));
   if((tick+1)%30==0){Console.WriteLine((normalized?"normalized-":"raw-")+profile+","+(emergency?"emergency":"service")+","+(tick+1)+","+front.ToString("R",CultureInfo.InvariantCulture)+","+(average/cars.Length).ToString("R",CultureInfo.InvariantCulture)+","+D(G(G(cars.GetValue(0),"CarBrake"),"BrakeCylinder"),"CurrentPressure").ToString("R",CultureInfo.InvariantCulture));}
  }
 }
 static void Main(string[] args){
  dir=Path.GetFullPath(args[0]);AppDomain.CurrentDomain.AssemblyResolve+=(s,e)=>{string n=new AssemblyName(e.Name).Name+".dll",p=Path.Combine(dir,n);if(!File.Exists(p))p=Path.Combine(dir,"Data/Plugins",n);return Assembly.LoadFrom(p);};
  foreach(string file in new[]{"OpenBveApi.dll","LibRender2.dll","TrainManager.dll","RouteManager2.dll","Data/Plugins/Train.OpenBve.dll","OpenBve.exe"})assemblies.Add(Assembly.LoadFrom(Path.Combine(dir,file)));
  Console.WriteLine("profile,brake,tick,positionMeters,speedMps,brakeCylinderPa");Run(args[1],"flat",false,false);Run(args[1],"flat",true,false);Run(args[1],"transition",false,false);Run(args[1],"flat",false,true);Run(args[1],"flat",true,true);Run(args[1],"transition",false,true);Run(args[1],"transition",true,true);
 }
}
