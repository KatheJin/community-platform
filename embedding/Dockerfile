FROM python:3.12-slim
WORKDIR /opt/encoder
COPY requirements.txt runtime-constraints.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY runtime.py assets.py model.lock.json ./
USER 65534
ENTRYPOINT ["python","runtime.py","/model"]
