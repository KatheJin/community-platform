package io.github.kathejin.community.membership;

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
public class Members {
    private final JdbcTemplate db;
    private final Scope scope;
    private final AuditLog audit;
    private final MembershipWriter memberships;

    public Members(JdbcTemplate db, Scope scope, AuditLog audit, MembershipWriter memberships) {
        this.db = db;
        this.scope = scope;
        this.audit = audit;
        this.memberships = memberships;
    }

    record Member(@NotNull @Pattern(regexp="[a-z][a-z0-9_]{2,31}") String handle) {}
    record Change(@NotNull @Pattern(regexp="MEMBER|MODERATOR|ADMINISTRATOR|BANNED") String role) {}

    @PostMapping("/{id}/join")
    public void join(@PathVariable long id, Principal p) {
        var c=scope.community(id,p,true);
        require(!c.restricted());
        memberships.add(id,p.getName());
    }

    @PostMapping("/{id}/leave")
    public void leave(@PathVariable long id, Principal p) {
        var c=scope.community(id,p,true);
        require(c.member() && !c.owner());
        db.update("delete from membership where community_id=? and handle=?",id,p.getName());
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}/members")
    public List<Map<String,Object>> members(@PathVariable long id, Principal p) {
        require(scope.community(id,p,false).manager());
        return db.queryForList("""
                select m.handle,case when c.owner_handle=m.handle then 'OWNER' else m.role end as role
                from membership m join community c on c.id=m.community_id where c.id=? order by m.handle
                """,id);
    }

    @PostMapping("/{id}/members")
    public void admit(@PathVariable long id,@Valid @RequestBody Member input,Principal p) {
        require(scope.community(id,p,true).manager());
        memberships.add(id,input.handle());
        audit.record(id,p,"ADMIT",input.handle());
    }

    private String manageable(long id, String target, Principal p, Scope.Community c) {
        require(c.manager() && !target.equals(p.getName()));
        var role=db.queryForList("""
                select m.role from membership m join community c on c.id=m.community_id
                where c.id=? and m.handle=? and c.owner_handle<>m.handle
                """,String.class,id,target).stream().findFirst().orElseThrow(Scope::missing);
        require(c.owner() || role.equals("MEMBER") || role.equals("BANNED"));
        return role;
    }

    @PutMapping("/{id}/members/{target}")
    public void change(@PathVariable long id,@PathVariable String target,@Valid @RequestBody Change input,Principal p) {
        var c=scope.community(id,p,true);
        String previous = manageable(id,target,p,c);
        require(c.owner() || Set.of("MEMBER","BANNED").contains(input.role()));
        if (previous.equals(input.role())) return;
        db.update("delete from moderator_duty where community_id=? and handle=?",id,target);
        db.update("update membership set role=? where community_id=? and handle=?",input.role(),id,target);
        db.update("delete from role_assignment where community_id=? and handle=?",id,target);
        audit.record(id,p,"MEMBERSHIP_"+input.role(),target);
    }

    @DeleteMapping("/{id}/members/{target}")
    public void remove(@PathVariable long id,@PathVariable String target,Principal p) {
        var c=scope.community(id,p,true);
        manageable(id,target,p,c);
        db.update("delete from membership where community_id=? and handle=?",id,target);
        audit.record(id,p,"REMOVE_MEMBER",target);
    }
}
