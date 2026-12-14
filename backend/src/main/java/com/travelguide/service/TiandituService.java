package com.travelguide.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.travelguide.client.HttpClientService;
import com.travelguide.client.HttpClientService.Result;
import com.travelguide.config.AppProperties;

/**
 * 天地图服务：瓦片代理、POI 检索、驾车规划。
 * 密钥属于「服务器端」类型，浏览器直连会被拒绝，因此全部经后端转发。
 */
@Service
public class TiandituService {

    private static final String TILE_BASE = "https://t%s.tianditu.gov.cn/%s_w/wmts";
    private static final String SEARCH_URL = "https://api.tianditu.gov.cn/v2/search";
    private static final String DRIVE_URL = "https://api.tianditu.gov.cn/drive";

    private final HttpClientService http;
    private final AppProperties props;
    private final ObjectMapper mapper;

    public TiandituService(HttpClientService http, AppProperties props, ObjectMapper mapper) {
        this.http = http;
        this.props = props;
        this.mapper = mapper;
    }

    private String key() {
        return props.getTianditu().getKey();
    }

    /** 合法的图层与缩放级别 */
    private static final Map<String, String> LAYERS = Map.of(
            "vec", "vec", "cva", "cva", "img", "img", "cia", "cia"
    );

    /**
     * 获取瓦片字节。返回 null 表示参数非法或上游不可用。
     */
    public TileResult tile(String layer, int z, int x, int y) {
        if (!LAYERS.containsKey(layer)) {
            return TileResult.fail("非法图层");
        }
        if (z < 1 || z > 18 || x < 0 || y < 0 || x >= (1 << z) || y >= (1 << z)) {
            return TileResult.fail("瓦片坐标越界");
        }
        if (key() == null || key().isBlank()) {
            return TileResult.fail("未配置天地图密钥");
        }
        int sub = Math.abs((x + y) % 8);
        String url = String.format(TILE_BASE, sub, layer)
                + "?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0"
                + "&LAYER=" + layer
                + "&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles"
                + "&TILEMATRIX=" + z + "&TILEROW=" + y + "&TILECOL=" + x
                + "&tk=" + key();

        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("User-Agent", "ai-travel-guide/2.0");
        headers.put("Referer", "https://www.tianditu.gov.cn/");

        Result r = http.get(url, headers, props.getTianditu().getTimeoutMs());
        if (!r.ok() || r.body() == null || r.body().length == 0) {
            return TileResult.fail("上游不可用");
        }
        String ct = r.contentType() == null ? "" : r.contentType().toLowerCase();
        // 上游出错时会返回 JSON（如权限错误），需要识别出来
        if (ct.contains("json") || ct.contains("text")) {
            return TileResult.fail("上游返回非图片内容");
        }
        return new TileResult(true, r.body(), ct.contains("png") ? "image/png" : "image/jpeg", null);
    }

    public record TileResult(boolean ok, byte[] data, String contentType, String error) {
        static TileResult fail(String msg) {
            return new TileResult(false, null, null, msg);
        }
    }

    // ================= POI 检索 =================

    /** 搜索范围（minLon,minLat,maxLon,maxLat） */
    private static final Map<String, String> REGION_BOUNDS = buildRegionBounds();

    private static Map<String, String> buildRegionBounds() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("北京", "115.4,39.4,117.5,41.1");
        m.put("天津", "116.7,38.5,118.1,40.3");
        m.put("上海", "120.8,30.6,122.2,31.9");
        m.put("重庆", "105.2,28.1,110.2,32.3");
        m.put("河北", "113.4,36.0,119.9,42.7");
        m.put("山西", "110.2,34.5,114.6,40.8");
        m.put("辽宁", "118.8,38.7,125.8,43.5");
        m.put("吉林", "121.6,40.8,131.3,46.4");
        m.put("黑龙江", "121.1,43.4,135.1,53.7");
        m.put("江苏", "116.3,30.7,121.9,35.2");
        m.put("浙江", "118.0,27.0,123.2,31.4");
        m.put("安徽", "114.8,29.3,119.7,34.7");
        m.put("福建", "115.8,23.5,120.7,28.4");
        m.put("江西", "113.5,24.4,118.5,30.1");
        m.put("山东", "114.8,34.3,122.8,38.5");
        m.put("河南", "110.3,31.3,116.7,36.4");
        m.put("湖北", "108.3,29.0,116.2,33.3");
        m.put("湖南", "108.7,24.6,114.3,30.1");
        m.put("广东", "109.7,20.2,117.3,25.6");
        m.put("广西", "104.4,20.8,112.1,26.4");
        m.put("海南", "108.6,18.1,111.1,20.2");
        m.put("四川", "97.3,26.0,108.6,34.4");
        m.put("贵州", "103.6,24.6,109.6,29.2");
        m.put("云南", "97.5,21.1,106.2,29.3");
        m.put("西藏", "78.3,26.8,99.2,36.5");
        m.put("陕西", "105.5,31.7,111.3,39.6");
        m.put("甘肃", "92.3,32.5,108.7,42.8");
        m.put("青海", "89.3,31.6,103.1,39.3");
        m.put("宁夏", "104.2,35.2,107.7,39.4");
        m.put("新疆", "73.4,34.2,96.4,49.2");
        m.put("内蒙古", "97.1,37.4,126.1,53.4");
        m.put("香港", "113.8,22.1,114.5,22.6");
        m.put("澳门", "113.5,22.1,113.6,22.3");
        m.put("台湾", "119.3,21.8,122.1,25.4");
        return m;
    }

    /** 城市中心点 → 用于把 POI 搜索限定在城市周边 */
    private static final Map<String, double[]> CITY_CENTER = buildCityCenter();

    private static Map<String, double[]> buildCityCenter() {
        Map<String, double[]> m = new LinkedHashMap<>();
        m.put("成都", new double[]{104.07, 30.57});
        m.put("绵阳", new double[]{104.68, 31.47});
        m.put("乐山", new double[]{103.77, 29.55});
        m.put("都江堰", new double[]{103.62, 31.00});
        m.put("杭州", new double[]{120.16, 30.27});
        m.put("宁波", new double[]{121.55, 29.87});
        m.put("温州", new double[]{120.70, 28.00});
        m.put("绍兴", new double[]{120.58, 30.03});
        m.put("嘉兴", new double[]{120.75, 30.75});
        m.put("湖州", new double[]{120.09, 30.89});
        m.put("舟山", new double[]{122.21, 29.99});
        m.put("金华", new double[]{119.65, 29.08});
        m.put("南京", new double[]{118.80, 32.06});
        m.put("苏州", new double[]{120.62, 31.32});
        m.put("无锡", new double[]{120.31, 31.49});
        m.put("常州", new double[]{119.97, 31.81});
        m.put("扬州", new double[]{119.42, 32.39});
        m.put("镇江", new double[]{119.45, 32.20});
        m.put("南通", new double[]{120.86, 32.01});
        m.put("徐州", new double[]{117.28, 34.21});
        m.put("广州", new double[]{113.26, 23.13});
        m.put("深圳", new double[]{114.06, 22.55});
        m.put("珠海", new double[]{113.58, 22.27});
        m.put("佛山", new double[]{113.12, 23.02});
        m.put("东莞", new double[]{113.75, 23.05});
        m.put("中山", new double[]{113.39, 22.52});
        m.put("惠州", new double[]{114.41, 23.11});
        m.put("汕头", new double[]{116.68, 23.35});
        m.put("西安", new double[]{108.94, 34.34});
        m.put("咸阳", new double[]{108.71, 34.33});
        m.put("宝鸡", new double[]{107.14, 34.36});
        m.put("延安", new double[]{109.49, 36.60});
        m.put("武汉", new double[]{114.31, 30.59});
        m.put("宜昌", new double[]{111.29, 30.69});
        m.put("襄阳", new double[]{112.14, 32.04});
        m.put("长沙", new double[]{112.94, 28.23});
        m.put("张家界", new double[]{110.48, 29.13});
        m.put("湘西", new double[]{109.74, 28.31});
        m.put("凤凰", new double[]{109.60, 27.95});
        m.put("昆明", new double[]{102.72, 25.04});
        m.put("大理", new double[]{100.23, 25.60});
        m.put("丽江", new double[]{100.23, 26.86});
        m.put("西双版纳", new double[]{100.80, 22.01});
        m.put("香格里拉", new double[]{99.71, 27.83});
        m.put("迪庆", new double[]{99.71, 27.83});
        m.put("腾冲", new double[]{98.49, 25.02});
        m.put("贵阳", new double[]{106.63, 26.65});
        m.put("黔东南", new double[]{107.98, 26.58});
        m.put("南宁", new double[]{108.37, 22.82});
        m.put("桂林", new double[]{110.29, 25.27});
        m.put("阳朔", new double[]{110.50, 24.78});
        m.put("北海", new double[]{109.12, 21.48});
        m.put("福州", new double[]{119.30, 26.07});
        m.put("厦门", new double[]{118.09, 24.48});
        m.put("泉州", new double[]{118.59, 24.91});
        m.put("武夷山", new double[]{118.04, 27.76});
        m.put("济南", new double[]{117.00, 36.65});
        m.put("青岛", new double[]{120.38, 36.07});
        m.put("烟台", new double[]{121.39, 37.54});
        m.put("威海", new double[]{122.12, 37.51});
        m.put("泰安", new double[]{117.09, 36.20});
        m.put("曲阜", new double[]{116.99, 35.58});
        m.put("郑州", new double[]{113.63, 34.75});
        m.put("洛阳", new double[]{112.45, 34.62});
        m.put("开封", new double[]{114.31, 34.80});
        m.put("合肥", new double[]{117.23, 31.82});
        m.put("黄山", new double[]{118.34, 29.71});
        m.put("宏村", new double[]{117.99, 30.00});
        m.put("西递", new double[]{117.99, 29.90});
        m.put("南昌", new double[]{115.86, 28.68});
        m.put("景德镇", new double[]{117.18, 29.27});
        m.put("婺源", new double[]{117.86, 29.25});
        m.put("沈阳", new double[]{123.43, 41.80});
        m.put("大连", new double[]{121.61, 38.91});
        m.put("哈尔滨", new double[]{126.53, 45.80});
        m.put("漠河", new double[]{122.54, 52.97});
        m.put("长春", new double[]{125.32, 43.82});
        m.put("长白山", new double[]{128.06, 42.03});
        m.put("石家庄", new double[]{114.51, 38.04});
        m.put("承德", new double[]{117.96, 40.99});
        m.put("秦皇岛", new double[]{119.60, 39.94});
        m.put("太原", new double[]{112.55, 37.87});
        m.put("大同", new double[]{113.30, 40.08});
        m.put("平遥", new double[]{112.18, 37.19});
        m.put("五台山", new double[]{113.59, 39.00});
        m.put("呼和浩特", new double[]{111.75, 40.84});
        m.put("呼伦贝尔", new double[]{119.77, 49.21});
        m.put("鄂尔多斯", new double[]{109.78, 39.61});
        m.put("兰州", new double[]{103.83, 36.06});
        m.put("敦煌", new double[]{94.66, 40.14});
        m.put("嘉峪关", new double[]{98.29, 39.77});
        m.put("张掖", new double[]{100.45, 38.93});
        m.put("西宁", new double[]{101.78, 36.62});
        m.put("茶卡", new double[]{99.08, 36.78});
        m.put("银川", new double[]{106.23, 38.49});
        m.put("中卫", new double[]{105.19, 37.51});
        m.put("拉萨", new double[]{91.13, 29.65});
        m.put("林芝", new double[]{94.36, 29.65});
        m.put("日喀则", new double[]{88.89, 29.27});
        m.put("纳木错", new double[]{90.60, 30.72});
        m.put("乌鲁木齐", new double[]{87.62, 43.79});
        m.put("喀什", new double[]{75.99, 39.47});
        m.put("伊犁", new double[]{81.32, 43.92});
        m.put("喀纳斯", new double[]{87.03, 48.71});
        m.put("吐鲁番", new double[]{89.19, 42.95});
        m.put("海口", new double[]{110.20, 20.04});
        m.put("三亚", new double[]{109.51, 18.25});
        m.put("北京", new double[]{116.40, 39.90});
        m.put("天津", new double[]{117.20, 39.13});
        m.put("上海", new double[]{121.47, 31.23});
        m.put("重庆", new double[]{106.55, 29.56});
        return m;
    }

    /** 城市 → 所在省份，用于回退到省级范围 */
    private static final Map<String, String> CITY_PROVINCE = buildCityProvince();

    private static Map<String, String> buildCityProvince() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("成都", "四川");
        m.put("绵阳", "四川");
        m.put("乐山", "四川");
        m.put("都江堰", "四川");
        m.put("杭州", "浙江");
        m.put("嘉兴", "浙江");
        m.put("湖州", "浙江");
        m.put("舟山", "浙江");
        m.put("苏州", "江苏");
        m.put("南京", "江苏");
        m.put("无锡", "江苏");
        m.put("西安", "陕西");
        m.put("武汉", "湖北");
        m.put("长沙", "湖南");
        m.put("张家界", "湖南");
        m.put("湘西", "湖南");
        m.put("大理", "云南");
        m.put("丽江", "云南");
        m.put("香格里拉", "云南");
        m.put("迪庆", "云南");
        m.put("贵阳", "贵州");
        m.put("桂林", "广西");
        m.put("阳朔", "广西");
        m.put("厦门", "福建");
        m.put("武夷山", "福建");
        m.put("青岛", "山东");
        m.put("泰安", "山东");
        m.put("洛阳", "河南");
        m.put("黄山", "安徽");
        m.put("宏村", "安徽");
        m.put("婺源", "江西");
        m.put("大连", "辽宁");
        m.put("长白山", "吉林");
        m.put("承德", "河北");
        m.put("平遥", "山西");
        m.put("敦煌", "甘肃");
        m.put("西宁", "青海");
        m.put("拉萨", "西藏");
        m.put("喀什", "新疆");
        m.put("三亚", "海南");
        return m;
    }

    private String boundFor(String near) {
        if (near == null || near.isBlank()) {
            return null;
        }
        String s = near.replaceAll("[市省区县]$", "");

        double[] ctr = CITY_CENTER.get(s);
        if (ctr == null) {
            ctr = CITY_CENTER.get(near);
        }
        if (ctr != null) {
            double pad = 0.9;
            return String.format("%.3f,%.3f,%.3f,%.3f", ctr[0] - pad, ctr[1] - pad, ctr[0] + pad, ctr[1] + pad);
        }
        if (REGION_BOUNDS.containsKey(s)) {
            return REGION_BOUNDS.get(s);
        }
        String prov = CITY_PROVINCE.get(s);
        if (prov != null && REGION_BOUNDS.containsKey(prov)) {
            return REGION_BOUNDS.get(prov);
        }
        for (Map.Entry<String, String> e : REGION_BOUNDS.entrySet()) {
            if (s.contains(e.getKey())) {
                return e.getValue();
            }
        }
        return null;
    }

    public record Poi(String name, String address, double lon, double lat,
                      String province, String city, String county, String type) {
    }

    public record PoiResult(boolean ok, List<Poi> pois, String error) {
        static PoiResult fail(String msg) {
            return new PoiResult(false, List.of(), msg);
        }
    }

    /**
     * 搜索地点。先用局部范围搜（命中可信度高），再全国兜底但只保留地标类结果。
     */
    public PoiResult search(String keyword, String near) {
        if (key() == null || key().isBlank()) {
            return PoiResult.fail("未配置天地图密钥");
        }
        if (keyword == null || keyword.isBlank()) {
            return PoiResult.fail("关键词为空");
        }

        List<Poi> candidates = new ArrayList<>();
        List<Boolean> inNear = new ArrayList<>();

        String nearBound = boundFor(near);
        if (nearBound != null) {
            for (int qt = 1; qt <= 2; qt++) {
                for (Poi p : query(keyword, nearBound, qt)) {
                    boolean dup = candidates.stream().anyMatch(
                            c -> Math.abs(c.lon() - p.lon()) < 1e-5 && Math.abs(c.lat() - p.lat()) < 1e-5);
                    if (dup) {
                        continue;
                    }
                    candidates.add(p);
                    inNear.add(true);
                }
            }
        }

        List<Poi> nationalPois = new ArrayList<>();
        for (int qt = 1; qt <= 2; qt++) {
            nationalPois.addAll(query(keyword, "73,3,136,54", qt));
        }
        for (Poi p : nationalPois) {
            boolean dup = candidates.stream().anyMatch(c -> Math.abs(c.lon - p.lon) < 1e-6 && Math.abs(c.lat - p.lat) < 1e-6);
            if (dup) {
                continue;
            }
            boolean landmark = hasText(p.province) || hasText(p.city)
                    || p.name().matches(".*(风景|景区|公园|古镇|古城|博物馆|遗址).*");
            if (landmark) {
                candidates.add(p);
                inNear.add(false);
            }
        }

        if (candidates.isEmpty()) {
            // 再兜底一次：放宽到只按关键词全国搜，不过滤地标特征
            List<Poi> loose = new ArrayList<>();
            for (int qt = 1; qt <= 2; qt++) {
                for (Poi p : query(keyword, "73,3,136,54", qt)) {
                    boolean dup = loose.stream().anyMatch(
                            c -> Math.abs(c.lon() - p.lon()) < 1e-5 && Math.abs(c.lat() - p.lat()) < 1e-5);
                    if (!dup) {
                        loose.add(p);
                    }
                }
            }
            if (loose.isEmpty()) {
                return new PoiResult(true, List.of(), null);
            }
            return new PoiResult(true, loose.stream().limit(10).toList(), null);
        }

        // 打分排序
        List<Integer> idx = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            idx.add(i);
        }
        idx.sort((a, b) -> Integer.compare(
                score(candidates.get(b), keyword, Boolean.TRUE.equals(inNear.get(b))),
                score(candidates.get(a), keyword, Boolean.TRUE.equals(inNear.get(a)))));

        List<Poi> sorted = new ArrayList<>();
        for (int i : idx) {
            sorted.add(candidates.get(i));
        }
        List<Poi> filtered = sorted.stream()
                .filter(p -> hasText(p.province()) || hasText(p.city())
                        || p.name().length() >= 4
                        || p.name().matches(".*(风景|景区|公园|古镇|古城|湖|山|寺|塔|宫|陵|馆|街|巷|路).*"))
                .toList();

        List<Poi> result = filtered.isEmpty() ? sorted : filtered;
        return new PoiResult(true, result.stream().limit(10).toList(), null);
    }

    private static boolean hasText(String s) {
        return s != null && !s.isBlank();
    }

    /**
     * 候选打分。排序质量直接决定"搜宽窄巷子会不会给出汕头的同名商铺"，
     * 因此除名称匹配外，还要把"是否在用户指定的地理范围内"作为强信号。
     */
    private static int score(Poi p, String kw, boolean inNear) {
        int s = 0;

        // 1) 名称匹配度：完全相等的名称必须压倒一切（含各类后缀的机构名）
        if (p.name().equals(kw)) {
            s += 400;
        } else if (p.name().startsWith(kw)) {
            s += 90;
        } else if (p.name().contains(kw)) {
            s += 30;
        }

        // 2) 地理范围：在用户给定的城市/省份范围内，优先级远高于全国同名点
        if (inNear) {
            s += 90;
        }

        // 3) 地标特征
        if (p.name().matches(".*(风景区|景区|公园|古镇|古城|博物馆|寺庙|遗址|步行街|广场|大道|湿地|街区).*")) {
            s += 40;
        }

        // 4) 行政层级越完整越可信
        if (hasText(p.province())) {
            s += 18;
        }
        if (hasText(p.city())) {
            s += 14;
        }
        if (hasText(p.county())) {
            s += 6;
        }
        if (p.address() != null && p.address().matches(".*(省|市|自治区).*")) {
            s += 12;
        }

        // 5) 明确的小场所特征，降权
        if (p.name().matches(".*(商铺|门市|便利店|超市|药店|营业厅|办事处|委员会|检测中心|服务中心|停车场|充电站).*")) {
            s -= 70;
        }
        if (p.name().matches(".*(店|馆|楼|行)(.*).*")) {
            s -= 30;
        }
        if (p.address() != null && p.address().matches(".*(镇|村|乡).*") && p.name().length() <= 4) {
            s -= 35;
        }

        return s;
    }

    /**
     * 调用天地图 POI 检索。
     * queryType 1 与 2 返回的结果集不同（实测：什刹海只有 2 能搜到，
     * 七宝老街只有 1 能搜到），因此上层需要取并集。
     */
    private List<Poi> query(String keyword, String bounds, int queryType) {
        ObjectNode post = mapper.createObjectNode();
        post.put("keyWord", keyword);
        post.put("level", 12);
        post.put("mapBound", bounds);
        post.put("queryType", queryType);
        post.put("start", 0);
        post.put("count", 12);

        String url = SEARCH_URL + "?postStr=" + enc(post.toString()) + "&type=query&tk=" + key();
        Result r = http.get(url, null, props.getTianditu().getTimeoutMs());
        JsonNode root = http.asJson(r);
        if (root == null || !root.has("pois")) {
            return List.of();
        }
        List<Poi> list = new ArrayList<>();
        for (JsonNode n : root.get("pois")) {
            String name = n.path("name").asText("").trim();
            String lonlat = n.path("lonlat").asText("");
            String[] parts = lonlat.split(",");
            if (name.isEmpty() || parts.length < 2) {
                continue;
            }
            try {
                double lon = Double.parseDouble(parts[0].trim());
                double lat = Double.parseDouble(parts[1].trim());
                list.add(new Poi(name, n.path("address").asText("").trim(), lon, lat,
                        n.path("province").asText(""), n.path("city").asText(""),
                        n.path("county").asText(""), n.path("poiType").asText("")));
            } catch (NumberFormatException ignored) {
                // 坐标解析失败则跳过
            }
        }
        return list;
    }

    // ================= 驾车规划 =================

    public record RoutePoint(double lon, double lat) {
    }

    public record RouteResult(boolean ok, List<RoutePoint> path, String distance, String duration, String error) {
        static RouteResult fail(String msg) {
            return new RouteResult(false, List.of(), null, null, msg);
        }
    }

    /** 单段驾车规划（天地图返回 XML） */
    private RouteResult driveOnce(double oLon, double oLat, double dLon, double dLat) {
        ObjectNode post = mapper.createObjectNode();
        post.put("orig", fmt(oLon) + "," + fmt(oLat));
        post.put("dest", fmt(dLon) + "," + fmt(dLat));
        post.put("style", "0");

        String url = DRIVE_URL + "?postStr=" + enc(post.toString()) + "&type=search&tk=" + key();
        Result r = http.get(url, null, props.getTianditu().getTimeoutMs());
        if (!r.ok()) {
            return RouteResult.fail("ROUTE_FAILED");
        }
        String xml = r.text();
        if (xml == null || xml.isBlank() || !xml.contains("<routelatlon>")) {
            return RouteResult.fail("NO_ROUTE");
        }

        String latlon = tag(xml, "routelatlon");
        String dist = tag(xml, "distance");
        String dur = tag(xml, "duration");

        List<RoutePoint> pts = new ArrayList<>();
        for (String seg : latlon.split(";")) {
            String[] xy = seg.split(",");
            if (xy.length < 2) {
                continue;
            }
            try {
                pts.add(new RoutePoint(Double.parseDouble(xy[0].trim()), Double.parseDouble(xy[1].trim())));
            } catch (NumberFormatException ignored) {
                // 跳过坏点
            }
        }
        if (pts.size() < 2) {
            return RouteResult.fail("NO_PATH");
        }

        String distanceText = "";
        String durationText = "";
        try {
            // 天地图的 distance 单位是公里，duration 单位是秒
            distanceText = String.format("%.1f 公里", Double.parseDouble(dist));
        } catch (Exception ignored) {
            distanceText = "";
        }
        try {
            durationText = Math.round(Double.parseDouble(dur) / 60.0) + " 分钟";
        } catch (Exception ignored) {
            durationText = "";
        }

        return new RouteResult(true, pts, distanceText, durationText, null);
    }

    /**
     * 驾车规划。天地图对个别城市对缺失数据，此处用「中点中转」兜底。
     */
    public RouteResult route(double oLon, double oLat, double dLon, double dLat) {
        if (key() == null || key().isBlank()) {
            return RouteResult.fail("未配置天地图密钥");
        }

        RouteResult direct = driveOnce(oLon, oLat, dLon, dLat);
        if (direct.ok()) {
            return withThinned(direct, "");
        }

        // 兜底：中点中转
        double mLon = (oLon + dLon) / 2;
        double mLat = (oLat + dLat) / 2;
        RouteResult a = driveOnce(oLon, oLat, mLon, mLat);
        RouteResult b = driveOnce(mLon, mLat, dLon, dLat);
        if (a.ok() && b.ok()) {
            List<RoutePoint> joined = new ArrayList<>(a.path());
            joined.addAll(b.path());
            double km = parseNum(a.distance()) + parseNum(b.distance());
            double min = parseNum(a.duration()) + parseNum(b.duration());
            RouteResult merged = new RouteResult(true, joined,
                    km > 0 ? String.format("%.1f 公里", km) : "",
                    min > 0 ? Math.round(min) + " 分钟" : "", null);
            return withThinned(merged, "midpoint");
        }

        return RouteResult.fail("该线路暂无驾车路径数据");
    }

    private RouteResult withThinned(RouteResult r, String via) {
        List<RoutePoint> pts = r.path();
        if (pts.size() > 1500) {
            int step = (int) Math.ceil(pts.size() / 1500.0);
            List<RoutePoint> thin = new ArrayList<>();
            for (int i = 0; i < pts.size(); i += step) {
                thin.add(pts.get(i));
            }
            RoutePoint last = pts.get(pts.size() - 1);
            RoutePoint tail = thin.get(thin.size() - 1);
            if (tail.lon() != last.lon() || tail.lat() != last.lat()) {
                thin.add(last);
            }
            pts = thin;
        }
        return new RouteResult(true, pts, r.distance(), r.duration(), null);
    }

    private static double parseNum(String text) {
        if (text == null || text.isBlank()) {
            return 0;
        }
        try {
            return Double.parseDouble(text.replaceAll("[^0-9.]", ""));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static String tag(String xml, String name) {
        int s = xml.indexOf("<" + name + ">");
        if (s < 0) {
            return "";
        }
        s += name.length() + 2;
        int e = xml.indexOf("</" + name + ">", s);
        return e < 0 ? "" : xml.substring(s, e).trim();
    }

    private static String fmt(double v) {
        return String.format("%.6f", v);
    }

    private static String enc(String s) {
        return java.net.URLEncoder.encode(s, java.nio.charset.StandardCharsets.UTF_8);
    }
}