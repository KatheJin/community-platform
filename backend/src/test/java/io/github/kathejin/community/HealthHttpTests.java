package io.github.kathejin.community;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import tools.jackson.databind.ObjectMapper;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "management.endpoints.web.exposure.include=health,info")
class HealthHttpTests {
    @LocalServerPort
    int port;

    private final ObjectMapper json = new ObjectMapper();
    private final HttpClient client = HttpClient.newHttpClient();

    private HttpRequest.Builder request(String path) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/health", "/api/health?probe=readiness", "/api/health?probe=liveness"})
    void exposesOnlyStatus(String path) throws Exception {
        var response = client.send(request(path).GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(json.readTree(response.body())).isEqualTo(json.readTree("{\"status\":\"UP\"}"));
    }

    @Test
    void actuatorListsOnlyPublicProbeNamesAndAggregateStatus() throws Exception {
        var response = client.send(request("/actuator/health").GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        var body = json.readTree(response.body());
        assertThat(body.propertyNames()).containsExactlyInAnyOrder("status", "groups");
        assertThat(body.path("status").asString()).isEqualTo("UP");
        assertThat(body.path("groups").values()).extracting(node -> node.asString())
                .containsExactlyInAnyOrder("readiness", "liveness");
    }

    @Test
    void internalActuatorEndpointsAreUnavailable() throws Exception {
        var response = client.send(request("/actuator/env").GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(404);
    }

    @Test
    void enablingAnAdditionalActuatorEndpointDoesNotPublishIt() throws Exception {
        var response=client.send(request("/actuator/info").GET().build(),HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(404);
        assertThat(json.readTree(response.body()).path("code").asString()).isEqualTo("NOT_FOUND");
    }

    @Test
    void invalidProbeReturnsSafeProblem() throws Exception {
        var response = client.send(request("/api/health?probe=internal-value").GET().build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(400);
        assertThat(response.headers().firstValue("content-type").orElse("")).startsWith("application/problem+json");
        assertThat(json.readTree(response.body()).path("status").asInt()).isEqualTo(400);
        assertThat(response.body()).doesNotContain("internal-value", "stackTrace", "Exception");
    }

    @Test
    void unsupportedMethodRetainsAllowHeader() throws Exception {
        var response = client.send(request("/api/health").POST(HttpRequest.BodyPublishers.noBody()).build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(405);
        assertThat(response.headers().firstValue("allow").orElse("")).contains("GET");
    }

    @Test
    void crossOriginRequestDoesNotReceiveBrowserPermission() throws Exception {
        var response = client.send(request("/api/health").header("Origin", "https://unrelated.example")
                .GET().build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.headers().firstValue("access-control-allow-origin")).isEmpty();
    }
}
