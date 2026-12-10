package io.github.kathejin.community.identity;

import java.time.Clock;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Sliding windows for a single API process. Never retain request bodies or durable client identifiers. */
final class PublicLimits {
    record Rule(String key, int maximum, int seconds) {}
    record Decision(long retryAfter, Entry entry) {}
    // Object identity lets concurrent successful logins release only their own reservation.
    static final class Entry {
        final long time;
        boolean failedLogin;
        Entry(long time) { this.time=time; }
    }
    private static final class Window {
        final ArrayDeque<Entry> entries=new ArrayDeque<>();
        final int seconds;
        long blockedUntil;
        Window(int seconds) { this.seconds=seconds; }
        void expire(long now) {
            while (!entries.isEmpty() && entries.peekFirst().time + seconds*1000L <= now) entries.removeFirst();
        }
    }
    private final Map<String,Window> windows=new HashMap<>();
    private final Clock clock;
    private long nextSweep;

    PublicLimits(Clock clock) { this.clock=clock; }

    synchronized Decision reserve(List<Rule> rules) {
        long now=clock.millis();
        if (now>=nextSweep) {
            windows.values().removeIf(w -> { w.expire(now); return w.entries.isEmpty() && w.blockedUntil<=now; });
            nextSweep=now+10000;
        }
        long retry=0;
        int newKeys=0;
        for (Rule rule:rules) {
            Window w=windows.get(rule.key());
            if (w==null) { newKeys++; continue; }
            w.expire(now);
            if (w.entries.size()>=rule.maximum())
                retry=Math.max(retry,w.entries.peekFirst().time+w.seconds*1000L-now);
            retry=Math.max(retry,w.blockedUntil-now);
        }
        if (windows.size()+newKeys>8192) retry=Math.max(retry,10000);
        if (retry>0) return new Decision((retry+999)/1000,null);
        Entry entry=new Entry(now);
        for (Rule rule:rules)
            windows.computeIfAbsent(rule.key(),k->new Window(rule.seconds())).entries.addLast(entry);
        return new Decision(0,entry);
    }

    synchronized void loginResult(String key, Entry entry, boolean success) {
        Window w=windows.get(key);
        if (w==null) return;
        long now=clock.millis();
        w.expire(now);
        if (success) w.entries.remove(entry);
        else {
            entry.failedLogin=true;
            if (w.entries.stream().filter(attempt->attempt.failedLogin).count()>=5) w.blockedUntil=now+300000;
        }
    }
}
