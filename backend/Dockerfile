# ---- Build stage ----
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /build

# 先只拷 pom，利用依赖层缓存
COPY pom.xml .
RUN mvn -B -q dependency:go-offline

# 再拷源码并打包（跳过测试，测试在 CI 的独立 stage 里跑）
COPY src ./src
RUN mvn -B -q clean package -DskipTests

# ---- Runtime stage ----
FROM eclipse-temurin:17-jre
WORKDIR /app

# 非 root 运行
RUN groupadd -r app && useradd -r -g app app
COPY --from=build /build/target/travelguide-*.jar app.jar

ENV TZ=Asia/Shanghai \
    JAVA_OPTS="-XX:MaxRAMPercentage=75.0 -XX:+UseContainerSupport"
EXPOSE 8787

USER app
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /app/app.jar"]
