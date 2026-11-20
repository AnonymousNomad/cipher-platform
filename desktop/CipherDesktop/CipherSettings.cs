using System;
using System.IO;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace CipherDesktop;

internal sealed class CipherSettings
{
    public string BackendUrl { get; set; } = "http://127.0.0.1:8741";
    public string BackendDir { get; set; } = @"E:\pc-manager";
    public string CipherHome { get; set; } = @"E:\CipherHome";
    public string Edition { get; set; } = "operator";
    public string NodePath { get; set; } = "";
    public string Provider { get; set; } = "covert";
    public int EnginePort { get; set; } = 8788;
    public string EnginePath { get; set; } = "";
    // Covert Coder workbench install (the WORK surface). Detected, never
    // auto-launched: the IDE boots only when the operator presses WORK.
    public string WorkbenchDir { get; set; } = "";
    public bool StartBackend { get; set; } = true;
    public bool CloseToTray { get; set; } = true;
    public bool MinimizeToTray { get; set; } = true;
    public int LlamaPort { get; set; } = 8800;
    public string[] DiscoveryRoots { get; set; } = Array.Empty<string>();
    public string LlamaServerPath { get; set; } = "";
    public string ModelPath { get; set; } = "";
    public string ModelSha256 { get; set; } = "";
    public string TemplatePath { get; set; } = "";
    public string TemplateSha256 { get; set; } = "";

    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true,
        PropertyNameCaseInsensitive = true,
    };

    public static string DirectoryPath =>
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Cipher");

    public static string FilePath => Path.Combine(DirectoryPath, "settings.json");

    public static CipherSettings Load()
    {
        try
        {
            if (File.Exists(FilePath))
            {
                var loaded = JsonSerializer.Deserialize<CipherSettings>(File.ReadAllText(FilePath), JsonOptions);
                if (loaded != null) return loaded;
            }
        }
        catch { /* fall through to defaults */ }

        var fresh = new CipherSettings();
        fresh.NodePath = fresh.ResolveNode();
        try { fresh.Save(); } catch { /* settings are best-effort */ }
        return fresh;
    }

    public void Save()
    {
        Directory.CreateDirectory(DirectoryPath);
        var tmp = FilePath + ".tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(this, JsonOptions));
        File.Move(tmp, FilePath, true);
    }

    public string ResolveNode()
    {
        var candidates = new[]
        {
            NodePath,
            Path.Combine(AppContext.BaseDirectory, "runtime", "node.exe"),
            @"E:\nodejs\node-v26.4.0-win-x64\node.exe",
            "node.exe",
        };
        foreach (var candidate in candidates)
        {
            if (string.IsNullOrWhiteSpace(candidate)) continue;
            if (candidate == "node.exe" || File.Exists(candidate)) return candidate;
        }
        return "node.exe";
    }

    [JsonIgnore]
    public int Port
    {
        get
        {
            try { return new Uri(BackendUrl).Port; }
            catch { return 8741; }
        }
    }
}
