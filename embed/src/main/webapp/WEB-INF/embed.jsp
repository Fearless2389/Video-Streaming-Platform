<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8" %>
<%@ taglib prefix="c" uri="jakarta.tags.core" %>
<!doctype html>
<html lang="en">
<head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title><c:out value="${title}" default="Video" /> · VidStream</title>

    <!-- Open Graph for link previews -->
    <meta property="og:type" content="video.other" />
    <meta property="og:title" content="<c:out value='${title}' />" />
    <meta property="og:description" content="<c:out value='${description}' />" />
    <c:if test="${not empty thumbnailUrl}">
        <meta property="og:image" content="<c:out value='${thumbnailUrl}' />" />
    </c:if>
    <meta property="og:video" content="<c:out value='${hlsManifestUrl}' />" />
    <meta name="twitter:card" content="player" />

    <style>
        :root { color-scheme: dark; }
        html, body { margin: 0; padding: 0; height: 100%; background: #000; color: #eee; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; }
        .stage { position: relative; width: 100%; height: 100%; }
        video { width: 100%; height: 100%; display: block; background: #000; }
        .branding {
            position: absolute; left: 12px; bottom: 12px;
            font-size: 12px; color: rgba(255,255,255,0.85);
            background: rgba(0,0,0,0.45);
            padding: 4px 8px; border-radius: 4px;
            text-decoration: none;
            backdrop-filter: blur(4px);
        }
        .branding strong { color: #ff0033; }
        .err { padding: 24px; }
    </style>
</head>
<body>
<div class="stage">
    <c:choose>
        <c:when test="${empty hlsManifestUrl}">
            <div class="err">Video unavailable.</div>
        </c:when>
        <c:otherwise>
            <video id="vp-embed" controls playsinline poster="<c:out value='${thumbnailUrl}' />" preload="metadata"></video>
            <a class="branding"
               href="javascript:window.open(window.location.href.replace('/v/', '/watch/').replace(':8081', ':5173'),'_blank')"
               title="Open on VidStream">
                <strong>▶ VidStream</strong> · <c:out value="${ownerUsername}" />
            </a>
        </c:otherwise>
    </c:choose>
</div>

<c:if test="${not empty hlsManifestUrl}">
<script src="https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js"></script>
<script>
    (function () {
        var video = document.getElementById('vp-embed');
        var src = '<c:out value="${hlsManifestUrl}" />';
        if (window.Hls && Hls.isSupported()) {
            var hls = new Hls();
            hls.loadSource(src);
            hls.attachMedia(video);
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
            video.src = src;
        } else {
            video.outerHTML = '<div class="err">Your browser does not support HLS playback.</div>';
        }
    })();
</script>
</c:if>

</body>
</html>
