package io.github.kathejin.community.community;

import io.github.kathejin.community.authorization.Scope;
import static io.github.kathejin.community.authorization.Scope.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import io.github.kathejin.community.membership.MembershipWriter;
import java.util.*;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.*;
import org.springframework.web.bind.annotation.*;
import io.github.kathejin.community.audit.AuditLog;

@RestController
@Profile("postgres")
@RequestMapping("/api/communities")
@Transactional
public class Communities {
    private final JdbcTemplate db;
    private final Scope scope;
    private final AuditLog audit;
    private final MembershipWriter memberships;

    public Communities(JdbcTemplate db, Scope scope, AuditLog audit, MembershipWriter memberships) {
        this.db = db;
        this.scope = scope;
        this.audit = audit;
        this.memberships = memberships;
    }

    record Named(@NotBlank @Size(max=80) String name, @NotNull Boolean restricted) {}

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping
    public List<Map<String,Object>> discover(Principal p) {
        return db.queryForList("""
                select c.id,c.name,c.private as restricted,
                       case when c.owner_handle=m.handle then 'OWNER' else coalesce(m.role,'GUEST') end as role
                from community c left join membership m
                on m.community_id=c.id and m.handle=? where (not c.private or m.handle is not null)
                and m.role is distinct from 'BANNED' order by c.name,c.id
                """,handle(p));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String,Long> create(@Valid @RequestBody Named input, Principal p) {
        long id=db.queryForObject("insert into community(name,private,owner_handle) values (?,?,?) returning id",
                Long.class,input.name().strip(),input.restricted(),p.getName());
        memberships.add(id,p.getName());
        audit.record(id,p,"COMMUNITY_CREATE",id);
        return Map.of("id",id);
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}")
    public Scope.Community detail(@PathVariable long id, Principal p) { return scope.community(id,p,false); }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}/boards")
    public List<Map<String,Object>> boards(@PathVariable long id,Principal p) {
        scope.community(id,p,false);
        return db.queryForList("select * from board_access(?,?) order by id",id,handle(p));
    }

    @PostMapping("/{id}/boards")
    public Map<String,Long> board(@PathVariable long id,@Valid @RequestBody Named input,Principal p) {
        require(scope.community(id,p,true).manager());
        long board=db.queryForObject("insert into board(community_id,name,private) values (?,?,?) returning id",
                Long.class,id,input.name().strip(),input.restricted());
        audit.record(id,p,"CREATE_BOARD",board);
        return Map.of("id",board);
    }
}
