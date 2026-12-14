package com.travelguide.web;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.travelguide.service.TiandituService;

@RestController
public class MapController {

    private final TiandituService tianditu;

    public MapController(TiandituService tianditu) {
        this.tianditu = tianditu;
    }

    /** 瓦片代理：/tile/{layer}/{z}/{x}/{y}.png */
    @GetMapping("/tile/{layer}/{z}/{x}/{y}.png")
    public ResponseEntity<byte[]> tile(@PathVariable String layer,
                                       @PathVariable int z,
                                       @PathVariable int x,
                                       @PathVariable int y) {
        TiandituService.TileResult r = tianditu.tile(layer, z, x, y);
        if (!r.ok()) {
            return ResponseEntity.status(404)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(("{\"ok\":false,\"error\":\"" + r.error() + "\"}").getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(r.contentType()))
                .header("Cache-Control", "public, max-age=86400")
                .body(r.data());
    }

    /** 驾车路线 */
    @GetMapping("/route")
    public ResponseEntity<Map<String, Object>> route(@RequestParam String origin,
                                                     @RequestParam String destination) {
        double[] o = parseLonLat(origin);
        double[] d = parseLonLat(destination);
        if (o == null || d == null) {
            return ResponseEntity.badRequest().body(Map.of("ok", false, "error", "坐标格式应为 lon,lat"));
        }

        TiandituService.RouteResult r = tianditu.route(o[0], o[1], d[0], d[1]);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", r.ok());
        if (r.ok()) {
            List<Map<String, Double>> path = r.path().stream()
                    .map(p -> Map.of("lat", p.lat(), "lon", p.lon()))
                    .toList();
            body.put("path", path);
            body.put("distance", r.distance());
            body.put("duration", r.duration());
        } else {
            body.put("error", r.error());
        }
        return ResponseEntity.ok(body);
    }

    /** 地名搜索 */
    @GetMapping("/search")
    public ResponseEntity<Map<String, Object>> search(@RequestParam(name = "q") String q,
                                                      @RequestParam(required = false) String near) {
        if (q == null || q.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("ok", false, "error", "关键词为空"));
        }
        TiandituService.PoiResult r = tianditu.search(q.trim(), near);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", r.ok());
        if (!r.ok()) {
            body.put("error", r.error());
            return ResponseEntity.status(502).body(body);
        }
        body.put("pois", r.pois().stream().map(p -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", p.name());
            m.put("address", p.address());
            m.put("lon", p.lon());
            m.put("lat", p.lat());
            m.put("province", p.province());
            m.put("city", p.city());
            m.put("county", p.county());
            m.put("type", p.type());
            return m;
        }).toList());
        return ResponseEntity.ok(body);
    }

    private static double[] parseLonLat(String s) {
        if (s == null) {
            return null;
        }
        String[] parts = s.split(",");
        if (parts.length < 2) {
            return null;
        }
        try {
            return new double[]{Double.parseDouble(parts[0].trim()), Double.parseDouble(parts[1].trim())};
        } catch (NumberFormatException e) {
            return null;
        }
    }
}