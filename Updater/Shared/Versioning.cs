using System.Text.RegularExpressions;

namespace MeshCrowd.Updates;

public sealed record ParsedVersion(int Major, int Minor, string? Pre);

// MAJOR.MINOR with an optional pre-release suffix (3.33-rc1); a leading "v" is allowed. Mirrors electron/updateCheck.js.
public static class Versioning
{
    private static readonly Regex Tag = new(@"^v?(\d+)\.(\d+)(?:-([0-9A-Za-z][0-9A-Za-z.-]*))?$", RegexOptions.Compiled);

    public static ParsedVersion? Parse(string? tag)
    {
        var m = Tag.Match(tag ?? "");
        return m.Success ? new ParsedVersion(int.Parse(m.Groups[1].Value), int.Parse(m.Groups[2].Value), m.Groups[3].Success ? m.Groups[3].Value : null) : null;
    }

    public static int Compare(string a, string b)
    {
        var x = Parse(a) ?? throw new FormatException("unparseable version: " + a);
        var y = Parse(b) ?? throw new FormatException("unparseable version: " + b);
        if (x.Major != y.Major) return x.Major < y.Major ? -1 : 1;
        if (x.Minor != y.Minor) return x.Minor < y.Minor ? -1 : 1;
        if (x.Pre == y.Pre) return 0;
        if (x.Pre == null) return 1;
        if (y.Pre == null) return -1;
        return Math.Sign(string.CompareOrdinal(x.Pre, y.Pre));
    }
}
