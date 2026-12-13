FROM python:3.11-slim

# Create unprivileged user (UID 1000) so container never runs as root
RUN useradd --create-home --uid 1000 --shell /bin/bash sandboxuser

# Install minimal testing tools
RUN pip install --no-cache-dir pytest==8.3.4

WORKDIR /workspace
USER sandboxuser

# Default safe command (overridden per job)
CMD ["pytest", "-q"]