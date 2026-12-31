using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.IO;
using System.Windows.Forms;

/** What is seen while the app opens: its logo in a ring of light, on the same glass as the pages. */
class Opening : Control
{
    static readonly Color Dark = Color.FromArgb(18, 24, 43), Cyan = Color.FromArgb(34, 211, 238), Green = Color.FromArgb(74, 222, 128);
    /** One clock for the small card and the window after it, so the light goes on where it was. */
    static readonly Stopwatch clock = Stopwatch.StartNew();
    const double Comes = 0.55, Leaves = 0.3;

    static Bitmap glass, logo;
    static object glassOf;
    static Bitmap backdrop; // The glass in the size of the window.

    readonly System.Windows.Forms.Timer frames = new System.Windows.Forms.Timer { Interval = 15 };
    readonly bool moves = System.Windows.SystemParameters.ClientAreaAnimation;
    readonly double began = clock.Elapsed.TotalSeconds;
    readonly float k;
    readonly Font title, small;
    double left = -1;

    public Opening(string text, float scale, Icon icon, string iconFile)
    {
        SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer | ControlStyles.UserPaint | ControlStyles.ResizeRedraw, true);
        SetStyle(ControlStyles.Selectable, false);
        Text = text;
        k = scale;
        BackColor = Dark;
        Dock = DockStyle.Fill;
        title = new Font("Segoe UI Semibold", 19 * k, GraphicsUnit.Pixel);
        small = new Font("Segoe UI", 13.5f * k, GraphicsUnit.Pixel);
        if (logo == null) logo = Tile(Largest(iconFile) ?? icon.ToBitmap(), (int)(76 * k));
        frames.Tick += delegate
        {
            if (left >= 0 && Now - left >= Leaves) { frames.Stop(); Hide(); return; }
            Invalidate(Middle);
        };
        if (moves) frames.Start();
    }

    static double Now { get { return clock.Elapsed.TotalSeconds; } }

    /** Only the light goes; the glass left behind is what the page has too. */
    public void Finish()
    {
        if (left >= 0 || !Visible) return;
        if (!moves) { Hide(); return; }
        left = Now;
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { frames.Dispose(); title.Dispose(); small.Dispose(); }
        base.Dispose(disposing);
    }

    /** The part that moves; the rest is painted once. */
    Rectangle Middle
    {
        get
        {
            int w = (int)(340 * k), h = (int)(290 * k);
            return new Rectangle((Width - w) / 2, (Height - h) / 2, w, h);
        }
    }

    /** Fills "size" with the glass; also for the bar above, which is outside of this control. */
    public static void PaintGlass(Graphics g, Size size, Point shift)
    {
        if (size.Width < 1 || size.Height < 1) return;
        object now = Glass.Picture;
        if (backdrop == null || backdrop.Size != size || now != glassOf)
        {
            if (now != glassOf || glass == null) { glass = Soften(Gdi(Glass.Picture)); glassOf = now; }
            if (backdrop != null) backdrop.Dispose();
            backdrop = new Bitmap(size.Width, size.Height, PixelFormat.Format32bppPArgb);
            using (var on = Graphics.FromImage(backdrop))
            {
                if (glass == null)
                {
                    using (var plain = new LinearGradientBrush(new Rectangle(Point.Empty, size), Color.FromArgb(24, 34, 84), Color.FromArgb(20, 62, 108), 45f)) on.FillRectangle(plain, 0, 0, size.Width, size.Height);
                }
                else
                {
                    on.InterpolationMode = InterpolationMode.HighQualityBicubic;
                    float grow = Math.Max((float)size.Width / glass.Width, (float)size.Height / glass.Height);
                    int w = (int)Math.Ceiling(glass.Width * grow), h = (int)Math.Ceiling(glass.Height * grow);
                    on.PixelOffsetMode = PixelOffsetMode.HighQuality;
                    using (var edge = new ImageAttributes())
                    {
                        edge.SetWrapMode(WrapMode.TileFlipXY); // Otherwise the edges are dark.
                        on.DrawImage(glass, new Rectangle((size.Width - w) / 2, (size.Height - h) / 2, w, h), 0, 0, glass.Width, glass.Height, GraphicsUnit.Pixel, edge);
                    }
                }
                using (var tint = new SolidBrush(Color.FromArgb(158, 14, 20, 46))) on.FillRectangle(tint, 0, 0, size.Width, size.Height);
            }
        }
        var before = g.CompositingMode;
        g.CompositingMode = CompositingMode.SourceCopy; // Nothing shows through it, and this is quicker.
        g.DrawImageUnscaled(backdrop, shift);
        g.CompositingMode = before;
    }

    /** As blurred as the pages: made very small, it comes back without any detail. */
    static Bitmap Soften(Bitmap picture)
    {
        if (picture == null) return null;
        int w = 480, h = Math.Max(1, 480 * picture.Height / picture.Width);
        foreach (int part in new[] { 4, 14, 30, 14, 4 })
        {
            var next = new Bitmap(w / part, Math.Max(1, h / part), PixelFormat.Format32bppPArgb);
            using (var on = Graphics.FromImage(next))
            using (var edge = new ImageAttributes())
            {
                edge.SetWrapMode(WrapMode.TileFlipXY); // Otherwise the edges fade.
                on.InterpolationMode = InterpolationMode.HighQualityBicubic;
                on.PixelOffsetMode = PixelOffsetMode.HighQuality;
                on.DrawImage(picture, new Rectangle(Point.Empty, next.Size), 0, 0, picture.Width, picture.Height, GraphicsUnit.Pixel, edge);
            }
            picture.Dispose();
            picture = next;
        }
        return picture;
    }

    static Bitmap Gdi(System.Windows.Media.ImageSource picture)
    {
        var image = picture as System.Windows.Media.Imaging.BitmapSource;
        if (image == null) return null;
        var png = new System.Windows.Media.Imaging.PngBitmapEncoder();
        png.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(image));
        using (var file = new MemoryStream())
        {
            png.Save(file);
            using (var read = new Bitmap(file)) return new Bitmap(read); // A copy that does not need the stream.
        }
    }

    /** Windows itself hands out the small picture of an icon only. */
    static Bitmap Largest(string file)
    {
        try
        {
            using (var read = File.OpenRead(file))
            {
                System.Windows.Media.Imaging.BitmapFrame best = null;
                foreach (var each in System.Windows.Media.Imaging.BitmapDecoder.Create(read, System.Windows.Media.Imaging.BitmapCreateOptions.None, System.Windows.Media.Imaging.BitmapCacheOption.OnLoad).Frames)
                    if (best == null || each.PixelWidth > best.PixelWidth) best = each;
                return Gdi(best);
            }
        }
        catch (IOException) { return null; }
        catch (UnauthorizedAccessException) { return null; }
        catch (FileFormatException) { return null; }
        catch (NotSupportedException) { return null; }
    }

    static GraphicsPath Round(RectangleF r, float d)
    {
        var path = new GraphicsPath();
        path.AddArc(r.X, r.Y, d, d, 180, 90);
        path.AddArc(r.Right - d, r.Y, d, d, 270, 90);
        path.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        path.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
        path.CloseFigure();
        return path;
    }

    static Bitmap Tile(Bitmap picture, int size)
    {
        var tile = new Bitmap(size, size, PixelFormat.Format32bppPArgb);
        using (var small = new Bitmap(picture, size, size))
        using (var g = Graphics.FromImage(tile))
        using (var path = Round(new RectangleF(0.5f, 0.5f, size - 1, size - 1), size * 0.5f))
        {
            using (var sharp = Graphics.FromImage(small))
            {
                sharp.Clear(Color.White);
                sharp.InterpolationMode = InterpolationMode.HighQualityBicubic;
                sharp.DrawImage(picture, 0, 0, size, size);
            }
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using (var fill = new TextureBrush(small)) g.FillPath(fill, path);
        }
        return tile;
    }

    static double Ease(double x) { x = Math.Max(0, Math.Min(1, x)); return 1 - Math.Pow(1 - x, 3); }
    static Color Fade(Color c, double much) { return Color.FromArgb((int)(255 * Math.Max(0, Math.Min(1, much))), c); }
    static Color Mix(Color a, Color b, double t) { return Color.FromArgb((int)(a.R + (b.R - a.R) * t), (int)(a.G + (b.G - a.G) * t), (int)(a.B + (b.B - a.B) * t)); }

    protected override void OnPaintBackground(PaintEventArgs e)
    {
        var whole = Parent == null ? ClientSize : Parent.ClientSize;
        PaintGlass(e.Graphics, whole, new Point(-Left, -Top));
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        var g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        g.PixelOffsetMode = PixelOffsetMode.HighQuality;
        double t = moves ? Now : 0.6, came = moves ? Ease((Now - began) / Comes) : 1;
        double gone = left < 0 ? 0 : Ease((Now - left) / Leaves), seen = came * (1 - gone);
        float x = Width / 2f, y = Height / 2f - 44 * k;
        float size = (float)(0.86 + 0.14 * came + 0.18 * gone);

        // The glow breathes behind the logo.
        float far = (float)((118 + 10 * Math.Sin(t * 2.1)) * k * size);
        using (var path = new GraphicsPath())
        {
            path.AddEllipse(x - far, y - far, 2 * far, 2 * far);
            using (var light = new PathGradientBrush(path))
            {
                light.CenterColor = Fade(Mix(Cyan, Green, 0.5 + 0.5 * Math.Sin(t * 1.3)), 0.34 * seen);
                light.SurroundColors = new[] { Color.FromArgb(0, Cyan) };
                g.FillPath(light, path);
            }
        }

        // The ring: a faint track, and a light with a long tail that runs a little uneven, as if pulled.
        float r = 66 * k * size;
        using (var track = new Pen(Fade(Color.White, 0.13 * seen), 2.2f * k)) g.DrawEllipse(track, x - r, y - r, 2 * r, 2 * r);
        double head = t * 235 + 34 * Math.Sin(t * 2.6) - 90;
        const int parts = 64;
        const float tail = 250f, step = tail / parts;
        for (int n = 0; n < parts; n++)
        {
            double much = (n + 1.0) / parts;
            using (var pen = new Pen(Fade(Mix(Green, Cyan, much), much * much * seen), (float)(1.4 + 1.9 * much) * k))
                g.DrawArc(pen, x - r, y - r, 2 * r, 2 * r, (float)(head - tail + n * step), step + 0.4f);
        }
        double at = head * Math.PI / 180;
        float hx = x + (float)(r * Math.Cos(at)), hy = y + (float)(r * Math.Sin(at));
        using (var soft = new SolidBrush(Fade(Cyan, 0.28 * seen))) g.FillEllipse(soft, hx - 6 * k, hy - 6 * k, 12 * k, 12 * k);
        using (var point = new SolidBrush(Fade(Color.White, seen))) g.FillEllipse(point, hx - 2.6f * k, hy - 2.6f * k, 5.2f * k, 5.2f * k);

        float side = logo.Width * size;
        using (var look = new ImageAttributes())
        {
            look.SetColorMatrix(new ColorMatrix { Matrix33 = (float)seen });
            g.InterpolationMode = InterpolationMode.HighQualityBilinear;
            var to = new[] { new PointF(x - side / 2, y - side / 2), new PointF(x + side / 2, y - side / 2), new PointF(x - side / 2, y + side / 2) };
            g.DrawImage(logo, to, new RectangleF(0, 0, logo.Width, logo.Height), GraphicsUnit.Pixel, look);
        }

        // The name, with a light passing over it.
        float down = (float)(10 * k * (1 - came)), below = y + 90 * k + down;
        const string name = "Youtube Create";
        using (var middle = new StringFormat { Alignment = StringAlignment.Center, FormatFlags = StringFormatFlags.NoWrap })
        {
            float w = g.MeasureString(name, title).Width;
            float shift = (float)(t / 2.4 % 1) * 2 * w;
            using (var shine = new LinearGradientBrush(new RectangleF(x - w + shift, below, 2 * w, 30 * k), Color.White, Color.White, 0f))
            {
                Color dim = Fade(Color.FromArgb(196, 206, 232), 0.86 * seen), lit = Fade(Color.White, seen);
                shine.InterpolationColors = new ColorBlend { Colors = new[] { dim, dim, lit, dim, dim }, Positions = new[] { 0f, 0.36f, 0.5f, 0.64f, 1f } };
                g.DrawString(name, title, shine, x, below, middle);
            }
            using (var quiet = new SolidBrush(Fade(Color.FromArgb(170, 182, 212), 0.9 * seen))) g.DrawString(Text, small, quiet, x, below + 32 * k, middle);
        }
    }
}
