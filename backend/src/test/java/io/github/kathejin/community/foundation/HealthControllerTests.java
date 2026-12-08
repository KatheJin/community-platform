package io.github.kathejin.community.foundation;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

@SpringBootTest
class HealthControllerTests {
    @TestConfiguration(proxyBeanMethods = false)
    static class FailedDependency {
        @Bean
        HealthIndicator unavailableDependency() {
            return () -> Health.down().withDetail("diagnostic", "internal-only").build();
        }
    }

    @Autowired
    HealthController controller;

    @Test
    void reportsFailedDependencyAsUnavailable() {
        var response = controller.health("overall");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getBody()).isEqualTo(new HealthController.HealthResponse("DOWN"));
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
    }

    @Test
    void missingProbeFailsClosed() {
        var response = new HealthController(mock(HealthEndpoint.class)).health("readiness");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getBody()).isEqualTo(new HealthController.HealthResponse("UNKNOWN"));
    }
}
