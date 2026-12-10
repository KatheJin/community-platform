package io.github.kathejin.community.health;

import java.util.Map;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.*;

@RestController
class SiteInfo {
    private final Environment env;
    SiteInfo(Environment env) { this.env=env; }

    @GetMapping("/api/site")
    Map<String,Boolean> site() {
        boolean demo=env.getProperty("community.demo.read-only",Boolean.class,false);
        if (!env.matchesProfiles("controlled")) return Map.of("demo",demo);
        return Map.of("demo",demo,"controlled",true,
                "registration",!demo && env.getProperty("community.controlled.registration",Boolean.class,false),
                "writes",!demo && env.getProperty("community.controlled.writes",Boolean.class,false));
    }
}
