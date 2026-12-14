package com.travelguide.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.travelguide.client.HttpClientService;
import com.travelguide.client.HttpClientService.Result;
import com.travelguide.config.AppProperties;

/**
 * 行程生成服务。
 *
 * 关键点（都是踩过坑总结的）：
 * 1. 上午/下午必须是游玩地点，只有晚餐是餐厅，避免"选了美食就整天全排餐厅"。
 * 2. 生成后做质量校验（景点占比），不合格自动重排。
 * 3. 模型输出可能被截断，需要能修复到最后一个完整日程。
 */
@Service
public class ItineraryService {

    private final HttpClientService http;
    private final AppProperties props;
    private final ObjectMapper mapper;

    public ItineraryService(HttpClientService http, AppProperties props, ObjectMapper mapper) {
        this.http = http;
        this.props = props;
        this.mapper = mapper;
    }

    public record Slot(String time, String name, String area, String addr, String tip, String text) {
    }

    public record Day(int day, String theme, List<Slot> slots) {
    }

    public record Stats(int total, int food, int spot, int unique) {
    }

    public record ItineraryResult(boolean ok, List<Day> days, Stats stats, int attempts,
                                  String error, String message) {
        static ItineraryResult fail(String code, String msg) {
            return new ItineraryResult(false, List.of(), null, 0, code, msg);
        }
    }

    // ===================== 提示词 =====================

    private static final Map<String, String> PREF_STRATEGY = buildPrefStrategy();

    private static Map<String, String> buildPrefStrategy() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("美食探店", "每 1-2 餐安排本地特色馆子（早/午/晚任选，不要每餐都排餐厅）；优先老字号、苍蝇馆子、本地人常去的店");
        m.put("自然风光", "每天至少安排 1 处公园、山水、湖景或郊野；优先日出日落观景点");
        m.put("人文历史", "每天至少安排 1 处博物馆、古迹、寺庙或历史街区；注意周一闭馆");
        m.put("轻松慢游", "每天景点不超过 2 处，留出休息与咖啡时间，避免跨区奔波");
        m.put("小众打卡", "穿插 1 处非大众景点或社区街区，避开最拥挤的时段");
        m.put("亲子友好", "优先动物园、科技馆、乐园、浅水沙滩；控制单段步行距离，安排午休");
        return m;
    }

    private String buildPrompt(String origin, String dest, int days, List<String> prefs, String weather) {
        StringBuilder sb = new StringBuilder();
        sb.append("你是资深旅行规划师，为下面的行程输出一份可以直接照着走的攻略。\n\n");
        sb.append("出发地：").append(origin).append('\n');
        sb.append("目的地：").append(dest).append('\n');
        sb.append("天数：").append(days).append(" 天\n");
        sb.append("用户偏好：").append(String.join("、", prefs)).append('\n');
        if (weather != null && !weather.isBlank()) {
            sb.append("当地天气：").append(weather).append("（请据此调整室内外安排，雨天优先室内）\n");
        }
        sb.append('\n');
        sb.append("【最重要的规则】每天的行程必须是\"游玩 + 吃饭\"的组合，绝不能整天只排餐厅：\n");
        sb.append("1. 上午、下午两个时段安排**景点、博物馆、公园、街区或体验类活动**（这是行程主体）。\n");
        sb.append("2. 只有\"晚餐\"时段安排餐厅；如当天有特色早餐或小吃，可并入上午的游玩点说明，不要单独占满整个时段。\n");
        sb.append("3. ").append(days).append(" 天里，至少要有 ").append(Math.max(2, days)).append(" 个不同的景点/游玩地点，且不重复。\n");
        sb.append("4. 允许每个时段用一句话补充\"顺路吃什么\"，但主体仍必须是游玩内容。\n\n");
        sb.append("【偏好落地方式】\n");
        for (String p : prefs) {
            sb.append("- ").append(p).append('：').append(PREF_STRATEGY.getOrDefault(p, "按常规安排")).append('\n');
        }
        sb.append("\n【其余要求】\n");
        sb.append("5. 每个地点必须是 ").append(dest).append(" 真实存在的地方，给出所在区县与街道地址。\n");
        sb.append("6. tip 控制在 60 字以内，写清开放时间、门票、交通方式或避坑要点中最关键的一条。\n");
        sb.append("7. 严禁\"历史街区漫步\"\"地道小吃街\"\"根据地图规划\"这类空泛表述。\n");
        sb.append("8. 第 1 天上午安排抵达与入住（说明从 ").append(origin).append(" 怎么来）；最后一天晚上安排返程。\n");
        if (days >= 3) {
            sb.append("9. 注意节奏：景点按地理位置就近组合，不要同一天东奔西跑。\n");
        } else {
            sb.append("9. 天数少，优先安排最具代表性的一两处景点。\n");
        }
        sb.append("10. 不要编造不存在的店名或景点。\n\n");
        sb.append("只输出 JSON，不要任何解释文字或代码块标记。格式：\n");
        sb.append("{\n  \"days\": [\n    {\n      \"theme\": \"当天主题（12字以内）\",\n      \"slots\": [\n");
        sb.append("        { \"time\": \"上午\", \"name\": \"景点或活动名\", \"area\": \"区县\", \"addr\": \"具体地址\", \"tip\": \"实用提示\" },\n");
        sb.append("        { \"time\": \"下午\", \"name\": \"景点或活动名\", \"area\": \"区县\", \"addr\": \"具体地址\", \"tip\": \"实用提示\" },\n");
        sb.append("        { \"time\": \"晚上\", \"name\": \"餐厅名\", \"area\": \"区县\", \"addr\": \"具体地址\", \"tip\": \"招牌菜与排队提示\" }\n");
        sb.append("      ]\n    }\n  ]\n}\n");
        sb.append("days 数组长度必须正好是 ").append(days).append("。");
        return sb.toString();
    }

    // ===================== 主流程 =====================

    public ItineraryResult generate(String origin, String dest, int days, List<String> prefs, String weather) {
        String key = props.getLlm().getKey();
        if (key == null || key.isBlank()) {
            return ItineraryResult.fail("NO_KEY", "未配置 LLM_API_KEY 环境变量");
        }

        String basePrompt = buildPrompt(origin, dest, days, prefs, weather);
        String lastErr = null;
        Stats lastStats = null;

        for (int attempt = 0; attempt < props.getLlm().getMaxAttempts(); attempt++) {
            String prompt = basePrompt;
            if (attempt == 1) {
                prompt += "\n\n【上一次的问题】上一版行程几乎全是餐厅，不符合要求。请重新生成："
                        + "上午和下午必须是景点/博物馆/公园/街区等游玩地点，只有晚上（或一餐）是餐厅。";
            }

            List<Day> parsed = callModel(prompt, days);
            if (parsed == null || parsed.isEmpty()) {
                lastErr = "模型返回内容无法解析为行程结构";
                continue;
            }

            Stats stats = stats(parsed);
            lastStats = stats;
            String problem = validate(parsed, stats);
            if (problem == null) {
                return new ItineraryResult(true, parsed, stats, attempt + 1, null, null);
            }
            lastErr = problem;
        }

        return new ItineraryResult(false, List.of(), lastStats, props.getLlm().getMaxAttempts(),
                "QUALITY", "生成内容质量不达标：" + lastErr);
    }

    private List<Day> callModel(String prompt, int days) {
        ObjectNode body = mapper.createObjectNode();
        body.put("model", props.getLlm().getModel());

        ArrayNode messages = body.putArray("messages");
        ObjectNode sys = messages.addObject();
        sys.put("role", "system");
        sys.put("content", "你是专业旅行规划师，只输出合法 JSON，不输出任何其他内容。");
        ObjectNode user = messages.addObject();
        user.put("role", "user");
        user.put("content", prompt);

        body.put("temperature", 0.6);
        body.put("max_tokens", 8192);
        body.put("stream", false);

        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Authorization", "Bearer " + props.getLlm().getKey());

        String url = props.getLlm().getBaseUrl().replaceAll("/$", "") + "/chat/completions";
        Result r = http.postJson(url, headers, body, props.getLlm().getTimeoutMs());
        if (!r.ok()) {
            return null;
        }
        JsonNode root = http.asJson(r);
        if (root == null) {
            return null;
        }
        String content = root.path("choices").path(0).path("message").path("content").asText("");
        return normalize(extractJson(content), days);
    }

    /** 从模型回复中稳健提取 JSON，支持输出被截断时的修复 */
    private JsonNode extractJson(String text) {
        if (text == null) {
            return null;
        }
        String s = text.trim();
        s = s.replaceAll("(?s)^```(?:json)?\\s*", "").replaceAll("```\\s*$", "").trim();
        int a = s.indexOf('{');
        if (a < 0) {
            return null;
        }
        String body = s.substring(a);
        int b = body.lastIndexOf('}');
        if (b > 0) {
            body = body.substring(0, b + 1);
        }
        try {
            return mapper.readTree(body);
        } catch (Exception ignored) {
            // 落到截断修复
        }

        // 修复：逐个扫描完整的 day 对象
        int daysIdx = body.indexOf("\"days\"");
        if (daysIdx < 0) {
            return null;
        }
        int arrStart = body.indexOf('[', daysIdx);
        if (arrStart < 0) {
            return null;
        }

        List<String> items = new ArrayList<>();
        int depth = 0, start = -1;
        boolean inStr = false, esc = false;
        for (int i = arrStart + 1; i < body.length(); i++) {
            char ch = body.charAt(i);
            if (esc) {
                esc = false;
                continue;
            }
            if (ch == '\\') {
                esc = true;
                continue;
            }
            if (ch == '"') {
                inStr = !inStr;
                continue;
            }
            if (inStr) {
                continue;
            }
            if (ch == '{') {
                if (depth == 0) {
                    start = i;
                }
                depth++;
            } else if (ch == '}') {
                depth--;
                if (depth == 0 && start >= 0) {
                    items.add(body.substring(start, i + 1));
                    start = -1;
                }
            }
        }
        if (items.isEmpty()) {
            return null;
        }
        ObjectNode out = mapper.createObjectNode();
        ArrayNode arr = out.putArray("days");
        for (String it : items) {
            try {
                arr.add(mapper.readTree(it));
            } catch (Exception ignored) {
                // 跳过坏项
            }
        }
        return out;
    }

    private List<Day> normalize(JsonNode root, int days) {
        if (root == null || !root.has("days") || !root.get("days").isArray()) {
            return null;
        }
        List<Day> out = new ArrayList<>();
        JsonNode arr = root.get("days");
        for (int i = 0; i < arr.size(); i++) {
            JsonNode d = arr.get(i);
            if (!d.has("slots") || !d.get("slots").isArray()) {
                continue;
            }
            List<Slot> slots = new ArrayList<>();
            for (JsonNode s : d.get("slots")) {
                String time = s.path("time").asText("").trim();
                String name = s.path("name").asText("").trim();
                String text = s.path("text").asText("").trim();
                if (time.isEmpty() || (name.isEmpty() && text.isEmpty())) {
                    continue;
                }
                slots.add(new Slot(time,
                        name.isEmpty() ? null : name,
                        emptyToNull(s.path("area").asText("")),
                        emptyToNull(s.path("addr").asText("")),
                        emptyToNull(s.path("tip").asText("")),
                        name.isEmpty() ? text : null));
                if (slots.size() >= 3) {
                    break;
                }
            }
            if (slots.isEmpty()) {
                continue;
            }
            String theme = d.path("theme").asText("").trim();
            out.add(new Day(out.size() + 1, theme.isEmpty() ? ("第 " + (out.size() + 1) + " 天") : theme, slots));
        }
        if (out.isEmpty()) {
            return null;
        }
        return out.size() > days ? new ArrayList<>(out.subList(0, days)) : out;
    }

    private static String emptyToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    // ===================== 质量校验 =====================

    private static final Pattern FOOD = Pattern.compile(
            "餐厅|饭店|火锅|面馆|小吃|米线|饺|串串|酒家|酒楼|食府|茶餐厅|烧烤|饭庄|馆子|卤|抄手|锅盔|茶社|咖啡|甜品|冰粉|食堂|餐吧|小馆|鱼庄|菜馆");
    private static final Pattern SPOT = Pattern.compile(
            "公园|博物馆|博物院|美术馆|纪念馆|展览馆|景区|古镇|古城|寺|庙|宫|塔|湖|山|江|河|街|巷|广场|乐园|动物园|植物园|书院|遗址|缆车|索道|步道|湿地|观景|中心|剧场|剧院|艺术|文化|村|桥");

    private String classify(Slot s) {
        String name = s.name() == null ? "" : s.name();
        String tip = s.tip() == null ? "" : s.tip();
        if (FOOD.matcher(name).find()) {
            return "food";
        }
        if (SPOT.matcher(name).find()) {
            return "spot";
        }
        if (FOOD.matcher(tip).find() && "晚上".equals(s.time())) {
            return "food";
        }
        return "other";
    }

    private Stats stats(List<Day> days) {
        int total = 0, food = 0, spot = 0;
        Set<String> names = new LinkedHashSet<>();
        for (Day d : days) {
            for (Slot s : d.slots()) {
                total++;
                if (s.name() != null) {
                    names.add(s.name());
                }
                String k = classify(s);
                if ("food".equals(k)) {
                    food++;
                } else if ("spot".equals(k)) {
                    spot++;
                }
            }
        }
        return new Stats(total, food, spot, names.size());
    }

    /** 返回问题描述；null 表示通过 */
    private String validate(List<Day> days, Stats st) {
        if (st.total() == 0) {
            return "行程为空";
        }
        if (st.spot() < 2) {
            return "游玩景点不足（仅 " + st.spot() + " 处，几乎全是餐厅）";
        }
        int weakMorning = 0;
        for (Day d : days) {
            for (Slot s : d.slots()) {
                if (!"上午".equals(s.time())) {
                    continue;
                }
                if (d.day() == 1) {
                    continue;
                }
                if (!"spot".equals(classify(s))) {
                    weakMorning++;
                }
            }
        }
        if (weakMorning >= 2) {
            return "多个上午没有安排景点";
        }
        if (st.unique() < Math.min(6, st.total())) {
            return "地点重复过多";
        }
        return null;
    }
}