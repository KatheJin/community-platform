package io.github.kathejin.community.notification;

import static io.github.kathejin.community.authorization.Scope.missing;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("postgres")
@RequestMapping("/api/notifications")
public class Inbox {
    private final JdbcTemplate db;
    public Inbox(JdbcTemplate db) { this.db=db; }

    @GetMapping
    public List<Map<String,Object>> list(Principal actor) {
        return db.queryForList("select * from visible_notifications(?) order by id desc limit 100",actor.getName());
    }

    @GetMapping("/unread-count")
    public Map<String,Object> unread(Principal actor) {
        return db.queryForMap("select count(*) count from visible_notifications(?) where unread",actor.getName());
    }

    @PostMapping("/{id}/read")
    public void read(@PathVariable long id,Principal actor) {
        int updated=db.update("""
            update notification set read_at=coalesce(read_at,now()) where id=?
            and recipient=? and id in (select id from visible_notifications(?) where id=?)
            """,id,actor.getName(),actor.getName(),id);
        if (updated==0) throw missing();
    }
}
