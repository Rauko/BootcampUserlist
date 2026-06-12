param(
    [int]$Port = 5500
)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()

Write-Host "Task Manager is running at http://localhost:$Port/"
Write-Host "Press Ctrl+C to stop."

$contentTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "text/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".ico"  = "image/x-icon"
    ".png"  = "image/png"
    ".svg"  = "image/svg+xml"
}

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $requestPath = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath.TrimStart("/"))
        $candidate = Join-Path $root $requestPath
        $resolvedRoot = [IO.Path]::GetFullPath($root)
        $resolvedCandidate = [IO.Path]::GetFullPath($candidate)

        if (
            $resolvedCandidate.StartsWith($resolvedRoot, [StringComparison]::OrdinalIgnoreCase) -and
            (Test-Path -LiteralPath $resolvedCandidate -PathType Leaf)
        ) {
            $filePath = $resolvedCandidate
        } else {
            $filePath = Join-Path $root "index.html"
        }

        try {
            $bytes = [IO.File]::ReadAllBytes($filePath)
            $extension = [IO.Path]::GetExtension($filePath).ToLowerInvariant()
            $context.Response.StatusCode = 200
            $context.Response.ContentType = $contentTypes[$extension]
            $context.Response.ContentLength64 = $bytes.Length
            $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        } catch {
            $context.Response.StatusCode = 500
        } finally {
            $context.Response.OutputStream.Close()
        }
    }
} finally {
    $listener.Stop()
    $listener.Close()
}
