package com.travelguide;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import com.travelguide.config.AppProperties;

@SpringBootApplication
@EnableConfigurationProperties(AppProperties.class)
public class TravelGuideApplication {
    public static void main(String[] args) {
        SpringApplication.run(TravelGuideApplication.class, args);
    }
}