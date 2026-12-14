package com.travelguide.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 所有外部服务配置。密钥统一从环境变量注入，不写在代码里。
 */
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private final Tianditu tianditu = new Tianditu();
    private final Uapi uapi = new Uapi();
    private final Llm llm = new Llm();

    public Tianditu getTianditu() { return tianditu; }
    public Uapi getUapi() { return uapi; }
    public Llm getLlm() { return llm; }

    /** 天地图：瓦片、POI 检索、驾车规划 */
    public static class Tianditu {
        private String key = "";
        private int timeoutMs = 15000;

        public String getKey() { return key; }
        public void setKey(String key) { this.key = key; }
        public int getTimeoutMs() { return timeoutMs; }
        public void setTimeoutMs(int timeoutMs) { this.timeoutMs = timeoutMs; }
    }

    /** UAPI 天气 */
    public static class Uapi {
        private String baseUrl = "https://uapis.cn/api/v1";
        private String key = "";
        private int timeoutMs = 15000;

        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }
        public String getKey() { return key; }
        public void setKey(String key) { this.key = key; }
        public int getTimeoutMs() { return timeoutMs; }
        public void setTimeoutMs(int timeoutMs) { this.timeoutMs = timeoutMs; }
    }

    /** OpenAI 兼容的 LLM 接口 */
    public static class Llm {
        private String baseUrl = "http://127.0.0.1:3425/v1";
        private String key = "";
        private String model = "workbuddy/deepseek-v4.1-flash";
        private int timeoutMs = 100000;
        private int maxAttempts = 2;

        public String getBaseUrl() { return baseUrl; }
        public void setBaseUrl(String baseUrl) { this.baseUrl = baseUrl; }
        public String getKey() { return key; }
        public void setKey(String key) { this.key = key; }
        public String getModel() { return model; }
        public void setModel(String model) { this.model = model; }
        public int getTimeoutMs() { return timeoutMs; }
        public void setTimeoutMs(int timeoutMs) { this.timeoutMs = timeoutMs; }
        public int getMaxAttempts() { return maxAttempts; }
        public void setMaxAttempts(int maxAttempts) { this.maxAttempts = maxAttempts; }
    }
}