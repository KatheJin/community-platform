package io.github.kathejin.community.health;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.*;

@RestController
class SiteInfo {
    @GetMapping("/api/site")
    Map<String,Boolean> site(@Value("${community.demo.read-only:false}") boolean demo){return Map.of("demo",demo);}
}
