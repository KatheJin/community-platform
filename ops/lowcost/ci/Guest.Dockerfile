# Disposable VM root filesystem only. The public server does not run this image.
FROM ubuntu:24.04
ARG DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends \
    linux-image-virtual initramfs-tools systemd-sysv udev kmod docker.io docker-compose-v2 \
    iproute2 iptables curl python3 openssl ca-certificates && \
    update-initramfs -u -k all && rm -rf /var/lib/apt/lists/*
RUN systemctl enable docker && touch /opt/guest-budget-test && \
    mkdir -p /etc/systemd/system/multi-user.target.wants && \
    printf '[Unit]\nAfter=docker.service\nRequires=docker.service\n[Service]\nType=oneshot\nExecStart=/bin/bash /opt/forum/ops/lowcost/ci/guest.sh\nStandardOutput=journal+console\nStandardError=journal+console\n[Install]\nWantedBy=multi-user.target\n' >/etc/systemd/system/budget.service && \
    systemctl enable budget.service
