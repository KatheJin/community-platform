package io.github.kathejin.community.foundation;

import jakarta.validation.constraints.Pattern;
import org.springframework.boot.health.actuate.endpoint.HealthDescriptor;
import org.springframework.boot.health.actuate.endpoint.HealthEndpoint;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {
    private final HealthEndpoint health;

    HealthController(HealthEndpoint health) {
        this.health = health;
    }

    @GetMapping("/api/health")
    ResponseEntity<HealthResponse> health(
            @RequestParam(defaultValue = "overall")
            @Pattern(regexp = "overall|readiness|liveness") String probe) {
        HealthDescriptor result = probe.equals("overall") ? health.health() : health.healthForPath(probe);
        String status = result == null ? "UNKNOWN" : result.getStatus().getCode();
        return ResponseEntity.status("UP".equals(status) ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
                .cacheControl(CacheControl.noStore())
                .body(new HealthResponse(status));
    }

    record HealthResponse(String status) {}
}
