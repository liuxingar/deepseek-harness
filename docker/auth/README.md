# Sign in to Harness with a username and password

English | [中文](README.zh.md)

This Compose setup gives a shared Harness instance a fixed HTTPS sign-in address. Authelia authenticates local accounts and maintains their sessions. Caddy checks every HTTP request and WebSocket handshake to Harness. Signed-in accounts share Harness owner permissions, sessions, workspaces, and tools.

## Prepare domains and configuration

1. Point two hostnames at the NAS, such as `dsh.home.example.com` and `auth.home.example.com`. You can use local DNS. Use a common parent domain that can scope cookies. The default HTTPS port on the NAS is `8443`.
2. Copy `.env.auth.example` in the repository root to `.env.auth` and set both hostnames and the port. Run `openssl rand -hex 32` three times and assign a different result to each secret field. Restrict this file to the NAS deployment user.
3. Copy `docker/auth/configuration.example.yml` to `configuration.yml` in the same directory. Set the Harness hostname in the access rule. Under `session.cookies`, set the parent domain, sign-in URL, and Harness URL. Use the port from `.env.auth` in both URLs.
4. Copy `docker/auth/users.example.yml` to `users.yml` in the same directory. Run the following command and enter the account password when prompted. Set `password` to the resulting Argon2id hash. Usernames can contain ASCII letters, digits, periods, underscores, hyphens, and `@`.

```sh
docker run --rm -it authelia/authelia:4.39.28 authelia crypto hash generate argon2
```

If a container already uses the same data, stop it before switching and set the existing directories in `.env.auth`. Mount configuration and credentials at `/app/.dsh`, sessions and attachments at `/data`, and the workspace at `/workspace`. If the old container kept `/data` inside the container, copy its contents to `DSH_SESSIONS` first. If the old deployment mounted `/data`, reuse its path.

## Start the services

Run these commands from the repository root. Compose pulls the Harness image from GHCR by default. To test a particular build, set `DSH_IMAGE` in `.env.auth` to `ghcr.io/liuxingar/deepseek-harness:<full commit SHA>` and pull the image after that Actions build succeeds.

```sh
docker compose --env-file .env.auth -f docker-compose.auth.yml pull
docker compose --env-file .env.auth -f docker-compose.auth.yml up -d
```

Caddy uses its local CA to issue certificates by default. After the first start, export the root certificate and trust that CA on each client device. If your domain can be verified publicly and you can forward the standard HTTPS port to Caddy, set `DSH_TLS_ISSUER=acme` and `DSH_HTTPS_PORT=443`.

```sh
docker compose --env-file .env.auth -f docker-compose.auth.yml cp caddy:/data/caddy/pki/authorities/local/root.crt ./dsh-local-ca.crt
```

Open the configured Harness HTTPS URL. Authelia prompts you to sign in and redirects you back to Harness. To sign out, visit `/logout` on the Authelia hostname. New requests and connections require a valid session. Established WebSockets stay open until the connection ends. A Harness restart leaves Authelia running. This single-host setup stores Authelia sessions in memory, so restarting Authelia requires users to sign in again.

## Integration and verification

Compose publishes only Caddy's HTTPS port. Caddy strips client-supplied identity and gateway-key headers, obtains the identity from Authelia, and injects the shared key on the private connection to Harness. Recent Harness versions use an authentication provider to accept the identity. Older versions exchange the current launch token on the private connection when the browser first requests the home page. The browser receives the native Cookie and a redirect to the clean home URL.

After deployment, use a private window to check that the home page, protected APIs, and WebSocket connections require sign-in. Sign in and run `docker compose --env-file .env.auth -f docker-compose.auth.yml restart dsh-web`. Confirm that the page still loads after a refresh. Sign out of Authelia and confirm that a new page or connection requires sign-in again. Run `node --test docker/auth/proxy-auth.test.mjs` to test the plugin.
