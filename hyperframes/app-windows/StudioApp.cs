// The Windows app around Studio: starts the local server without a console, shows it in a window of its own (WebView2),
// and stays in the tray so closing the window never cuts off an assistant or an export.
// Build with dong-goi.bat. The Studio source stays outside the exe, so fixing it needs no rebuild.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Linq;
using System.Management;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Runtime.CompilerServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Youtube Create")]
[assembly: AssemblyProduct("Youtube Create")]
[assembly: AssemblyVersion("1.0.0.0")]

static class Program
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] static extern bool AllowSetForegroundWindow(int process);

    [STAThread]
    static void Main(string[] args)
    {
        // The WebView2 files live beside this source, so the project's folder holds one exe only.
        string parts = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, @"hyperframes\app-windows\webview2");
        AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs wanted)
        {
            string file = Path.Combine(parts, new AssemblyName(wanted.Name).Name + ".dll");
            return File.Exists(file) ? Assembly.LoadFrom(file) : null;
        };
        if (args.Length == 1 && args[0] == "--speech") { Speech.Serve(); return; } // Started by Speech.
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        int port = 5190;
        bool noWindow = false, quit = false;
        string film = null;
        for (int i = 0; i < args.Length; i++)
        {
            // --port, --no-window, --offscreen and --quit exist for testing.
            if (args[i] == "--port" && i + 1 < args.Length) port = int.Parse(args[++i]);
            else if (args[i] == "--no-window") noWindow = true;
            else if (args[i] == "--offscreen") StudioWindow.Offscreen = true;
            else if (args[i] == "--quit") quit = true;
            else if (Directory.Exists(args[i])) film = Path.GetFullPath(args[i]).TrimEnd('\\');
        }
        var server = new Server(port);
        if (quit) { server.Stop(); return; }
        bool first;
        using (new Mutex(true, "YoutubeCreate-" + port, out first))
        using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, "YoutubeCreate-show-" + port))
        {
            string wish = Path.Combine(server.Data, "mo-phim-" + port + ".txt");
            if (first) { Run(server, film, noWindow, show, wish, parts); return; }
            // Already in the tray: that one brings its window up.
            if (film != null) File.WriteAllText(wish, film);
            AllowSetForegroundWindow(-1);
            show.Set();
        }
    }

    /** Apart from Main, so nothing asks for the WebView2 files before Main has said where they are. */
    [MethodImpl(MethodImplOptions.NoInlining)]
    static void Run(Server server, string film, bool noWindow, EventWaitHandle show, string wish, string parts)
    {
        try { CoreWebView2Environment.SetLoaderDllFolderPath(parts); }
        catch (FileNotFoundException) { } // Then the window opens in Chrome.
        Application.Run(new Tray(server, film, noWindow, show, wish));
    }
}

class Tray : ApplicationContext
{
    readonly Server server;
    readonly bool noWindow;
    readonly NotifyIcon icon;
    readonly System.Windows.Forms.Timer watch = new System.Windows.Forms.Timer { Interval = 5000 };
    /** Looks once a minute, so the first reminder comes soon after the start and later ones after midnight. */
    readonly System.Windows.Forms.Timer remind = new System.Windows.Forms.Timer { Interval = 60000 };
    readonly HashSet<string> reminded = new HashSet<string>();
    Form splash;
    bool starting, checking;
    int misses;
    StudioWindow window;
    bool told;

    public Tray(Server server, string film, bool noWindow, EventWaitHandle show, string wish)
    {
        this.server = server;
        this.noWindow = noWindow;
        var menu = new ContextMenuStrip();
        var open = menu.Items.Add("Mở Studio", null, delegate { Open(null); });
        open.Font = new Font(open.Font, FontStyle.Bold);
        menu.Items.Add("Mở bằng Chrome (dự phòng)", null, delegate { if (!starting) server.OpenChrome(null); });
        menu.Items.Add("Mở thư mục phim", null, delegate { Process.Start("explorer.exe", "\"" + Path.Combine(server.Root, "phim") + "\""); });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("Tắt hẳn", null, delegate { Quit(); });
        icon = new NotifyIcon
        {
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath),
            Text = "Youtube Create",
            ContextMenuStrip = menu,
            Visible = true
        };
        icon.MouseClick += delegate(object s, MouseEventArgs e) { if (e.Button == MouseButtons.Left) Open(null); };
        icon.BalloonTipClicked += delegate { Open(null); };
        watch.Tick += delegate { Watch(); };
        watch.Start();
        remind.Tick += delegate { Remind(); };
        remind.Start();
        var ready = SynchronizationContext.Current ?? new WindowsFormsSynchronizationContext();
        SynchronizationContext.SetSynchronizationContext(ready);
        ThreadPool.RegisterWaitForSingleObject(show, delegate
        {
            string wanted = null;
            if (File.Exists(wish)) { wanted = File.ReadAllText(wish); File.Delete(wish); }
            ready.Post(delegate { Open(wanted); }, null);
        }, null, -1, false);
        Open(film);
    }

    void Open(string film)
    {
        if (starting) return;
        starting = true;
        if (!StudioWindow.Offscreen && (window == null || misses > 0)) ShowSplash();
        var ui = SynchronizationContext.Current;
        ThreadPool.QueueUserWorkItem(delegate
        {
            string error = null;
            bool started = false;
            try
            {
                if (!server.Answers()) { started = true; error = server.Start(film); }
            }
            catch (Exception e) { error = e.Message; }
            ui.Post(delegate
            {
                starting = false;
                misses = 0;
                if (splash != null) { splash.Close(); splash = null; }
                if (error != null)
                    MessageBox.Show(error, "Youtube Create", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                else if (!noWindow) ShowWindow(film, started);
            }, null);
        });
    }

    void ShowWindow(string film, bool started)
    {
        if (window != null)
        {
            window.BringUp();
            if (film != null || started) window.LoadPage(server.Page(film));
            return;
        }
        window = new StudioWindow(server, icon.Icon);
        window.FormClosing += delegate(object s, FormClosingEventArgs e)
        {
            // Only hidden, so an answer being written, or a change not saved yet, is still there next time.
            if (e.CloseReason == CloseReason.WindowsShutDown || window == null) return;
            e.Cancel = true;
            window.PutAway();
            if (told) return;
            told = true;
            icon.ShowBalloonTip(5000, "Youtube Create vẫn đang chạy", "Bấm biểu tượng này để mở lại. Muốn tắt: bấm chuột phải, chọn Tắt hẳn.", ToolTipIcon.None);
        };
        window.Broken += delegate(string why)
        {
            var broken = window;
            window = null;
            if (broken != null) broken.Close();
            if (why == null) return;
            server.OpenChrome(film);
            icon.ShowBalloonTip(10000, "Cửa sổ riêng bị lỗi, đã mở bằng Chrome", why, ToolTipIcon.Warning);
        };
        window.Show();
        window.Begin(server.Page(film));
    }

    void ShowSplash()
    {
        splash = new Form
        {
            FormBorderStyle = FormBorderStyle.None,
            StartPosition = FormStartPosition.CenterScreen,
            ShowInTaskbar = false,
            TopMost = true
        };
        float k;
        using (var g = splash.CreateGraphics()) k = g.DpiX / 96f;
        splash.ClientSize = new Size((int)(360 * k), (int)(310 * k));
        splash.Controls.Add(new Opening("Đang khởi động…", k, icon.Icon, server.IconFile));
        StudioWindow.RoundCorners(splash.Handle);
        splash.Show();
    }

    /** Each thing due once a day, and only while the person is not in the app, whose page shows them itself. */
    void Remind()
    {
        if (Form.ActiveForm != null) return;
        List<string> due;
        try { due = Reminders.Due(Path.Combine(server.Root, @"tro-ly\nhac.json"), DateTime.Today, reminded); }
        catch (Exception) { return; } // Being written, or damaged: the page says what is wrong.
        if (due.Count == 0) return;
        string text = string.Join("\n", due.Take(4)) + (due.Count > 4 ? "\n…" : "");
        icon.ShowBalloonTip(15000, "Nhắc nhở", text.Length > 250 ? text.Substring(0, 249) + "…" : text, ToolTipIcon.Info);
    }

    /** Says so when the server dies by itself. Three misses, so a busy moment is not a crash. */
    void Watch()
    {
        if (starting || checking || misses >= 3) return;
        checking = true;
        var ui = SynchronizationContext.Current;
        ThreadPool.QueueUserWorkItem(delegate
        {
            bool up = server.Answers();
            ui.Post(delegate
            {
                checking = false;
                misses = up ? 0 : misses + 1;
                if (misses == 3)
                    icon.ShowBalloonTip(10000, "Studio đã bị tắt", "Bấm vào đây để mở lại. Phim và cuộc chat vẫn còn.", ToolTipIcon.Warning);
            }, null);
        });
    }

    void Quit()
    {
        if (starting) return;
        if (server.Busy() && MessageBox.Show(
            "AI đang làm việc hoặc phim đang xuất. Tắt bây giờ thì phần đang làm sẽ bị dừng.\n\nVẫn tắt?",
            "Youtube Create", MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes)
            return;
        watch.Stop();
        remind.Stop();
        icon.Visible = false;
        var last = window;
        window = null;
        if (last != null) last.Close();
        server.Stop();
        ExitThread();
    }
}

/** What the glass is made of: the person's wallpaper, blurred, under the colour Studio lays over it. */
static class Glass
{
    static readonly string File = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), @"Microsoft\Windows\Themes\TranscodedWallpaper");
    static DateTime made;
    static System.Windows.Media.ImageSource picture;
    public static readonly System.Windows.Media.Brush Tint =
        new System.Windows.Media.SolidColorBrush(System.Windows.Media.Color.FromArgb(158, 14, 20, 46));

    /** Null when Windows has no wallpaper to give; the window then changes at once. */
    public static System.Windows.Media.ImageSource Picture
    {
        get
        {
            try
            {
                var changed = System.IO.File.GetLastWriteTimeUtc(File);
                if (changed == made) return picture;
                made = changed;
                picture = null;
                var photo = new System.Windows.Media.Imaging.BitmapImage();
                using (var bytes = new MemoryStream(System.IO.File.ReadAllBytes(File)))
                {
                    photo.BeginInit();
                    photo.CacheOption = System.Windows.Media.Imaging.BitmapCacheOption.OnLoad;
                    photo.DecodePixelWidth = 480; // It is blurred anyway.
                    photo.StreamSource = bytes;
                    photo.EndInit();
                }
                int w = photo.PixelWidth, h = photo.PixelHeight;
                var drawn = new System.Windows.Media.DrawingVisual { Effect = new System.Windows.Media.Effects.BlurEffect { Radius = 14 } };
                // Drawn a little too large, so the blur does not fade at the edges.
                using (var on = drawn.RenderOpen()) on.DrawImage(photo, new System.Windows.Rect(-w * 0.06, -h * 0.06, w * 1.12, h * 1.12));
                var done = new System.Windows.Media.Imaging.RenderTargetBitmap(w, h, 96, 96, System.Windows.Media.PixelFormats.Pbgra32);
                done.Render(drawn);
                done.Freeze();
                picture = done;
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
            catch (NotSupportedException) { }
            return picture;
        }
    }
}

/** Studio in a window of its own: what a browser would do around the page is done here. */
class StudioWindow : Form
{
    readonly Server server;
    readonly WebView2 view = new WebView2 { Dock = DockStyle.Fill };
    /** Hides the empty page until Studio has drawn itself. */
    readonly Opening cover;
    /** The window cannot go on. With a reason it never worked, without one it may simply be opened again. */
    public event Action<string> Broken;

    public StudioWindow(Server server, Icon icon)
    {
        this.server = server;
        Text = "Youtube Create";
        Icon = icon;
        StartPosition = FormStartPosition.CenterScreen;
        var room = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(room.Width * 4 / 5, room.Height * 4 / 5);
        MinimumSize = new Size(640, 480);
        WindowState = FormWindowState.Maximized;
        if (Offscreen)
        {
            StartPosition = FormStartPosition.Manual;
            WindowState = FormWindowState.Normal;
            Location = new Point(-10000, -10000);
            ShowInTaskbar = false;
        }
        using (var g = CreateGraphics()) k = g.DpiX / 96f;
        cover = new Opening("Đang mở phòng làm phim…", k, icon, server.IconFile);
        BackColor = cover.BackColor;
        Padding = new Padding(0, BarHeight, 0, 0);
        DoubleBuffered = true;
        Controls.Add(cover);
        Controls.Add(view);
        if (!Offscreen && Glass.Picture != null) GlassMorph.Prepare();
    }

    // ---- The bar on top, as on a Mac. Studio draws it on its glass; this plain one is there until it does,
    // and whenever the page is broken, so the window can always be closed. ----

    [StructLayout(LayoutKind.Sequential)] struct Edges { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern int GetSystemMetrics(int which);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint how);

    static readonly Color[] Dots = { Color.FromArgb(255, 95, 87), Color.FromArgb(254, 188, 46), Color.FromArgb(40, 200, 64) };
    static readonly string[] DotNames = { "Đóng (vẫn chạy ngầm)", "Thu nhỏ", "Phóng to / thu lại" };
    readonly ToolTip hint = new ToolTip();
    readonly float k;
    int over = -1, pressed = -1;
    bool whole, drawn;
    bool Bare { get { return whole || drawn; } }
    void Fit() { Padding = new Padding(0, Bare ? 0 : BarHeight, 0, 0); Invalidate(); }

    int BarHeight { get { return (int)(32 * k); } }
    /** Larger than what is drawn, so it is easy to hit. */
    RectangleF DotPlace(int n) { return new RectangleF((10 + n * 21) * k, 5 * k, 21 * k, 22 * k); }
    int DotAt(Point at)
    {
        for (int n = 0; n < 3; n++) if (!Bare && DotPlace(n).Contains(at)) return n;
        return -1;
    }

    /** What Windows keeps outside a maximized window. */
    static int Frame { get { return GetSystemMetrics(33) + GetSystemMetrics(92); } }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        Say(3, true); // Windows' own growing and shrinking would run through ours.
        SetWindowPos(Handle, IntPtr.Zero, 0, 0, 0, 0, 0x0037); // Asks Windows to measure the frame again.
    }

    protected override void WndProc(ref Message m)
    {
        const int Measure = 0x83, HitTest = 0x84, Command = 0x112, Opens = 0x13;
        if (m.Msg == Command && !IsIconic(Handle) && !whole)
        {
            // The same for a double click on the bar, the menu of the window and the taskbar.
            int what = (int)(m.WParam.ToInt64() & 0xfff0);
            if (what == 0xf020) { Do("min"); return; }
            if (what == 0xf030 || what == 0xf120) { Do("max"); return; }
        }
        if (m.Msg == Opens && CanMorph) BeginArrive();
        if (m.Msg == Measure && m.WParam != IntPtr.Zero && !whole)
        {
            // The borders at the sides stay, for resizing and snapping; only the title bar goes.
            int top = ((Edges)Marshal.PtrToStructure(m.LParam, typeof(Edges))).Top;
            base.WndProc(ref m);
            var inside = (Edges)Marshal.PtrToStructure(m.LParam, typeof(Edges));
            inside.Top = top + (IsZoomed(Handle) ? Frame : 0);
            Marshal.StructureToPtr(inside, m.LParam, false);
            return;
        }
        bool before = placed;
        placed = m.Msg == 0x47 && !whole;
        try { base.WndProc(ref m); }
        finally { placed = before; }
        if (m.Msg != HitTest || Bare || (int)m.Result != 1) return;
        long both = m.LParam.ToInt64();
        var at = PointToClient(new Point((short)(both & 0xffff), (short)((both >> 16) & 0xffff)));
        if (at.Y >= BarHeight || DotAt(at) >= 0) return;
        bool edge = at.Y < 5 * k && !IsZoomed(Handle);
        m.Result = (IntPtr)(edge ? 12 : 2);
    }
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr window);

    // Coming back from small or large, Forms sets a size that counts the missing title bar, so the
    // window would grow each time. Windows has already put it back where it was.
    bool placed;
    protected override void SetBoundsCore(int x, int y, int width, int height, BoundsSpecified which)
    {
        if (!placed) base.SetBoundsCore(x, y, width, height, which);
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        if (Bare) return;
        var g = e.Graphics;
        Opening.PaintGlass(g, ClientSize, Point.Empty);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        bool active = ActiveForm == this;
        for (int n = 0; n < 3; n++)
        {
            var place = DotPlace(n);
            float x = place.X + place.Width / 2, y = place.Y + place.Height / 2, r = 6.5f * k;
            using (var fill = new SolidBrush(active || over >= 0 ? Dots[n] : Color.FromArgb(84, 92, 116)))
                g.FillEllipse(fill, x - r, y - r, 2 * r, 2 * r);
            if (over < 0) continue;
            float a = 3 * k;
            using (var pen = new Pen(Color.FromArgb(pressed == n ? 220 : 150, 0, 0, 0), 1.5f * k))
            {
                if (n == 0) { g.DrawLine(pen, x - a, y - a, x + a, y + a); g.DrawLine(pen, x - a, y + a, x + a, y - a); }
                else g.DrawLine(pen, x - a - k / 2, y, x + a + k / 2, y);
                if (n == 2) g.DrawLine(pen, x, y - a - k / 2, x, y + a + k / 2);
            }
        }
        TextRenderer.DrawText(g, Text, SystemFonts.CaptionFont, new Rectangle(0, 0, ClientSize.Width, BarHeight),
            Color.FromArgb(170, 180, 205), TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter);
    }

    void DrawBar() { Invalidate(new Rectangle(0, 0, ClientSize.Width, BarHeight)); }

    void Over(int dot)
    {
        if (dot == over) return;
        over = dot;
        hint.SetToolTip(this, dot < 0 ? null : DotNames[dot]);
        DrawBar();
    }

    protected override void OnMouseMove(MouseEventArgs e) { base.OnMouseMove(e); Over(DotAt(e.Location)); }
    protected override void OnMouseLeave(EventArgs e) { base.OnMouseLeave(e); pressed = -1; Over(-1); }
    protected override void OnActivated(EventArgs e) { base.OnActivated(e); DrawBar(); }
    protected override void OnDeactivate(EventArgs e) { base.OnDeactivate(e); DrawBar(); }
    protected override void OnMouseDown(MouseEventArgs e)
    {
        base.OnMouseDown(e);
        pressed = e.Button == MouseButtons.Left ? DotAt(e.Location) : -1;
        DrawBar();
    }
    protected override void OnMouseUp(MouseEventArgs e)
    {
        base.OnMouseUp(e);
        int dot = pressed;
        pressed = -1;
        DrawBar();
        // Let go beside it, as on every button, means no.
        if (dot < 0 || dot != DotAt(e.Location)) return;
        Over(-1);
        Do(dot == 0 ? "close" : dot == 1 ? "min" : "max");
    }

    // Through Windows itself: set by WindowState, a window without a title bar grows a little each time.
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr window, int how);

    internal void Do(string wish)
    {
        if (wish == "close") Close();
        else if (wish == "min") GoAway(delegate { ShowWindow(Handle, 6); });
        else if (wish == "max") Turn();
        else if (wish == "look") Look();
        else if (wish == "hear") Hear();
        else if (wish == "hush") hearing++;
        else if (wish == "bar" || wish == "nobar")
        {
            // The page has drawn itself, or is not going to.
            drawn = wish == "bar";
            Fit();
            cover.Finish();
        }
    }

    // ---- For the assistants of the page: a picture of it, and what the person says. ----

    void Tell(string kind, string text)
    {
        if (!IsDisposed && view.CoreWebView2 != null && Ours(view.CoreWebView2.Source)) view.CoreWebView2.PostWebMessageAsString(kind + ":" + text);
    }

    async void Look()
    {
        string picture = "";
        try
        {
            using (var file = new MemoryStream())
            {
                await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, file);
                picture = Convert.ToBase64String(file.ToArray());
            }
        }
        catch (Exception) { } // The page says that there is none.
        Tell("picture", picture);
    }

    int hearing; // One more ends the listening before.
    async void Hear()
    {
        int mine = ++hearing, last = 0;
        Action<string, string> say = delegate(string kind, string text)
        {
            if (mine == hearing && IsHandleCreated) BeginInvoke(new Action(delegate { if (mine == hearing) Tell(kind, text); }));
        };
        string all = await Speech.Listen(1.8, () => mine == hearing, loud =>
        {
            int now = Environment.TickCount;
            if (now - last < 90) return;
            last = now;
            say("level", loud.ToString("0.00", System.Globalization.CultureInfo.InvariantCulture));
        }, words => say("sofar", words));
        if (mine != hearing) return;
        hearing++;
        Tell(all == null ? "deaf" : "heard", all ?? "");
    }

    // ---- Growing and shrinking as one piece of glass, as the panels of Desktop Studio do. ----

    [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr window, int what, ref int value, int size);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int what, out Edges value, int size);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    const int Cover = 60, Reveal = 180;
    bool morphing;

    public static void RoundCorners(IntPtr window) { int round = 2; DwmSetWindowAttribute(window, 33, ref round, 4); }

    void Say(int what, bool yes) { int value = yes ? 1 : 0; DwmSetWindowAttribute(Handle, what, ref value, 4); }
    /** Out of sight without Windows, or the page inside, noticing. */
    void Cloak(bool yes) { Say(13, yes); }

    /** Where the window is seen: its borders for resizing are wider than what is drawn. */
    Rectangle Seen()
    {
        if (IsZoomed(Handle)) return Screen.FromHandle(Handle).WorkingArea;
        Edges e;
        if (DwmGetWindowAttribute(Handle, 9, out e, 16) != 0) return Bounds;
        return Rectangle.FromLTRB(e.Left, e.Top, e.Right, e.Bottom);
    }

    /** By the taskbar or dock, in the middle. */
    Rectangle Low()
    {
        var all = Screen.PrimaryScreen.Bounds;
        int w = (int)(150 * k), h = (int)(44 * k);
        return new Rectangle(all.Left + (all.Width - w) / 2, all.Bottom - h - (int)(14 * k), w, h);
    }

    System.Windows.Rect Units(Rectangle r) { return new System.Windows.Rect(r.X / k, r.Y / k, r.Width / k, r.Height / k); }

    bool CanMorph
    {
        get
        {
            return !Offscreen && !whole && !morphing && System.Windows.SystemParameters.ClientAreaAnimation
                && Screen.FromHandle(Handle).Primary && Glass.Picture != null;
        }
    }

    /** The glass goes from one place to the other; "change" happens to the real window meanwhile, unseen. */
    async System.Threading.Tasks.Task Morph(Rectangle from, Func<Rectangle> to, int ms, Action change, bool comes)
    {
        morphing = true;
        try
        {
            await GlassMorph.Show(Units(from), Glass.Picture, Glass.Tint);
            GlassMorph.Fade(1, Cover);
            await System.Threading.Tasks.Task.Delay(Cover + 10);
            Cloak(true);
            GlassMorph.Go(Units(to()), ms);
            if (comes)
            {
                await System.Threading.Tasks.Task.Delay(40);
                if (change != null) change();
                await System.Threading.Tasks.Task.Delay(ms - 100); // The last steps are too small to see.
                Cloak(false);
                await System.Threading.Tasks.Task.Delay(50);
            }
            else
            {
                await System.Threading.Tasks.Task.Delay(ms - Reveal);
            }
            GlassMorph.Fade(0, Reveal);
            await System.Threading.Tasks.Task.Delay(Reveal + 20);
            if (!comes) change();
        }
        finally
        {
            // Whatever went wrong, the window is never left out of sight.
            if (!IsDisposed) Cloak(false);
            GlassMorph.Hide();
            morphing = false;
        }
    }

    async void Turn()
    {
        if (morphing) return;
        bool big = IsZoomed(Handle);
        Action change = delegate { ShowWindow(Handle, big ? 9 : 3); };
        if (!CanMorph) { change(); return; }
        await Morph(Seen(), delegate
        {
            if (!big) return Screen.FromHandle(Handle).WorkingArea;
            var place = new Placement { Length = Marshal.SizeOf(typeof(Placement)) };
            GetWindowPlacement(Handle, ref place);
            int side = Frame - 1;
            var n = place.Normal;
            var work = Screen.PrimaryScreen.WorkingArea; // The place is kept as seen from there.
            var room = Screen.PrimaryScreen.Bounds;
            var at = Rectangle.FromLTRB(n.Left + side, n.Top, n.Right - side, n.Bottom - side);
            at.Offset(work.X - room.X, work.Y - room.Y);
            return at;
        }, 430, change, true);
    }

    async void GoAway(Action change)
    {
        if (morphing) return;
        if (!CanMorph || IsIconic(Handle) || !Visible) { change(); return; }
        await Morph(Seen(), Low, 340, change, false);
    }

    void BeginArrive()
    {
        Cloak(true);
        morphing = true; // From here on, though the glass starts only after Windows has put the window back.
        BeginInvoke(new Action(Arrive));
    }

    /** The window is on its way back already; the glass brings it. */
    async void Arrive()
    {
        Cloak(true);
        await Morph(Low(), Seen, 400, null, true);
    }

    int loads;
    bool barTold;
    /** A page that has not drawn its bar after a while is not going to. */
    async void ExpectBar(bool good)
    {
        int mine = loads;
        if (good) await System.Threading.Tasks.Task.Delay(6000);
        if (mine == loads && !barTold && !IsDisposed) Do("nobar");
    }

    /** A test must not take the screen or the keyboard from the person. */
    public static bool Offscreen;
    protected override bool ShowWithoutActivation { get { return Offscreen; } }

    public async void Begin(string page)
    {
        try
        {
            var made = await CoreWebView2Environment.CreateAsync(null, server.Profile, null);
            await view.EnsureCoreWebView2Async(made);
        }
        catch (Exception e)
        {
            if (Broken != null) Broken(e.Message);
            return;
        }
        var web = view.CoreWebView2;
        web.Settings.IsStatusBarEnabled = false;
        web.Settings.IsSwipeNavigationEnabled = false;
        web.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs e)
        {
            // The camera is for unlocking with a face, the clipboard for the copy and paste buttons.
            bool wanted = e.PermissionKind == CoreWebView2PermissionKind.Camera
                || e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead;
            if (wanted && Ours(e.Uri)) e.State = CoreWebView2PermissionState.Allow;
        };
        web.Settings.IsNonClientRegionSupportEnabled = true;
        await web.AddScriptToExecuteOnDocumentCreatedAsync(
            "window.youtubeCreateWindow = true; window.youtubeCreateCan = \"look" + (Speech.IsReady ? " hear" : "") + "\"");
        web.WebMessageReceived += delegate(object s, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!Ours(e.Source)) return;
            string wish;
            try { wish = e.TryGetWebMessageAsString(); }
            catch (ArgumentException) { return; }
            if (wish == "bar") barTold = true;
            // After this event, as closing from inside it would take the page away under it.
            BeginInvoke(new Action(delegate { Do(wish); }));
        };
        web.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e)
        {
            if (Ours(e.Uri)) { loads++; hearing++; barTold = false; return; }
            e.Cancel = true;
            OpenOutside(e.Uri);
        };
        web.NavigationCompleted += delegate(object s, CoreWebView2NavigationCompletedEventArgs e) { ExpectBar(e.IsSuccess); };
        web.NewWindowRequested += OnNewWindow;
        web.ContainsFullScreenElementChanged += delegate { FullScreen(web.ContainsFullScreenElement); };
        web.ProcessFailed += delegate(object s, CoreWebView2ProcessFailedEventArgs e)
        {
            Do("nobar");
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
                BeginInvoke(new Action(delegate { if (Broken != null) Broken(null); }));
            else if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) web.Reload();
        };
        web.Navigate(page);
    }

    public void LoadPage(string page)
    {
        var web = view.CoreWebView2;
        if (web == null) return;
        int film = page.IndexOf('#');
        // Another film differs only after the "#", which alone does not load the page again.
        if (film < 0) web.Reload();
        else web.ExecuteScriptAsync("location.hash=\"" + page.Substring(film) + "\";location.reload()");
    }

    bool away;
    public void PutAway()
    {
        away = true;
        hearing++;
        if (view.CoreWebView2 != null) view.CoreWebView2.IsMuted = true;
        // Asked for again before it was gone, it stays.
        GoAway(delegate { if (away) Hide(); });
    }

    public void BringUp()
    {
        away = false;
        if (view.CoreWebView2 != null) view.CoreWebView2.IsMuted = false;
        if (!Visible && !IsIconic(Handle) && CanMorph) BeginArrive();
        Show();
        if (WindowState == FormWindowState.Minimized) ShowWindow(Handle, 9);
        if (Offscreen) return;
        Activate();
        view.Focus();
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        DrawBar();
    }

    bool Ours(string address)
    {
        return address.StartsWith(server.Url, StringComparison.OrdinalIgnoreCase) || address.StartsWith("blob:" + server.Url);
    }

    static void OpenOutside(string address)
    {
        if (address.StartsWith("https://") || address.StartsWith("http://") || address.StartsWith("mailto:"))
            Process.Start(address);
    }

    /** A page of Studio itself, such as a finished video, gets a small window; the rest goes to the browser. */
    async void OnNewWindow(object sender, CoreWebView2NewWindowRequestedEventArgs e)
    {
        e.Handled = true;
        if (!Ours(e.Uri)) { OpenOutside(e.Uri); return; }
        var wait = e.GetDeferral();
        try
        {
            var small = new Form { Text = Text, Icon = Icon, StartPosition = FormStartPosition.CenterScreen, Size = new Size(1100, 700) };
            var inner = new WebView2 { Dock = DockStyle.Fill };
            small.Controls.Add(inner);
            small.FormClosed += delegate { inner.Dispose(); };
            small.Show();
            await inner.EnsureCoreWebView2Async(view.CoreWebView2.Environment);
            e.NewWindow = inner.CoreWebView2;
        }
        finally { wait.Complete(); }
    }

    [StructLayout(LayoutKind.Sequential)]
    struct Placement { public int Length, Flags, Show; public Point Min, Max; public Edges Normal; }
    [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr window, ref Placement place);
    [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr window, ref Placement place);
    Placement usual;

    internal void FullScreen(bool on)
    {
        if (on == whole) return;
        if (on)
        {
            usual.Length = Marshal.SizeOf(typeof(Placement));
            GetWindowPlacement(Handle, ref usual);
            whole = true;
            Fit();
            // A maximized window keeps clear of the taskbar unless it is taken down first.
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
        }
        else
        {
            whole = false;
            Fit();
            FormBorderStyle = FormBorderStyle.Sizable;
            WindowState = FormWindowState.Normal;
            SetWindowPlacement(Handle, ref usual);
        }
    }
}

class Proc
{
    public int Id, Parent;
    public string Name, Line;
    public DateTime Born;
}

class Server
{
    readonly int port;
    public readonly string Root;
    public readonly string Data = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "YoutubeCreate");

    public Server(int port)
    {
        Directory.CreateDirectory(Data);
        this.port = port;
        Root = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
    }

    public string Profile { get { return Path.Combine(Data, "cua-so-" + port); } }

    public string Page(string film)
    {
        return Url + (film == null ? "" : "#project/" + Uri.EscapeDataString(Path.GetFileName(film)));
    }

    public string IconFile { get { return Path.Combine(Root, @"hyperframes\studio-viet.ico"); } }

    public string Url { get { return "http://127.0.0.1:" + port + "/"; } }

    public bool Answers()
    {
        try
        {
            var ask = (HttpWebRequest)WebRequest.Create(Url);
            ask.Timeout = 4000;
            ask.Proxy = null;
            using (var got = (HttpWebResponse)ask.GetResponse()) return got.StatusCode == HttpStatusCode.OK;
        }
        catch (WebException) { return false; }
    }

    /** Starts the server and waits for it. Returns what went wrong, or null. */
    public string Start(string film)
    {
        string source = Path.Combine(Root, "hyperframes");
        string cli = Path.Combine(source, @"packages\cli\src\cli.ts");
        if (!File.Exists(cli)) return "Không thấy thư mục hyperframes. File này phải nằm trong thư mục phim-vu-tru.";
        // The server needs a folder to start with: an empty one that is not in the list of films.
        string blank = Path.Combine(source, @"packages\studio\data\khoi-dong");
        if (!File.Exists(Path.Combine(blank, "index.html")))
        {
            Directory.CreateDirectory(blank);
            File.Copy(Path.Combine(source, @"packages\cli\src\templates\blank\index.html"), Path.Combine(blank, "index.html"));
        }
        // An update that was downloaded while the app ran goes in now, before anything uses the files.
        string update = Path.Combine(Root, "cap-nhat.ps1");
        if (File.Exists(update) && File.Exists(Path.Combine(Root, @"cap-nhat\ke-hoach.json")))
        {
            var ask = new ProcessStartInfo("powershell.exe", "-NoProfile -ExecutionPolicy Bypass -File \"" + update + "\"")
            {
                WorkingDirectory = Root,
                UseShellExecute = false
            };
            using (var work = Process.Start(ask)) work.WaitForExit();
        }
        string log = Path.Combine(Data, "nhat-ky-" + port + ".txt");
        try { File.WriteAllText(log, ""); }
        catch (IOException) { log = Path.Combine(Data, "nhat-ky-" + port + "-" + DateTime.Now.Ticks + ".txt"); }

        string command = "node \"" + Path.Combine(source, @"node_modules\tsx\dist\cli.mjs") + "\" \"" + cli
            + "\" preview \"" + (film ?? blank) + "\" --foreground --no-open --port " + port;
        var info = new ProcessStartInfo("cmd.exe", "/d /s /c \"" + command + " > \"" + log + "\" 2>&1\"")
        {
            WorkingDirectory = Root,
            UseShellExecute = false,
            CreateNoWindow = true
        };
        var env = info.EnvironmentVariables;
        env["PATH"] = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile), @".bun\bin") + ";" + env["PATH"];
        env["VITE_HYPERFRAMES_LANG"] = "vi";
        foreach (var name in new[] {
            "VITE_HYPERFRAMES_LOCAL_ONLY", "VITE_HYPERFRAMES_NO_TELEMETRY", "HYPERFRAMES_NO_TELEMETRY", "DO_NOT_TRACK",
            "HYPERFRAMES_NO_UPDATE_CHECK", "HYPERFRAMES_SKIP_UPDATE_CHECK", "HYPERFRAMES_NO_AUTO_INSTALL",
            "HYPERFRAMES_NO_FEEDBACK", "HYPERFRAMES_SKIP_SKILLS" }) env[name] = "1";
        env["HYPERFRAMES_PYTHON"] = Path.Combine(Root, @"giong-doc\Scripts\python.exe");

        using (var run = Process.Start(info))
        {
            var clock = Stopwatch.StartNew();
            while (clock.Elapsed.TotalSeconds < 120)
            {
                if (Answers()) return null;
                if (run.HasExited) return "Studio không mở được.\n\nNhật ký lỗi: " + log;
                Thread.Sleep(400);
            }
        }
        Stop();
        return "Studio mở quá lâu nên đã dừng.\n\nNhật ký: " + log;
    }

    /** The spare way in, should the window of its own not work. */
    public void OpenChrome(string film)
    {
        string page = "--app=" + Page(film);
        try { Process.Start("chrome", page); }
        catch (System.ComponentModel.Win32Exception) { Process.Start("msedge", page); }
    }

    public bool Busy()
    {
        var workers = new[] { "claude.exe", "codex.exe", "ffmpeg.exe", "chrome-headless-shell.exe", "blender.exe" };
        return Family().Any(p => workers.Contains(p.Name.ToLowerInvariant()) || p.Line.Contains("output-format"));
    }

    /** Stops the server and everything it started, except the person's own browser and editors. */
    public void Stop()
    {
        foreach (var p in Family())
        {
            try { using (var one = Process.GetProcessById(p.Id)) one.Kill(); }
            catch (ArgumentException) { }
            catch (InvalidOperationException) { }
            catch (System.ComponentModel.Win32Exception) { }
        }
    }

    /** This port's server, whoever started it, then its descendants. */
    List<Proc> Family()
    {
        var all = Snapshot();
        var found = all.Where(p =>
            (p.Name == "node.exe" || p.Name == "cmd.exe") && p.Line.Contains(@"packages\cli\src\cli.ts")
            && p.Line.Contains(" preview ") && (p.Line + " ").Contains("--port " + port + " ")).ToList();
        for (int i = 0; i < found.Count; i++)
        {
            var parent = found[i];
            found.AddRange(all.Where(p => p.Parent == parent.Id && p.Born >= parent.Born && !Theirs(p) && !found.Contains(p)).ToList());
        }
        return found;
    }

    static bool Theirs(Proc p)
    {
        string name = p.Name.ToLowerInvariant();
        if (name == "chrome.exe" || name == "msedge.exe") return !p.Line.Contains("--headless");
        return name == "explorer.exe" || name == "code.exe" || name == "notepad.exe";
    }

    static List<Proc> Snapshot()
    {
        var all = new List<Proc>();
        using (var ask = new ManagementObjectSearcher("SELECT ProcessId,ParentProcessId,Name,CommandLine,CreationDate FROM Win32_Process"))
        using (var rows = ask.Get())
            foreach (ManagementObject row in rows)
                using (row)
                {
                    if (row["CreationDate"] == null) continue;
                    all.Add(new Proc
                    {
                        Id = Convert.ToInt32(row["ProcessId"]),
                        Parent = Convert.ToInt32(row["ParentProcessId"]),
                        Name = (string)row["Name"],
                        Line = (string)row["CommandLine"] ?? "",
                        Born = ManagementDateTimeConverter.ToDateTime((string)row["CreationDate"])
                    });
                }
        return all;
    }
}
