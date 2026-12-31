@echo off
rem Tao lai file "Youtube Create.exe". Chi can khi sua StudioApp.cs, sua Studio thi khong can.
cd /d "%~dp0"
"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /optimize /target:winexe /platform:x64 /win32icon:..\studio-viet.ico /r:webview2\Microsoft.Web.WebView2.Core.dll /r:webview2\Microsoft.Web.WebView2.WinForms.dll /r:System.Management.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:System.Web.Extensions.dll /lib:"%WINDIR%\Microsoft.NET\Framework64\v4.0.30319\WPF" /r:PresentationCore.dll /r:PresentationFramework.dll /r:WindowsBase.dll /r:System.Xaml.dll /out:"..\..\Youtube Create.exe" StudioApp.cs GlassMorph.cs Speech.cs Opening.cs Reminders.cs
