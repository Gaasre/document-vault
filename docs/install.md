# Install on TrueNAS SCALE with Cloudflare Tunnel

This guide installs Document Vault on TrueNAS SCALE and makes it reachable from anywhere at an address like `https://vault.example.com`, through a Cloudflare Tunnel. At home you keep using the server's local address, such as `http://nas.local:8080`.

You need TrueNAS SCALE 24.10 or later (the versions that run apps with Docker), and for remote access a domain managed by Cloudflare. Any other Docker host works with [compose.yaml](../compose.yaml) and the steps in the [README](../README.md#running-it).

Throughout, replace `tank` with your pool's name, `vault.example.com` with your subdomain, and `nas.local` with your server's address.

## 1. Create a dataset for the vault's data

Everything the vault stores lives in one folder: the database and your original files.

1. Open **Datasets**, select the parent where your apps keep their data (for example `tank/apps`) and click **Add Dataset**.
2. Name it `document-vault` and set **Dataset Preset** to **Apps**. This lets TrueNAS's `apps` user, which the vault will run as, write to it.
3. Save. Its path is now `/mnt/tank/apps/document-vault`.

## 2. Install the vault

1. Open **Apps**, click **Discover Apps**, then the **⋮** menu next to **Custom App**, and choose **Install via YAML**.
2. Name the app `document-vault` and paste:

   ```yaml
   services:
     document-vault:
       image: ghcr.io/gaasre/document-vault:0.1.0
       restart: unless-stopped
       # TrueNAS's apps user, which owns the dataset from step 1.
       user: "568:568"
       ports:
         - "8080:8080"
       environment:
         # Fill these in at step 3. Empty is fine for now.
         PUBLIC_URL: ""
         LOCAL_URL: ""
         TRUST_PROXY: ""
       volumes:
         - /mnt/tank/apps/document-vault:/data
   ```

   If another app already uses port 8080, change the first number only, for example `"30080:8080"`, and use that port in the addresses below.

3. Click **Save**. When the app shows as running, open `http://nas.local:8080`. The first visit asks you to create the admin account.

The [README](../README.md#settings) lists every setting. The defaults suit most homes.

## 3. Reach it from anywhere with Cloudflare Tunnel

The tunnel connects your server to Cloudflare from the inside, so there is no port to open on your router. HTTPS ends at Cloudflare, and the tunnel passes requests on to the vault.

### Run cloudflared

Skip this if cloudflared already runs on your server.

1. In the Cloudflare dashboard, open **Zero Trust**, then **Networks**, then **Tunnels**, and create a tunnel of type **Cloudflared**. Pick Docker as the environment and copy the token from the command it shows.
2. On TrueNAS, install the **Cloudflared** app from **Discover Apps** and paste the token into it.

### Send a subdomain to the vault

1. In the tunnel's settings, add a public hostname (newer dashboards call it a published application route): subdomain `vault`, your domain, service type **HTTP** and URL `192.168.1.10:8080`, with your server's local IP address. Use the IP rather than `localhost`, because cloudflared runs in its own container where `localhost` is not the server.
2. Back in TrueNAS, open the `document-vault` app, click **Edit**, and fill in the three settings:

   ```yaml
   PUBLIC_URL: "https://vault.example.com"
   LOCAL_URL: "http://nas.local:8080"
   TRUST_PROXY: "cloudflare"
   ```

   Once these are set, the vault only answers on these two addresses (and on `localhost`), which blocks other websites from reaching it through your browser. So set `LOCAL_URL` to exactly the address you type at home.

3. Save, then open `https://vault.example.com` and sign in. Each address keeps its own sign-in, so you sign in once on each.

Each file can be up to 95 MB, because Cloudflare refuses requests over 100 MB.

## Updating

Releases are listed on the [releases page](https://github.com/Gaasre/document-vault/releases). To update, open the app, click **Edit**, change the version at the end of the `image` line, and save. TrueNAS downloads the new version and restarts the vault. If the new version changes the database, the vault first saves a copy of it in the dataset as `vault.db.bak-<version>`.

## Backups

Back up the `document-vault` dataset: it holds everything. On TrueNAS, a **Periodic Snapshot Task** under **Data Protection** protects against mistakes, and a **Cloud Sync Task** or replication to another machine protects against losing the server.

## If something goes wrong

Open the app in **Apps** and look at its **Logs**.

- **"The data folder /data is not writable by this process (uid 568)"**: the dataset does not let the `apps` user write. Open the dataset's permissions and give the `apps` user full control, or recreate it with the Apps preset.
- **The page loads but signing in fails**: the address in the browser is not `PUBLIC_URL` or `LOCAL_URL`. Check both for typos, including `http` or `https` and the port.
- **Cloudflare shows a 502 error**: cloudflared cannot reach the vault. Check the IP address and port in the tunnel's public hostname.
