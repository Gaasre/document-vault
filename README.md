<img src="docs/logo.svg" width="72" height="72" alt="The Document Vault icon, a round vault door">

# Document Vault

A small, self-hosted vault for a household's documents. Upload an ID scan, a payslip or a contract once, say who it belongs to, and find it again in seconds with one search box that also reads the text inside scans.

> **Status: first release, v0.1.0.** [docs/install.md](docs/install.md) walks through installing it on TrueNAS SCALE with Cloudflare Tunnel.

## What it does

- Keeps every household document in one place, each with a title, a date, a person (you, a child, the car, the flat), a type and free tags. No folders.
- Holds several ordered files per document, like the front and back of an ID card.
- Reads the text in PDFs and photos (PDF, JPG, PNG, HEIC) in English, French, German and Arabic.
- Finds documents with one search box over titles, tags and that text, filtered by person, type, tag and year.
- Previews PDFs and photos in the browser and downloads the originals unchanged, one file at a time or all of a document's files as a ZIP.
- Works in desktop and phone browsers. Everything is shared within the household; the admin decides who else can sign in.
- Gives a home dashboard its numbers through `GET /api/stats` and a read-only API key the admin makes in Settings.

It deliberately leaves out AI, notifications, folders, share links and multi-household setups. [docs/product.md](docs/product.md) lists the full scope.

## Running it

Document Vault ships as one Docker image with one data folder. On TrueNAS SCALE, follow [docs/install.md](docs/install.md), which also sets up remote access through Cloudflare Tunnel. On any other Docker host, put [compose.yaml](compose.yaml) in a folder and run:

```sh
mkdir data && sudo chown 1000:1000 data   # the vault runs as user 1000 and must own its data folder
docker compose up -d
```

Then open http://localhost:8080 (or your server's address). The first visit creates the admin account.

### Settings

| Variable        | Default           | Meaning                                                                                                      |
| --------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `PUBLIC_URL`    | none              | The public HTTPS address, such as `https://vault.example.com`, once the vault is reachable from the internet |
| `LOCAL_URL`     | none              | The plain-HTTP address used at home, such as `http://nas.local:8080`, allowed next to `PUBLIC_URL`           |
| `TRUST_PROXY`   | none              | `cloudflare` to read the client IP and HTTPS from Cloudflare Tunnel's headers                                |
| `PORT`          | `8080`            | Port inside the container                                                                                    |
| `OCR_LANGS`     | `eng+fra+deu+ara` | Tesseract languages                                                                                          |
| `MAX_UPLOAD_MB` | `95`              | Per-file limit, under Cloudflare's 100 MB request cap                                                        |
| `LOG_LEVEL`     | `info`            | `debug`, `info`, `warn` or `error`                                                                           |
| `TZ`            | `UTC`             | Time zone, such as `Europe/Berlin`, for the days in the dashboard stats                                      |

Once `PUBLIC_URL` or `LOCAL_URL` is set, the vault answers only on the addresses that are set and on `localhost`, so set both if you use both. The dashboard stats are the exception: they answer on any address, since only the API key opens them.

No secret needs to be set: the auth secret is generated into the data folder on first start. Everything the vault stores lives under `/data`; back up that folder.

### Dashboard stats

The admin makes an API key under Settings, API key. A dashboard then reads the vault's numbers with it:

```sh
curl -H "Authorization: Bearer <key>" http://nas.local:8080/api/stats
```

The answer is JSON: `documents`, `storageBytes` (the originals' size), `processing` (documents whose previews or text are still being made), `addedLast7Days` (`date` and `count` for each day, today last), `recent` (the 5 newest, each with `title`, `addedAt` and a `url` that opens it), and the number of `tags`, `types` and `people`. The key reads these numbers and nothing else. Regenerating it stops the old one at once.

## Development

```sh
bun install
bun run dev
```

[CONTRIBUTING.md](CONTRIBUTING.md) covers setup, checks and the rules for this public repository. [docs/architecture.md](docs/architecture.md) explains how it is built, and [docs/adr/](docs/adr/) why.

Built with Bun, Hono, oRPC, SQLite, Solid 2, ui-sdk and plain CSS.

## License

[MIT](LICENSE)
