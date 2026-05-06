# Embed (JSP on Tomcat)

Public video embed page at `/v/{videoId}`. Fetches metadata from the Express API and renders an HTML5 `<video>` element wired to HLS.js for adaptive streaming.

## Why JSP?

The assignment lists JSP as a required tool. The embed page is the natural fit: a server-rendered, content-typed page that doesn't need the React app to load.

## Architecture

```
Browser → Tomcat (port 8081) → EmbedServlet (Java)
                                     │
                                     ▼
                              Express API (port 4000)
                                     │
                                     ▼
                                 MongoDB
```

The servlet is the only thing in Java. It fetches video metadata over HTTP, forwards to `embed.jsp`, and the JSP renders the page.

## Build and deploy

```
mvn package
copy target/embed.war %TOMCAT_HOME%/webapps/
%TOMCAT_HOME%/bin/startup.bat
```

By default Tomcat listens on 8080. Edit `%TOMCAT_HOME%/conf/server.xml` to change the connector to 8081 (so it doesn't clash with anything else):

```xml
<Connector port="8081" protocol="HTTP/1.1" connectionTimeout="20000" redirectPort="8443" />
```

Then visit `http://localhost:8081/embed/v/{videoId}` (the `embed/` part is the WAR's context path; rename to `ROOT.war` to drop it).

## Configuration

The Express API base URL is resolved in this order:
1. JVM system property: `-DEXPRESS_API_URL=http://...`
2. Environment variable: `EXPRESS_API_URL`
3. `web.xml` context-param (default `http://localhost:4000`)

## Files

- `pom.xml` — Maven build → `target/embed.war`
- `src/main/java/com/vp/embed/EmbedServlet.java` — fetches metadata, forwards to JSP
- `src/main/webapp/WEB-INF/web.xml` — servlet mapping `/v/*`
- `src/main/webapp/WEB-INF/embed.jsp` — the actual embed page (HLS.js loaded from CDN)
