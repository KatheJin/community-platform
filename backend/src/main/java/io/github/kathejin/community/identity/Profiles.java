package io.github.kathejin.community.identity;

import static io.github.kathejin.community.authorization.Scope.missing;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

@RestController
@Profile("postgres")
@RequestMapping("/api/profiles")
class Profiles {
    private final JdbcTemplate db;
    Profiles(JdbcTemplate db) { this.db=db; }
    record Bio(@NotNull @Size(max=320) String bio,@NotNull Boolean visible) {}

    @PutMapping("/me")
    void edit(@Valid @RequestBody Bio input,Principal p) {
        db.update("update account set bio=?,bio_visible=? where handle=?",input.bio().strip(),input.visible(),p.getName());
    }

    @GetMapping("/{handle}")
    Map<String,Object> profile(@PathVariable String handle,Principal p) {
        return db.queryForList("select handle,bio,bio_visible from account where handle=? and (handle=? or bio_visible)",
                handle,p.getName()).stream().findFirst().orElseThrow(()->missing());
    }

    @GetMapping("/me/posts")
    List<Map<String,Object>> posts(Principal p) {
        return db.queryForList("""
            select t.community_id,t.id,t.title from post t
            join membership m on m.community_id=t.community_id and m.handle=t.author and m.role<>'BANNED'
            where t.author=? and not t.hidden and not t.deleted
            and exists(select 1 from board_access(t.community_id,?) b where b.id=t.board_id)
            order by t.id desc limit 50
            """,p.getName(),p.getName());
    }
}
