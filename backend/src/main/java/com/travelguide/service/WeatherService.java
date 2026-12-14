package com.travelguide.service;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.travelguide.client.HttpClientService;
import com.travelguide.client.HttpClientService.Result;
import com.travelguide.config.AppProperties;

/**
 * UAPI 天气服务。严格按官方文档实现：
 * GET https://uapis.cn/api/v1/misc/weather
 * Authorization: Bearer &lt;KEY&gt;（密钥放请求头，不拼进 URL）
 */
@Service
public class WeatherService {

    private final HttpClientService http;
    private final AppProperties props;

    public WeatherService(HttpClientService http, AppProperties props) {
        this.http = http;
        this.props = props;
    }

    /** 文档中列出的错误码到用户可读文案 */
    private static final Map<String, String> ERROR_TEXT = Map.of(
            "INVALID_PARAMETER", "请求参数无效（adcode 格式或 lang 取值不正确）",
            "NOT_FOUND", "未找到该城市的天气数据",
            "INTERNAL_SERVER_ERROR", "天气服务内部错误",
            "SERVICE_UNAVAILABLE", "天气服务暂时不可用"
    );

    public record WeatherResult(boolean ok, String error, String message, JsonNode data) {
        static WeatherResult fail(String code, String msg) {
            return new WeatherResult(false, code, msg, null);
        }
    }

    /**
     * 查询天气。
     *
     * @param city     城市名（中英文均可），与 adcode 二选一
     * @param adcode   行政区划代码，优先级高于 city
     * @param extended 扩展气象字段
     * @param forecast 多天预报
     * @param indices  生活指数
     * @param lang     zh / en
     */
    public WeatherResult query(String city, String adcode, boolean extended,
                               boolean forecast, boolean indices, String lang) {

        String key = props.getUapi().getKey();
        if (key == null || key.isBlank()) {
            return WeatherResult.fail("NO_KEY", "未配置 UAPI_KEY 环境变量");
        }

        // ---- 参数校验（与文档一致） ----
        if (adcode != null && !adcode.isBlank() && !adcode.matches("\\d{6}")) {
            return WeatherResult.fail("INVALID_PARAMETER", "adcode 需为 6 位数字");
        }
        if (lang != null && !lang.isBlank() && !"zh".equals(lang) && !"en".equals(lang)) {
            return WeatherResult.fail("INVALID_PARAMETER", "lang 仅支持 zh 或 en");
        }

        StringBuilder url = new StringBuilder(props.getUapi().getBaseUrl()).append("/misc/weather");
        StringBuilder qs = new StringBuilder();
        if (adcode != null && !adcode.isBlank()) {
            qs.append("adcode=").append(enc(adcode));
        } else if (city != null && !city.isBlank()) {
            qs.append("city=").append(enc(city));
        }
        appendFlag(qs, "extended", extended);
        appendFlag(qs, "forecast", forecast);
        appendFlag(qs, "indices", indices);
        if (lang != null && !lang.isBlank()) {
            appendParam(qs, "lang", lang);
        }
        if (qs.length() > 0) {
            url.append('?').append(qs);
        }

        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Authorization", "Bearer " + key);
        headers.put("Accept", "application/json");

        Result r = http.get(url.toString(), headers, props.getUapi().getTimeoutMs());

        if (!r.ok()) {
            JsonNode body = http.asJson(r);
            String code = body != null && body.hasNonNull("code") ? body.get("code").asText() : r.error();
            String msg = ERROR_TEXT.getOrDefault(code,
                    body != null && body.hasNonNull("message") ? body.get("message").asText() : "天气请求失败：" + r.error());
            return WeatherResult.fail(code, msg);
        }

        JsonNode data = http.asJson(r);
        if (data == null) {
            return WeatherResult.fail("BAD_RESPONSE", "天气服务返回内容无法解析");
        }
        return new WeatherResult(true, null, null, data);
    }

    private static void appendFlag(StringBuilder qs, String name, boolean value) {
        if (value) {
            appendParam(qs, name, "true");
        }
    }

    private static void appendParam(StringBuilder qs, String name, String value) {
        if (qs.length() > 0) {
            qs.append('&');
        }
        qs.append(name).append('=').append(enc(value));
    }

    private static String enc(String s) {
        return java.net.URLEncoder.encode(s, java.nio.charset.StandardCharsets.UTF_8);
    }
}