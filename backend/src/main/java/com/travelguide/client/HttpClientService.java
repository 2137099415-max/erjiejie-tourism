package com.travelguide.client;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;

import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * 统一的出站 HTTP 客户端：超时、状态码归类、JSON 解析都在这里。
 */
@Component
public class HttpClientService {

    private final HttpClient http;
    private final ObjectMapper mapper;

    public HttpClientService(ObjectMapper mapper) {
        this.mapper = mapper;
        this.http = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .followRedirects(HttpClient.Redirect.NORMAL)
                .build();
    }

    /** 出站请求结果 */
    public record Result(boolean ok, int status, byte[] body, String contentType, String error) {
        public String text() {
            return body == null ? "" : new String(body, StandardCharsets.UTF_8);
        }
    }

    /** 解析为 JSON；失败返回 null */
    public JsonNode asJson(Result r) {
        if (r == null || r.body() == null || r.body().length == 0) {
            return null;
        }
        try {
            return mapper.readTree(r.body());
        } catch (IOException e) {
            return null;
        }
    }

    public Result get(String url, Map<String, String> headers, int timeoutMs) {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofMillis(timeoutMs))
                .GET();
        if (headers != null) {
            headers.forEach(b::header);
        }
        return send(b.build());
    }

    public Result postJson(String url, Map<String, String> headers, Object payload, int timeoutMs) {
        String json;
        try {
            json = mapper.writeValueAsString(payload);
        } catch (IOException e) {
            return new Result(false, 0, null, "", "SERIALIZE_ERROR");
        }
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url))
                .timeout(Duration.ofMillis(timeoutMs))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8));
        if (headers != null) {
            headers.forEach(b::header);
        }
        return send(b.build());
    }

    private Result send(HttpRequest req) {
        try {
            HttpResponse<byte[]> resp = http.send(req, HttpResponse.BodyHandlers.ofByteArray());
            int sc = resp.statusCode();
            boolean ok = sc >= 200 && sc < 300;
            return new Result(ok, sc, resp.body(),
                    resp.headers().firstValue("content-type").orElse(""),
                    ok ? null : "HTTP_" + sc);
        } catch (java.net.http.HttpTimeoutException e) {
            return new Result(false, 0, null, "", "TIMEOUT");
        } catch (IOException e) {
            return new Result(false, 0, null, "", String.valueOf(e.getMessage()));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new Result(false, 0, null, "", "INTERRUPTED");
        }
    }
}