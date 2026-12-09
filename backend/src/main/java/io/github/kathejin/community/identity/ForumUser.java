package io.github.kathejin.community.identity;

import java.util.List;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.User;

final class ForumUser extends User {
    final long version;
    ForumUser(String handle,String hash,long version){
        super(handle,hash,List.of(new SimpleGrantedAuthority("ROLE_USER")));
        this.version=version;
    }
}
