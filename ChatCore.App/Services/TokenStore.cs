using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;

namespace ChatCore.App.Services;

/// <summary>Stores the session token encrypted for the current Windows user with DPAPI.</summary>
internal sealed class TokenStore
{
    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("ChatCore.Desktop.Session.v1");
    private readonly string _tokenPath = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "ChatCore", "session.bin");

    public void Save(string token)
    {
        if (string.IsNullOrWhiteSpace(token))
            throw new ArgumentException("Session token is empty.", nameof(token));

        Directory.CreateDirectory(Path.GetDirectoryName(_tokenPath)!);
        var encrypted = ProtectedData.Protect(
            Encoding.UTF8.GetBytes(token), Entropy, DataProtectionScope.CurrentUser);
        File.WriteAllBytes(_tokenPath, encrypted);
    }

    public string? Load()
    {
        try
        {
            if (!File.Exists(_tokenPath))
                return null;

            var encrypted = File.ReadAllBytes(_tokenPath);
            var bytes = ProtectedData.Unprotect(
                encrypted, Entropy, DataProtectionScope.CurrentUser);
            var token = Encoding.UTF8.GetString(bytes);
            return string.IsNullOrWhiteSpace(token) ? null : token;
        }
        catch
        {
            Delete();
            return null;
        }
    }

    public void Delete()
    {
        try
        {
            if (File.Exists(_tokenPath))
                File.Delete(_tokenPath);
        }
        catch
        {
            // A stale token is harmless; the app will request sign-in again.
        }
    }
}
