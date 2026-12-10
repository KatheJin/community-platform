FROM golang:1.27.5-bookworm AS gosu
WORKDIR /src
RUN git init -q && git fetch --depth=1 https://github.com/tianon/gosu.git 29b939aa5bd4dc588af765b8248f6e39150d2565 \
    && git checkout --detach FETCH_HEAD && test "$(git rev-parse HEAD)" = 29b939aa5bd4dc588af765b8248f6e39150d2565
ENV CGO_ENABLED=0 GOTOOLCHAIN=local
# Preserve the upstream program and update its transitive syscall module.
RUN go get golang.org/x/sys@v0.44.0 \
    && grep -Fx 'golang.org/x/sys v0.44.0 h1:ildZl3J4uzeKP07r2F++Op7E9B29JRUy+a27EibtBTQ=' go.sum \
    && go mod download && go mod verify && go build -mod=readonly -trimpath -o /out/gosu . \
    && go version -m /out/gosu && /out/gosu --version \
    && mkdir -p /out/licenses && cp LICENSE /out/licenses/gosu \
    && cp "$(go env GOROOT)/LICENSE" /out/licenses/go \
    && cp "$(go list -m -f '{{.Dir}}' github.com/moby/sys/user)/LICENSE" /out/licenses/moby-sys-user \
    && cp "$(go list -m -f '{{.Dir}}' golang.org/x/sys)/LICENSE" /out/licenses/x-sys

# Same PostgreSQL major and Debian/glibc family as the previous demo.
FROM postgres:16-bookworm
RUN apt-get update \
    && DEBIAN_FRONTEND=noninteractive apt-get -y upgrade \
    && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql-16-pgvector \
    && test "$(pg_config --version | cut -d' ' -f2 | cut -d. -f1)" = 16 \
    && test -s /usr/share/postgresql/16/extension/vector.control \
    && rm -rf /var/lib/apt/lists/*
COPY --from=gosu /out/gosu /usr/local/bin/gosu
COPY --from=gosu /out/licenses/ /usr/local/share/doc/forum-gosu/
RUN gosu --version | grep -F '1.20 (go1.27.5 ' \
    && test "$(gosu postgres id -u)" = "$(id -u postgres)" \
    && postgres --version && dpkg-query -W postgresql-16-pgvector libc6
