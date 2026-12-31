using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

// Turns Vietnamese speech into text on this computer, with sherpa-onnx and a model for Vietnamese. No sound is kept or sent.
// Taken over from Desktop Studio, whose files in %LOCALAPPDATA%\DesktopStudio\speech are used unless there are own ones
// in YoutubeCreate\speech. Without any there is no microphone button.
static class Speech
{
    const string Library = "sherpa-onnx-c-api.dll";
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr LoadLibraryEx(string path, IntPtr file, uint flags);
    [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
    static extern IntPtr SherpaOnnxCreateOfflineRecognizer(IntPtr config);
    [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
    static extern IntPtr SherpaOnnxCreateOfflineStream(IntPtr recognizer);
    [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
    static extern void SherpaOnnxDestroyOfflineStream(IntPtr stream);
    [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
    static extern void SherpaOnnxAcceptWaveformOffline(IntPtr stream, int rate, float[] samples, int count);
    [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
    static extern void SherpaOnnxDecodeOfflineStream(IntPtr recognizer, IntPtr stream);
    [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
    static extern IntPtr SherpaOnnxGetOfflineStreamResult(IntPtr stream);
    [DllImport(Library, CallingConvention = CallingConvention.Cdecl)]
    static extern void SherpaOnnxDestroyOfflineRecognizerResult(IntPtr result);

    static readonly object gate = new object();
    static Process helper; // Has the model in memory. Its own process: Windows has another onnxruntime.dll, which the face check loads, and a crash there must not close the app.
    static Timer rest; // Ends it some time after the last use.

    static string In(string app) { return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), app + @"\speech"); }
    static bool Whole(string folder) { return needed.All(f => File.Exists(Path.Combine(folder, f))); }
    static string Folder { get { return Whole(In("YoutubeCreate")) ? In("YoutubeCreate") : In("DesktopStudio"); } }
    static readonly string[] needed = { Library, "onnxruntime.dll", "encoder.onnx", "decoder.onnx", "joiner.onnx", "tokens.txt" };
    public static bool IsReady { get { return Whole(Folder); } }

    // Loads the model, which takes a moment, so it starts while the user is still talking.
    public static void Prepare() { Task.Run(() => { lock (gate) Start(); }); }

    static bool Start()
    {
        if (rest == null) rest = new Timer(delegate { lock (gate) End(); });
        rest.Change(TimeSpan.FromMinutes(3), Timeout.InfiniteTimeSpan);
        if (helper != null && !helper.HasExited) return true;
        End();
        try
        {
            helper = Process.Start(new ProcessStartInfo(System.Reflection.Assembly.GetExecutingAssembly().Location, "--speech") { UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true });
            return true;
        }
        catch (Exception) { return false; }
    }

    static void End()
    {
        if (helper == null) return;
        try { if (!helper.HasExited) helper.Kill(); } catch (Exception) { }
        helper.Dispose();
        helper = null;
    }

    // The words in this sound. Null when it did not work, also not with a fresh helper.
    static string Read(float[] sound)
    {
        lock (gate)
            for (int tries = 0; tries < 2; tries++)
            {
                if (!Start()) return null;
                var stuck = new Timer(delegate { try { helper.Kill(); } catch (Exception) { } }, null, 20000, Timeout.Infinite); // Then reading fails below.
                try
                {
                    var write = new BinaryWriter(helper.StandardInput.BaseStream);
                    var bytes = new byte[sound.Length * 4];
                    Buffer.BlockCopy(sound, 0, bytes, 0, bytes.Length);
                    write.Write(sound.Length);
                    write.Write(bytes);
                    write.Flush();
                    return Tidy(new BinaryReader(helper.StandardOutput.BaseStream).ReadString());
                }
                catch (Exception) { End(); }
                finally { stuck.Dispose(); }
            }
        return null;
    }

    // The helper: gets sounds and gives words until the app closes its end.
    public static void Serve()
    {
        IntPtr engine = Load();
        if (engine == IntPtr.Zero) return;
        var read = new BinaryReader(Console.OpenStandardInput());
        var write = new BinaryWriter(Console.OpenStandardOutput());
        try
        {
            while (true)
            {
                var sound = new float[read.ReadInt32()];
                Buffer.BlockCopy(read.ReadBytes(sound.Length * 4), 0, sound, 0, sound.Length * 4);
                write.Write(Words(engine, sound));
                write.Flush();
            }
        }
        catch (Exception) { } // The app is gone.
    }

    static IntPtr Load()
    {
        if (LoadLibraryEx(Path.Combine(Folder, Library), IntPtr.Zero, 8) == IntPtr.Zero) return IntPtr.Zero; // 8: finds onnxruntime.dll next to it, not the one of Windows.
        var strings = new List<IntPtr>();
        Func<string, IntPtr> text = s =>
        {
            var bytes = Encoding.UTF8.GetBytes(s + "\0");
            IntPtr p = Marshal.AllocHGlobal(bytes.Length);
            Marshal.Copy(bytes, 0, p, bytes.Length);
            strings.Add(p);
            return p;
        };
        const int size = 4096; // More than the settings of the library take. Zero means its default.
        IntPtr c = Marshal.AllocHGlobal(size);
        try
        {
            Marshal.Copy(new byte[size], 0, c, size);
            Func<string, IntPtr> file = name => text(Path.Combine(Folder, name));
            // Places in SherpaOnnxOfflineRecognizerConfig of version 2.0.4, 64 bit.
            Marshal.WriteInt32(c, 0, Voice.Rate);
            Marshal.WriteInt32(c, 4, 80);
            Marshal.WriteIntPtr(c, 8, file("encoder.onnx"));
            Marshal.WriteIntPtr(c, 16, file("decoder.onnx"));
            Marshal.WriteIntPtr(c, 24, file("joiner.onnx"));
            Marshal.WriteIntPtr(c, 104, file("tokens.txt"));
            Marshal.WriteInt32(c, 112, 4); // Threads.
            Marshal.WriteIntPtr(c, 120, text("cpu"));
            Marshal.WriteIntPtr(c, 544, text("modified_beam_search"));
            Marshal.WriteInt32(c, 552, 4);
            return SherpaOnnxCreateOfflineRecognizer(c);
        }
        finally
        {
            Marshal.FreeHGlobal(c);
            strings.ForEach(Marshal.FreeHGlobal);
        }
    }

    static string Words(IntPtr engine, float[] sound)
    {
        IntPtr stream = SherpaOnnxCreateOfflineStream(engine), result = IntPtr.Zero;
        try
        {
            SherpaOnnxAcceptWaveformOffline(stream, Voice.Rate, sound, sound.Length);
            SherpaOnnxDecodeOfflineStream(engine, stream);
            result = SherpaOnnxGetOfflineStreamResult(stream);
            if (result == IntPtr.Zero) return "";
            IntPtr text = Marshal.ReadIntPtr(result);
            int length = 0;
            while (Marshal.ReadByte(text, length) != 0) length++;
            var bytes = new byte[length];
            Marshal.Copy(text, bytes, 0, length);
            return Encoding.UTF8.GetString(bytes);
        }
        finally
        {
            if (result != IntPtr.Zero) SherpaOnnxDestroyOfflineRecognizerResult(result);
            SherpaOnnxDestroyOfflineStream(stream);
        }
    }

    static readonly Dictionary<string, string> names = new Dictionary<string, string>
    {
        { "youtube", "YouTube" }, { "chrome", "Chrome" }, { "crom", "Chrome" }, { "vs code", "VS Code" }, { "claude", "Claude" }, { "codex", "Codex" }, { "desktop studio", "Desktop Studio" },
        { "facebook", "Facebook" }, { "google", "Google" }, { "gmail", "Gmail" }, { "zalo", "Zalo" }, { "spotify", "Spotify" }, { "github", "GitHub" }, { "windows", "Windows" }, { "freesound", "Freesound" }, { "gemini", "Gemini" }
    };

    // The model only knows capitals.
    static string Tidy(string text)
    {
        text = Regex.Replace(text, @"\s+", " ").Trim().ToLowerInvariant();
        foreach (var name in names) text = Regex.Replace(text, @"\b" + name.Key + @"\b", name.Value);
        return text == "" ? "" : char.ToUpper(text[0]) + text.Substring(1);
    }

    // Listens until the user has stopped talking for "pause" seconds. Gives the text, "" when nothing was said, null when it could not listen.
    // "level" gets how loud it is and "sofar" the words until now, both on other threads.
    public static Task<string> Listen(double pause, Func<bool> go, Action<double> level, Action<string> sofar)
    {
        Prepare();
        return Follow(Microphone.Read, pause, go, level, sofar);
    }

    static Task<string> Follow(Action<Func<bool>, Action<short[]>> microphone, double pause, Func<bool> go, Action<double> level, Action<string> sofar)
    {
        return Task.Run(() =>
        {
            var sound = new List<float>();
            double floor = 30, peak = 80;
            int blocks = 0, voiced = 0, quiet = 0, read = 0, news = 0; // "news": when the last new word came.
            string known = "";
            bool done = false;
            Task reading = Task.FromResult(0);
            try
            {
                microphone(() => go() && !done, block =>
                {
                    if (done) return;
                    blocks++;
                    double mean = block.Average(s => (double)s), now = Math.Sqrt(block.Average(s => (s - mean) * (s - mean)));
                    lock (sound) sound.AddRange(block.Select(s => s / 32768f));
                    floor = Math.Max(4, now < floor ? floor * 0.9 + now * 0.1 : floor * (voiced > 15 ? 1.0005 : 1.003)); // Follows the noise of the room.
                    bool voice = blocks > 50 && now > Math.Max(22, floor * 2.6); // The first moment is our own signal.
                    peak = Math.Max(80, Math.Max(now, peak * 0.998));
                    level(voice ? Math.Min(1, Math.Sqrt(now / peak)) : 0);
                    if (voice) { voiced++; quiet = 0; } else quiet++;
                    done = voiced > 15 ? quiet > pause * 100 : blocks > 700;
                    // With music or other people around it is never quiet. Then no new words means the user is done.
                    if (known != "" ? read - news > pause * 100 + 60 : voiced > 15 && blocks > 900) done = true;
                    if (blocks > (pause < 1.5 ? 2000 : 4500)) done = true;
                    if (done || voiced < 20 || blocks - read < 35 || !reading.IsCompleted) return;
                    read = blocks;
                    float[] part;
                    lock (sound) part = sound.ToArray();
                    int at = blocks;
                    reading = Task.Run(() =>
                    {
                        string words = Read(part);
                        if (string.IsNullOrEmpty(words) || done || words == known) return;
                        known = words;
                        news = at;
                        sofar(words);
                    });
                });
                level(0);
                if (blocks == 0) return null;
                if (!go() || voiced <= 15) return "";
                done = true;
                string all = Read(sound.ToArray());
                return all != null && Regex.IsMatch(all, @"^((ừm?|ờ|à|ơ|ùm|hm+|um)\s*)*$", RegexOptions.IgnoreCase) ? "" : all; // Music alone sounds like this to the model.
            }
            catch (Exception) { return null; }
        });
    }
}


static class Voice
{
    public const int Rate = 16000, Hop = 160; // Ten milliseconds.
}

// The default microphone, in 16 kHz.
static class Microphone
{
    [StructLayout(LayoutKind.Sequential, Pack = 2)]
    struct Format { public short Tag, Channels; public int Rate, Bytes; public short Block, Bits, Extra; }
    [StructLayout(LayoutKind.Sequential)]
    struct Header { public IntPtr Data; public int Length, Recorded; public IntPtr User; public int Flags, Loops; public IntPtr Next, Reserved; }

    [DllImport("winmm.dll")]
    static extern int waveInOpen(out IntPtr h, int device, ref Format format, IntPtr signal, IntPtr instance, int flags);
    [DllImport("winmm.dll")]
    static extern int waveInPrepareHeader(IntPtr h, IntPtr header, int size);
    [DllImport("winmm.dll")]
    static extern int waveInUnprepareHeader(IntPtr h, IntPtr header, int size);
    [DllImport("winmm.dll")]
    static extern int waveInAddBuffer(IntPtr h, IntPtr header, int size);
    [DllImport("winmm.dll")]
    static extern int waveInStart(IntPtr h);
    [DllImport("winmm.dll")]
    static extern int waveInReset(IntPtr h);
    [DllImport("winmm.dll")]
    static extern int waveInClose(IntPtr h);
    [DllImport("winmm.dll")]
    static extern int waveInGetNumDevs();

    static Format Wanted { get { return new Format { Tag = 1, Channels = 1, Rate = Voice.Rate, Bytes = Voice.Rate * 2, Block = 2, Bits = 16 }; } }

    public static bool Works()
    {
        IntPtr h;
        var format = Wanted;
        if (waveInOpen(out h, -1, ref format, IntPtr.Zero, IntPtr.Zero, 0) != 0) return false;
        waveInClose(h);
        return true;
    }

    // Reads until "go" says no or the microphone is gone. "heard" gets every ten milliseconds, always in the same array.
    public static void Read(Func<bool> go, Action<short[]> heard)
    {
        const int buffers = 8, length = Voice.Hop * 5;
        int size = Marshal.SizeOf(typeof(Header)), devices = waveInGetNumDevs();
        var headers = new List<IntPtr>();
        IntPtr h;
        var format = Wanted;
        using (var signal = new AutoResetEvent(false))
        {
            if (waveInOpen(out h, -1, ref format, signal.SafeWaitHandle.DangerousGetHandle(), IntPtr.Zero, 0x50000) != 0) return;
            try
            {
                for (int i = 0; i < buffers; i++)
                {
                    IntPtr memory = Marshal.AllocHGlobal(size + length * 2);
                    Marshal.StructureToPtr(new Header { Data = memory + size, Length = length * 2 }, memory, false);
                    headers.Add(memory);
                    waveInPrepareHeader(h, memory, size);
                    waveInAddBuffer(h, memory, size);
                }
                waveInStart(h);
                var block = new short[Voice.Hop];
                for (int next = 0; go(); )
                {
                    if (!signal.WaitOne(2000) || waveInGetNumDevs() != devices) return; // Unplugged, or another one was plugged in.
                    while (true)
                    {
                        var header = (Header)Marshal.PtrToStructure(headers[next], typeof(Header));
                        if ((header.Flags & 1) == 0) break; // Not filled yet.
                        for (int at = 0; at + Voice.Hop <= header.Recorded / 2; at += Voice.Hop)
                        {
                            Marshal.Copy(header.Data + at * 2, block, 0, Voice.Hop);
                            heard(block);
                        }
                        if (waveInAddBuffer(h, headers[next], size) != 0) return;
                        next = (next + 1) % buffers;
                    }
                }
            }
            finally
            {
                waveInReset(h);
                foreach (var memory in headers) { waveInUnprepareHeader(h, memory, size); Marshal.FreeHGlobal(memory); }
                waveInClose(h);
            }
        }
    }
}
