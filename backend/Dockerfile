FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN chmod +x mvnw && (./mvnw --version || (sleep 8 && ./mvnw --version) || (sleep 20 && ./mvnw --version))
COPY src src
RUN ./mvnw --batch-mode --no-transfer-progress -Dmaven.test.skip=true package

FROM eclipse-temurin:25-jre-alpine
RUN apk upgrade --no-cache && addgroup -S forum && adduser -S -G forum forum
WORKDIR /app
COPY --from=build /src/target/community-platform-*.jar /app/forum.jar
USER forum
EXPOSE 18081
ENTRYPOINT ["java","-XX:MaxRAMPercentage=70","-jar","/app/forum.jar"]
