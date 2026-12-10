package io.github.kathejin.community.identity;

import jakarta.servlet.*;
import jakarta.servlet.http.*;
import java.io.IOException;
import java.util.Objects;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

final class SessionPolicy extends OncePerRequestFilter {
    private final ObjectProvider<JdbcTemplate> database;
    private final boolean demo;
    private final boolean controlled;
    SessionPolicy(ObjectProvider<JdbcTemplate> database, boolean demo, boolean controlled){ this.database=database; this.demo=demo; this.controlled=controlled; }
    @Override protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain)
            throws ServletException,IOException {
        var auth=SecurityContextHolder.getContext().getAuthentication();
        if(auth!=null && auth.getPrincipal() instanceof ForumUser user){
            var current=database.getObject().queryForObject("select max(credential_version) from account where handle=?" + (controlled ? " and not suspended" : ""),Long.class,user.getUsername());
            if(!Objects.equals(current,user.version)){
                var session=req.getSession(false);
                if(session!=null)session.invalidate();
                SecurityContextHolder.clearContext();
                ControlledAccess.deny(res,current==null && controlled ? 403 : 401,current==null && controlled ? "ACCOUNT_SUSPENDED" : "UNAUTHENTICATED");return;
            }
        }
        boolean logout=controlled && req.getMethod().equals("POST") && req.getServletPath().equals("/api/auth/logout");
        if(demo && !logout && !req.getMethod().equals("GET") && !req.getMethod().equals("HEAD") &&
                !(req.getMethod().equals("POST") && req.getServletPath().matches("/api/communities/[0-9]+/search(/related/[0-9]+)?"))){
            res.sendError(403);return;
        }
        chain.doFilter(req,res);
    }
}
