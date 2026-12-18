# syntax=docker/dockerfile:1

# Floating minor tag: rebuilds pick up Go security patch releases.
FROM golang:1.27 AS build
WORKDIR /src
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/server ./cmd/server

FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/server /server
# Cloud Run sets PORT; default 8080.
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/server"]
