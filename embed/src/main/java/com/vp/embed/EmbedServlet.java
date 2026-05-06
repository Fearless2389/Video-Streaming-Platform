package com.vp.embed;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.RequestDispatcher;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServlet;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.regex.Pattern;

/**
 * Looks up video metadata from the Express API and forwards to embed.jsp.
 *
 * URL pattern: /v/{videoId}
 */
public class EmbedServlet extends HttpServlet {

    private static final Pattern PATH_PATTERN = Pattern.compile("^/([a-zA-Z0-9]{1,64})/?$");

    private HttpClient httpClient;
    private ObjectMapper mapper;
    private String apiBase;

    @Override
    public void init() {
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(5))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
        this.mapper = new ObjectMapper();

        // Resolve API base URL from (in order): system property, env var, web.xml context-param.
        String fromSysProp = System.getProperty("EXPRESS_API_URL");
        String fromEnv = System.getenv("EXPRESS_API_URL");
        String fromCtx = getServletContext().getInitParameter("EXPRESS_API_URL");
        this.apiBase = firstNonBlank(fromSysProp, fromEnv, fromCtx, "http://localhost:4000");
    }

    @Override
    protected void doGet(HttpServletRequest req, HttpServletResponse resp) throws ServletException, IOException {
        String pathInfo = req.getPathInfo();
        if (pathInfo == null) pathInfo = "";

        var matcher = PATH_PATTERN.matcher(pathInfo);
        if (!matcher.matches()) {
            resp.sendError(HttpServletResponse.SC_NOT_FOUND, "Invalid embed URL");
            return;
        }
        String videoId = matcher.group(1);

        JsonNode video;
        try {
            HttpRequest apiReq = HttpRequest.newBuilder()
                    .uri(URI.create(apiBase + "/api/videos/" + videoId))
                    .timeout(Duration.ofSeconds(8))
                    .header("Accept", "application/json")
                    .GET()
                    .build();
            HttpResponse<String> apiRes = httpClient.send(apiReq, HttpResponse.BodyHandlers.ofString());
            if (apiRes.statusCode() == 404) {
                resp.sendError(HttpServletResponse.SC_NOT_FOUND, "Video not found");
                return;
            }
            if (apiRes.statusCode() / 100 != 2) {
                resp.sendError(HttpServletResponse.SC_BAD_GATEWAY, "Upstream API error");
                return;
            }
            JsonNode body = mapper.readTree(apiRes.body());
            video = body.path("video");
            if (video.isMissingNode() || video.isNull()) {
                resp.sendError(HttpServletResponse.SC_NOT_FOUND, "Video payload missing");
                return;
            }
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            resp.sendError(HttpServletResponse.SC_SERVICE_UNAVAILABLE, "Upstream interrupted");
            return;
        } catch (Exception e) {
            resp.sendError(HttpServletResponse.SC_SERVICE_UNAVAILABLE, "Upstream API unreachable: " + e.getMessage());
            return;
        }

        // Public/unlisted only — refuse to render private videos in the embed.
        String visibility = textOrEmpty(video, "visibility");
        if ("private".equals(visibility)) {
            resp.sendError(HttpServletResponse.SC_FORBIDDEN, "This video is private");
            return;
        }

        String status = textOrEmpty(video, "status");
        if (!"ready".equals(status)) {
            resp.sendError(HttpServletResponse.SC_CONFLICT, "Video is " + (status.isEmpty() ? "not ready" : status));
            return;
        }

        req.setAttribute("videoId", videoId);
        req.setAttribute("title", textOrEmpty(video, "title"));
        req.setAttribute("description", textOrEmpty(video, "description"));
        req.setAttribute("hlsManifestUrl", textOrEmpty(video, "hlsManifestUrl"));
        req.setAttribute("thumbnailUrl", textOrEmpty(video, "thumbnailUrl"));
        req.setAttribute("ownerUsername", video.path("owner").path("username").asText(""));
        req.setAttribute("apiBase", apiBase);

        RequestDispatcher rd = req.getRequestDispatcher("/WEB-INF/embed.jsp");
        rd.forward(req, resp);
    }

    private static String textOrEmpty(JsonNode n, String field) {
        JsonNode v = n.path(field);
        return v.isMissingNode() || v.isNull() ? "" : v.asText("");
    }

    private static String firstNonBlank(String... vals) {
        for (String v : vals) {
            if (v != null && !v.isBlank()) return v;
        }
        return "";
    }
}
