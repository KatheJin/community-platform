package io.github.kathejin.community.identity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

public class RateMatrix {
    record Case(String name,String method,String path,int personal,int total,int personalSeconds,int totalSeconds){}
    static void trial(Case c,boolean distributed) throws Exception {
        var filter=new ControlledAccess(true,true,false);
        int max=distributed?c.total:c.personal;
        long allowed=0;
        for(int i=0;i<=max;i++) {
            String handle="user"+(distributed?i:1);
            var user=new ForumUser(handle,"!",1);
            var req=new MockHttpServletRequest(c.method,c.path);req.setServletPath(c.path);
            req.setRemoteAddr("192.0.2."+(distributed?(i%240+1):1));
            req.setParameter("username",handle);
            SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user,null,user.getAuthorities()));
            var res=new MockHttpServletResponse();
            int normal=c.name.equals("login")?401:200;
            filter.doFilter(req,res,(request,response)->((jakarta.servlet.http.HttpServletResponse)response).setStatus(normal));
            if(i<max){if(res.getStatus()!=normal)throw new AssertionError(c+" early denial "+i);allowed++;}
            else {
                if(res.getStatus()!=429)throw new AssertionError(c+" late denial");
                long retry=Long.parseLong(res.getHeader("Retry-After"));
                int seconds=distributed?c.totalSeconds:c.personalSeconds;
                if(retry<=seconds-5||retry>seconds)throw new AssertionError(c+" retry "+retry);
                System.out.printf("%s,%s,%d,%d,%d%n",c.name,distributed?"global":"individual",allowed,res.getStatus(),retry);
            }
        }
    }
    public static void main(String[] args) throws Exception {
        for(var c:new Case[]{
            new Case("register","POST","/api/auth/register",3,100,600,3600),
            new Case("community","POST","/api/communities",2,5,3600,60),
            new Case("board","POST","/api/communities/1/boards",3,10,300,60),
            new Case("post","POST","/api/communities/1/boards/2/posts",3,30,300,300),
            new Case("reply","POST","/api/communities/1/posts/3/replies",5,30,60,60),
            new Case("login","POST","/api/auth/login",5,120,300,300),
            new Case("mutation","PUT","/api/profiles/me",180,1200,3600,3600)
        }) {trial(c,false);trial(c,true);}
        SecurityContextHolder.clearContext();
    }
}
