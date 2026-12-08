package io.github.kathejin.community.authorization;

import io.github.kathejin.community.authorization.Scope;
import static io.github.kathejin.community.authorization.Scope.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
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
public class Delegation {
    private final JdbcTemplate db;
    private final Scope scope;
    private final AuditLog audit;

    public Delegation(JdbcTemplate db, Scope scope, AuditLog audit) {
        this.db = db;
        this.scope = scope;
        this.audit = audit;
    }

    record Grant(@NotBlank @Size(max=60) String name, Long boardId,
                 @NotNull @Pattern(regexp="READ|WRITE|MODERATE") String capability) {}


    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    @GetMapping("/{id}/roles")
    public List<Map<String,Object>> roles(@PathVariable long id,Principal p) {
        require(scope.community(id,p,false).owner());
        return db.queryForList("""
            select r.id,r.name,r.board_id,r.capability,coalesce(string_agg(x.handle,', ' order by x.handle),'') as holders
            from community_role r left join role_assignment x on (x.community_id,x.role_id)=(r.community_id,r.id)
            where r.community_id=? group by r.id order by r.id
            """,id);
    }

    @GetMapping("/{id}/duties")
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Map<String,Object>> duties(@PathVariable long id,Principal p) {
        require(scope.community(id,p,false).owner());
        return db.queryForList("select board_id,handle from moderator_duty where community_id=? order by board_id,handle",id);
    }

    @PutMapping("/{id}/boards/{board}/moderators/{target}")
    public void delegate(@PathVariable long id,@PathVariable long board,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        scope.board(id,board,p);
        int count=db.update("""
            insert into moderator_duty(community_id,board_id,handle)
            select community_id,?,handle from membership where community_id=? and handle=? and role='MODERATOR'
            on conflict do nothing
            """,board,id,target);
        conflict(count!=1);
        audit.record(id,p,"DELEGATE_BOARD",board+"/"+target);
    }

    @DeleteMapping("/{id}/boards/{board}/moderators/{target}")
    public void endDuty(@PathVariable long id,@PathVariable long board,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        if(db.update("delete from moderator_duty where community_id=? and board_id=? and handle=?",id,board,target)==0) throw missing();
        audit.record(id,p,"END_BOARD_DUTY",board+"/"+target);
    }

    @PostMapping("/{id}/roles")
    public void role(@PathVariable long id,@Valid @RequestBody Grant input,Principal p) {
        require(scope.community(id,p,true).owner());
        if (input.boardId()!=null) scope.board(id,input.boardId(),p);
        int n=db.update("""
            insert into community_role(community_id,name,board_id,capability) values (?,?,?,?)
            on conflict do nothing
            """,id,input.name().strip(),input.boardId(),input.capability());
        conflict(n!=1);
        audit.record(id,p,"CREATE_ROLE",input.name());
    }

    @PutMapping("/{id}/roles/{role}")
    public void configure(@PathVariable long id,@PathVariable long role,@Valid @RequestBody Grant input,Principal p) {
        require(scope.community(id,p,true).owner());
        if (input.boardId()!=null) scope.board(id,input.boardId(),p);
        conflict(!db.queryForList("select id from community_role where community_id=? and name=? and id<>?",
                Long.class,id,input.name().strip(),role).isEmpty());
        if (db.update("update community_role set name=?,board_id=?,capability=? where community_id=? and id=?",
                input.name().strip(),input.boardId(),input.capability(),id,role)==0) throw missing();
        audit.record(id,p,"CHANGE_ROLE_"+input.capability(),role);
    }

    @DeleteMapping("/{id}/roles/{role}")
    public void retire(@PathVariable long id,@PathVariable long role,Principal p) {
        require(scope.community(id,p,true).owner());
        if (db.update("delete from community_role where community_id=? and id=?",id,role)==0) throw missing();
        audit.record(id,p,"RETIRE_ROLE",role);
    }

    @PutMapping("/{id}/roles/{role}/members/{target}")
    public void assign(@PathVariable long id,@PathVariable long role,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        int n=db.update("""
            insert into role_assignment(community_id,role_id,handle) select r.community_id,r.id,m.handle
            from community_role r join membership m on r.community_id=m.community_id
            where r.community_id=? and r.id=? and m.handle=? and m.role<>'BANNED' on conflict do nothing
            """,id,role,target);
        conflict(n!=1);
        audit.record(id,p,"GRANT_ROLE",role+"/"+target);
    }

    @DeleteMapping("/{id}/roles/{role}/members/{target}")
    public void revoke(@PathVariable long id,@PathVariable long role,@PathVariable String target,Principal p) {
        require(scope.community(id,p,true).owner());
        if (db.update("delete from role_assignment where community_id=? and role_id=? and handle=?",id,role,target)==0)
            throw missing();
        audit.record(id,p,"REVOKE_ROLE",role+"/"+target);
    }
}
