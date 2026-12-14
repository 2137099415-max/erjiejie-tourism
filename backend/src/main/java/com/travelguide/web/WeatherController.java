package com.travelguide.web;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.fasterxml.jackson.databind.JsonNode;
import com.travelguide.service.WeatherService;

@RestController
public class WeatherController {

    private final WeatherService weather;

    public WeatherController(WeatherService weather) {
        this.weather = weather;
    }

    @GetMapping("/weather")
    public ResponseEntity<Map<String, Object>> weather(
            @RequestParam(required = false) String city,
            @RequestParam(required = false) String adcode,
            @RequestParam(defaultValue = "false") boolean extended,
            @RequestParam(defaultValue = "false") boolean forecast,
            @RequestParam(defaultValue = "false") boolean indices,
            @RequestParam(required = false) String lang) {

        WeatherService.WeatherResult r = weather.query(city, adcode, extended, forecast, indices, lang);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", r.ok());
        if (r.ok()) {
            body.put("data", toMap(r.data()));
            return ResponseEntity.ok(body);
        }

        body.put("error", r.error());
        body.put("message", r.message());

        HttpStatus status = "NOT_FOUND".equals(r.error())
                ? HttpStatus.NOT_FOUND
                : HttpStatus.BAD_REQUEST;
        return ResponseEntity.status(status).body(body);
    }

    /** JsonNode 转普通 Map，保证序列化干净 */
    private Map<String, Object> toMap(JsonNode node) {
        if (node == null || !node.isObject()) {
            return Map.of();
        }
        Map<String, Object> m = new LinkedHashMap<>();
        node.fields().forEachRemaining(e -> m.put(e.getKey(), convert(e.getValue())));
        return m;
    }

    private Object convert(JsonNode n) {
        if (n == null || n.isNull()) {
            return null;
        }
        if (n.isObject()) {
            Map<String, Object> m = new LinkedHashMap<>();
            n.fields().forEachRemaining(e -> m.put(e.getKey(), convert(e.getValue())));
            return m;
        }
        if (n.isArray()) {
            java.util.List<Object> list = new java.util.ArrayList<>();
            n.forEach(item -> list.add(convert(item)));
            return list;
        }
        if (n.isTextual()) {
            return n.asText();
        }
        if (n.isBoolean()) {
            return n.asBoolean();
        }
        if (n.isIntegralNumber()) {
            return n.asLong();
        }
        if (n.isFloatingPointNumber()) {
            return n.asDouble();
        }
        return n.asText();
    }
}