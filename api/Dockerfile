# Build stage
FROM golang:1.23-alpine AS builder

WORKDIR /app

# Install dependencies
RUN apk add --no-cache git

# Copy go mod files
COPY go.mod go.sum ./
RUN go mod download

# Copy source code
COPY . .

# Build API binary
RUN CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -o main ./cmd/api

# Build migration tool (used by the entrypoint to auto-apply migrations)
RUN go install github.com/rubenv/sql-migrate/sql-migrate@latest

# Final stage
FROM alpine:3.19

WORKDIR /app

# Install ca-certificates
RUN apk --no-cache add ca-certificates tzdata

# Copy binary from builder
COPY --from=builder /app/main .

# Migration tooling + files (auto-migrations on start)
COPY --from=builder /go/bin/sql-migrate /usr/local/bin/sql-migrate
COPY --from=builder /app/migrations ./migrations
COPY --from=builder /app/dbconfig.yml ./dbconfig.yml
COPY --from=builder /app/docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/docker-entrypoint.sh && chmod +x /usr/local/bin/docker-entrypoint.sh

# Expose port
EXPOSE 8080

# Apply migrations (prod) then run the API
ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
