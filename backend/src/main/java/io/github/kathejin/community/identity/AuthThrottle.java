package io.github.kathejin.community.identity;

import java.io.IOException;
import java.time.Clock;
import java.util.HashMap;
import java.util.Map;
import jakarta.servlet.*;
import jakarta.servlet.http.*;
import org.springframework.web.filter.OncePerRequestFilter;

/** Single-instance budget before expensive password hashing. Forwarded client headers are untrusted. */
final class AuthThrottle extends OncePerRequestFilter {
    private static final int MAX_KEYS = 4096;
    private final Map<String,Integer> attempts = new HashMap<>();
    private final Clock clock;
    private final int registrationLimit;
    private final int loginLimit;
    private long window;

    AuthThrottle(Clock clock, int registrationLimit, int loginLimit) {
        if (registrationLimit < 1 || loginLimit < 1) throw new IllegalArgumentException("Positive limits required");
        this.clock = clock;
        this.registrationLimit = registrationLimit;
        this.loginLimit = loginLimit;
    }

    synchronized boolean allow(String peer, boolean registration) {
        long minute = clock.millis() / 60000;
        if (window != minute) {
            attempts.clear();
            window = minute;
        }
        String key = (registration ? "register/" : "login/") + peer;
        int used = attempts.getOrDefault(key, 0);
        if ((used == 0 && attempts.size() >= MAX_KEYS) || used >= (registration ? registrationLimit : loginLimit)) return false;
        attempts.put(key, used + 1);
        return true;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        String path = request.getServletPath();
        boolean registration = path.equals("/api/auth/register");
        if (request.getMethod().equals("POST") && (registration || (path.equals("/api/auth/login") || path.equals("/api/auth/password")))
                && !allow(request.getRemoteAddr(), registration)) {
            response.setStatus(429);
            response.setHeader("Retry-After", "60");
            response.setContentType("application/problem+json");
            response.getWriter().write("{\"status\":429,\"code\":\"AUTH_THROTTLED\"}");
            return;
        }
        chain.doFilter(request,response);
    }
}
