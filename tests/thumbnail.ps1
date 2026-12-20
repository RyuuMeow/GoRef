# Call the release DLL through its exported COM interfaces without registration.
param([Parameter(Mandatory=$true)][string]$Project)
$ErrorActionPreference='Stop'
$path = (Resolve-Path 'src-tauri/thumbnail/target/release/goref_thumbnail.dll').Path
$hooks = Get-Content -Raw src-tauri/installer.nsh
$clsid = [guid]([regex]::Match($hooks, 'GOREF_CLASS "([^"]+)"').Groups[1].Value)
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class GoRefThumbnailTest {
    [DllImport("shlwapi.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int SHCreateStreamOnFileEx(string path,uint mode,uint attributes,int create,IntPtr template,out IntPtr stream);
    [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr bitmap);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    delegate int GetClass(ref Guid clsid,ref Guid iid,out IntPtr obj);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    delegate int CreateInstance(IntPtr factory,IntPtr outer,ref Guid iid,out IntPtr obj);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    delegate int Init(IntPtr instance,IntPtr stream,uint mode);
    [UnmanagedFunctionPointer(CallingConvention.StdCall)]
    delegate int GetThumb(IntPtr instance,uint size,out IntPtr bitmap,out uint alpha);
    static T Method<T>(IntPtr obj,int index) where T:Delegate {
      return Marshal.GetDelegateForFunctionPointer<T>(Marshal.ReadIntPtr(Marshal.ReadIntPtr(obj),IntPtr.Size*index));
    }
    public static void Check(string path,Guid clsid,string file) {
      IntPtr library=NativeLibrary.Load(path);
      IntPtr f=IntPtr.Zero,stream=IntPtr.Zero,init=IntPtr.Zero,provider=IntPtr.Zero,bmp=IntPtr.Zero;
      try {
        Guid factory=new Guid("00000001-0000-0000-C000-000000000046");
        Guid initialize=new Guid("b824b49d-22ac-4161-ac8a-9916e8fa3f7f");
        Guid thumb=new Guid("e357fccd-a995-4576-b01f-234630154e96");
        var create=Marshal.GetDelegateForFunctionPointer<GetClass>(NativeLibrary.GetExport(library,"DllGetClassObject"));
        Marshal.ThrowExceptionForHR(create(ref clsid,ref factory,out f));
        Marshal.ThrowExceptionForHR(Method<CreateInstance>(f,3)(f,IntPtr.Zero,ref initialize,out init));
        Marshal.ThrowExceptionForHR(SHCreateStreamOnFileEx(file,0x40,0,0,IntPtr.Zero,out stream));
        Marshal.ThrowExceptionForHR(Method<Init>(init,3)(init,stream,0));
        Marshal.ThrowExceptionForHR(Marshal.QueryInterface(init,in thumb,out provider));
        uint alpha;
        Marshal.ThrowExceptionForHR(Method<GetThumb>(provider,3)(provider,256,out bmp,out alpha));
        if(bmp==IntPtr.Zero || alpha!=2)throw new Exception("Bad thumbnail");
        Console.WriteLine("PASS release DLL, installer CLSID, Shell stream, 256px HBITMAP");
      } finally {
        if(bmp!=IntPtr.Zero)DeleteObject(bmp);
        foreach(IntPtr p in new IntPtr[]{provider,init,stream,f})if(p!=IntPtr.Zero)Marshal.Release(p);
        NativeLibrary.Free(library);
      }
    }
}
'@
[GoRefThumbnailTest]::Check($path,$clsid,(Resolve-Path -LiteralPath $Project).Path)
