package io.github.kathejin.community.identity;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import static org.assertj.core.api.Assertions.assertThat;

class ControlledAccessTests {
    @AfterEach void clear(){SecurityContextHolder.clearContext();}
    @Test void independentlyClosingRegistrationAndBusinessWritesLeavesLoginAvailable() throws Exception {
        var user=new ForumUser("alpha","!",1);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user,null,user.getAuthorities()));
        var enrollment=new ControlledAccess(true,false,false);
        assertThat(status(enrollment,"/api/auth/register")).isEqualTo(200);
        assertThat(status(enrollment,"/api/communities")).isEqualTo(403);
        var posting=new ControlledAccess(false,true,false);
        assertThat(status(posting,"/api/auth/register")).isEqualTo(403);
        assertThat(status(posting,"/api/auth/login")).isEqualTo(200);
        assertThat(status(posting,"/api/communities")).isEqualTo(200);
        SecurityContextHolder.clearContext();
        assertThat(status(posting,"/api/communities")).isEqualTo(401);
    }
    private int status(ControlledAccess filter,String path) throws Exception {
        var req=new MockHttpServletRequest("POST",path);
        req.setServletPath(path);
        var response=new MockHttpServletResponse();
        filter.doFilter(req,response,(request,res)->{});
        return response.getStatus();
    }
}
