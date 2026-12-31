using System;
using System.Runtime.InteropServices;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;
using System.Windows.Threading;

// Taken over from the Desktop Studio project (GlassMorph.cs).
// A piece of a panel's glass that grows from one place to another. It has its own thread, so it keeps moving while the
// panel is busy with its text, and its own window that stands still, because Windows cannot move and redraw a see-through
// window in one go. The window is drawn by the graphics card, which the usual see-through windows of WPF are not.
static class GlassMorph
{
    [StructLayout(LayoutKind.Sequential)]
    struct Sides { public int Left, Right, Top, Bottom; }
    [DllImport("dwmapi.dll")]
    static extern int DwmExtendFrameIntoClientArea(IntPtr h, ref Sides sides);
    [DllImport("user32.dll")]
    static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hgt, uint flags);

    static Dispatcher thread;
    static HwndSource source;
    static Grid all;
    static Path back, front;
    static RectangleGeometry shape;

    // Makes the thread and the window, which stays for the next time. Takes a moment, so it is called when a panel opens.
    public static void Prepare()
    {
        if (thread != null) return;
        var ready = new ManualResetEvent(false);
        var t = new Thread(() =>
        {
            thread = Dispatcher.CurrentDispatcher;
            ready.Set();
            Make();
            Dispatcher.Run();
        }) { IsBackground = true, Name = "Glass" };
        t.SetApartmentState(ApartmentState.STA);
        t.Start();
        ready.WaitOne();
    }

    static void Make()
    {
        const int popup = unchecked((int)0x80000000), quiet = 0x08000000 | 0x80 | 0x8; // Never active, not in Alt+Tab, on top.
        source = new HwndSource(new HwndSourceParameters("Youtube Create Morph") { WindowStyle = popup, ExtendedWindowStyle = quiet, PositionX = 0, PositionY = 0, Width = 10, Height = 10 });
        source.CompositionTarget.BackgroundColor = Colors.Transparent;
        var sides = new Sides { Left = -1, Right = -1, Top = -1, Bottom = -1 };
        DwmExtendFrameIntoClientArea(source.Handle, ref sides);
        shape = new RectangleGeometry(new Rect(0, 0, 1, 1), 24, 24);
        back = new Path { Data = shape };
        front = new Path { Data = shape, Stroke = new SolidColorBrush(Color.FromArgb(120, 255, 255, 255)), StrokeThickness = 1.2 };
        all = new Grid { Opacity = 0 };
        all.Children.Add(back);
        all.Children.Add(front);
        source.RootVisual = all;
    }

    static T Still<T>(T thing) where T : Freezable { return thing.IsFrozen ? thing : (T)thing.GetCurrentValueAsFrozen(); } // Other threads may only use what does not change.

    // Puts the glass, still invisible, over the panel. Done when it has been drawn.
    public static async Task Show(Rect from, ImageSource picture, Brush tint)
    {
        Prepare();
        picture = Still(picture);
        tint = Still(tint);
        double w = SystemParameters.PrimaryScreenWidth, h = SystemParameters.PrimaryScreenHeight;
        await thread.InvokeAsync(delegate
        {
            all.BeginAnimation(UIElement.OpacityProperty, null);
            shape.BeginAnimation(RectangleGeometry.RectProperty, null);
            shape.Rect = from;
            // The part of the wallpaper that is really behind it, wherever it is.
            back.Fill = new ImageBrush(picture) { Stretch = Stretch.Fill, ViewportUnits = BrushMappingMode.Absolute, Viewport = new Rect(0, 0, w, h) };
            front.Fill = tint;
            var screen = System.Windows.Forms.Screen.PrimaryScreen.Bounds;
            SetWindowPos(source.Handle, (IntPtr)(-1), 0, 0, screen.Width, screen.Height - 1, 0x10 | 0x40);
        });
        await thread.InvokeAsync(delegate { }, DispatcherPriority.ContextIdle);
    }

    public static void Fade(double to, int ms) { thread.InvokeAsync(delegate { all.BeginAnimation(UIElement.OpacityProperty, new DoubleAnimation(to, TimeSpan.FromMilliseconds(ms))); }); }

    // Starts gently, is quick in the middle and comes to rest softly.
    public static void Go(Rect to, int ms)
    {
        thread.InvokeAsync(delegate
        {
            var way = new RectAnimationUsingKeyFrames { Duration = TimeSpan.FromMilliseconds(ms) };
            way.KeyFrames.Add(new SplineRectKeyFrame(to, KeyTime.FromPercent(1), new KeySpline(0.35, 0, 0.1, 1)));
            Timeline.SetDesiredFrameRate(way, 144); // Otherwise 60, also on a faster screen.
            shape.BeginAnimation(RectangleGeometry.RectProperty, way);
        });
    }

    public static void Hide()
    {
        thread.InvokeAsync(delegate
        {
            back.Fill = null; // Lets go of the picture.
            SetWindowPos(source.Handle, IntPtr.Zero, 0, 0, 10, 10, 0x10 | 0x80 | 0x4);
        });
    }
}
