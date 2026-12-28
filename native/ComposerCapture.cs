using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

// 旧版 Windows 的图形捕获可能在资源管理器中累积监听器。仅向指定宿主请求绘制，不采集整个桌面。
internal static partial class DragonBridge
{
    // 同步绘制可能被无响应的宿主阻塞，必须在可独立结束的进程中调用。
    [DllImport("user32.dll")]
    private static extern bool PrintWindow(IntPtr window, IntPtr destination, uint flags);

    // 采样前后都核实进程、窗口归属和可见性，排除复用句柄、模态窗口和其他虚拟桌面。
    private static bool ComposerBounds(Process host, IntPtr window, out Rect bounds)
    {
        uint pid;
        int cloaked;
        bounds = new Rect();
        return !host.HasExited && GetWindowThreadProcessId(window, out pid) != 0 && pid == (uint)host.Id
            && IsWindowVisible(window) && !IsIconic(window) && IsWindowEnabled(window)
            && DwmGetWindowAttribute(window, 14, out cloaked, 4) == 0 && cloaked == 0
            && GetWindowRect(window, out bounds) && ClassifyHostWindow(window, bounds, false) == HostWindowKind.Host;
    }

    // 与 JS 定位器使用相同的亮度权重。只向私有管道写入底部灰度像素和物理尺寸。
    private static void WriteComposerBand(Bitmap surface, BinaryWriter output, byte[] colors, byte[] pixels)
    {
        int width = surface.Width, height = surface.Height, band = pixels.Length / width;
        var area = new Rectangle(0, height - band, width, band);
        BitmapData data = surface.LockBits(area, ImageLockMode.ReadOnly, PixelFormat.Format32bppRgb);
        try
        {
            for (int row = 0; row < band; row++)
                Marshal.Copy(IntPtr.Add(data.Scan0, row * data.Stride), colors, row * width * 4, width * 4);
        }
        finally { surface.UnlockBits(data); }
        for (int i = 0, j = 0; i < pixels.Length; i++, j += 4)
            pixels[i] = (byte)((colors[j + 2] * 54 + colors[j + 1] * 183 + colors[j] * 19) >> 8);
        output.Write(width);
        output.Write(height);
        output.Write(band);
        output.Write(pixels);
        output.Flush();
    }

    // 一次请求只生成一帧。相同尺寸复用位图，关闭管道、失去宿主或绘制失败即释放全部资源。
    private static int SampleComposer(int pid, IntPtr window)
    {
        const uint RenderFullContent = 2;
        using (Process host = Process.GetProcessById(pid))
        using (var output = new BinaryWriter(Console.OpenStandardOutput()))
        {
            if (!IsTarget(host)) return 1;
            Bitmap surface = null;
            byte[] colors = null, pixels = null;
            try
            {
                while (Console.ReadLine() == "frame")
                {
                    Rect before, after;
                    if (!ComposerBounds(host, window, out before)) return 1;
                    int width = before.Right - before.Left, height = before.Bottom - before.Top;
                    // 限制异常窗口的内存占用，定位器最多向上搜索 105 × 3 个物理像素。
                    if (width > 8192 || height > 8192 || (long)width * height > 16777216) return 1;
                    if (surface == null || surface.Width != width || surface.Height != height)
                    {
                        if (surface != null) surface.Dispose();
                        surface = new Bitmap(width, height, PixelFormat.Format32bppRgb);
                        pixels = new byte[width * Math.Min(height, 330)];
                        colors = new byte[pixels.Length * 4];
                    }
                    using (Graphics graphics = Graphics.FromImage(surface))
                    {
                        IntPtr dc = graphics.GetHdc();
                        try { if (!PrintWindow(window, dc, RenderFullContent)) return 1; }
                        finally { graphics.ReleaseHdc(dc); }
                    }
                    if (!ComposerBounds(host, window, out after)) return 1;
                    if (after.Right - after.Left != width || after.Bottom - after.Top != height)
                    {
                        // 调整大小期间丢弃不完整的帧，下一次请求沿用同一进程。
                        output.Write(0); output.Write(0); output.Write(0); output.Flush();
                        continue;
                    }
                    WriteComposerBand(surface, output, colors, pixels);
                }
            }
            finally { if (surface != null) surface.Dispose(); }
        }
        return 0;
    }
}
