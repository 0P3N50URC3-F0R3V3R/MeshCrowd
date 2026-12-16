using System.Text.Json.Nodes;

namespace MeshCrowd.Launcher;

internal static class WindowPlacement
{
    // Snapped windows overhang the working area by the invisible resize border.
    private const int Border = 8;

    private static string File => Path.Combine(Paths.LauncherDir, "window.json");

    public static void Restore(Form form)
    {
        var s = new JsonStore(File);
        s.Load();
        int? Num(string k) => s.Root[k] is JsonValue v && v.TryGetValue<int>(out var i) ? i : null;
        Rectangle? saved = Num("x") is { } x && Num("y") is { } y && Num("width") is { } w && Num("height") is { } h ? new Rectangle(x, y, w, h) : null;

        var area = (saved is { } r ? Screen.FromRectangle(r) : Screen.FromPoint(Cursor.Position)).WorkingArea;
        var min = form.MinimumSize;
        form.MinimumSize = new Size(Math.Min(min.Width, area.Width), Math.Min(min.Height, area.Height));

        var want = saved?.Size ?? form.Size;
        var size = new Size(Math.Clamp(want.Width, form.MinimumSize.Width, area.Width + 2 * Border), Math.Clamp(want.Height, form.MinimumSize.Height, area.Height + Border));
        var at = saved?.Location ?? new Point(area.X + (area.Width - size.Width) / 2, area.Y + (area.Height - size.Height) / 2);
        int left = area.X - Border, right = area.Right + Border - size.Width;
        int top = area.Y, bottom = area.Bottom + Border - size.Height;

        form.StartPosition = FormStartPosition.Manual;
        form.Bounds = new Rectangle(Math.Clamp(at.X, left, Math.Max(left, right)), Math.Clamp(at.Y, top, Math.Max(top, bottom)), size.Width, size.Height);
        if (s.Root["maximized"] is JsonValue m && m.TryGetValue<bool>(out var max) && max) form.WindowState = FormWindowState.Maximized;
    }

    public static void Save(Rectangle bounds, bool maximized)
    {
        var s = new JsonStore(File);
        s.SetRoot(new JsonObject { ["x"] = bounds.X, ["y"] = bounds.Y, ["width"] = bounds.Width, ["height"] = bounds.Height, ["maximized"] = maximized });
        try { s.Save(); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }
}
