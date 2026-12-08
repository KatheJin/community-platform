package io.github.kathejin.community.audit;

import io.github.kathejin.community.authorization.Scope;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import org.springframework.context.annotation.Profile;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;

@Profile("postgres")
@RestController
class AuditFeed {
    private final AuditLog log;
    private final Scope scope;
    AuditFeed(AuditLog log, Scope scope) {
        this.log=log;
        this.scope=scope;
    }

    @GetMapping("/api/communities/{id}/audit")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    List<Map<String,Object>> recent(@PathVariable long id,Principal p) {
        Scope.require(scope.community(id,p,false).manager());
        return log.recent(id);
    }
}
