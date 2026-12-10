FROM maven:3.10.2-eclipse-temurin-25-noble AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
# Preseed the wrapper's URL-keyed cache from the matching official Maven image.
# The URL guard makes a wrapper upgrade require updating this build stage as well.
ENV MAVEN_USER_HOME=/opt/wrapper-cache
RUN grep -Fx 'distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.10.2/apache-maven-3.10.2-bin.zip' .mvn/wrapper/maven-wrapper.properties \
    && mkdir -p "$MAVEN_USER_HOME/wrapper/dists/apache-maven-3.10.2" \
    && ln -s /usr/share/maven "$MAVEN_USER_HOME/wrapper/dists/apache-maven-3.10.2/56124771" \
    && chmod +x mvnw && ./mvnw --version
COPY src src
# Shared runners can receive Central HTTP 429s. Retry that case through the
# Google-hosted Central mirror, retaining TLS and strict artifact checksums.
RUN if ./mvnw -C -B -ntp -Dmaven.test.skip=true package >/tmp/maven.log 2>&1; then cat /tmp/maven.log; \
    else cat /tmp/maven.log; grep -Eq 'HTTP Status: 429|status code: 429' /tmp/maven.log || exit 1; \
      printf '%s\n' '<settings><mirrors><mirror><id>google-central</id><mirrorOf>central</mirrorOf><url>https://maven-central.storage-download.googleapis.com/maven2/</url></mirror></mirrors></settings>' >/tmp/mirror.xml; \
      ./mvnw -C -U -B -ntp -s /tmp/mirror.xml -Dmaven.test.skip=true package; fi

FROM eclipse-temurin:25-jre-alpine
RUN apk upgrade --no-cache && addgroup -S forum && adduser -S -G forum forum
WORKDIR /app
COPY --from=build /src/target/community-platform-*.jar /app/forum.jar
USER forum
EXPOSE 18081
ENTRYPOINT ["java","-XX:MaxRAMPercentage=70","-jar","/app/forum.jar"]
