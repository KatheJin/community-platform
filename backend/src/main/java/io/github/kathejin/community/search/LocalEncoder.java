package io.github.kathejin.community.search;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import io.micrometer.core.instrument.MeterRegistry;
import tools.jackson.databind.ObjectMapper;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("postgres")
public class LocalEncoder {
    public static final String MODEL="e5-small-fd1525a9fd15316a2d503bf26ab031a61d056e98-mean192-v1";
    private static final URI ENDPOINT=URI.create("http://127.0.0.1:18394/encode");
    private final HttpClient client=HttpClient.newBuilder().proxy(HttpClient.Builder.NO_PROXY)
            .connectTimeout(Duration.ofMillis(500)).build();
    private final ObjectMapper json;
    private final MeterRegistry metrics;
    LocalEncoder(ObjectMapper json,MeterRegistry metrics) { this.json=json; this.metrics=metrics; }

    record Output(String model,List<float[]> vectors) {}

    public List<float[]> encode(String kind,String text) {
        return metrics.timer("forum.embedding.duration","kind",kind).record(()->{
            try {
                var request=HttpRequest.newBuilder(ENDPOINT)
                        .timeout(Duration.ofSeconds(kind.equals("query")?4:75))
                        .header("Content-Type","application/json").header("X-Local-Encoder","1")
                        .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(Map.of("kind",kind,"text",text)))).build();
                var response=client.send(request,HttpResponse.BodyHandlers.ofByteArray());
                if (response.statusCode()!=200) throw new Unavailable();
                var result=json.readValue(response.body(),Output.class);
                if (!MODEL.equals(result.model()) || result.vectors()==null || result.vectors().isEmpty()
                        || result.vectors().size()>256 || (kind.equals("query") && result.vectors().size()!=1)) throw new Unavailable();
                for (float[] vector:result.vectors()) {
                    if (vector==null || vector.length!=384) throw new Unavailable();
                    double squared=0;
                    for(float x:vector) squared+=x*x;
                    if (!Double.isFinite(squared) || Math.abs(squared-1)>0.003) throw new Unavailable();
                }
                return result.vectors();
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                throw new Unavailable();
            } catch (java.io.IOException | RuntimeException ex) { throw new Unavailable(); }
        });
    }

    static class Unavailable extends RuntimeException {
        Unavailable() { super("Local encoder unavailable",null,false,false); }
    }
}
