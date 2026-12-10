package io.github.kathejin.community.identity;

import java.io.IOException;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

final class ControlledAccess extends OncePerRequestFilter {
    private final PublicLimits limits=new PublicLimits(Clock.systemUTC());
    private final boolean registration, writes, reverseProxy;

    ControlledAccess(boolean registration, boolean writes, boolean reverseProxy) {
        this.registration=registration; this.writes=writes; this.reverseProxy=reverseProxy;
    }

    @Override protected void doFilterInternal(HttpServletRequest req,HttpServletResponse res,FilterChain chain)
            throws ServletException,IOException {
        String method=req.getMethod(), path=req.getServletPath();
        boolean post=method.equals("POST");
        if (method.equals("GET") || method.equals("HEAD") || method.equals("OPTIONS")
                || (post && path.matches("/api/communities/[0-9]+/search(/related/[0-9]+|/duplicates)?"))) {
            chain.doFilter(req,res); return;
        }
        boolean register=post && path.equals("/api/auth/register");
        boolean login=post && path.equals("/api/auth/login");
        var auth=SecurityContextHolder.getContext().getAuthentication();
        String peer=reverseProxy ? req.getHeader("X-Real-IP") : req.getRemoteAddr();
        if (peer==null || !peer.matches("[0-9a-fA-F:.]{1,45}")) peer="shared";
        List<PublicLimits.Rule> rules=new ArrayList<>();
        String loginKey=null;
        if (register) {
            if (!registration) { deny(res,403,"REGISTRATION_CLOSED"); return; }
            rules.add(new PublicLimits.Rule("reg/"+peer,3,600));
            rules.add(new PublicLimits.Rule("registrations",100,3600));
        } else if (login) {
            String submitted=req.getParameter("username");
            // Use the same normalized identifier as Spring form login.
            String handle=submitted == null ? "" : submitted.trim();
            loginKey="login/"+(handle.matches("[a-z][a-z0-9_]{2,31}") ? handle : "_invalid");
            rules.add(new PublicLimits.Rule(loginKey,5,300));
            rules.add(new PublicLimits.Rule("login-source/"+peer,60,300));
            rules.add(new PublicLimits.Rule("logins",120,300));
        } else {
            if (auth==null || !(auth.getPrincipal() instanceof ForumUser)) { deny(res,401,"UNAUTHENTICATED"); return; }
            if (!writes) { deny(res,403,"WRITES_CLOSED"); return; }
            String user=auth.getName();
            rules.add(new PublicLimits.Rule("writes/"+user,180,3600));
            rules.add(new PublicLimits.Rule("writes",1200,3600));
            if (post && path.equals("/api/communities")) add(rules,"community",user,2,3600,5,60);
            if (post && path.matches("/api/communities/[^/]+/boards")) add(rules,"board",user,3,300,10,60);
            if (post && path.matches("/api/communities/[^/]+/boards/[^/]+/posts")) add(rules,"post",user,3,300,30,300);
            if (post && path.matches("/api/communities/[^/]+/posts/[^/]+/replies")) add(rules,"reply",user,5,60,30,60);
        }
        var decision=limits.reserve(rules);
        if (decision.retryAfter()>0) {
            res.setHeader("Retry-After",Long.toString(decision.retryAfter()));
            deny(res,429,"AUTH_THROTTLED"); return;
        }
        try { chain.doFilter(req,res); }
        finally { if (login) limits.loginResult(loginKey,decision.entry(),res.getStatus()==204); }
    }

    private static void add(List<PublicLimits.Rule> rules,String key,String user,int local,int seconds,int global,int interval) {
        rules.add(new PublicLimits.Rule(key+"/"+user,local,seconds));
        rules.add(new PublicLimits.Rule(key,global,interval));
    }

    static void deny(HttpServletResponse res,int status,String code) throws IOException {
        res.setStatus(status);
        res.setContentType("application/problem+json");
        res.getWriter().write("{\"status\":"+status+",\"code\":\""+code+"\"}");
    }
}
