package com.travelguide.web;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.travelguide.service.ItineraryService;

@RestController
public class ItineraryController {

    private final ItineraryService itinerary;

    public ItineraryController(ItineraryService itinerary) {
        this.itinerary = itinerary;
    }

    @GetMapping("/itinerary")
    public ResponseEntity<Map<String, Object>> generate(
            @RequestParam(required = false) String origin,
            @RequestParam String dest,
            @RequestParam int days,
            @RequestParam(required = false) String prefs,
            @RequestParam(required = false) String weather) {

        if (dest == null || dest.isBlank() || days < 1 || days > 7) {
            Map<String, Object> err = new LinkedHashMap<>();
            err.put("ok", false);
            err.put("error", "INVALID_PARAMETER");
            err.put("message", "dest 必填，days 需为 1-7 的整数");
            return ResponseEntity.badRequest().body(err);
        }

        List<String> prefList = new ArrayList<>();
        if (prefs != null && !prefs.isBlank()) {
            for (String p : prefs.split("[,，、]")) {
                String t = p.trim();
                if (!t.isEmpty()) {
                    prefList.add(t);
                }
            }
        }
        if (prefList.isEmpty()) {
            prefList.add("轻松慢游");
        }

        ItineraryService.ItineraryResult r = itinerary.generate(
                origin == null || origin.isBlank() ? "出发地" : origin.trim(),
                dest.trim(), days, prefList, weather);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("ok", r.ok());

        if (r.ok()) {
            List<Map<String, Object>> dayList = r.days().stream().map(d -> {
                Map<String, Object> dm = new LinkedHashMap<>();
                dm.put("day", d.day());
                dm.put("theme", d.theme());
                List<Map<String, Object>> slotList = d.slots().stream().map(s -> {
                    Map<String, Object> sm = new LinkedHashMap<>();
                    sm.put("time", s.time());
                    if (s.name() != null) sm.put("name", s.name());
                    if (s.text() != null) sm.put("text", s.text());
                    if (s.area() != null) sm.put("area", s.area());
                    if (s.addr() != null) sm.put("addr", s.addr());
                    if (s.tip() != null) sm.put("tip", s.tip());
                    return sm;
                }).toList();
                dm.put("slots", slotList);
                return dm;
            }).toList();

            body.put("days", dayList);
            body.put("attempts", r.attempts());
            Map<String, Object> st = new LinkedHashMap<>();
            st.put("total", r.stats().total());
            st.put("food", r.stats().food());
            st.put("spot", r.stats().spot());
            st.put("unique", r.stats().unique());
            body.put("stats", st);
            return ResponseEntity.ok(body);
        }

        body.put("error", r.error());
        body.put("message", r.message());
        if (r.stats() != null) {
            Map<String, Object> st = new LinkedHashMap<>();
            st.put("total", r.stats().total());
            st.put("food", r.stats().food());
            st.put("spot", r.stats().spot());
            st.put("unique", r.stats().unique());
            body.put("stats", st);
        }
        return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(body);
    }
}