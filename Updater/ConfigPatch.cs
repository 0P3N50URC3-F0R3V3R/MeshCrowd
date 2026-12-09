using System.Text.Json;
using System.Text.Json.Nodes;

namespace MeshCrowd.Updater;

public static class ConfigPatch
{
    // Sets one string key in a JSON object file, keeping every other key. A missing or unreadable file starts empty.
    public static void Set(string path, string key, string value)
    {
        JsonObject o;
        try { o = JsonNode.Parse(File.ReadAllText(path)) as JsonObject ?? new JsonObject(); } catch { o = new JsonObject(); }
        o[key] = value;
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
        File.WriteAllText(path, o.ToJsonString(new JsonSerializerOptions { WriteIndented = true }));
    }
}
