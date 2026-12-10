package io.github.kathejin.community.identity;

import java.io.IOException;
import java.util.Map;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class WebSecurity {
    @Bean
    PasswordEncoder passwordEncoder() {
        String id = "pbkdf2@SpringSecurity_v5_8";
        var pbkdf2 = Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
        var encoder = new DelegatingPasswordEncoder(id, Map.of(id,pbkdf2));
        // Initial experiment accounts have the same PBKDF2 representation without the algorithm prefix.
        encoder.setDefaultPasswordEncoderForMatches(pbkdf2);
        return encoder;
    }

    @Bean
    UserDetailsService platformUsers(ObjectProvider<JdbcTemplate> jdbc, org.springframework.core.env.Environment env) {
        return handle -> {
            var db = jdbc.getIfAvailable();
            if (db != null) {
                var user = db.query("select handle, password_hash, credential_version from account where handle=?" + (env.matchesProfiles("controlled") ? " and not suspended" : ""),
                        (rs, n) -> new ForumUser(rs.getString(1),rs.getString(2),rs.getLong(3)), handle);
                if (!user.isEmpty()) return user.getFirst();
            }
            throw new UsernameNotFoundException("Account unavailable");
        };
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, ObjectProvider<JdbcTemplate> database,
            io.micrometer.core.instrument.MeterRegistry metrics,
            @org.springframework.beans.factory.annotation.Value("${community.demo.read-only:false}") boolean demo,
            @org.springframework.beans.factory.annotation.Value("${community.metrics.token:}") String metricsToken,
            @org.springframework.beans.factory.annotation.Value("${community.auth.registrations-per-minute:12}") int registrations,
            @org.springframework.beans.factory.annotation.Value("${community.auth.logins-per-minute:30}") int logins,
            org.springframework.core.env.Environment env) throws Exception {
        boolean controlled=env.matchesProfiles("controlled");
        if (controlled) {
            http.addFilterBefore(new ControlledAccess(env.getProperty("community.controlled.registration",Boolean.class,false),
                    env.getProperty("community.controlled.writes",Boolean.class,false),
                    env.getProperty("community.controlled.proxy",Boolean.class,false)),
                    org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter.class);
        } else {
            http.addFilterBefore(new AuthThrottle(java.time.Clock.systemUTC(),registrations,logins), org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter.class);
        }
        return http.authorizeHttpRequests(r -> r
                .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/readiness", "/actuator/health/liveness").permitAll()
                .requestMatchers(HttpMethod.GET,"/actuator/prometheus").access((auth,ctx)->{
                    var supplied=ctx.getRequest().getHeader("Authorization");
                    boolean ok=metricsToken.length()>=32 && supplied!=null && java.security.MessageDigest.isEqual(
                        ("Bearer "+metricsToken).getBytes(java.nio.charset.StandardCharsets.UTF_8),supplied.getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    return new org.springframework.security.authorization.AuthorizationDecision(ok);
                })
                .requestMatchers("/actuator","/actuator/**").denyAll()
                .requestMatchers(HttpMethod.GET,"/api/auth/registration-ticket").permitAll()
                .requestMatchers("/api/health", "/api/site", "/api/auth/csrf", "/api/auth/register").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/discussions", "/api/communities", "/api/communities/*",
                        "/api/communities/*/boards", "/api/communities/*/posts",
                        "/api/communities/*/posts/*").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/communities/*/search", "/api/communities/*/search/related/*").permitAll()
                .anyRequest().authenticated())
            .csrf(c -> c.ignoringRequestMatchers("/api/health"))
            .requestCache(c -> c.disable())
            .addFilterAfter(new SessionPolicy(database,demo,controlled), org.springframework.security.web.context.SecurityContextHolderFilter.class)
            .formLogin(c -> c.loginProcessingUrl("/api/auth/login")
                    .successHandler((request, response, auth) -> {metrics.counter("forum.auth.login","outcome","success").increment();response.setStatus(204);})
                    .failureHandler((request, response, failure) -> {metrics.counter("forum.auth.login","outcome","failure").increment();problem(response,401);}))
            .logout(c -> c.logoutUrl("/api/auth/logout").deleteCookies("JSESSIONID")
                    .logoutSuccessHandler((request, response, auth) -> response.setStatus(204)))
            .exceptionHandling(c -> c.authenticationEntryPoint((req, res, ex) -> problem(res, managementPath(req) ? 404 : 401))
                    .accessDeniedHandler((req, res, ex) -> problem(res, managementPath(req) ? 404 : 403)))
            .build();
    }

    private static boolean managementPath(jakarta.servlet.http.HttpServletRequest request) {
        String path=request.getServletPath();
        return path.equals("/actuator") || path.startsWith("/actuator/");
    }

    private static void problem(HttpServletResponse response, int status) throws IOException {
        response.setStatus(status);
        response.setContentType("application/problem+json");
        String code = status == 404 ? "NOT_FOUND" : status == 401 ? "UNAUTHENTICATED" : "FORBIDDEN";
        String title = status == 404 ? "Resource unavailable" : status == 401 ? "Authentication required" : "Access denied";
        response.getWriter().write("{\"status\":" + status + ",\"title\":\"" + title + "\",\"code\":\"" + code + "\"}");
    }
}
