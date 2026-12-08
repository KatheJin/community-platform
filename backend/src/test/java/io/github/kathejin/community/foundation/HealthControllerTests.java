package io.github.kathejin.community.foundation;

import org.junit.jupiter.api.Test;
import org.springframework.boot.health.actuate.endpoint.HealthDescriptor;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.boot.health.contributor.Status;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class HealthControllerTests {
    private final HealthEndpoint actuator = mock(HealthEndpoint.class);
    private final HealthController controller = new HealthController(actuator);

    @Test
    void reportsFailedDependencyAsUnavailable() {
        var result = mock(HealthDescriptor.class);
        when(result.getStatus()).thenReturn(Status.DOWN);
        when(actuator.health()).thenReturn(result);
        var response = controller.health("overall");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getBody()).isEqualTo(new HealthController.HealthResponse("DOWN"));
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
    }

    @Test
    void missingProbeFailsClosed() {
        var response = controller.health("readiness");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
        assertThat(response.getBody()).isEqualTo(new HealthController.HealthResponse("UNKNOWN"));
    }
}
